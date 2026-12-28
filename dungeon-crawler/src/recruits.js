import * as THREE from 'three';
import { party } from './party.js';
import { extendPartyData } from './equipment.js';
import { showInlineHelp } from './help.js';
import { CELL, WALL_H, findCell } from './map.js';
import { isInFrontOfPlayer } from './player.js';
import { interactables } from './objects.js';
import RECRUITS_DATA from './data/recruits.json';
import STANCES from './data/stances.json';
import { checkLevelUp } from './leveling.js';
import { asset } from './assets.js';
import { getStanceDef } from './stance.js';

// All stance videos have been replaced with static images as per user request.
// The STANCE_VIDEO_FILENAMES mapping is no longer needed.


const _recruitRaycaster = new THREE.Raycaster();
const _recruitMouse = new THREE.Vector2();

function getJobIcon(job) {
    const jobKey = job.toLowerCase().replace(' ', '-');
    return `/skills/jobs/${jobKey}.webp`;
}

function getRaceIcon(race) {
    // Map both Wood Elf and High Elf to the generic elf icon
    const raceKey = race.toLowerCase().includes('elf') ? 'elf' : race.toLowerCase();
    return `/skills/race/${raceKey}.webp`;
}
import SKILLS_DATA from './data/skills.json';

// Hydrate skill progression strings into full skill objects using skills.json definitions
function hydrateSkillName(skillName) {
    const def = SKILLS_DATA[skillName];
    if (!def) {
        console.warn(`Skill "${skillName}" not found in skills.json`);
        return { name: skillName };
    }
    return {
        name: skillName,
        type: def.type,
        delay: (def.cooldownMs || 0) / 1000,
        description: def.description,
        icon: def.icon,
        ...(def.attackType ? { attackType: def.attackType } : {}),
    };
}

export const RECRUITS = RECRUITS_DATA.map(r => ({
    ...r,
    startingSkills: (r.startingSkills || []).map(hydrateSkillName),
    startingSpells: r.startingSpells || [],
    unlockedStances: [],
}));

let stanceVideoContainer = null;

export function initRecruits(scene, camera) {
    // Setup stance splash overlay container (used when unlocking stances in-game)
    stanceVideoContainer = document.createElement('div');
    stanceVideoContainer.id = 'stance-video-modal';
    stanceVideoContainer.style.display = 'none';
    stanceVideoContainer.style.position = 'fixed';
    stanceVideoContainer.style.top = '0';
    stanceVideoContainer.style.left = '0';
    stanceVideoContainer.style.width = '100vw';
    stanceVideoContainer.style.height = '100vh';
    stanceVideoContainer.style.backgroundColor = 'black';
    stanceVideoContainer.style.zIndex = '3000';
    stanceVideoContainer.style.flexDirection = 'column';
    stanceVideoContainer.style.justifyContent = 'center';
    stanceVideoContainer.style.alignItems = 'center';
    document.body.appendChild(stanceVideoContainer);
}

export function updateRecruitsMeshState() {
    const currentLevel = window.currentLevel ?? 0;
    RECRUITS.forEach(r => {
        if (!r.mesh) return;
        if (r.isRecruited || currentLevel !== 0) {
            r.mesh.visible = false;
        } else {
            r.mesh.visible = true;
        }
    });
}

export function playStanceVideo(stanceId, member = null) {
    const stanceDef = getStanceDef(stanceId, member);
    const splashImage = stanceDef?.splashImage;

    if (!splashImage || !stanceVideoContainer) return false;

    // We no longer play the learning sound immediately for images as per user request.

    const stanceName = stanceDef?.name?.replace(/\s*Stance\s*$/i, '') ?? stanceId;
    
    // Play the start audio immediately
    new Audio(asset('/sounds/actions/stance-start.mp3')).play().catch(e => console.warn('Audio play failed:', e));

    stanceVideoContainer.innerHTML = `
        <img id="stance-image" crossorigin="anonymous" src="${asset(splashImage)}" style="max-width: 100%; max-height: 80%; border-radius: 8px; box-shadow: 0 0 20px rgba(200, 168, 74, 0.5); opacity: 0; transition: opacity 0.5s ease-in;" />
        <div id="stance-text-container" style="text-align: center; margin-top: 30px; opacity: 0; transition: opacity 2s ease-in;">
            <div style="color: #c8a84a; font-size: 32px; font-family: Georgia, serif; letter-spacing: 2px;">Stance unlocked</div>
            <div style="color: white; font-size: 56px; font-family: Georgia, serif; font-weight: bold; letter-spacing: 4px; text-shadow: 0 0 15px #c8a84a; margin-top: 10px;">${stanceName}</div>
        </div>
    `;
    
    stanceVideoContainer.style.display = 'flex';
    
    const imgElement = document.getElementById('stance-image');
    const textContainer = document.getElementById('stance-text-container');
    let imageShown = false;
    let textShown = false;

    const showImage = () => {
        if (imageShown) return;
        imgElement.style.opacity = '1';
        imageShown = true;
    };

    const showText = () => {
        showImage(); // Ensure image is shown if they click early
        if (textShown) return;
        textContainer.style.opacity = '1';
        textShown = true;
        new Audio(asset('/sounds/actions/stance-change.mp3')).play().catch(e => console.warn('Audio play failed:', e));
    };

    // Show image after 1 second
    let imageTimer = setTimeout(showImage, 1000);
    // Show text 1 second after the image is shown
    let textTimer = setTimeout(showText, 2000);
    
    stanceVideoContainer.onclick = () => {
        if (textShown) {
            stanceVideoContainer.style.display = 'none';
            stanceVideoContainer.innerHTML = '';
        } else {
            clearTimeout(imageTimer);
            clearTimeout(textTimer);
            showText();
        }
    };
    return true;
}

export function hasStanceVideo(stanceId) {
    return !!STANCES[stanceId]?.splashImage;
}


export function recruitCharacter(r) {
    const freeIndex = party.findIndex(m => m.isEmpty);
    if (freeIndex === -1) return;

    r.isRecruited = true;

    // Clone data into the party slot.
    // hp/mp/sp and their maxes are derived from stats by extendPartyData → updateEffectiveStats below.
    party[freeIndex] = {
        id: freeIndex,
        isEmpty: false,
        name: r.name,
        job: r.job,
        stats: { ...r.stats },
        // Leveling: characters start at level 0 with no skills
        // startXp in recruits.json can be set to a non-zero value for testing
        level: 0,
        xp: r.startXp ?? 0,
        statBonuses: { strength: 0, dexterity: 0, vitality: 0, intelligence: 0, resilience: 0 },
        skillTreeId: r.skillTree ?? null,
        acquiredNodes: ['start'],
        pendingNodePicks: 0,
        pendingNodeChoice: null,
        skills: r.startingSkills ? JSON.parse(JSON.stringify(r.startingSkills)) : [],
        spells: r.startingSpells ? r.startingSpells.map(name => ({name})) : [],
        unlockedStances: [...(r.unlockedStances ?? [])],
        stance: null,
        leftHand: r.leftHand,
        rightHand: r.rightHand,
        ammo: r.ammo,
        image: r.image,
        skinLight: '#e8c8a0', skinDark: '#b08050',
        hairColor: '#8a1a1a',
        irisColor: '#2a6a3a',
        inventory: null,
        startingInventory: r.startingInventory ? [...r.startingInventory] : null,
        startingActionSlots: r.startingActionSlots ? [...r.startingActionSlots] : null,
        equipment: null
    };

    extendPartyData();

    // Apply startXp level-ups so pending node picks are awarded immediately
    if (r.startXp) checkLevelUp(party[freeIndex]);

    if (window.onPartyChanged) window.onPartyChanged();

    showInlineHelp('first-recruit', {
      text: 'Press <strong>I</strong> or click a character\'s portrait to open their inventory and manage equipment.'
    });

    if (party.every(m => !m.isEmpty)) {
      showInlineHelp('party-full', {
        text: 'Your party is complete! Press <strong>P</strong> to open the Party Tactics screen and manage your team.'
      });
    }
}

// ─────────────────────────────────────────────
//  SAVE / RESTORE
// ─────────────────────────────────────────────
export function captureRecruits() {
  return Object.fromEntries(RECRUITS.map(r => [r.id, {
    isRecruited: !!r.isRecruited,
    unlockedStances: [...(r.unlockedStances ?? [])],
  }]));
}

export function restoreRecruits(data) {
  if (!data) return;
  for (const r of RECRUITS) {
    if (!(r.id in data)) continue;
    const entry = data[r.id];
    if (typeof entry === 'boolean') {
      r.isRecruited = entry;
      r.unlockedStances = [];
    } else if (entry && typeof entry === 'object') {
      r.isRecruited = !!entry.isRecruited;
      r.unlockedStances = Array.isArray(entry.unlockedStances) ? [...entry.unlockedStances] : [];
    }
  }
}

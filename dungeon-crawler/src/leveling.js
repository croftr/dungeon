// ─────────────────────────────────────────────
//  LEVELING SYSTEM
//
//  Handles XP distribution and level-up detection.
//  Skill choice and stat allocation happen in the
//  character development screen (player-driven).
// ─────────────────────────────────────────────

import LEVELING from './data/leveling.json';
import SKILLS_DATA from './data/skills.json';
import { party, refreshPartyCards, drawPortrait } from './party.js';
import { playLevelUpSound } from './audio.js';
import { addLogEntry } from './battle-log.js';

const { xpThresholds, maxLevel } = LEVELING;

/**
 * Award XP from a monster kill to all living party members.
 * XP is split evenly among living members.
 * @param {number} totalXP - total XP the monster is worth
 */
export function awardXP(totalXP) {
  if (!totalXP || totalXP <= 0) return;

  const livingMembers = party.filter(m => !m.isEmpty && !m.isDead);
  if (livingMembers.length === 0) return;

  const share = Math.floor(totalXP / livingMembers.length);
  if (share <= 0) return;

  const allEvents = [];
  for (const m of livingMembers) {
    m.xp = (m.xp ?? 0) + share;
    allEvents.push(...checkLevelUp(m));
  }

  if (allEvents.length > 0) {
    playLevelUpSound();
    // Group by member name and take the highest level reached per member
    const highestLevel = {}; // member.id -> { member, level }
    for (const ev of allEvents) {
      if (!highestLevel[ev.member.id] || ev.level > highestLevel[ev.member.id].level) {
        highestLevel[ev.member.id] = { member: ev.member, level: ev.level };
      }
    }
    showDramaticLevelUp(Object.values(highestLevel));
  }

  refreshPartyCards();
}

/**
 * Display a dramatic level up overlay for one or more party members.
 */
function showDramaticLevelUp(levelUps) {
  let overlay = document.getElementById('dramatic-levelup-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'dramatic-levelup-overlay';
    document.body.appendChild(overlay);
  }

  const container = document.createElement('div');
  container.className = 'dramatic-levelup-group';

  const cardsRow = document.createElement('div');
  cardsRow.className = 'dramatic-levelup-cards-row';
  container.appendChild(cardsRow);

  const firstMemberIndex = party.indexOf(levelUps[0]?.member);

  function openSkillTreeFor(member) {
    const idx = party.indexOf(member);
    const targetIdx = idx >= 0 ? idx : (firstMemberIndex >= 0 ? firstMemberIndex : 0);
    dismiss();
    import('./equipment.js').then(({ openCharDevModal }) => {
      openCharDevModal(targetIdx);
    });
  }

  for (const { member, level } of levelUps) {
    const card = document.createElement('div');
    card.className = 'dramatic-levelup-card';
    card.title = `Open ${member.name}'s Skill Tree`;

    const canvas = document.createElement('canvas');
    canvas.width = 120;
    canvas.height = 120;
    canvas.className = 'dramatic-levelup-portrait';

    drawPortrait(canvas, member);

    const text = document.createElement('div');
    text.className = 'dramatic-levelup-text';
    text.innerHTML = `<span class="dl-name">${member.name}</span><br/>has attained<br/><span class="dl-level">Level ${level}!</span>`;

    card.appendChild(canvas);
    card.appendChild(text);
    card.addEventListener('click', (e) => {
      e.stopPropagation();
      openSkillTreeFor(member);
    });
    cardsRow.appendChild(card);
  }

  const skillTreeBtn = document.createElement('button');
  skillTreeBtn.className = 'dramatic-levelup-close dramatic-levelup-skilltree';
  skillTreeBtn.textContent = levelUps.length === 1
    ? `Open ${levelUps[0].member.name}'s Skill Tree`
    : 'Open Skill Tree';

  const closeBtnBottom = document.createElement('button');
  closeBtnBottom.className = 'dramatic-levelup-close';
  closeBtnBottom.textContent = 'Dismiss';

  container.insertBefore(skillTreeBtn, cardsRow);
  container.appendChild(closeBtnBottom);

  overlay.appendChild(container);

  function dismiss() {
    container.classList.remove('dl-show');
    clearTimeout(autoTimer);
    setTimeout(() => container.remove(), 600);
  }

  skillTreeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openSkillTreeFor(levelUps[0]?.member);
  });
  closeBtnBottom.addEventListener('click', (e) => {
    e.stopPropagation();
    dismiss();
  });

  // Trigger animation
  requestAnimationFrame(() => {
    container.classList.add('dl-show');
  });

  // Remove after a few seconds
  const autoTimer = setTimeout(dismiss, 10000);
}

/**
 * Check if a party member has enough XP to level up.
 * Sets m.pendingLevelUp = true so the inventory screen shows a
 * "Level Up!" button — the player then opens the dev screen to
 * choose a skill and allocate stat points, then confirms.
 * Returns an array of { name, level } events for each level gained.
 */
export function checkLevelUp(m) {
  const events = [];
  while (m.level < maxLevel) {
    const threshold = xpThresholds[m.level];
    if (threshold === undefined || m.xp < threshold) break;

    m.level++;
    m.pendingNodePicks = (m.pendingNodePicks ?? 0) + 1;
    m.pendingLevelUp = true;

    events.push({ member: m, level: m.level });
    addLogEntry({ type: 'levelup', target: m.name, level: m.level, time: Date.now() });
  }
  return events;
}

/**
 * Get XP needed for the next level, or null if at max level.
 */
export function getNextLevelXP(member) {
  if (member.level >= maxLevel) return null;
  return xpThresholds[member.level] ?? null;
}

/**
 * Get the XP threshold for the current level (XP floor).
 */
export function getCurrentLevelThreshold(member) {
  if (member.level <= 0) return 0;
  return xpThresholds[member.level - 1] ?? 0;
}

// ─────────────────────────────────────────────
//  DEV UTILITIES (browser console helpers)
// ─────────────────────────────────────────────

/**
 * Grant XP to all living party members and trigger level-ups.
 * Usage: devXP(5000)
 */
window.devXP = function(amount) {
  const living = party.filter(m => !m.isEmpty);
  for (const m of living) {
    m.xp = (m.xp ?? 0) + amount;
    checkLevelUp(m);
  }
  refreshPartyCards();
  console.log(`[dev] Granted ${amount} XP to ${living.map(m => m.name).join(', ')}`);
};

/**
 * Set all party members to the given level (with matching XP floor).
 * Usage: devLevel(10)
 */
window.devLevel = function(targetLevel) {
  const clamped = Math.max(1, Math.min(targetLevel, maxLevel));
  const xpNeeded = xpThresholds[clamped - 1] ?? 0;
  const living = party.filter(m => !m.isEmpty);
  for (const m of living) {
    m.xp = Math.max(m.xp ?? 0, xpNeeded);
    checkLevelUp(m);
  }
  refreshPartyCards();
  console.log(`[dev] Set party to level ${clamped} (xp floor: ${xpNeeded})`);
};

/**
 * Hydrate a skill name string into a full skill object,
 * matching the format used by recruits.js.
 */
export function hydrateSkill(skillName) {
  const def = SKILLS_DATA[skillName];
  if (!def) {
    console.warn(`[leveling] Skill "${skillName}" not found in skills.json`);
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

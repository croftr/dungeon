import * as THREE from 'three';
import { createBlobShadow } from './blob-shadow.js';
import { createVirtualPointLight, pruneDetachedVirtualLights } from './light-pool.js';
import { gltfLoader as _gltfLoader, disposeClonedMaterials } from './gltf-loader.js';
import { CELL, WALL_H, dungeonMap, CELL_FLOOR, CELL_PORTCULLIS, cellToWorld, buildLevel, addCeilingHole, carveWallAlcove, createPbrSurfaceMaterial, level1Map, level2Map, level3Map, level4Map, isPassable, spawnElementFloorAt, elementFloorCellId, CROW_REALM_LEVEL, FLAME_ZONE_LEVEL, ICE_ZONE_LEVEL } from './map.js';
import { Tween, Easing } from '@tweenjs/tween.js';
import { tweenGroup, isInFrontOfPlayer, player, FACING_ANGLES, setPlayerFrozen, setPlayerTrapped } from './player.js';
import { showMessage, drawMinimap, updateStatus } from './minimap.js';
import { registerMinimapMarker, clearMinimapMarkers } from './minimap-markers.js';
import { showNpcSubtitle, showNpcSubtitleForAudio } from './npc-subtitle.js';
import { showDramaticUnlock } from './dramatic-banner.js';
import { getItemDef, ITEMS } from './items.js';
import { party, drawPortrait, resurrectAll, partyGold, removeGold, addGold, refreshPartyCards, setHp, applyStatusEffect, showMemberDamage, flashPortraitHit, openTacticsModal } from './party.js';
import { addLogEntry } from './battle-log.js';
import { setPortalIdleLoop, playHealSound, playBoneSound, playCorpseSound, playPortalSound, playFloorPortalSound, playShopkeeperSound, playAlchemySound, playAlchemyFailSound, playAnvilSound, playKeyLockSound, playGateOpeningSound, playItemSound, playChestOpenSound, playTreasurePileOpenSound, playWeaponRackSound, playSpellCabinetSound, playButtonClickSound, playTrapSound, playSuccessSound, playLearntSound, playSoundByUrl, playQuestAudio, fadeOutQuestAudio, playPartyHitSound, playInventorySortSound, playCraftFailSound, playCraftHqSound, playNpcDialogue, isNpcDialoguePlaying } from './audio.js';
import { getCorpseConfig, applyCorpseMaterialStyle } from './corpse-types.js';
import MERCHANT_DATA from './data/merchant.json';
import POTION_MERCHANT_DATA from './data/potion-merchant.json';
import STANCE_MERCHANT_DATA from './data/stance-npc-merchant.json';
import SCROLL_MERCHANT_DATA from './data/scroll-merchant.json';
import POTIONS_DATA from './data/items/potions.json';
import FORGE_DATA from './data/forge.json';
import { rollCraftOutcome, isEssenceIngredient, hqDisplayName } from './crafting.js';
import BARNABY_DATA from './data/barnaby.json';
import WEAPONS_DATA from './data/items/weapons.json';
import SHIELDS_DATA from './data/items/shields.json';
import AMMO_DATA from './data/items/ammo.json';
import { triggerMummyAmbush, monsters, hitMonster, healMonster, recordLightningFloorSpawn, isBossKilled, isMonsterSlain } from './monster.js';
import {
    clearBossGateEffects,
    registerBossGateLight,
    calmBossGateLights,
    updateBossGateAtmosphere,
    showBossGateConfirmModal,
    playBossGateReveal,
    playBossGateSlam,
    unlockBossGateOnVictory,
    isBossGateRevealActive,
} from './boss-gate.js';
import { getMonsterElementMultiplier, getMonsterTrapElementMultiplier, getElementColorHex, ELEMENTS, resolveElementalAmount } from './elements.js';
import { MITIGATION_K } from './combat-rules.js';
import TRAPS_DATA from './data/traps.json';
import * as equip from './equipment.js';
import { showInlineHelp } from './help.js';
import { asset } from './assets.js';
import { spawnLevel0Objects } from './levels/level0/objects.js';
import { spawnLevel1Objects } from './levels/level1/objects.js';
import { spawnLevel2Objects } from './levels/level2/objects.js';
import { spawnLevel3Objects } from './levels/level3/objects.js';
import { spawnLevel4Objects } from './levels/level4/objects.js';
import { spawnLevel5Objects } from './levels/level5/objects.js';
import { spawnSchematicTrialsObjects } from './levels/schematic-trials/objects.js';
import { spawnCrowRealmObjects } from './levels/crow-realm/objects.js';
import { spawnFlameZoneObjects } from './levels/flame-zone/objects.js';
import { spawnIceZoneObjects } from './levels/ice-zone/objects.js';
import { addSwirlPortal } from './levels/swirl-portal.js';
import { populateLevelWallDressing } from './wall-dressing.js';
import { populateLevelSurfaceDressing } from './surface-dressing.js';
import { FLAME_ZONE_ARRIVAL } from './levels/flame-zone/map.js';
import { ICE_ZONE_ARRIVAL } from './levels/ice-zone/map.js';
import { showNpcChoice, openQuestDialog, renderMerchantQuestPanel, setQuestStageHooks, isQuestModalOpen, isQuestCompleted } from './quest.js';
import { saveToAutoSlot } from './save.js';
import { clearObjectAmbientFx, registerCauldronSmoke } from './ambient-fx.js';

export const objects = [];
export const interactables = [];

export function partyHasItem(itemName) {
    for (const m of party) {
        if (m && !m.isEmpty && m.inventory) {
            if (m.inventory.some(item => item && item.name === itemName)) return true;
        }
    }
    return false;
}

export function getCrystalShrineState() { return _state.crystalShrineState; }
export function getCauldronSapCount() { return _state.level2CauldronSapCount; }
export function getCauldronCoreCount() { return _state.level3CauldronCoreCount; }
export function getCauldronBloodCount() { return _state.level4CauldronBloodCount; }
export function getSeenEssences() { return _collections.seenEssences; }

const _clickRaycaster = new THREE.Raycaster();
const _clickMouse = new THREE.Vector2();

const _mixers = [];
const _intervals = [];

export function updateObjects(dt) {
    for (const mixer of _mixers) mixer.update(dt);

    if (window.currentLevel === 1) {
        const ogreGate = objects.find(o => o.name === 'Portcullis' && o.gridRow === 8 && o.gridCol === 3);
        const ogreAlive = !isBossKilled(1, 21) && monsters.some(m => m.id === 21 && (m.level ?? 1) === 1 && m.alive);
        updateBossGateAtmosphere(dt, {
            level: 1,
            isGateOpen: ogreGate ? ogreGate.isOpen : _state.level1OgrePortcullisOpened,
            isBossAlive: ogreAlive,
            gateRow: 8,
            gateCol: 3,
        });
    }

    if (_proximityAudios.length > 0 && player) {
        for (const item of _proximityAudios) {
            const distRow = Math.abs(player.gridRow - item.row);
            const distCol = Math.abs(player.gridCol - item.col);

            const isClose = (distRow + distCol) <= (item.range ?? 2);

            if (isClose) {
                const now = Date.now();
                if (!item.isPlaying && (now - item.lastPlayTime) > 5000) {
                    item.isPlaying = true;
                    item.lastPlayTime = now;
                    playSoundByUrl(item.audioUrl, 0.8).then(source => {
                        if (source) {
                            source.onended = () => {
                                item.isPlaying = false;
                            };
                        } else {
                            item.isPlaying = false;
                        }
                    });
                }
            }
        }
    }
}

// ─────────────────────────────────────────────
//  SARCOPHAGUS STATE
// ─────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
//  CANONICAL WORLD STATE — must be captured by the save system.
//
//  Every save-relevant gate/portal/NPC progression flag lives on this single
//  object. Adding a new flag = one line here. The `getWorldFlags` /
//  `setWorldFlags` boundary just spreads / Object.assigns this object plus a
//  few side-bags (disarmedTraps, seenEssences, unlockedRecipes, monsterNpcStock)
//  that still need conversion (Set ↔ array, etc).
//
//  Crystal shrine state: 0=empty, 1=red crystal placed, 2=red+blue placed.
// ─────────────────────────────────────────────────────────────────────────────
const _state = {
  mummyGateOpened: false,
  mummyEscapeGateOpened: false, // true once escape button pressed — keeps entrance open after zone
  starterGateOpened: false,     // persists across level reloads — once open, never re-closes
  starterPortalEnabled: false,
  crystalShrineState: 0,
  level3PortalEnabled: false,
  level4PortalEnabled: false,
  level2PortcullisOpened: false,
  crowRealmPortcullisOpened: false,
  level2GiantPortcullisOpened: false,
  level2WardenGateOpened: false,
  level2HoleClosed: false,
  level2CauldronSapCount: 0,      // Ancient Tree Sap fed to the west-annex cauldron (0-4)
  level2CauldronWallOpened: false, // true once 3 saps open the hidden passage at (17,3)
  level3CauldronCoreCount: 0,      // Ancient Bog Core fed to the swamp-room cauldron (0-4)
  level3CauldronWallOpened: false, // true once 4 cores open the passage at (3,20)
  level4CauldronBloodCount: 0,     // Ancient Demon Blood fed to the demon-room cauldron (0-4)
  level4CauldronWallOpened: false, // true once 4 bloods open the passage at (11,30)
  level1HoleRoomSpawned: false,
  monsterNpcSaved: false,
  stanceNpcDeparted: false,
  scrollNpcDeparted: false,
  level1BtnPortcullisOpened: false,
  level1OgrePortcullisOpened: false,
  level1OgreGateLocked: false,
  level1ShrineGateOpened: false,
  level1SarcophagusRoomGateOpened: false,
  level1GoblinNorthDoorOpened: false,
  level1GoblinSouthDoorOpened: false,
  level1Goblin2WestDoorOpened: false,
  level1Goblin2EastDoorOpened: false,
  heroDoorUnlocked: false,        // Hall of Heroes door on Level 0 — sealed until future unlock quest
};

// Scene/THREE refs — transient, NOT saved.
let _crystalShrineMesh = null;
let _crystalShrineScene = null;
let _crystalShrineLoader = null;
let _crystalShrineParams = null;
let _disabledPortalMesh = null;       // level 2 disabled portal mesh
let _level3DisabledPortalMesh = null; // level 3 disabled portal mesh
let _level4DisabledPortalMesh = null; // level 4 disabled portal mesh
let _partyConfirmNPCModel = null; // true once the player confirms — prevents re-triggering
let _starterGate = null; // portcullis behind the party-confirm NPC; opens only via dialogue

let _npcMixer = null;
let _npcIdleAction = null;
let _npcTalkAction = null;
let _partyConfirmModalTimer = null;
let _partyConfirmOrigin = null;

function _returnOtterToIdle() {
    if (_npcTalkAction && _npcIdleAction) {
        _npcTalkAction.fadeOut(0.3);
        _npcIdleAction.reset().fadeIn(0.3).play();
    }
}

function _cancelPartyConfirmPending() {
    if (_partyConfirmModalTimer) {
        clearTimeout(_partyConfirmModalTimer);
        _partyConfirmModalTimer = null;
    }
    _partyConfirmOrigin = null;
}

export function cancelPartyConfirmDialogueIfFar(playerRow, playerCol, maxDist = 4) {
    if (!_partyConfirmOrigin) return;
    const dist = Math.max(
        Math.abs(playerRow - _partyConfirmOrigin.row),
        Math.abs(playerCol - _partyConfirmOrigin.col)
    );
    if (dist > maxDist) {
        _cancelPartyConfirmPending();
        _returnOtterToIdle();
    }
}

export function closeStationModalsIfMoved(playerRow, playerCol) {
    const merchantOverlay = document.getElementById('merchant-overlay');
    if (
        merchantOverlay &&
        !merchantOverlay.classList.contains('merchant-hidden') &&
        _merchantOpenOrigin &&
        (playerRow !== _merchantOpenOrigin.row || playerCol !== _merchantOpenOrigin.col)
    ) {
        closeMerchantModal();
    }
    if (
        _alchemyModalOpen &&
        _alchemyOpenOrigin &&
        (playerRow !== _alchemyOpenOrigin.row || playerCol !== _alchemyOpenOrigin.col)
    ) {
        closeAlchemyModal();
    }
    if (
        _forgeModalOpen &&
        _forgeOpenOrigin &&
        (playerRow !== _forgeOpenOrigin.row || playerCol !== _forgeOpenOrigin.col)
    ) {
        closeAnvilModal();
    }
}

function _renderPartyConfirmFormation() {
    const formationEl = document.getElementById('party-confirm-formation');
    if (!formationEl) return;
    const renderRow = (label, sub, rowClass, members) => `
        <div class="pcf-row ${rowClass}">
            <div class="pcf-row-header">
                <span class="pcf-row-label">${label}</span>
                <span class="pcf-row-sub">${sub}</span>
            </div>
            <div class="pcf-row-cards">
                ${members.map(m => m && !m.isEmpty ? `
                    <div class="pcf-member">
                        <img class="pcf-portrait" src="${asset(m.image)}" alt="${m.name}" />
                        <div class="pcf-meta">
                            <div class="pcf-name">${m.name}</div>
                            <div class="pcf-job">${m.job || ''}</div>
                        </div>
                    </div>
                ` : `<div class="pcf-member pcf-member--empty">Empty Slot</div>`).join('')}
            </div>
        </div>
    `;
    formationEl.innerHTML =
        renderRow('Front Row', 'Melee', 'pcf-row--front', [party[0], party[1]]) +
        renderRow('Back Row', 'Ranged & Magic', 'pcf-row--back', [party[2], party[3]]);
}

function _openPartyConfirmModal() {
    _cancelPartyConfirmPending();
    const overlay = document.getElementById('party-confirm-overlay');
    if (!overlay) return;

    const modal = document.getElementById('party-confirm-modal');
    if (modal) modal.classList.remove('pcf-plain-bg');

    const banner = document.getElementById('party-confirm-image-banner');
    if (banner && !banner.style.backgroundImage) {
        banner.style.backgroundImage = `url('${asset('/images/party_confirm_bg.png')}')`;
    }

    _renderPartyConfirmFormation();

    overlay.classList.remove('chest-hidden');
}

// Track NPCs with proximity-based audio triggers
const _proximityAudios = [];

// ─────────────────────────────────────────────
//  CHEST / MERCHANT SHARED STATE
// ─────────────────────────────────────────────
let _chestCtxOpen = false;
// Tracks which modal's "Sent to" label to update ('chest-sent-label' or 'merchant-sent-label')
let _activeSentLabelId = 'chest-sent-label';
// Tracks the currently open chest's contents/slots so items can be deposited
let _activeChestContents = null;
let _activeChestSlots = null;
// Which party member's inventory is shown in the chest deposit panel
let _chestPartyMemberIdx = 0;

// ─────────────────────────────────────────────
//  ARMOR STAND SHARED STATE
// ─────────────────────────────────────────────
// Tracks the currently open armor stand's contents (equipment slots)
let _activeArmorStandObj = null;
// Which party member's inventory is shown in the armor stand deposit panel
let _armorStandPartyMemberIdx = 0;

// ─────────────────────────────────────────────
//  SHOP GRID BLOCKING
// ─────────────────────────────────────────────
const _shopGridCells = new Set(); // "row,col" keys — treated as impassable
const _statueGridCells = new Set();
const _cobwebGridCells = new Set(); // "row,col" keys — blocks players & normal monsters, passable by spiders
// "row,col" -> { dx, dz } world-space camera standoff for wall-adjacent chests.
// Stepping onto a chest's cell stops half a grid square in front of the chest
// (half a square forward from the adjacent tile) so the full chest is visible
// and clickable without standing right on top of it.
const _chestCameraOffsets = new Map();

export function isShopAt(r, c) {
    return _shopGridCells.has(`${r},${c}`);
}

export function isStatueAt(r, c) {
    return _statueGridCells.has(`${r},${c}`);
}

export function isCobwebAt(r, c) {
    return _cobwebGridCells.has(`${r},${c}`);
}

export function getChestCameraOffset(r, c) {
    return _chestCameraOffsets.get(`${r},${c}`) ?? null;
}

export function isWithinChestReach(playerRow, playerCol, chestRow, chestCol) {
    return playerRow === Math.round(chestRow) && playerCol === Math.round(chestCol);
}

function _registerContainerCameraOffset(col, row, rotY, offsetX, offsetZ, { preferOffset = false } = {}) {
    const gridRow = Math.round(row);
    const gridCol = Math.round(col);
    let frontDc = Math.round(Math.sin(rotY));
    let frontDr = Math.round(Math.cos(rotY));

    if (preferOffset && (Math.abs(offsetX) > 0.2 || Math.abs(offsetZ) > 0.2)) {
        // Weapon racks and spell cabinets are always pushed toward their backing
        // wall via offsetX/offsetZ (and symmetric racks can have either +/-PI/2
        // rotY on E/W walls), so derive the front direction from the dominant offset.
        if (Math.abs(offsetX) >= Math.abs(offsetZ)) {
            frontDc = -Math.sign(offsetX);
            frontDr = 0;
        } else {
            frontDc = 0;
            frontDr = -Math.sign(offsetZ);
        }
    } else {
        // Only apply to cardinal orientations
        if (Math.abs(frontDc) + Math.abs(frontDr) !== 1) return;

        // Fractional-coord wall-huggers (e.g. Starter Stash at col=13.4 against east wall):
        // if the fractional coordinate pushes the container against an impassable wall,
        // orient the standoff away from that wall.
        const fracCol = col - gridCol;
        const fracRow = row - gridRow;
        if (Math.abs(fracCol) > 0.2) {
            const wallDir = Math.sign(fracCol);
            if (!isPassable(gridRow, gridCol + wallDir) && isPassable(gridRow, gridCol - wallDir)) {
                frontDc = -wallDir;
                frontDr = 0;
            }
        } else if (Math.abs(fracRow) > 0.2) {
            const wallDir = Math.sign(fracRow);
            if (!isPassable(gridRow + wallDir, gridCol) && isPassable(gridRow - wallDir, gridCol)) {
                frontDc = 0;
                frontDr = -wallDir;
            }
        }
    }

    const backWall = !isPassable(gridRow - frontDr, gridCol - frontDc);
    const pushedBack = (frontDr !== 0 && offsetZ * frontDr < -0.2) ||
                       (frontDc !== 0 && offsetX * frontDc < -0.2);

    // Require the container to sit against a wall (or pushed to its cell's back edge)
    // AND the cell in front of it to be passable so the camera never shifts
    // into an opposite wall in a 1-tile-wide corridor.
    if ((backWall || pushedBack) && isPassable(gridRow + frontDr, gridCol + frontDc)) {
        _chestCameraOffsets.set(`${gridRow},${gridCol}`, {
            dx: frontDc * CELL * 0.5,
            dz: frontDr * CELL * 0.5,
        });
    }
}

// ─────────────────────────────────────────────
//  MERCHANT STOCK & PRICES
// ─────────────────────────────────────────────
// A stock entry can be a plain string ("Healing Potion") or an object
// ({ name: "Healing Potion", hq: true }). _normStock converts both forms into
// the canonical { name, hq } shape so downstream code only has to handle one.
function _normStock(entry) {
  if (!entry) return null;
  if (typeof entry === 'string') return { name: entry, hq: false };
  if (typeof entry === 'object' && entry.name) return { name: entry.name, hq: !!entry.hq };
  return null;
}
// Names of all items from weapons.json + shields.json — used to split the Weapons/Armour sub-tabs
const _WEAPON_TAB_NAMES = new Set([
    ...WEAPONS_DATA.map(i => i.name),
    ...SHIELDS_DATA.map(i => i.name),
    ...AMMO_DATA.map(i => i.name),
]);

const MERCHANT_STOCK = MERCHANT_DATA.stock.map(_normStock).filter(Boolean);
const POTION_MERCHANT_STOCK = POTION_MERCHANT_DATA.stock.map(_normStock).filter(Boolean);
const STANCE_MERCHANT_STOCK = STANCE_MERCHANT_DATA.stock.map(_normStock).filter(Boolean);
const SCROLL_MERCHANT_STOCK = SCROLL_MERCHANT_DATA.stock.map(_normStock).filter(Boolean);

// Initial-count map per (name|hq) key — caps how high replenishment can refill the potion merchant
const POTION_MERCHANT_INITIAL_COUNTS = new Map();
for (const it of POTION_MERCHANT_STOCK) {
  const k = `${it.name}|${it.hq ? 1 : 0}`;
  POTION_MERCHANT_INITIAL_COUNTS.set(k, (POTION_MERCHANT_INITIAL_COUNTS.get(k) ?? 0) + 1);
}

// Items that restock an extra +2 (above their initial count) on every restock trigger
const POTION_MERCHANT_PRIORITY_RESTOCK = new Set(['Mana Berry', 'Life Berry', 'Fermented Sugar']);
const POTION_MERCHANT_PRIORITY_BONUS = 2;

// Level-gated stock unlocks — items added to the pool when the player reaches a dungeon level
const POTION_LEVEL_UNLOCKS = (POTION_MERCHANT_DATA.levelUnlocks ?? [])
  .map(u => ({ minLevel: u.minLevel, stock: u.stock.map(_normStock).filter(Boolean) }))
  .sort((a, b) => a.minLevel - b.minLevel);

let _potionMerchantUnlockedLevels = new Set();

// Items still available for sale (items bought are removed permanently)
let _merchantAvailable = [...MERCHANT_STOCK];
let _potionMerchantAvailable = [...POTION_MERCHANT_STOCK];
let _stanceMerchantAvailable = [...STANCE_MERCHANT_STOCK];
let _scrollMerchantAvailable = [...SCROLL_MERCHANT_STOCK];

// Points to whichever stock array is active for the currently open merchant
let _activeMerchantAvailable = _merchantAvailable;
// Items the player has added to the basket this session (cleared on close without buying)
let _merchantBasket = [];
// Items the player has selected to sell { charIndex, invIndex, name }
let _merchantSellBasket = [];
// Current merchant tab
let _merchantMode = 'buy';
// Active sub-tab for the weapons merchant shop ('weapons' | 'armour')
let _merchantShopTab = 'weapons';

// ─────────────────────────────────────────────────────────────────────────────
//  CANONICAL WORLD COLLECTIONS — save-relevant Sets.
//
//  Six membership-style state sets live on this object. Kept as Sets for the
//  ergonomic API (.has / .add / .delete / .size); the save boundary spreads
//  them to arrays. Names match the JSON payload keys so capture/restore stays
//  trivial.
// ─────────────────────────────────────────────────────────────────────────────
const _collections = {
  knownAlchemyRecipes: new Set(),  // result item names learned by the party
  knownForgeRecipes: new Set(),    // result item names learned by the party
  seenEssences: new Set(),         // monster essences Barnaby has seen
  unlockedRecipes: new Set(),      // Barnaby-unlocked parchments
  disarmedTraps: new Set(),        // "row,col" keys of disarmed traps
  laidTraps: [],                   // player-placed traps: { level, row, col, type, rotY }
  eggEmptied: new Set(),           // "level,row,col" keys of emptied ethereal eggs
  openedTrialGates: new Set(),     // "col,row" keys of opened schematic-trial portcullises (level 50)
  spokenToNpcs: new Set(),         // "level,col,row" keys of dialogue NPCs whose first-click line has already played
  smashedProps: new Set(),         // "level,col,row" keys of breakable props that have been smashed
};

// Active breakable props in the current level (ephemeral scene refs — cleared on level change).
const _breakableProps = [];

const ALCHEMY_SLOTS = 9; // 8 ingredients + 1 result
const _alchemyContents = Array(ALCHEMY_SLOTS).fill(null);
let _alchemyModalOpen = false;
let _alchemyOpenOrigin = null;
let _merchantOpenOrigin = null;

// Monster NPC Special Shop State
let _monsterNpcStock = BARNABY_DATA.stock.map(_normStock).filter(Boolean); // parchments (HQ n/a)


const FORGE_SLOTS = 9; // 8 materials + 1 result
const _forgeContents = Array(FORGE_SLOTS).fill(null);
let _forgeModalOpen = false;
let _forgeOpenOrigin = null;
let _forgeRecipeFilter = 'all';   // 'all' | 'craftable'
let _alchemyRecipeFilter = 'all'; // 'all' | 'craftable'

const _FORGE_WEAPON_NAMES = new Set(WEAPONS_DATA.map(w => w.name));

// Dynamically generate essence parchment item defs from forge.json and inject into ITEMS,
// so getItemDef() can resolve them without manual entries in parchments.json.
(function _buildEssenceParchments() {
    const essenceToRecipes = {};
    FORGE_DATA.forEach(recipe => {
        recipe.ingredients.forEach(ing => {
            if (ing.name.endsWith(' Essence') && ing.name !== 'Life Essence') {
                (essenceToRecipes[ing.name] ??= []).push(recipe.name);
            }
        });
    });
    Object.entries(essenceToRecipes).forEach(([essence, recipeNames]) => {
        const baseName = essence.replace(' Essence', '');
        const uniqueNames = [...new Set(recipeNames)];
        const hasArmour = uniqueNames.some(r => !_FORGE_WEAPON_NAMES.has(r));
        const hasWeapons = uniqueNames.some(r => _FORGE_WEAPON_NAMES.has(r));
        if (hasArmour) {
            ITEMS.push({
                name: `${baseName} Armour Parchment`,
                icon: '/icons/parchments/forge-armour.webp',
                description: `An ancient looking piece of parchment. It documents the secrets of forging ${baseName} armour.`,
                type: 'parchment',
                parchmentType: 'essence-armour',
                essenceName: essence,
                value: 25,
                weight: 0.1,
            });
        }
        if (hasWeapons) {
            ITEMS.push({
                name: `${baseName} Weapons Parchment`,
                icon: '/icons/parchments/forge-weapons.webp',
                description: `An ancient looking piece of parchment. It documents the secrets of forging ${baseName} weapons.`,
                type: 'parchment',
                parchmentType: 'essence-weapons',
                essenceName: essence,
                value: 25,
                weight: 0.1,
            });
        }
    });
})();

/**
 * Returns true if the current party is holding a monster essence that the NPC has NOT seen yet.
 */
function _hasNewEssencesForNpc(questNpcId) {
    if (questNpcId !== 'monster-npc') return false;
    let foundNew = false;
    party.forEach(member => {
        if (member.isEmpty) return;
        member.inventory.forEach(item => {
            if (item && item.name.endsWith(' Essence') && item.name !== 'Life Essence') {
                if (!_collections.seenEssences.has(item.name)) foundNew = true;
            }
        });
    });
    return foundNew;
}

// ─────────────────────────────────────────────
//  SAVE GAME — container tracking
// ─────────────────────────────────────────────
// Starter stash persistence — the single chest on Level 0 tagged with title='Stash'
// is a true persistent bank. Its contents live in this module between level visits.
let _persistedStarterStashItems = null;
export function getPersistedStarterStashItems() { return _persistedStarterStashItems; }
export function setPersistedStarterStashItems(items) {
    _persistedStarterStashItems = Array.isArray(items) ? [...items] : null;
}
/** Snapshot the current starter-stash chest contents into the persisted field.
 *  Call this just before leaving Level 0 so the scene's live state is preserved. */
export function snapshotStarterStash() {
    for (const obj of interactables) {
        if (obj.userData?.isStarterStash) {
            _persistedStarterStashItems = JSON.parse(JSON.stringify(obj.userData.contents ?? []));
            return;
        }
    }
}

// ─────────────────────────────────────────────
//  TRAP STATE
// ─────────────────────────────────────────────
let _activeTrapObj = null; // the trap mesh currently showing the disarm modal

// Container persistence — tracks the contents of every chest, spell cabinet, etc.
// so items taken/deposited survive level transitions. Keyed by "level,col,row".
let _containerContentsPersistence = {};

let objectsGroup = new THREE.Group();

// Spawn generation — bumped by `clearObjects`. Each spawner captures the
// current value at call time; its async loader callback aborts if the value
// has advanced (meaning the level was torn down before the GLB finished
// loading). Without this, orphan meshes from a stale spawn can push
// themselves into `interactables` and corrupt later state lookups
// (e.g. `snapshotStarterStash` finding an INITIAL-contents orphan stash mesh
// alongside the correctly-restored one).
// Ephemeral per-level NPC gesture animation triggers (questNpcId → () => boolean).
// Cleared on level unload in clearObjects; not persistent save state.
const _npcGestureTriggers = new Map();

export function triggerNpcGesture(npcId) {
    if (!npcId) return false;
    const fn = _npcGestureTriggers.get(npcId);
    return fn ? !!fn() : false;
}

// Ephemeral visual handles for Level 0 crafting stations (restored via quests).
let _alchemyStation = null;
let _forgeStation = null;

function _captureStationMaterials(model, origMap) {
    model.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach(mat => {
            if (!origMap.has(mat)) {
                origMap.set(mat, {
                    color: mat.color ? mat.color.clone() : null,
                    emissiveIntensity: typeof mat.emissiveIntensity === 'number' ? mat.emissiveIntensity : null,
                });
            }
        });
    });
}

function _applyStationVisualState(station, unlocked) {
    if (!station) return;
    if (station.light) {
        station.light.intensity = unlocked ? station.baseLightIntensity : 0;
    }
    if (station.action) {
        station.action.paused = !unlocked;
    }
    for (const [mat, orig] of station.origMaterials.entries()) {
        if (mat.color && orig.color) {
            if (unlocked) {
                mat.color.copy(orig.color);
            } else {
                mat.color.copy(orig.color).multiplyScalar(0.36);
            }
        }
        if (typeof orig.emissiveIntensity === 'number') {
            mat.emissiveIntensity = unlocked ? orig.emissiveIntensity : 0;
        }
    }
}

export function onQuestStationUnlocked(stationType) {
    if (stationType === 'alchemy') {
        _applyStationVisualState(_alchemyStation, true);
        showDramaticUnlock('Alchemy Workshop Restored', 'The alembic glows with verdant energy. You may now brew potions.');
    } else if (stationType === 'forge') {
        _applyStationVisualState(_forgeStation, true);
        showDramaticUnlock("Blacksmith's Forge Restored", 'The hearth roars back to life. You may now forge weapons and armour.');
    }
}

let _spawnGeneration = 0;

export function clearObjects(scene) {
    disposeClonedMaterials(objectsGroup);
    scene.remove(objectsGroup);
    pruneDetachedVirtualLights();
    objectsGroup = new THREE.Group();
    scene.add(objectsGroup);
    _spawnGeneration++;
    setPortalIdleLoop(false);
    clearBossGateEffects();
    clearObjectAmbientFx();
    if (_pendingPortalTimer) {
        clearTimeout(_pendingPortalTimer);
        _pendingPortalTimer = null;
        _pendingPortalKey = null;
    }

    // Clear mixers and intervals to prevent memory leaks and performance lag
    _mixers.length = 0;
    while (_intervals.length > 0) {
        clearInterval(_intervals.pop());
    }
    _shopGridCells.clear();
    _npcGestureTriggers.clear();
    _alchemyStation = null;
    _forgeStation = null;
    _statueGridCells.clear();
    _cobwebGridCells.clear();
    _chestCameraOffsets.clear();
    _breakableProps.length = 0;
    interactables.length = 0;
    clearMinimapMarkers();
    _crystalShrineMesh = null;
}

// Animates a wall button press relative to its current rest position,
// so it works regardless of where the model was centered on the wall.
function _animateButtonPress(obj) {
    const pt = obj.userData.pressTarget ?? obj;
    const ax = obj.userData.animAxis ?? 'x';
    const dir = obj.userData.animDir ?? 1;
    const rest = pt.position[ax];
    const pressed = rest - dir * 0.04;
    new Tween(pt.position)
        .to({ [ax]: pressed }, 100)
        .easing(Easing.Quadratic.Out)
        .chain(new Tween(pt.position).to({ [ax]: rest }, 100).easing(Easing.Quadratic.In))
        .start();
}

let _camera = null;

// ─────────────────────────────────────────────
//  PORTAL TELEPORT
// ─────────────────────────────────────────────
// Floor-portal step-on cooldown: when a portal lands the party on another
// portal cell, the step-on handler is gated by both a timestamp cooldown
// AND an arrival-cell check. The party must (a) wait out the cooldown and
// (b) step off the arrival cell before another step-on teleport can fire.
let _portalCooldownUntil = 0;
let _arrivedPortalKey = null;
let _pendingPortalTimer = null;
let _pendingPortalKey = null;

// Mist-portal step gating: tracks the party's previous cell (to tell whether
// they're entering or leaving the misty threshold), a short post-action
// cooldown, and whether the confirm modal is currently open.
let _mistPrevRow = null;
let _mistPrevCol = null;
let _mistCooldownUntil = 0;
let _mistConfirmOpen = false;

function _getPortalFlashOverlay(theme = 'blue') {
    let el = document.getElementById('portal-flash');
    if (!el) {
        el = document.createElement('div');
        el.id = 'portal-flash';
        Object.assign(el.style, {
            position: 'fixed',
            inset: '0',
            opacity: '0',
            transition: 'opacity 500ms ease',
            pointerEvents: 'none',
            zIndex: '10004',
        });
        document.body.appendChild(el);
    }
    
    if (theme === 'mist') {
        el.style.background = 'radial-gradient(circle at center, rgba(40,15,60,0.98) 0%, rgba(10,0,20,0.99) 60%, rgba(0,0,0,1) 100%)';
    } else if (theme === 'red') {
        el.style.background = 'radial-gradient(circle at center, rgba(200,40,25,0.96) 0%, rgba(70,8,8,0.99) 60%, rgba(0,0,0,1) 100%)';
    } else if (theme === 'ice') {
        el.style.background = 'radial-gradient(circle at center, rgba(235,248,255,0.96) 0%, rgba(150,190,225,0.98) 55%, rgba(0,0,0,1) 100%)';
    } else {
        el.style.background = 'radial-gradient(circle at center, rgba(120,200,255,0.95) 0%, rgba(20,40,90,0.98) 60%, rgba(0,0,0,1) 100%)';
    }
    
    return el;
}

export function triggerPortal(obj) {
    const targetLevel = obj.userData.targetLevel;
    if (targetLevel === -1) {
        showMessage('YOU ESCAPED!<br><small style="font-size:14px;color:#aaa">The dungeon is conquered.</small>');
        return;
    }

    if (obj.userData.isFloorPortal) {
        playFloorPortalSound();
    } else {
        showMessage("You step into the swirling blue portal...");
        playPortalSound();
    }

    if (obj.userData.isArenaExit) {
        if (window._arenaExit) window._arenaExit(true);
        return;
    }

    const tr = obj.userData.targetRow;
    const tc = obj.userData.targetCol;
    const tf = obj.userData.targetFacing;

    _portalCooldownUntil = Date.now() + 1500;
    if (tr != null && tc != null) {
        _arrivedPortalKey = `${targetLevel},${tc},${tr}`;
    } else {
        _arrivedPortalKey = null;
    }

    // Kill any in-flight movement tween so the camera doesn't drift away from
    // the teleport destination after we reposition it.
    tweenGroup.removeAll();
    player.moving = false;

    function _doLoad() {
        if (window.loadLevel) {
            window.loadLevel(targetLevel);
            if (tr != null && tc != null) {
                setTimeout(() => {
                    player.gridRow = tr;
                    player.gridCol = tc;
                    const w = cellToWorld(tr, tc);
                    if (_camera) {
                        _camera.position.set(w.x, w.y, w.z);
                        if (tf != null) {
                            player.facing = tf;
                            _camera.rotation.order = 'YXZ';
                            _camera.rotation.y = FACING_ANGLES[tf];
                        }
                    }
                    checkFloorPortalStep();
                }, 50);
            }
        }
    }

    // Floor portals get a fade-flash transition: fade a blue glow in, do the
    // load while the screen is covered, then fade out. Other portals keep
    // their original instant behaviour (the upright-portal flow plays its own
    // video overlay on outgoing warps from Level 0).
    if (obj.userData.isFloorPortal) {
        setPlayerFrozen(true);
        _portalCooldownUntil = Date.now() + 2500;
        const overlay = _getPortalFlashOverlay(obj.userData.portalTheme ?? 'blue');
        // Force reflow so the transition triggers
        overlay.offsetHeight;
        overlay.style.opacity = '1';
        setTimeout(() => {
            _doLoad();
            // Hold on the flash a moment after the load so the destination
            // has a beat to render before fading back in.
            setTimeout(() => {
                overlay.style.opacity = '0';
                setTimeout(() => setPlayerFrozen(false), 500);
            }, 300);
        }, 600);
        return;
    }

    if (window.currentLevel === 0 && targetLevel > 0) {
        if (window.playPortalVideo) {
            window.playPortalVideo(() => _doLoad());
        } else {
            _doLoad();
        }
    } else {
        _doLoad();
    }
}

// Called from main.js's moved() callback after every step. If the party
// has walked onto a floor portal (and it isn't the one they just arrived
// on), trigger the teleport.
export function checkFloorPortalStep() {
    const curKey = `${window.currentLevel},${player.gridCol},${player.gridRow}`;
    if (_arrivedPortalKey && _arrivedPortalKey !== curKey) {
        _arrivedPortalKey = null;
    }
    // If a pending teleport was scheduled and the party has walked off that
    // cell (or onto a different one), cancel it.
    if (_pendingPortalTimer && _pendingPortalKey !== curKey) {
        clearTimeout(_pendingPortalTimer);
        _pendingPortalTimer = null;
        _pendingPortalKey = null;
    }
    const onCooldown = Date.now() < _portalCooldownUntil;
    const immune = _arrivedPortalKey === curKey || onCooldown;
    let nearPortal = false;
    for (const obj of interactables) {
        const ud = obj.userData;
        if (!ud || !ud.isPortal || !ud.isFloorPortal) continue;
        const dr = Math.abs(ud.gridRow - player.gridRow);
        const dc = Math.abs(ud.gridCol - player.gridCol);
        if (dr <= 1 && dc <= 1) nearPortal = true;
        if (dr === 0 && dc === 0 && !immune && !_pendingPortalTimer) {
            _pendingPortalKey = curKey;
            _pendingPortalTimer = setTimeout(() => {
                _pendingPortalTimer = null;
                _pendingPortalKey = null;
                // Only fire if the party is still on this cell.
                const stillHere = `${window.currentLevel},${player.gridCol},${player.gridRow}` === curKey;
                if (stillHere) {
                    setPortalIdleLoop(false);
                    triggerPortal(obj);
                }
            }, 2000);
        }
    }
    setPortalIdleLoop(nearPortal);
}

// ─────────────────────────────────────────────────────────────────────────────
//  MIST PORTAL  — a confirm-gated, in-level threshold (see mist-portal.js).
//  Walking into the curtain (from the near side) or clicking it pops a
//  "proceed into the mist?" modal; on confirm the party warps across.
// ─────────────────────────────────────────────────────────────────────────────

// The cell the party is bounced back to if they decline (the cell "behind" the
// curtain relative to the entering direction).
function _mistBackCell(ud) {
    const s = Math.sign(ud.enterDir) || 1;
    return ud.axis === 'ew'
        ? { row: ud.gridRow, col: ud.gridCol - s }
        : { row: ud.gridRow - s, col: ud.gridCol };
}

// True when the party currently sits on the "dungeon" (pre-mist) side of the
// curtain — used so a click only offers entry from the correct side.
function _onMistNearSide(ud) {
    const s = Math.sign(ud.enterDir) || 1;
    return ud.axis === 'ew'
        ? (s > 0 ? player.gridCol <= ud.gridCol : player.gridCol >= ud.gridCol)
        : (s > 0 ? player.gridRow <= ud.gridRow : player.gridRow >= ud.gridRow);
}

// Called from main.js's moved() after every step. Prompts only when the party
// steps onto the curtain cell while moving in the entering direction (so they
// can walk back out freely without being re-prompted).
export function checkMistPortalStep() {
    const curRow = player.gridRow;
    const curCol = player.gridCol;
    const prevRow = _mistPrevRow;
    const prevCol = _mistPrevCol;
    _mistPrevRow = curRow;
    _mistPrevCol = curCol;

    if (_mistConfirmOpen || Date.now() < _mistCooldownUntil) return;

    for (const obj of interactables) {
        const ud = obj.userData;
        if (!ud || !ud.isMistPortal) continue;
        if (curRow !== ud.gridRow || curCol !== ud.gridCol) continue;

        const s = Math.sign(ud.enterDir) || 1;
        let entering;
        if (ud.axis === 'ew') {
            entering = prevCol != null && Math.sign(curCol - prevCol) === s;
        } else {
            entering = prevRow != null && Math.sign(curRow - prevRow) === s;
        }
        if (entering) showMistConfirm(obj);
        return;
    }
}

// Builds (once) and shows the misty confirm modal.
function showMistConfirm(obj) {
    if (_mistConfirmOpen) return;
    _mistConfirmOpen = true;
    setPlayerFrozen(true);
    playPortalSound();

    let overlay = document.getElementById('mist-confirm-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'mist-confirm-overlay';
        Object.assign(overlay.style, {
            position: 'fixed', inset: '0', zIndex: '10005',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(20,16,34,0.55)', backdropFilter: 'blur(2px)',
        });
        overlay.innerHTML = `
            <style>
                #mist-confirm-yes:hover {
                    background: linear-gradient(180deg, #800000, #400000) !important;
                    box-shadow: 0 0 15px rgba(200,0,0,0.6), inset 0 1px 0 rgba(255,150,150,0.4) !important;
                    border-color: #7a0000 !important;
                    color: #fff !important;
                }
                #mist-confirm-no:hover {
                    background: #5a4628 !important;
                    border-color: #e8c87a !important;
                    box-shadow: 0 0 15px rgba(232, 200, 122, 0.4) !important;
                    color: #fff !important;
                }
                .mist-modal-container {
                    animation: mistPulse 4s infinite alternate;
                }
                @keyframes mistPulse {
                    0% { box-shadow: 0 0 40px rgba(0,0,0,0.95); }
                    100% { box-shadow: 0 0 60px rgba(40,10,10,0.8); }
                }
            </style>
            <div class="mist-modal-container" style="
                width: 650px;
                display: flex; flex-direction: column;
                border: 3px solid #5a4a3a; border-radius: 8px; text-align: center;
                background: #181410;
                color: #e0d0b0;
                font-family: 'Georgia', serif;
                position: relative; overflow: hidden;
                box-shadow: 0 0 40px rgba(0,0,0,0.95);">
                
                <div style="
                    background: rgba(0, 0, 0, 0.4);
                    padding: 15px;
                    border-bottom: 2px solid #3a2e18;
                    color: #f0d8a0;
                    text-transform: uppercase;
                    letter-spacing: 2px;
                    font-size: 20px;
                    font-weight: bold;
                    text-shadow: 2px 2px 4px rgba(0,0,0,0.8);">
                    The Crow Domain
                </div>

                <div style="
                    width: 100%;
                    height: 280px;
                    background: url('${asset('/images/crow_mist_bg.webp')}') no-repeat center center;
                    background-size: cover;
                    border-bottom: 2px solid #3a2e18;
                    box-shadow: inset 0 0 50px rgba(0, 0, 0, 0.8);">
                </div>

                <div style="padding: 30px 40px; background: transparent;">
                    <p style="
                        font-size: 16px; line-height: 1.6; margin: 0 0 25px 0;
                        color: #e0d0b0; text-shadow: 1px 1px 2px rgba(0,0,0,0.8);">
                        A wall of thick, black mist pulsates with an unnatural chill. From within the suffocating darkness, the maddening caw of crows echoes. Dare you proceed?
                    </p>
                    <div style="display: flex; gap: 20px; justify-content: center; margin-top: 20px;">
                        <button id="mist-confirm-yes" style="
                            padding: 12px 30px; font-size: 16px; cursor: pointer;
                            border: 1px solid #7a0000; border-radius: 4px; color: #e8c87a; font-family: 'Georgia', serif; text-transform: uppercase; letter-spacing: 1px;
                            background: linear-gradient(180deg, #500000, #200000);
                            box-shadow: 0 4px 10px rgba(0,0,0,0.8);
                            transition: all 0.2s;">
                            Embrace the Dark
                        </button>
                        <button id="mist-confirm-no" style="
                            padding: 12px 30px; font-size: 16px; cursor: pointer;
                            border: 1px solid #7a6030; border-radius: 4px; color: #e8c87a; font-family: 'Georgia', serif; text-transform: uppercase; letter-spacing: 1px;
                            background: #3a2e18;
                            box-shadow: 0 4px 10px rgba(0,0,0,0.8);
                            transition: all 0.2s;">
                            Turn Back
                        </button>
                    </div>
                </div>
            </div>`;
        // Swallow background clicks so they don't fall through to the 3D
        // raycast click handler on window.
        overlay.addEventListener('click', (e) => e.stopPropagation());
        document.body.appendChild(overlay);
    }
    overlay.style.display = 'flex';

    const closeOverlay = () => { overlay.style.display = 'none'; };

    const yesBtn = overlay.querySelector('#mist-confirm-yes');
    const noBtn = overlay.querySelector('#mist-confirm-no');
    // Replace handlers each open so they bind to the current obj.
    yesBtn.onclick = (e) => {
        e.stopPropagation();
        closeOverlay();
        _mistConfirmOpen = false;
        _warpThroughMist(obj);
    };
    noBtn.onclick = (e) => {
        e.stopPropagation();
        closeOverlay();
        _mistConfirmOpen = false;
        // Step the party back off the curtain cell so they aren't re-prompted.
        const back = _mistBackCell(obj.userData);
        if (isPassable(back.row, back.col)) {
            player.gridRow = back.row;
            player.gridCol = back.col;
            const w = cellToWorld(back.row, back.col);
            if (_camera) _camera.position.set(w.x, w.y, w.z);
            _mistPrevRow = back.row;
            _mistPrevCol = back.col;
        }
        _mistCooldownUntil = Date.now() + 600;
        setPlayerFrozen(false);
        drawMinimap();
        updateStatus();
    };
}

// Fade-flash warp across the curtain. If the mist carries a `targetLevel`
// different from the current one it loads that level on demand (which tears the
// old one down); otherwise it's a same-level reposition.
function _warpThroughMist(obj) {
    const ud = obj.userData;
    const tr = ud.enterRow;
    const tc = ud.enterCol;
    const tf = ud.enterFacing;
    const targetLevel = ud.targetLevel;
    const crossLevel = targetLevel != null && targetLevel !== window.currentLevel;

    setPlayerFrozen(true);
    _mistCooldownUntil = Date.now() + 2500;
    tweenGroup.removeAll();
    player.moving = false;
    playFloorPortalSound();

    const overlay = _getPortalFlashOverlay('mist');
    overlay.offsetHeight; // force reflow so the opacity transition fires
    overlay.style.opacity = '1';
    setTimeout(() => {
        // Load (and build) the destination level while the screen is covered.
        // This is also what unloads the level we're leaving.
        if (crossLevel && window.loadLevel) window.loadLevel(targetLevel);

        player.gridRow = tr;
        player.gridCol = tc;
        const w = cellToWorld(tr, tc);
        if (_camera) {
            _camera.position.set(w.x, w.y, w.z);
            if (tf != null) {
                player.facing = tf;
                _camera.rotation.order = 'YXZ';
                _camera.rotation.y = FACING_ANGLES[tf];
            }
        }
        _mistPrevRow = tr;
        _mistPrevCol = tc;
        drawMinimap();
        updateStatus();
        // First arrival into the crow realm — roll the cinematic after a short
        // beat so the party glimpses the realm before the video takes over.
        if (targetLevel === CROW_REALM_LEVEL && window.playCrowRealmVideo) {
            setTimeout(() => window.playCrowRealmVideo(), 1500);
        }
        setTimeout(() => {
            overlay.style.opacity = '0';
            setTimeout(() => setPlayerFrozen(false), 500);
        }, 300);
    }, 600);
}

// ─────────────────────────────────────────────────────────────────────────────
//  TELEPORT MENU  — shown when the warp button in the starter room is pressed.
// ─────────────────────────────────────────────────────────────────────────────
const _TELEPORT_DESTINATIONS = [
    { label: 'Level 1 — The Dungeon',         level: 1                 },
    { label: 'L1 — Goblin Hideout #1 (Den)',   level: 1, row: 36, col: 16, facing: 1 },
    { label: 'L1 — Goblin Hideout #2 (War-Camp)', level: 1, row: 29, col: 6,  facing: 1 },
    { label: 'Level 2 — The Tomb',            level: 2                 },
    { label: 'Level 3 — The Abyssal Crypts',  level: 3                 },
    { label: 'Level 4 — The Egg Chamber',     level: 4                 },
    { label: 'Level 5 — Hall of Heroes',      level: 5                 },
    { label: 'Level 50 — Schematic Trials',   level: 50                },
    { label: 'Crow Realm',                    level: CROW_REALM_LEVEL  },
    { label: 'Flame Zone',                    level: FLAME_ZONE_LEVEL  },
    { label: 'Ice Zone',                      level: ICE_ZONE_LEVEL    },
];

let _godStatsEnabled = false;

function _applyGodStats(enabled) {
    _godStatsEnabled = enabled;
    for (const m of party) {
        if (!m || m.isEmpty) continue;
        if (enabled) {
            if (!m._preGodStatBonuses) {
                m._preGodStatBonuses = { ...(m.statBonuses ?? {}) };
            }
            m.statBonuses = {
                strength: 9999,
                dexterity: 9999,
                vitality: 9999,
                intelligence: 9999,
                resilience: 9999,
            };
            m.isDead = false;
            equip.updateEffectiveStats(m);
            m.hp = m.hpMax;
            m.mp = m.mpMax;
            m.sp = m.spMax ?? 100;
        } else if (m._preGodStatBonuses) {
            m.statBonuses = { ...m._preGodStatBonuses };
            delete m._preGodStatBonuses;
            equip.updateEffectiveStats(m);
            m.hp = Math.min(m.hp, m.hpMax);
            m.mp = Math.min(m.mp, m.mpMax);
        }
    }
    refreshPartyCards();
}

function _showTeleportMenu() {
    let menu = document.getElementById('teleport-menu');
    if (!menu) {
        menu = document.createElement('div');
        menu.id = 'teleport-menu';
        menu.className = 'hidden';
        menu.innerHTML =
            `<div class="tm-title">⟡ Test Warp</div>` +
            `<label style="display:flex;align-items:center;gap:8px;padding:6px 10px 10px;cursor:pointer;font-size:13px;color:#ffd27d;border-bottom:1px solid rgba(255,255,255,0.12);margin-bottom:6px;">` +
            `  <input id="tm-god-stats" type="checkbox" style="width:15px;height:15px;cursor:pointer;">` +
            `  <span>God-Level Stats (1-shot mobs)</span>` +
            `</label>` +
            `<div id="tm-options"></div>` +
            `<div class="tm-cancel">✕  Cancel  (Esc)</div>`;
        document.body.appendChild(menu);
        menu.querySelector('.tm-cancel').addEventListener('click', _hideTeleportMenu);
        menu.querySelector('#tm-god-stats').addEventListener('change', (e) => {
            _applyGodStats(e.target.checked);
        });
    }

    const godCb = menu.querySelector('#tm-god-stats');
    if (godCb) godCb.checked = _godStatsEnabled;

    const optionsEl = menu.querySelector('#tm-options');
    optionsEl.innerHTML = '';
    for (const dest of _TELEPORT_DESTINATIONS) {
        const btn = document.createElement('div');
        btn.className = 'tm-option';
        btn.textContent = dest.label;
        btn.addEventListener('click', () => {
            _hideTeleportMenu();
            if (window.loadLevel) window.loadLevel(dest.level);
            if (dest.row != null) {
                // Delay position overwrite until after loadLevel resets the player.
                setTimeout(() => {
                    player.gridRow = dest.row;
                    player.gridCol = dest.col;
                    player.facing = dest.facing ?? 0;
                    const w = cellToWorld(dest.row, dest.col);
                    camera.position.set(w.x, w.y, w.z);
                    camera.rotation.order = 'YXZ';
                    camera.rotation.y = FACING_ANGLES[player.facing];
                }, 50);
            }
        });
        optionsEl.appendChild(btn);
    }

    menu.classList.remove('hidden');
    setPlayerFrozen(true);

    const onKey = (e) => {
        if (e.key === 'Escape') { _hideTeleportMenu(); document.removeEventListener('keydown', onKey); }
    };
    document.addEventListener('keydown', onKey);
    menu._onKey = onKey;
}

function _hideTeleportMenu() {
    const menu = document.getElementById('teleport-menu');
    if (!menu) return;
    menu.classList.add('hidden');
    if (menu._onKey) { document.removeEventListener('keydown', menu._onKey); menu._onKey = null; }
    setPlayerFrozen(false);
}

export function initObjects(scene, camera) {
    _camera = camera;
    scene.add(objectsGroup);
    setQuestStageHooks({
        setPlayerFrozen,
        triggerNpcGesture,
        isMonsterSlain,
        onStationUnlocked: onQuestStationUnlocked,
    });

    spawnObjectsForLevel();

    window.addEventListener('click', (e) => {
        if (isBossGateRevealActive()) return;
        // If any modal overlay is currently visible, let the DOM handle it — don't raycast.
        const weaponRackOverlay = document.getElementById('weapon-rack-overlay');
        const cabinetOverlay = document.getElementById('cabinet-overlay');
        const chestOverlay = document.getElementById('chest-overlay');
        const corpseOverlay = document.getElementById('corpse-overlay');
        const equipOverlay = document.getElementById('equip-overlay');
        const merchantOverlay = document.getElementById('merchant-overlay');
        const alchemyOverlay = document.getElementById('alchemy-overlay');
        const charDevOverlay = document.getElementById('char-dev-overlay');
        const partyConfirmOverlay = document.getElementById('party-confirm-overlay');
        const trapDisarmOverlay = document.getElementById('trap-disarm-overlay');
        const shrineLootOverlay = document.getElementById('shrine-loot-overlay');
        const tcOverlay = document.getElementById('training-console-overlay');
        const dungeonEntryOverlay = document.getElementById('dungeon-entry-overlay');
        if (
            window._cutscenePlaying ||
            (dungeonEntryOverlay && !dungeonEntryOverlay.classList.contains('hidden')) ||
            (weaponRackOverlay && !weaponRackOverlay.classList.contains('chest-hidden')) ||
            (cabinetOverlay && !cabinetOverlay.classList.contains('chest-hidden')) ||
            (chestOverlay && !chestOverlay.classList.contains('chest-hidden')) ||
            (corpseOverlay && !corpseOverlay.classList.contains('chest-hidden')) ||
            (equipOverlay && !equipOverlay.classList.contains('equip-hidden')) ||
            (merchantOverlay && !merchantOverlay.classList.contains('merchant-hidden')) ||
            (trapDisarmOverlay && !trapDisarmOverlay.classList.contains('chest-hidden')) ||
            (alchemyOverlay && !alchemyOverlay.classList.contains('chest-hidden')) ||
            (charDevOverlay && !charDevOverlay.classList.contains('char-dev-hidden')) ||
            (partyConfirmOverlay && !partyConfirmOverlay.classList.contains('chest-hidden')) ||
            (shrineLootOverlay && !shrineLootOverlay.classList.contains('chest-hidden')) ||
            (tcOverlay && !tcOverlay.classList.contains('tc-hidden')) ||
            isQuestModalOpen() ||
            e.target.closest('button[id^="skip-"]') ||
            e.target.closest('[id$="-video-overlay"]')
        ) return;

        // Raycast
        _clickMouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        _clickMouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        _clickRaycaster.setFromCamera(_clickMouse, camera);
        const intersects = _clickRaycaster.intersectObjects(interactables, false);

        // Closed door / gate: if it is the nearest thing under the cursor, tell the player it won't budge.
        {
            const prevFar = _clickRaycaster.far;
            _clickRaycaster.far = 6;
            let gateDist = Infinity, gate = null;
            for (const p of objects) {
                if (p.name !== 'Portcullis' || p.isOpen || !p.mesh || p.noLockedFeedback) continue;
                const h = _clickRaycaster.intersectObject(p.mesh, true)[0];
                if (h && h.distance < gateDist) { gateDist = h.distance; gate = p; }
            }
            _clickRaycaster.far = prevFar;
            if (gate && gateDist < (intersects[0]?.distance ?? Infinity)) {
                playSoundByUrl(asset('/sounds/actions/key-lock.mp3'), 0.6);
                const noun = gate.isBossGate ? 'gate' : (gate.isDoor ? 'door' : 'gate');
                showMessage(gate.isBossGate
                    ? 'The massive gate is sealed shut. Something must open it from elsewhere.'
                    : `The ${noun} is locked. There must be another way to open it.`);
                return;
            }
        }

        for (let hit of intersects) {
            let obj = hit.object;
            if (obj.userData.isButton) {
                if (obj.userData.target === 'escape_mummy_room') {
                    // Check if player is facing the wall at (5, 45) from (5, 44)
                    if (isInFrontOfPlayer(5, 45, 1)) {
                        playButtonClickSound();
                        _animateButtonPress(obj);
                        _state.mummyEscapeGateOpened = true;
                        const trapDoor = objects.find(o => o.name === 'Portcullis' && o.gridRow === 3 && o.gridCol === 34);
                        if (trapDoor) openPortcullis(trapDoor);
                    } else {
                        showMessage("You can't reach that from here.");
                    }
                } else if (obj.userData.target === 'demon_room') {
                    // Player at (33, 13) facing west presses button on east face of col-12 wall (shifted +10 from col 2)
                    if (isInFrontOfPlayer(33, 12, 1)) {
                        playButtonClickSound();
                        _animateButtonPress(obj);
                        const vaultDoor = objects.find(o => o.name === 'Portcullis' && o.gridRow === 32 && o.gridCol === 12);
                        if (vaultDoor) openPortcullis(vaultDoor);
                    } else {
                        showMessage("You can't reach that from here.");
                    }
                } else if (obj.userData.target === 'close_hole') {
                    if (isInFrontOfPlayer(31, 35, 1)) {
                        playButtonClickSound();
                        if (!_state.level2HoleClosed) {
                            _animateButtonPress(obj);
                            _state.level2HoleClosed = true;
                            dungeonMap[32][33] = CELL_FLOOR;
                            level2Map[32][33] = CELL_FLOOR;
                            if (window.rebuildLevel2Geometry) window.rebuildLevel2Geometry();
                            else buildLevel(objectsGroup.parent);
                            showMessage("You hear mechanisms grinding. The pit is closed.");
                        }
                    } else {
                        showMessage("You can't reach that from here.");
                    }
                } else if (obj.userData.target === 'teleport_level3') {
                    if (isInFrontOfPlayer(11, 8, 1)) {
                        playButtonClickSound();
                        _animateButtonPress(obj);

                        if (window.loadLevel) {
                            window.loadLevel(3);
                            setTimeout(() => {
                                player.gridRow = 21;
                                player.gridCol = 11;
                                player.facing = 0; // North
                                const w = cellToWorld(21, 11);
                                camera.position.set(w.x, w.y, w.z);
                                camera.rotation.order = 'YXZ';
                                camera.rotation.y = FACING_ANGLES[player.facing];
                                showMessage("You are transported to the Abyssal Crypts.");
                            }, 50);
                        }
                    } else {
                        showMessage("You can't reach that from here.");
                    }
                } else if (obj.userData.target === 'teleport_giant') {
                    if (isInFrontOfPlayer(11, 11, 1)) {
                        playButtonClickSound();
                        _animateButtonPress(obj);

                        if (window.loadLevel) {
                            window.loadLevel(2);
                            // Delay position overwrite to happen after loadLevel resets the player.
                            setTimeout(() => {
                                player.gridRow = 19;
                                player.gridCol = 16;
                                player.facing = 2; // South
                                const w = cellToWorld(19, 16);
                                camera.position.set(w.x, w.y, w.z);
                                camera.rotation.order = 'YXZ';
                                camera.rotation.y = FACING_ANGLES[player.facing];
                                showMessage("Teleported to the Giant's Room!");
                            }, 50);
                        }
                    } else {
                        showMessage("You can't reach that from here.");
                    }
                } else if (obj.userData.target === 'teleport_level4_test') {
                    // TEMPORARY TEST WARP BUTTON — east wall beside Starter Stash at (row 9, col 14)
                    const nearStashBtn = Math.abs(player.gridRow - 9) <= 2 && Math.abs(player.gridCol - 14) <= 2;
                    if (nearStashBtn) {
                        playButtonClickSound();
                        _animateButtonPress(obj);
                        _showTeleportMenu();
                    } else {
                        showMessage("You can't reach that from here.");
                    }
                } else if (obj.userData.portcullisRow !== undefined) {
                    // Generic portcullis button — used by Hall of Heroes and any future levels.
                    // wallRow/wallCol: the wall cell the player must face (1 step away).
                    // portcullisRow/Col: the portcullis object to open.
                    // animAxis ('x'|'z') and animDir (+1|-1) control the press animation.
                    if (isInFrontOfPlayer(obj.userData.wallRow, obj.userData.wallCol, 1)) {
                        playButtonClickSound();
                        _animateButtonPress(obj);
                        const p = objects.find(o =>
                            o.name === 'Portcullis' &&
                            o.gridRow === obj.userData.portcullisRow &&
                            o.gridCol === obj.userData.portcullisCol);
                        if (p) {
                            if (window.currentLevel === 2 && p.gridRow === 4 && p.gridCol === 6) {
                                // Play the statue knights video; open the gate and unfreeze the
                                // wardens only after the video finishes (or is skipped).
                                const activate = () => {
                                    openPortcullis(p);
                                    _state.level2WardenGateOpened = true;
                                    monsters.filter(m => m.id === 900 || m.id === 901).forEach(m => {
                                        m._frozen = false;
                                        if (m.mixer) m.mixer.timeScale = 1;
                                    });
                                    // Spawn permanent lightning floor under each Iron Warden
                                    // (row 3 col 7 and row 5 col 7, level 2).
                                    const lightningCell = elementFloorCellId('lightning');
                                    if (lightningCell != null) {
                                        [[3, 7], [5, 7]].forEach(([r, c]) => {
                                            if (spawnElementFloorAt(scene, r, c, lightningCell)) {
                                                recordLightningFloorSpawn(2, r, c);
                                            }
                                        });
                                    }
                                };
                                if (window.playStatueKnightsVideo) {
                                    window.playStatueKnightsVideo(activate);
                                } else {
                                    activate();
                                }
                            } else {
                                openPortcullis(p);
                            }
                        }
                    } else {
                        showMessage("You can't reach that from here.");
                    }
                } else if (obj.userData.target === 'portcullis_ogre_room') {
                    // Button on east face of col-4 wall at row 9 — player at (9,3) facing east
                    if (isInFrontOfPlayer(9, 4, 1)) {
                        const p = objects.find(o => o.name === 'Portcullis' && o.gridRow === 8 && o.gridCol === 3);
                        if (p && !_state.level1OgrePortcullisOpened) {
                            const ogre = monsters.find(m => m.id === 21 && (m.level ?? 1) === 1 && m.alive);
                            if (ogre) {
                                showBossGateConfirmModal({
                                    eyebrow: 'LEVEL I BOSS LAIR',
                                    title: "The Ogre's Chamber",
                                    body: 'Heavy, ragged breathing echoes from beyond the blood-rusted iron bars. A hulking presence prowls the darkness within.',
                                    hint: 'Ensure your party is healed and prepared before raising the gate.',
                                    confirmLabel: 'Raise the Gate',
                                    cancelLabel: 'Step Back',
                                    onConfirm: () => {
                                        playButtonClickSound();
                                        _animateButtonPress(obj);
                                        _state.level1OgrePortcullisOpened = true;
                                        _state.level1OgreGateLocked = false;
                                        if (window.videoFlags) window.videoFlags.hasSeenOgreVideo = true;
                                        playBossGateReveal({
                                            camera: _camera,
                                            tweenGroup,
                                            portcullis: p,
                                            bossMonster: ogre,
                                            targetFacing: 0,
                                            eyebrow: 'LEVEL I GUARDIAN',
                                            title: 'TWO-HEADED OGRE',
                                            subtitle: 'Twin-Mawed Tyrant of the Western Dungeon',
                                            zoneMusicUrl: '/sounds/backing/ogre-room.mp3',
                                            onComplete: () => { drawMinimap(); },
                                        });
                                    },
                                });
                            } else {
                                playButtonClickSound();
                                _animateButtonPress(obj);
                                openPortcullis(p);
                                _state.level1OgrePortcullisOpened = true;
                                _state.level1OgreGateLocked = false;
                            }
                        } else {
                            playButtonClickSound();
                            _animateButtonPress(obj);
                        }
                    } else {
                        showMessage("You can't reach that from here.");
                    }
                } else if (
                    obj.userData.target === 'goblin_hideout_north_door' ||
                    obj.userData.target === 'goblin_hideout_south_door' ||
                    obj.userData.target === 'goblin_hideout2_west_door' ||
                    obj.userData.target === 'goblin_hideout2_east_door'
                ) {
                    const doorMap = {
                        goblin_hideout_north_door: { row: 33, col: 16, stateKey: 'level1GoblinNorthDoorOpened' },
                        goblin_hideout_south_door: { row: 38, col: 18, stateKey: 'level1GoblinSouthDoorOpened' },
                        goblin_hideout2_west_door: { row: 29, col: 4, stateKey: 'level1Goblin2WestDoorOpened' },
                        goblin_hideout2_east_door: { row: 30, col: 10, stateKey: 'level1Goblin2EastDoorOpened' },
                    };
                    const cfg = doorMap[obj.userData.target];
                    const atStandCell = obj.userData.standRow !== undefined &&
                        player.gridRow === obj.userData.standRow &&
                        player.gridCol === obj.userData.standCol;
                    if (isInFrontOfPlayer(obj.userData.wallRow, obj.userData.wallCol, 1) || atStandCell) {
                        playButtonClickSound();
                        _animateButtonPress(obj);
                        const p = objects.find(o => o.name === 'Portcullis' && o.gridRow === cfg.row && o.gridCol === cfg.col);
                        if (p && !_state[cfg.stateKey]) {
                            openPortcullis(p);
                            _state[cfg.stateKey] = true;
                            showMessage('The crude goblin barricade grinds upward with a rattle of scrap iron!');
                        }
                    } else {
                        showMessage("You can't reach that from here.");
                    }
                } else if (obj.userData.target === 'sarcophagus_room_gate') {
                    // Player at (7, 36) facing south presses button on north face of col-36 row-8 wall
                    if (isInFrontOfPlayer(8, 36, 1)) {
                        playButtonClickSound();
                        _animateButtonPress(obj);
                        const p = objects.find(o => o.name === 'Portcullis' && o.gridRow === 8 && o.gridCol === 37);
                        if (p && !_state.level1SarcophagusRoomGateOpened) {
                            openPortcullis(p);
                            _state.level1SarcophagusRoomGateOpened = true;
                        }
                    } else {
                        showMessage("You can't reach that from here.");
                    }
                } else {
                    // Check if player is facing the wall at (14, 22) from (14, 21)
                    if (isInFrontOfPlayer(14, 22, 1)) {
                        playButtonClickSound();
                        _animateButtonPress(obj);
                        // Hardcoded portcullis open
                        const p = objects.find(o => o.name === 'Portcullis' && o.gridRow === 13 && o.gridCol === 21);
                        if (p) {
                            openPortcullis(p);
                            _state.level1BtnPortcullisOpened = true;
                        }
                    } else {
                        showMessage("You can't reach that from here.");
                    }
                }
                break;
            } else if (obj.userData.isAlcoveItem) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 1 && distCol <= 1) {
                    const ud = obj.userData;
                    const entry = ud.contents?.[ud.slotIdx];
                    if (entry != null) {
                        const itemName = typeof entry === 'string' ? entry : entry.name;
                        const qty = (typeof entry === 'object' && entry.quantity) ? entry.quantity : 1;
                        const isHQ = typeof entry === 'object' && !!entry.hq;
                        if (itemName === 'Gold Coins') {
                            addGold(qty);
                            ud.contents[ud.slotIdx] = null;
                            if (ud.persistenceKey) _containerContentsPersistence[ud.persistenceKey] = ud.contents;
                            ud.syncVisuals?.();
                            showMessage(`Picked up ${qty} Gold Coins.`);
                            playItemSound('Gold Coins');
                        } else {
                            let added = false;
                            for (let i = 0; i < 4; i++) {
                                if (equip.addItemToInventory(i, itemName, qty, { hq: isHQ })) {
                                    added = true;
                                    addLogEntry({ type: 'item', subtype: 'loot', itemName, time: Date.now() });
                                    const pickedDef = getItemDef(itemName);
                                    const wsSuffix = pickedDef?.weaponSkill?.name ? ` — Skill: ${pickedDef.weaponSkill.name}` : '';
                                    const qtyPrefix = qty > 1 ? `${qty}× ` : '';
                                    showMessage(`Picked up ${qtyPrefix}${itemName}${wsSuffix}.`);
                                    playItemSound(itemName);
                                    ud.contents[ud.slotIdx] = null;
                                    if (ud.persistenceKey) _containerContentsPersistence[ud.persistenceKey] = ud.contents;
                                    ud.syncVisuals?.();
                                    break;
                                }
                            }
                            if (!added) {
                                showMessage("Inventory is full!");
                            }
                        }
                    }
                } else {
                    showMessage("Move closer to the alcove to reach that.");
                }
                break;
            } else if (obj.userData.isWallAlcove) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 1 && distCol <= 1) {
                    openChestModal(obj);
                } else {
                    showMessage("Move closer to the alcove to inspect it.");
                }
                break;
            } else if (obj.userData.isChest) {
                if (isWithinChestReach(player.gridRow, player.gridCol, obj.userData.gridRow, obj.userData.gridCol)) {
                    openChestModal(obj);
                } else {
                    showMessage("Move closer to the chest to open it.");
                }
                break;
            } else if (obj.userData.isArmorStand) {
                // Check if player is standing on the same square as the armor stand
                const isOnSameSquare = (player.gridRow === obj.userData.gridRow && player.gridCol === obj.userData.gridCol);

                if (isOnSameSquare) {
                    openArmorStandModal(obj);
                } else {
                    showMessage("Stand on the armor stand to use it.");
                }
                break;
            } else if (obj.userData.isCrystal) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 1 && distCol <= 1) {
                    resurrectAll(false); // keep battle stats / log panels open
                    playHealSound();
                    // Auto-save on contact with the blue crystal. saveToAutoSlot
                    // writes to a fixed slot keyed "dungeon-save-autosave", so
                    // repeated clicks overwrite the same entry — the auto-save
                    // never accumulates. whyCantSave() is honored internally,
                    // so the call is a no-op in the arena / schematic trials.
                    const autosaveKey = saveToAutoSlot();
                    const autosaveSuffix = autosaveKey
                        ? '<br><span style="font-size:0.85em;opacity:0.75;">(Crystal Shrine Auto Save)</span>'
                        : '';
                    showMessage("The glowing crystals pulse with life-giving energy!" + autosaveSuffix);

                    // Small flash of light animation
                    if (obj.userData.light) {
                        const originalIntensity = obj.userData.light.intensity;
                        new Tween({ i: originalIntensity })
                            .to({ i: originalIntensity * 4 }, 200)
                            .easing(Easing.Quadratic.Out)
                            .onUpdate((o) => { obj.userData.light.intensity = o.i; })
                            .chain(
                                new Tween({ i: originalIntensity * 4 })
                                    .to({ i: originalIntensity }, 800)
                                    .easing(Easing.Quadratic.In)
                                    .onUpdate((o) => { obj.userData.light.intensity = o.i; })
                            )
                            .start();
                    }
                } else {
                    showMessage("The crystals pulse with a faint glow.");
                }
                break;
            } else if (obj.userData.isDamageTrap) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 1 && distCol <= 1) {
                    openTrapDisarmModal(obj);
                } else {
                    showMessage("You spot what looks like a trap on the floor.");
                }
                break;
            } else if (obj.userData.isEgg) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 1 && distCol <= 1) {
                    if (obj.userData.decorative) {
                        showMessage("The egg pulses with an otherworldly energy, its purpose now fulfilled.");
                    } else if (obj.userData.isActive) {
                        // Always-active egg (e.g. the return egg on level 4) — no guardian check.
                        playPortalSound();
                        const tl = obj.userData.targetLevel ?? 4;
                        const tr = obj.userData.targetRow;
                        const tc = obj.userData.targetCol;
                        if (window.loadLevel) {
                            window.loadLevel(tl);
                            if (tr != null && tc != null) {
                                setTimeout(() => {
                                    player.gridRow = tr;
                                    player.gridCol = tc;
                                    player.facing = obj.userData.targetFacing ?? 2;
                                    const w = cellToWorld(tr, tc);
                                    camera.position.set(w.x, w.y, w.z);
                                    camera.rotation.order = 'YXZ';
                                    camera.rotation.y = FACING_ANGLES[player.facing];
                                }, 50);
                            }
                        }
                    } else {
                        // Standard level-3 egg: check live minotaur state — works whether it
                        // died this session or was already dead when the level loaded.
                        const minotaur = monsters.find(m => m.id === 300);
                        const minotaurDead = minotaur ? !minotaur.alive : true;
                        if (minotaurDead) {
                            playPortalSound();
                            if (window.playEggVideo) {
                                window.playEggVideo(() => { if (window.loadLevel) window.loadLevel(4); });
                            } else if (window.loadLevel) {
                                window.loadLevel(4);
                            }
                        } else {
                            showMessage("The egg pulses with a faint energy, but something holds it back...");
                        }
                    }
                } else {
                    showMessage("The egg radiates a strange golden light.");
                }
                break;

            } else if (obj.userData.isBonePile) {
                // Check if player is in front of the bone pile (within 1 square)
                if (isInFrontOfPlayer(obj.userData.gridRow, obj.userData.gridCol, 1)) {
                    playCorpseSound(obj.userData.corpseType || 'bone');
                    openCorpseModal(obj);
                } else {
                    showMessage("The corpse lies just out of reach.");
                }
                break;
            } else if (obj.userData.isCritterCorpse) {
                const critterName = obj.userData.critterName || 'Rat';
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 1 && distCol <= 1) {
                    let added = false;
                    for (let i = 0; i < 4; i++) {
                        if (equip.addItemToInventory(i, critterName)) {
                            added = true;
                            addLogEntry({ type: 'item', subtype: 'loot', itemName: critterName, time: Date.now() });
                            showMessage(`Picked up ${critterName}.`);
                            playItemSound(critterName);
                            const wrapper = obj.userData.corpseWrapper;
                            if (wrapper && wrapper.parent) wrapper.parent.remove(wrapper);
                            for (let k = interactables.length - 1; k >= 0; k--) {
                                if (interactables[k].userData?.corpseWrapper === wrapper) {
                                    interactables.splice(k, 1);
                                }
                            }
                            if (typeof obj.userData.onPickup === 'function') obj.userData.onPickup();
                            break;
                        }
                    }
                    if (!added) {
                        showMessage('Inventory is full!');
                    }
                } else {
                    showMessage(`Move closer to pick up the ${critterName}.`);
                }
            } else if (obj.userData.isDisabledPortal) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 1 && distCol <= 1) {
                    showMessage("Its some kind of portal but appears not to be working");
                } else {
                    showMessage("The dormant portal waits silently.");
                }
                break;
            } else if (obj.userData.isCollapsedEntrance) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 2 && distCol <= 2) {
                    playSoundByUrl(asset('/sounds/prop-hit-stone.mp3'), 0.45, 0.85);
                    showMessage(obj.userData.message || "The passage is blocked — there is no way back.");
                } else {
                    showMessage("A collapsed tunnel blocked by heavy rubble.");
                }
                break;
            } else if (obj.userData.isPortalActivatorStatue) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 2 && distCol <= 2) {
                    const contents = obj.userData.contents || [];
                    if (contents.filter(c => c !== null).length > 0) {
                        openShrineLootModal(obj);
                    } else {
                        showMessage("The ethereal egg is empty and dormant.");
                    }
                } else {
                    showMessage("The ancient statue watches you.");
                }
                break;
            } else if (obj.userData.isHeroDoor) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                const doorTarget = obj.userData.targetLevel ?? 5;
                const isSealed = doorTarget === 5 && !_state.heroDoorUnlocked;
                if (distRow <= 1 && distCol <= 1) {
                    if (isSealed) {
                        playSoundByUrl('/sounds/actions/hero-door-sealed.mp3', 0.8);
                        showMessage("A surge of arcane energy repels your hand — the door to the Hall of Heroes is magically sealed.");
                        break;
                    }
                    const doorMsg = doorTarget === 0
                        ? "You step back through the hero's door..."
                        : "You push open the great hero's door...";
                    showMessage(doorMsg);
                    playPortalSound();
                    if (doorTarget === 5 && window.playHeroDoorVideo) {
                        window.playHeroDoorVideo(() => { if (window.loadLevel) window.loadLevel(doorTarget); });
                    } else {
                        if (window.loadLevel) window.loadLevel(doorTarget);
                    }
                } else {
                    showMessage(isSealed
                        ? "An ornate door hums with a faint magical seal. Step closer to inspect it."
                        : "An ornate door stands before you. Approach to enter.");
                }
                break;
            } else if (obj.userData.isMistPortal) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 1 && distCol <= 1) {
                    if (_onMistNearSide(obj.userData)) {
                        showMistConfirm(obj);
                    } else {
                        showMessage("The mist swirls silently behind you.");
                    }
                } else {
                    showMessage("A wall of shifting mist blocks the passage ahead.");
                }
                break;
            } else if (obj.userData.isPortal) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 1 && distCol <= 1) {
                    triggerPortal(obj);
                } else {
                    showMessage("Step closer to the portal to enter.");
                }
                break;
            } else if (obj.userData.isShop) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 1 && distCol <= 1) {
                    const skipGreeting = window.currentLevel === 0 && _hasNewEssencesForNpc(obj.userData.questNpcId);
                    if (!skipGreeting) {
                        if (obj.userData.greetingCallback) {
                            obj.userData.greetingCallback();
                        } else {
                            playShopkeeperSound();
                        }
                    }
                    if (obj.userData.questNpcId !== 'monster-npc' || window.currentLevel === 0) {
                        openMerchantModal(obj.userData.shopType || 'weapons', obj.userData.questNpcId || null);
                    }

                    // Relocate quest: If this is the monster npc in the pit trap room (now an isShop entity)
                    if (window.currentLevel === 1 && (obj.userData.questNpcId === 'monster-npc' || (obj.userData.gridRow === 53 && obj.userData.gridCol === 4))) {
                        _state.monsterNpcSaved = true;
                        console.log("Antigravity: Monster NPC saved via shop interaction!");
                    }
                } else {
                    showMessage("The merchant watches you from behind the counter.");
                }
                break;
            } else if (obj.userData.isDialogueNPC) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 3 && distCol <= 3) {
                    if (obj.userData.dialogue) {
                        showNpcSubtitle(obj.userData.speaker || 'Traveller', obj.userData.dialogue);
                    }
                    
                    if (obj.userData.clickAudio) {
                        const npcRow = obj.userData.gridRow;
                        const npcCol = obj.userData.gridCol;
                        if (!isNpcDialoguePlaying(npcRow, npcCol)) {
                            const url = obj.userData.clickAudio;

                            if (obj.userData.fallbackClickAudio) {
                                obj.userData.clickAudio = obj.userData.fallbackClickAudio;
                            } else {
                                obj.userData.clickAudio = null;
                            }
                            // Record that this NPC's first-click line has played
                            // so a respawn (level revisit or save-load) doesn't
                            // replay it.
                            _collections.spokenToNpcs.add(`${window.currentLevel},${npcCol},${npcRow}`);

                            // Consume the one-shot onAudioEnd callback and clear it from all sibling meshes
                            const onAudioEnd = obj.userData.onAudioEnd ?? null;
                            if (onAudioEnd) {
                                let modelRoot = obj;
                                while (modelRoot.parent && modelRoot.parent !== objectsGroup) modelRoot = modelRoot.parent;
                                modelRoot.traverse(c => { if (c.userData) c.userData.onAudioEnd = null; });
                            }

                            playNpcDialogue(npcRow, npcCol, url, 0.8, onAudioEnd);

                            // Otter NPC level 4 first-click video sequence trigger
                            if (url.includes('post-minotaur.mp3') && window.playOtterVideoSequence) {
                                setTimeout(() => {
                                    window.playOtterVideoSequence();
                                }, 10000);
                            }
                        }
                    }
                    
                    // Turn to face the player
                    let root = obj;
                    while (root.parent && root.parent !== objectsGroup) root = root.parent;
                    
                    if (root) {
                        const px = player.gridCol * CELL;
                        const pz = player.gridRow * CELL;
                        const targetAngle = Math.atan2(px - root.position.x, pz - root.position.z);
                        let diff = targetAngle - root.rotation.y;
                        while (diff > Math.PI) diff -= 2 * Math.PI;
                        while (diff < -Math.PI) diff += 2 * Math.PI;
                        new Tween(root.rotation, tweenGroup)
                            .to({ y: root.rotation.y + diff }, 600)
                            .easing(Easing.Quadratic.Out)
                            .start();

                        // Crossfade idle → talking
                        if (root.userData.idleAction && root.userData.talkAction) {
                            root.userData.idleAction.fadeOut(0.3);
                            root.userData.talkAction.reset().fadeIn(0.3).play();
                            
                            // Return to idle after a duration (~5s is a good default for dialogue audio)
                            setTimeout(() => {
                                if (root.userData.talkAction && root.userData.idleAction) {
                                    root.userData.talkAction.fadeOut(0.3);
                                    root.userData.idleAction.reset().fadeIn(0.3).play();
                                }
                            }, 5000);
                        }
                    }

                    // Relocate quest: If this is the monster npc in the pit trap room
                    if (window.currentLevel === 1 && (obj.userData.questNpcId === 'monster-npc' || (obj.userData.gridRow === 53 && obj.userData.gridCol === 4))) {
                        _state.monsterNpcSaved = true;
                        console.log("Antigravity: Monster NPC saved! _state.monsterNpcSaved is now true.");
                    }
                }
                break;
            } else if (obj.userData.isWeaponRack) {
                const isOnSameSquare = (player.gridRow === obj.userData.gridRow && player.gridCol === obj.userData.gridCol);
                if (isOnSameSquare) {
                    openWeaponRackModal(obj);
                } else {
                    showMessage("Stand by the weapon rack to inspect it.");
                }
                break;
            } else if (obj.userData.isSpellCabinet) {
                const isOnSameSquare = (player.gridRow === obj.userData.gridRow && player.gridCol === obj.userData.gridCol);
                if (isOnSameSquare) {
                    openSpellCabinetModal(obj);
                } else {
                    showMessage("Stand on the cabinet to open it.");
                }
                break;
            } else if (obj.userData.isAlchemyWorkshop) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 1 && distCol <= 1) {
                    if (!isQuestCompleted('alchemy-workshop-repair')) {
                        showMessage("The Alchemy Workshop is cracked and cold. Speak to The Apothecary about restoring it.");
                    } else {
                        openAlchemyModal();
                    }
                } else {
                    showMessage("Stand by the workshop to use it.");
                }
                break;
            } else if (obj.userData.isPitLadder) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 1 && distCol <= 1) {
                    // Teleport back up – near the hole (3, 39)
                    player.gridRow = 3;
                    player.gridCol = 38;
                    player.facing = 3; // West – facing away from the hole at (3, 39)
                    const w = cellToWorld(3, 38);
                    camera.position.set(w.x, w.y, w.z);
                    camera.rotation.order = 'YXZ';
                    camera.rotation.y = FACING_ANGLES[player.facing];
                    drawMinimap();
                    updateStatus();
                    fadeOutQuestAudio(0.5);
                } else {
                    showMessage("You are too far from the ladder.");
                }
                break;
            } else if (obj.userData.isInspectableDecoration) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 2 && distCol <= 2) {
                    showMessage(obj.userData.inspectText);
                } else {
                    showMessage("Move closer to inspect that.");
                }
                break;
            } else if (obj.userData.isBreakableProp) {
                const entry = obj.userData.breakableProp;
                if (entry) {
                    const distRow = Math.abs(player.gridRow - entry.row);
                    const distCol = Math.abs(player.gridCol - entry.col);
                    if (distRow <= 2 && distCol <= 2) {
                        showMessage(entry.smashed ? entry.smashedInspectText : entry.inspectText);
                        if (entry.inspectSound) {
                            playSoundByUrl(asset(entry.inspectSound), 0.75);
                        }
                    } else {
                        showMessage("You are too far away to inspect that.");
                    }
                }
                break;
            } else if (obj.userData.isTrainingConsole) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 2 && distCol <= 2) {
                    openTrainingConsole();
                } else {
                    showMessage("You need to get closer to the console.");
                }
                break;
            } else if (obj.userData.isDroppedItem) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 1 && distCol <= 1) {
                    if (obj.userData.itemName === 'Gold Coins') {
                        const amount = obj.userData.quantity || 1;
                        addGold(amount);
                        obj.parent.remove(obj);
                    } else {
                        {
                            let added = false;
                            for (let i = 0; i < 4; i++) {
                                if (equip.addItemToInventory(i, obj.userData.itemName)) {
                                    added = true;
                                    addLogEntry({ type: 'item', subtype: 'loot', itemName: obj.userData.itemName, time: Date.now() });
                                    const pickedDef = getItemDef(obj.userData.itemName);
                                    const wsSuffix = pickedDef?.weaponSkill?.name ? ` — Skill: ${pickedDef.weaponSkill.name}` : '';
                                    showMessage(`Picked up ${obj.userData.itemName}${wsSuffix}.`);
                                    playItemSound(obj.userData.itemName);
                                    if (obj.userData.modelContainer) {
                                        obj.userData.modelContainer.parent.remove(obj.userData.modelContainer);
                                    } else {
                                        obj.parent.remove(obj);
                                    }
                                    showInlineHelp('first-item-pickup', {
                                        text: 'Items are picked up by the first available party member. To move an item to another member, open the inventory (<strong>I</strong>), then <strong>right click</strong> the item and select the target party member.'
                                    });
                                    if (pickedDef?.type === 'spellbook') {
                                        showInlineHelp('first-scroll-pickup', {
                                            text: 'To learn a scroll, open the inventory (<strong>I</strong>), then <strong>right click</strong> the scroll and select <strong>Learn</strong>.'
                                        });
                                    }
                                    if (pickedDef?.weaponSkill) {
                                        showInlineHelp('first-wskill-pickup', {
                                            text: `<strong>${pickedDef.name}</strong> has a Weapon Skill (<strong>${pickedDef.weaponSkill.name}</strong>), marked by the glowing corner emblem on its icon. Equip it and <strong>right-click</strong> the hand slot in combat to unleash it!`
                                        });
                                    }
                                    break;
                                }
                            }
                            if (!added) {
                                showMessage("Inventory is full!");
                            }
                        }
                    }
                } else {
                    showMessage("Move closer to pick it up.");
                }
                break;
            } else if (obj.userData.isAnvil) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 1 && distCol <= 1) {
                    if (!isQuestCompleted('blacksmith-forge-repair')) {
                        showMessage("The Blacksmith's Forge is cold and lifeless. Speak to Barnaby about restoring it.");
                    } else {
                        openAnvilModal();
                    }
                } else {
                    showMessage("Stand by the forge to use it.");
                }
                break;
            } else if (obj.userData.isKeyhole) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 3 && distCol <= 3) {
                    const p = objects.find(o => o.name === 'Portcullis' && o.gridRow === obj.userData.targetRow && o.gridCol === obj.userData.targetCol);
                    if (p) {
                        if (!p.isOpen) {
                            if (p.gridRow === 30 && p.gridCol === 19) {
                                let keyFound = false;
                                for (let i = 0; i < party.length; i++) {
                                    if (party[i] && !party[i].isEmpty && party[i].inventory) {
                                        const invIndex = party[i].inventory.findIndex(item => item && item.name === 'Bone Key');
                                        if (invIndex !== -1) {
                                            keyFound = true;
                                            party[i].inventory[invIndex] = null; // Consume the key
                                            break;
                                        }
                                    }
                                }

                                if (keyFound) {
                                    showMessage("You insert the Bone Key into the strange keyhole. Internal mechanisms shift and the portcullis grinds open.");
                                    playKeyLockSound();
                                    setTimeout(() => {
                                        openPortcullis(p);
                                        _state.level2GiantPortcullisOpened = true;
                                        if (window.playGiantVideo) {
                                            window.playGiantVideo();
                                        }
                                    }, 400);
                                } else {
                                    showMessage("This gate requires a Bone Key to open!");
                                    playKeyLockSound(); // Play a clunk or locked sound, reusing keyLock sound is fine or skip it
                                }
                                break; // Skip the normal bronze key search
                            }

                            const keyName = obj.userData.requiredKey || 'Bronze Key';
                            let keyFound = false;
                            for (let i = 0; i < party.length; i++) {
                                if (party[i] && !party[i].isEmpty && party[i].inventory) {
                                    const invIndex = party[i].inventory.findIndex(item => item && item.name === keyName);
                                    if (invIndex !== -1) {
                                        keyFound = true;
                                        party[i].inventory[invIndex] = null;
                                        break;
                                    }
                                }
                            }

                            if (keyFound) {
                                showMessage(`You use the ${keyName}. The portcullis grinds open.`);
                                playKeyLockSound();
                                setTimeout(() => {
                                    openPortcullis(p);
                                    if (window.currentLevel === 2 && p.gridRow === 23 && p.gridCol === 17) {
                                        _state.level2PortcullisOpened = true;
                                    }
                                    if (window.currentLevel === 1 && p.gridRow === 23 && p.gridCol === 41) {
                                        _state.level1ShrineGateOpened = true;
                                    }
                                    if (window.currentLevel === CROW_REALM_LEVEL && p.gridRow === 4 && p.gridCol === 34) {
                                        _state.crowRealmPortcullisOpened = true;
                                    }
                                }, 400);
                                refreshPartyCards();
                            } else {
                                showMessage(`The portcullis is locked. It needs a ${keyName}.`);
                            }
                        }
                    }
                } else {
                    showMessage("You can't reach the keyhole from here.");
                }
                break;
            } else if (obj.userData.isStatue) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 2 && distCol <= 2) {
                    // Gate already open — nothing more to do
                    if (_state.mummyGateOpened) break;

                    // Check for Mummified Hand in party inventory
                    let hasHand = false;
                    for (let i = 0; i < party.length; i++) {
                        if (party[i] && !party[i].isEmpty && party[i].inventory) {
                            if (party[i].inventory.some(item => item && item.name === 'Mummified Hand')) {
                                hasHand = true;
                                break;
                            }
                        }
                    }
                    const textEl = document.getElementById('sarcophagus-text');
                    const yesBtn = document.getElementById('sarcophagus-yes');
                    if (textEl) {
                        const baseText = "The ancient stone pulses like a slow, dusty heart. Nestled deep within the carvings is a hollow, hand-shaped indentation that thrums with a cold energy as you approach.";
                        if (hasHand) {
                            textEl.innerHTML = baseText + "<br><br>Insert severed mummified hand?";
                        } else {
                            textEl.innerHTML = baseText;
                        }
                    }
                    if (yesBtn) {
                        yesBtn.style.display = hasHand ? 'inline-block' : 'none';
                    }

                    // Show the sarcophagus confirmation modal
                    const overlay = document.getElementById('sarcophagus-overlay');
                    if (overlay) overlay.classList.remove('chest-hidden');
                } else {
                    showMessage("The sarcophagus looms silently across the room.");
                }
                break;
            } else if (obj.userData.isCrystalShrine) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 2 && distCol <= 2) {
                    if (_state.crystalShrineState === 2) {
                        showMessage("The shrine radiates with brilliant red and blue energy.");
                    } else if (_state.crystalShrineState === 1) {
                        // Red placed — look for blue crystal
                        let blueIdx = -1, blueMember = null;
                        for (let i = 0; i < party.length; i++) {
                            if (party[i] && !party[i].isEmpty && party[i].inventory) {
                                const idx = party[i].inventory.findIndex(item => item && item.name === 'Blue Crystal');
                                if (idx !== -1) { blueIdx = idx; blueMember = party[i]; break; }
                            }
                        }
                        if (blueMember) {
                            blueMember.inventory[blueIdx] = null;
                            _state.crystalShrineState = 2;
                            _swapCrystalShrine();
                            playSoundByUrl(asset('/items/crystal-shrine/crystal-portal.mp3'), 0.9);
                            if (window.playCrystalShrineRedBlueVideo) {
                                window.playCrystalShrineRedBlueVideo(() => {
                                    if (_state.starterPortalEnabled && _state.level3PortalEnabled) {
                                        _activateLevel4Portal();
                                    } else if (_state.starterPortalEnabled) {
                                        _activateLevel3Portal();
                                    } else {
                                        _activateStarterPortal();
                                    }
                                });
                            } else {
                                if (_state.starterPortalEnabled && _state.level3PortalEnabled) {
                                    _activateLevel4Portal();
                                } else if (_state.starterPortalEnabled) {
                                    _activateLevel3Portal();
                                } else {
                                    _activateStarterPortal();
                                }
                            }
                        } else {
                            showMessage("The shrine pulses with red energy. It seems to need a Blue Crystal.");
                        }
                    } else {
                        // State 0 — look for red crystal
                        let redIdx = -1, redMember = null;
                        for (let i = 0; i < party.length; i++) {
                            if (party[i] && !party[i].isEmpty && party[i].inventory) {
                                const idx = party[i].inventory.findIndex(item => item && item.name === 'Red Crystal');
                                if (idx !== -1) { redIdx = idx; redMember = party[i]; break; }
                            }
                        }
                        if (redMember) {
                            redMember.inventory[redIdx] = null;
                            _state.crystalShrineState = 1;
                            _swapCrystalShrine();
                            playSoundByUrl(asset('/items/crystal-shrine/crystal-portal.mp3'), 0.9);
                            if (window.playCrystalShrineRedVideo) {
                                window.playCrystalShrineRedVideo(() => { });
                            }
                        } else {
                            showMessage("It looks like it needs some crystals to activate it.");
                        }
                    }
                } else {
                    showMessage("It looks like it needs some crystals to activate it.");
                }
                break;
            } else if (obj.userData.isCauldron) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow > 2 || distCol > 2) {
                    showMessage("An ancient cauldron rests in the alcove, just out of reach.");
                    break;
                }
                // Per-cauldron config: Levels 2/3/4 share the mechanic but differ in
                // item, state keys, the rear-wall grid that opens, and the
                // rebuild/animation textures. Keyed by obj.userData.cauldronLevel.
                const CAULDRON_CONFIGS = {
                    2: {
                        item: 'Ancient Tree Sap',
                        countKey: 'level2CauldronSapCount',
                        openedKey: 'level2CauldronWallOpened',
                        map: level2Map, openRow: 18, openCol: 3,
                        rebuild: 'rebuildLevel2Geometry',
                        wallTex: '/textures/wood-demon-wall.webp',
                        openedMsg: "The cauldron sits spent and quiet. A dark passage gapes open in the wall to the west.",
                        idleMsg: "An ancient cauldron etched with forest runes. The brew within hungers for something — an offering, perhaps.",
                        feedMsg: "The sap dissolves into the seething brew. It hungers for more...",
                        waitMsg: "The brew bubbles expectantly, awaiting more sap.",
                        openMsg: "The fourth offering melts into the brew. The cauldron seethes — and with a slow grinding roar the central wall grinds down into the floor, baring a hidden passage!",
                    },
                    3: {
                        item: 'Ancient Bog Core',
                        countKey: 'level3CauldronCoreCount',
                        openedKey: 'level3CauldronWallOpened',
                        map: level3Map, openRow: 3, openCol: 20,
                        rebuild: 'rebuildLevel3Geometry',
                        wallTex: '/textures/wet-wall.webp',
                        openedMsg: "The cauldron sits spent and quiet. A dark passage gapes open in the wall to the east.",
                        idleMsg: "An ancient cauldron caked in bog-slime and swamp runes. The brew within hungers for something — an offering, perhaps.",
                        feedMsg: "The core dissolves into the seething brew. It hungers for more...",
                        waitMsg: "The brew bubbles expectantly, awaiting more cores.",
                        openMsg: "The fourth offering melts into the brew. The cauldron seethes — and with a slow grinding roar the wall grinds down into the floor, baring a hidden passage!",
                    },
                    4: {
                        item: 'Ancient Demon Blood',
                        countKey: 'level4CauldronBloodCount',
                        openedKey: 'level4CauldronWallOpened',
                        map: level4Map, openRow: 11, openCol: 30,
                        rebuild: 'rebuildLevel4Geometry',
                        wallTex: '/textures/demon-wall-alcove.webp',
                        openedMsg: "The cauldron sits spent and quiet. A dark passage gapes open in the wall to the south.",
                        idleMsg: "An ancient cauldron slick with infernal runes. The brew within hungers for something — an offering, perhaps.",
                        feedMsg: "The blood hisses into the seething brew. It hungers for more...",
                        waitMsg: "The brew bubbles expectantly, awaiting more blood.",
                        openMsg: "The fourth offering boils into the brew. The cauldron seethes — and with a slow grinding roar the wall grinds down into the floor, baring a hidden passage!",
                    },
                };
                const cz = CAULDRON_CONFIGS[obj.userData.cauldronLevel] || CAULDRON_CONFIGS[2];
                if (_state[cz.openedKey]) {
                    showMessage(cz.openedMsg);
                    break;
                }
                // Look for a party member carrying the offering item.
                let sapIdx = -1, sapMember = null;
                for (let i = 0; i < party.length; i++) {
                    if (party[i] && !party[i].isEmpty && party[i].inventory) {
                        const idx = party[i].inventory.findIndex(item => item && item.name === cz.item);
                        if (idx !== -1) { sapIdx = idx; sapMember = party[i]; break; }
                    }
                }
                if (sapMember) {
                    sapMember.inventory[sapIdx] = null;
                    _state[cz.countKey]++;
                    _applyCauldronGlow(obj.userData.cauldronModel, _state[cz.countKey]);
                    playItemSound(cz.item);
                    if (_state[cz.countKey] >= 4) {
                        // Fourth offering — knock out the centre rear-wall grid and
                        // rebuild the level geometry in place so the passage opens.
                        _state[cz.openedKey] = true;
                        dungeonMap[cz.openRow][cz.openCol] = CELL_FLOOR;
                        cz.map[cz.openRow][cz.openCol] = CELL_FLOOR;
                        if (window[cz.rebuild]) window[cz.rebuild]();
                        playSoundByUrl(asset('/sounds/actions/tomb-door.mp3'), 0.9);
                        _animateCauldronWallOpen(objectsGroup.parent, cz.openCol, cz.openRow, cz.wallTex);
                        showMessage(cz.openMsg);
                    } else {
                        showMessage(`${cz.feedMsg} (${_state[cz.countKey]}/4)`);
                    }
                } else if (_state[cz.countKey] > 0) {
                    showMessage(`${cz.waitMsg} (${_state[cz.countKey]}/4)`);
                } else {
                    showMessage(cz.idleMsg);
                }
                break;
            } else if (obj.userData.isJester) {
                const distRow = Math.abs(player.gridRow - obj.userData.gridRow);
                const distCol = Math.abs(player.gridCol - obj.userData.gridCol);
                if (distRow <= 2 && distCol <= 2) {
                    if (!isNpcDialoguePlaying(obj.userData.gridRow, obj.userData.gridCol)) {
                        playNpcDialogue(obj.userData.gridRow, obj.userData.gridCol, '/sounds/npcs/welcome-adventure.mp3', 0.7);
                    }

                    // Walk up to the root model (which holds mixer / animations)
                    let root = obj;
                    while (root && !root.userData.mixer) root = root.parent;

                    // Turn to face the player
                    if (root) {
                        const px = player.gridCol * CELL;
                        const pz = player.gridRow * CELL;
                        const targetAngle = Math.atan2(px - root.position.x, pz - root.position.z);
                        let diff = targetAngle - root.rotation.y;
                        while (diff > Math.PI) diff -= 2 * Math.PI;
                        while (diff < -Math.PI) diff += 2 * Math.PI;
                        new Tween(root.rotation, tweenGroup)
                            .to({ y: root.rotation.y + diff }, 600)
                            .easing(Easing.Quadratic.Out)
                            .start();
                    }

                    // Crossfade idle → talking
                    if (root && root.userData.idleAction && root.userData.talkAction) {
                        root.userData.idleAction.fadeOut(0.3);
                        root.userData.talkAction.reset().fadeIn(0.3).play();
                    }
                } else {
                    showMessage("The Jester beckons you from afar.");
                }
                break;
            } else if (obj.userData.isPartyConfirmNPC || (obj.parent && obj.parent.userData && obj.parent.userData.isPartyConfirmNPC)) {
                // Determine which object holds the grid info (submesh or parent)
                const data = obj.userData.isPartyConfirmNPC ? obj.userData : obj.parent.userData;
                const distRow = Math.abs(player.gridRow - data.gridRow);
                const distCol = Math.abs(player.gridCol - data.gridCol);
                // Increased range to 3 for better accessibility
                if (distRow <= 3 && distCol <= 3) {
                    // Turn to face the player
                    if (_partyConfirmNPCModel) {
                        const npcPos = _partyConfirmNPCModel.position;
                        const px = player.gridCol * CELL;
                        const pz = player.gridRow * CELL;
                        const targetAngle = Math.atan2(px - npcPos.x, pz - npcPos.z);
                        // Normalise to shortest rotation arc from current angle
                        let diff = targetAngle - _partyConfirmNPCModel.rotation.y;
                        while (diff > Math.PI) diff -= 2 * Math.PI;
                        while (diff < -Math.PI) diff += 2 * Math.PI;
                        new Tween(_partyConfirmNPCModel.rotation, tweenGroup)
                            .to({ y: _partyConfirmNPCModel.rotation.y + diff }, 600)
                            .easing(Easing.Quadratic.Out)
                            .start();
                    }
                    // Switch to talking animation
                    if (_npcIdleAction && _npcTalkAction) {
                        _npcIdleAction.fadeOut(0.3);
                        _npcTalkAction.reset().fadeIn(0.3).play();
                    }
                    const partyFull = party.every(m => !m.isEmpty);
                    if (!isNpcDialoguePlaying(data.gridRow, data.gridCol)) {
                        if (partyFull) {
                            _cancelPartyConfirmPending();
                            _partyConfirmOrigin = { row: data.gridRow, col: data.gridCol };
                            playNpcDialogue(data.gridRow, data.gridCol, '/npcs/otter/intro.mp3').then(source => {
                                if (source?.buffer && _partyConfirmOrigin) {
                                    const delay = Math.max(0, (source.buffer.duration - 0.8) * 1000);
                                    _partyConfirmModalTimer = setTimeout(() => {
                                        _openPartyConfirmModal();
                                    }, delay);
                                }
                            });
                        } else {
                            playNpcDialogue(data.gridRow, data.gridCol, '/sounds/npcs/incomplete-party.mp3');
                        }
                    }
                } else {
                    showMessage("The mysterious figure beckons you from afar.");
                }
                break;
            }
        }
    });

    // Shrine loot modal close
    const shrineLootCloseBtn = document.getElementById('shrine-loot-close');
    if (shrineLootCloseBtn) {
        shrineLootCloseBtn.onclick = (e) => {
            e.stopPropagation();
            document.getElementById('shrine-loot-overlay').classList.add('chest-hidden');
            _activeShrineLootObj = null;
            equip.hideTooltip();
        };
    }

    // Modal Close Logic
    const closeBtn = document.getElementById('chest-close');
    if (closeBtn) {
        closeBtn.onclick = (e) => {
            e.stopPropagation();
            document.getElementById('chest-overlay').classList.add('chest-hidden');
            _activeChestContents = null;
            _activeChestSlots = null;
            _hideChestCtxMenu();
            equip.hideTooltip();
            drawMinimap();
        };
    }

    // Armor stand modal close
    const armorStandCloseBtn = document.getElementById('armor-stand-close');
    if (armorStandCloseBtn) {
        armorStandCloseBtn.onclick = (e) => {
            e.stopPropagation();
            document.getElementById('armor-stand-overlay').classList.add('chest-hidden');
            _activeArmorStandObj = null;
            equip.hideTooltip();
        };
    }

    // Merchant modal close
    const merchantCloseBtn = document.getElementById('merchant-close');
    if (merchantCloseBtn) {
        merchantCloseBtn.onclick = (e) => {
            e.stopPropagation();
            closeMerchantModal();
        };
    }

    // Sarcophagus modal
    const sarcophagusClose = document.getElementById('sarcophagus-close');
    if (sarcophagusClose) {
        sarcophagusClose.onclick = (e) => {
            e.stopPropagation();
            document.getElementById('sarcophagus-overlay').classList.add('chest-hidden');
        };
    }

    const sarcophagusNo = document.getElementById('sarcophagus-no');
    if (sarcophagusNo) {
        sarcophagusNo.onclick = (e) => {
            e.stopPropagation();
            document.getElementById('sarcophagus-overlay').classList.add('chest-hidden');
        };
    }

    const sarcophagusYes = document.getElementById('sarcophagus-yes');
    if (sarcophagusYes) {
        sarcophagusYes.onclick = (e) => {
            e.stopPropagation();
            _state.mummyGateOpened = true;

            // Find and consume the Mummified Hand
            let handIdx = -1, handMember = null;
            for (let i = 0; i < party.length; i++) {
                if (party[i] && !party[i].isEmpty && party[i].inventory) {
                    const idx = party[i].inventory.findIndex(item => item && item.name === 'Mummified Hand');
                    if (idx !== -1) {
                        handIdx = idx;
                        handMember = party[i];
                        break;
                    }
                }
            }
            if (handMember) {
                handMember.inventory[handIdx] = null;
                refreshPartyCards();
            }

            // Close the modal immediately
            const overlay = document.getElementById('sarcophagus-overlay');
            if (overlay) overlay.classList.add('chest-hidden');

            playItemSound('Mummified Hand');
            playGateOpeningSound();

            // Engage mummies 
            triggerMummyAmbush();

            // Open the three-wide portcullis 
            objects
                .filter(o => o.name === 'Portcullis' && o.gridCol === 40 && o.gridRow >= 4 && o.gridRow <= 6)
                .forEach(p => openPortcullis(p, true));

            // Close the entrance portcullis to trap the players
            const trapDoor = objects.find(o => o.name === 'Portcullis' && o.gridRow === 3 && o.gridCol === 34);
            if (trapDoor) closePortcullis(trapDoor);
        };
    }

    const partyConfirmNo = document.getElementById('party-confirm-no');
    if (partyConfirmNo) {
        partyConfirmNo.onclick = (e) => {
            e.stopPropagation();
            _cancelPartyConfirmPending();
            const overlay = document.getElementById('party-confirm-overlay');
            if (overlay) overlay.classList.add('chest-hidden');
            _returnOtterToIdle();
        };
    }

    const partyConfirmTactics = document.getElementById('party-confirm-tactics');
    if (partyConfirmTactics) {
        partyConfirmTactics.onclick = (e) => {
            e.stopPropagation();
            const modal = document.getElementById('party-confirm-modal');
            if (modal) modal.classList.add('pcf-plain-bg');
            openTacticsModal({
                centered: true,
                hint: 'Adjust your formation and monitor gold with Party Tactics (shortcut: P)',
                onClose: () => {
                    if (modal) modal.classList.remove('pcf-plain-bg');
                    _renderPartyConfirmFormation();
                },
            });
        };
    }

    const partyConfirmYes = document.getElementById('party-confirm-yes');
    if (partyConfirmYes) {
        partyConfirmYes.onclick = (e) => {
            e.stopPropagation();
            _cancelPartyConfirmPending();
            const overlay = document.getElementById('party-confirm-overlay');
            if (overlay) overlay.classList.add('chest-hidden');

            // Hide the NPC (and its dedicated blob shadow + warm light + blocked cell)
            if (_partyConfirmNPCModel) {
                if (_partyConfirmNPCModel.userData._blockedCellKey) {
                    _statueGridCells.delete(_partyConfirmNPCModel.userData._blockedCellKey);
                }
                if (_partyConfirmNPCModel.userData._pcBlob?.parent) {
                    _partyConfirmNPCModel.userData._pcBlob.parent.remove(_partyConfirmNPCModel.userData._pcBlob);
                }
                if (_partyConfirmNPCModel.userData._pcLight?.parent) {
                    _partyConfirmNPCModel.userData._pcLight.parent.remove(_partyConfirmNPCModel.userData._pcLight);
                }
                if (_partyConfirmNPCModel.parent) _partyConfirmNPCModel.parent.remove(_partyConfirmNPCModel);
                _partyConfirmNPCModel.traverse((child) => {
                    const idx = interactables.indexOf(child);
                    if (idx !== -1) interactables.splice(idx, 1);
                });
                _partyConfirmNPCModel = null;
            }

            _state.starterGateOpened = true;
            if (window.playDungeonEntrySequence) {
                window.playDungeonEntrySequence(_starterGate);
            } else if (window.loadLevel) {
                window.loadLevel(1);
            } else if (_starterGate) {
                openPortcullis(_starterGate);
            }
            
        };
    }

    // Anvil / Forge modal close
    const anvilCloseBtn = document.getElementById('anvil-close');
    if (anvilCloseBtn) {
        anvilCloseBtn.onclick = (e) => {
            e.stopPropagation();
            closeAnvilModal();
        };
    }

    // Forge button
    const anvilForgeBtn = document.getElementById('anvil-forge-btn');
    if (anvilForgeBtn) {
        anvilForgeBtn.onclick = () => _forge();
    }

    // Forge picker close
    const anvilPickerClose = document.getElementById('anvil-picker-close');
    if (anvilPickerClose) {
        anvilPickerClose.onclick = () => _hideForgeItemPicker();
    }

    // Merchant buy button
    const merchantBuyBtn = document.getElementById('merchant-buy-btn');
    if (merchantBuyBtn) {
        merchantBuyBtn.onclick = (e) => {
            e.stopPropagation();
            _buyItems();
        };
    }

    // Merchant sell button
    const merchantSellBtn = document.getElementById('merchant-sell-btn');
    if (merchantSellBtn) {
        merchantSellBtn.onclick = (e) => {
            e.stopPropagation();
            _sellItems();
        };
    }

    // Merchant tab buttons
    const tabBuy = document.getElementById('merchant-tab-buy');
    const tabSell = document.getElementById('merchant-tab-sell');
    if (tabBuy) tabBuy.onclick = (e) => { e.stopPropagation(); _switchMerchantTab('buy'); };
    if (tabSell) tabSell.onclick = (e) => { e.stopPropagation(); _switchMerchantTab('sell'); };

    // Merchant shop sub-tab buttons (Weapons / Armour)
    const shopTabWeapons = document.getElementById('merchant-shop-tab-weapons');
    const shopTabArmour = document.getElementById('merchant-shop-tab-armour');
    if (shopTabWeapons) shopTabWeapons.onclick = (e) => { e.stopPropagation(); _switchShopTab('weapons'); };
    if (shopTabArmour) shopTabArmour.onclick = (e) => { e.stopPropagation(); _switchShopTab('armour'); };

    // Weapon rack modal close
    const weaponRackCloseBtn = document.getElementById('weapon-rack-close');
    if (weaponRackCloseBtn) {
        weaponRackCloseBtn.onclick = (e) => {
            e.stopPropagation();
            document.getElementById('weapon-rack-overlay').classList.add('chest-hidden');
            _hideChestCtxMenu();
            equip.hideTooltip();
            drawMinimap();
        };
    }

    // Cabinet modal close
    const cabinetCloseBtn = document.getElementById('cabinet-close');
    if (cabinetCloseBtn) {
        cabinetCloseBtn.onclick = (e) => {
            e.stopPropagation();
            document.getElementById('cabinet-overlay').classList.add('chest-hidden');
            _hideChestCtxMenu();
            equip.hideTooltip();
            drawMinimap();
        };
    }

    // Corpse modal close
    const corpseCloseBtn = document.getElementById('corpse-close');
    if (corpseCloseBtn) {
        corpseCloseBtn.onclick = (e) => {
            e.stopPropagation();
            document.getElementById('corpse-overlay').classList.add('chest-hidden');
            _hideChestCtxMenu();
            equip.hideTooltip();
        };
    }

    // Alchemy modal close
    const alchemyCloseBtn = document.getElementById('alchemy-close');
    if (alchemyCloseBtn) {
        alchemyCloseBtn.onclick = (e) => {
            e.stopPropagation();
            closeAlchemyModal();
        };
    }

    // Alchemy picker close
    const alchemyPickerCloseBtn = document.getElementById('alchemy-picker-close');
    if (alchemyPickerCloseBtn) {
        alchemyPickerCloseBtn.onclick = (e) => {
            e.stopPropagation();
            _hideAlchemyItemPicker();
        };
    }

    // Transmute button
    const transmuteBtn = document.getElementById('alchemy-transmute-btn');
    if (transmuteBtn) {
        transmuteBtn.onclick = (e) => {
            e.stopPropagation();
            _transmute();
        };
    }

    // Alchemy parchment button
    const alchemyParchmentBtn = document.getElementById('alchemy-parchment-btn');
    if (alchemyParchmentBtn) {
        alchemyParchmentBtn.onclick = (e) => {
            e.stopPropagation();
            _showAlchemyParchmentPicker(e.clientX, e.clientY);
        };
    }

    // Alchemy parchment picker close
    const alchemyParchmentPickerClose = document.getElementById('alchemy-parchment-picker-close');
    if (alchemyParchmentPickerClose) {
        alchemyParchmentPickerClose.onclick = (e) => { e.stopPropagation(); _hideAlchemyParchmentPicker(); };
    }

    // Forge parchment button
    const anvilParchmentBtn = document.getElementById('anvil-parchment-btn');
    if (anvilParchmentBtn) {
        anvilParchmentBtn.onclick = (e) => {
            e.stopPropagation();
            _showAnvilParchmentPicker(e.clientX, e.clientY);
        };
    }

    // Forge parchment picker close
    const anvilParchmentPickerClose = document.getElementById('anvil-parchment-picker-close');
    if (anvilParchmentPickerClose) {
        anvilParchmentPickerClose.onclick = (e) => { e.stopPropagation(); _hideAnvilParchmentPicker(); };
    }

    // Return Items buttons (alchemy + forge)
    const alchemyReturnBtn = document.getElementById('alchemy-return-btn');
    if (alchemyReturnBtn) {
        alchemyReturnBtn.onclick = (e) => {
            e.stopPropagation();
            _returnAlchemyIngredients();
        };
    }
    const anvilReturnBtn = document.getElementById('anvil-return-btn');
    if (anvilReturnBtn) {
        anvilReturnBtn.onclick = (e) => {
            e.stopPropagation();
            _returnForgeIngredients();
        };
    }

    // Alchemy recipe filter tabs
    document.querySelectorAll('#alchemy-filter-tabs .bench-filter-tab').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            _alchemyRecipeFilter = btn.dataset.filter;
            document.querySelectorAll('#alchemy-filter-tabs .bench-filter-tab').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            _renderKnownAlchemyRecipes();
        });
    });

    // Forge recipe filter tabs
    document.querySelectorAll('#anvil-filter-tabs .bench-filter-tab').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            _forgeRecipeFilter = btn.dataset.filter;
            document.querySelectorAll('#anvil-filter-tabs .bench-filter-tab').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            _renderKnownForgeRecipes();
        });
    });

    // Stop ALL clicks inside the weapon rack overlay from reaching the window listener
    const weaponRackOverlayEl = document.getElementById('weapon-rack-overlay');
    if (weaponRackOverlayEl) {
        weaponRackOverlayEl.addEventListener('click', (e) => e.stopPropagation());
    }

    // Stop ALL clicks inside the cabinet overlay from reaching the window listener
    // (so clicking items inside doesn't trigger world raycasting either)
    const cabinetOverlay = document.getElementById('cabinet-overlay');
    if (cabinetOverlay) {
        cabinetOverlay.addEventListener('click', (e) => e.stopPropagation());
    }

    // Ditto for chest overlay
    const chestOverlayEl = document.getElementById('chest-overlay');
    if (chestOverlayEl) {
        chestOverlayEl.addEventListener('click', (e) => e.stopPropagation());
    }

    // Ditto for corpse overlay
    const corpseOverlayEl = document.getElementById('corpse-overlay');
    if (corpseOverlayEl) {
        corpseOverlayEl.addEventListener('click', (e) => e.stopPropagation());
    }

    // Ditto for merchant overlay
    const merchantOverlayEl = document.getElementById('merchant-overlay');
    if (merchantOverlayEl) {
        merchantOverlayEl.addEventListener('click', (e) => e.stopPropagation());
    }

    // Ditto for alchemy overlay
    const alchemyOverlayEl = document.getElementById('alchemy-overlay');
    if (alchemyOverlayEl) {
        alchemyOverlayEl.addEventListener('click', (e) => e.stopPropagation());
    }

    // Ditto for char dev overlay
    const charDevOverlayEl = document.getElementById('char-dev-overlay');
    if (charDevOverlayEl) {
        charDevOverlayEl.addEventListener('click', (e) => e.stopPropagation());
    }

    // Ditto for anvil/forge overlay
    const anvilOverlayEl = document.getElementById('anvil-overlay');
    if (anvilOverlayEl) {
        anvilOverlayEl.addEventListener('click', (e) => e.stopPropagation());
    }

    // Ditto for armor stand overlay
    const armorStandOverlayEl = document.getElementById('armor-stand-overlay');
    if (armorStandOverlayEl) {
        armorStandOverlayEl.addEventListener('click', (e) => e.stopPropagation());
    }

    // ── Training Console event wiring ──────────────────────────────────────
    const tcOverlayEl = document.getElementById('training-console-overlay');
    if (tcOverlayEl) {
        tcOverlayEl.addEventListener('click', (e) => e.stopPropagation());
    }
    const tcCloseBtn = document.getElementById('tc-close');
    if (tcCloseBtn) {
        tcCloseBtn.onclick = (e) => { e.stopPropagation(); closeTrainingConsole(); };
    }

    // Combat mode toggle
    const tcToggle = document.getElementById('tc-combat-toggle');
    if (tcToggle) {
        tcToggle.onclick = () => {
            const dummy = _getDummy();
            if (!dummy) return;
            dummy.combatMode = !dummy.combatMode;
            if (!dummy.combatMode) {
                dummy.engaged = false;
            }
            _tcSyncUI();
        };
    }

    // Stamina drain toggle
    const tcStaminaToggle = document.getElementById('tc-stamina-toggle');
    if (tcStaminaToggle) {
        tcStaminaToggle.onclick = () => {
            const dummy = _getDummy();
            if (!dummy) return;
            dummy.drainStamina = !dummy.drainStamina;
            _tcSyncUI();
        };
    }

    // Stat +/- buttons
    document.querySelectorAll('#tc-body .tc-btn[data-stat]').forEach(btn => {
        btn.onclick = () => {
            const dummy = _getDummy();
            if (!dummy) return;
            const stat = btn.dataset.stat;
            const delta = parseFloat(btn.dataset.delta);
            if (stat === 'attackSpeed') {
                dummy.attackSpeed = Math.max(0.5, Math.round(((dummy.attackSpeed ?? 1) + delta) * 10) / 10);
            } else {
                if (!dummy.stats) dummy.stats = {};
                dummy.stats[stat] = Math.max(0, (dummy.stats[stat] ?? 0) + delta);
            }
            _tcSyncUI();
        };
    });

    // On-hit effect checkboxes & sliders
    for (const eid of ['poison', 'rot', 'frozen', 'stun']) {
        const cb = document.getElementById(`tc-eff-${eid}`);
        const range = document.getElementById(`tc-eff-${eid}-chance`);
        const valSpan = document.getElementById(`tc-eff-${eid}-val`);
        const update = () => {
            if (valSpan && range) valSpan.textContent = range.value + '%';
            const dummy = _getDummy();
            if (dummy) dummy.onHitEffects = _tcBuildEffectsArray();
        };
        if (cb) cb.onchange = update;
        if (range) range.oninput = update;
    }

    // Presets
    document.querySelectorAll('#tc-body .tc-preset[data-preset]').forEach(btn => {
        btn.onclick = () => {
            const dummy = _getDummy();
            if (!dummy) return;
            const p = _TC_PRESETS[btn.dataset.preset];
            if (!p) return;
            if (!dummy.stats) dummy.stats = {};
            dummy.stats.strength = p.strength;
            dummy.stats.dexterity = p.dexterity;
            dummy.attackSpeed = p.attackSpeed;
            dummy.onHitEffects = JSON.parse(JSON.stringify(p.effects));
            _tcSyncUI();
        };
    });

    // Reset button
    const tcResetBtn = document.getElementById('tc-reset');
    if (tcResetBtn) {
        tcResetBtn.onclick = () => {
            const dummy = _getDummy();
            if (!dummy) return;
            dummy.stats = { ...(dummy.originalStats ?? { strength: 0, dexterity: 0, vitality: 10, intelligence: 0, resilience: 10 }) };
            dummy.attackSpeed = dummy.originalAttackSpeed ?? 1;
            dummy.onHitEffects = [];
            dummy.elementalResistances = {};
            dummy.attackTypeMultipliers = {};
            dummy.damageType = null;
            dummy.combatMode = false;
            dummy.drainStamina = false;
            dummy.engaged = false;
            _tcSyncUI();
        };
    }

    // Escape key closes
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && _trainingConsoleOpen) {
            e.stopPropagation();
            closeTrainingConsole();
        }
    });

}

export function addChest(scene, loader, col, row, rotY, offsetZ = 0, contents = [], modelPath = asset('/items/containers/treasure-chest.glb'), interactive = true, offsetX = 0, title = 'Chest', scale = 0.3, isTreasurePile = false) {
    const isStarterStash = title === 'Stash';
    // Any chest using the fire-chest model gets the fiery opened-inventory skin
    // (see openChestModal + the .fire-chest-header styles). Generic by model, so
    // future fire chests share the look automatically.
    const isFireChest = !!(modelPath && modelPath.includes('fire-chest.glb'));
    // Likewise, any chest using the ice-chest model gets the frosted skin
    // (see openChestModal + the .ice-chest-header styles).
    const isIceChest = !!(modelPath && modelPath.includes('ice-chest.glb'));
    // And any chest using the crow-chest model gets the obsidian crow-realm skin.
    const isCrowChest = !!(modelPath && modelPath.includes('crow-chest.glb'));
    // And any chest using the demon-chest model gets the demonic obsidian-crimson skin.
    const isDemonChest = !!(modelPath && modelPath.includes('demon-chest.glb'));
    if (title === 'Chest') {
        if (isIceChest) title = 'Ice Chest';
        else if (isFireChest) title = 'Fire Chest';
        else if (isCrowChest) title = 'Crow Chest';
        else if (isDemonChest) title = 'Demonic Chest';
    }
    // Type-prefixed so different container kinds at the same grid cell never
    // collide. offsetX is included when non-zero so two chests can share a
    // cell with different visual offsets (e.g. the paired chests in the L1
    // ogre room) without colliding either. Treasure piles get their own prefix
    // so a pile and a chest can co-exist at the same cell.
    const offsetSuffix = offsetX ? `,${offsetX}` : '';
    const keyPrefix = isTreasurePile ? 'treasure-pile' : 'chest';
    const persistenceKey = `${keyPrefix}:${window.currentLevel},${col},${row}${offsetSuffix}`;

    if (interactive) {
        _registerContainerCameraOffset(col, row, rotY, offsetX, offsetZ);
        if (isStarterStash && _persistedStarterStashItems !== null) {
            contents = [..._persistedStarterStashItems];
        } else if (_containerContentsPersistence.hasOwnProperty(persistenceKey)) {
            contents = _containerContentsPersistence[persistenceKey];
        }
        // Register the array reference into the persistence dict. The chest's
        // userData.contents is set to this same reference below, so any
        // take/deposit mutation propagates here without explicit sync. The
        // starter stash has its own _persistedStarterStashItems channel.
        if (!isStarterStash) {
            _containerContentsPersistence[persistenceKey] = contents;
        }
        const liveContentsRef = contents;
        registerMinimapMarker({
            type: isTreasurePile ? 'treasure-pile' : 'chest',
            row,
            col,
            isEmpty: () => {
                const arr = isStarterStash ? liveContentsRef : (_containerContentsPersistence[persistenceKey] ?? liveContentsRef);
                return !Array.isArray(arr) || !arr.some(Boolean);
            },
        });
    }
    const _spawnGen = _spawnGeneration;
    loader.load(asset(modelPath), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return; // stale; level torn down before load completed
        const model = gltf.scene;
        model.scale.setScalar(scale);
        model.position.set(col * CELL + offsetX, 0.0, row * CELL + offsetZ);
        model.rotation.y = rotY;

        // Auto-align chests whose pivot is at their center (dark-red-chest,
        // fire-chest, ice-chest, crow-chest, demon-chest) so they sit on the floor rather than half-sunk.
        if (modelPath && (modelPath.includes('dark-red-chest.glb') || modelPath.includes('fire-chest.glb') || modelPath.includes('ice-chest.glb') || modelPath.includes('crow-chest.glb') || modelPath.includes('demon-chest.glb'))) {
            model.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(model);
            model.position.y = -box.min.y;
        }

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                if (interactive) {
                    child.userData.isChest = true;
                    child.userData.gridRow = row;
                    child.userData.gridCol = col;
                    child.userData.contents = contents;
                    child.userData.persistenceKey = persistenceKey;
                    child.userData.title = title;
                    if (isStarterStash) child.userData.isStarterStash = true;
                    if (isTreasurePile) child.userData.isTreasurePile = true;
                    if (isFireChest) child.userData.isFireChest = true;
                    if (isIceChest) child.userData.isIceChest = true;
                    if (isCrowChest) child.userData.isCrowChest = true;
                    if (isDemonChest) child.userData.isDemonChest = true;
                    interactables.push(child);
                }

                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });

        const _chestBlob = createBlobShadow(0.6);
        _chestBlob.position.set(model.position.x, 0.015, model.position.z);
        scene.add(_chestBlob);
        scene.add(model);
    });
}

// Treasure Pile — a chest-style container with its own model, header banner and
// open sound. Thin wrapper over addChest that bakes in the treasure-pile model,
// the `isTreasurePile` flag, interactive=true and sensible defaults, so levels
// can drop one in with just a position + contents:
//   addTreasurePile(group, loader, col, row, rotY, offsetZ, [contents])
export function addTreasurePile(scene, loader, col, row, rotY, offsetZ = 0, contents = [], offsetX = 0, scale = 0.6, title = 'Treasure Pile') {
    return addChest(
        scene, loader, col, row, rotY, offsetZ, contents,
        asset('/items/containers/treasure-pile.glb'),
        true, offsetX, title, scale, true
    );
}

function addStatue(scene, loader, col, row, rotY = 0, offsetX = 0, offsetZ = 0) {
    _statueGridCells.add(`${row},${col}`);
    loader.load(asset('/items/statue.glb'), (gltf) => {
        const model = gltf.scene;
        model.scale.setScalar(0.45);
        model.position.set(col * CELL + offsetX, 0.0, row * CELL + offsetZ);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isStatue = true;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                interactables.push(child);

                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });

        scene.add(model);
    });
}

export function addDecoration(scene, loader, col, row, rotY = 0, modelPath, scale = 0.5, blockCell = true, offsetX = 0, offsetZ = 0, offsetY = 0.5, opts = {}) {
    if (blockCell) _statueGridCells.add(`${row},${col}`);
    const gen = _spawnGeneration;
    loader.load(asset(modelPath), (gltf) => {
        if (gen !== _spawnGeneration) return;
        const model = gltf.scene;
        const holder = new THREE.Group();
        holder.position.set(col * CELL + offsetX, offsetY, row * CELL + offsetZ);
        holder.rotation.y = rotY;

        if (opts.fitHeight || opts.fitWidth) {
            model.updateMatrixWorld(true);
            const rawBox = new THREE.Box3().setFromObject(model);
            const rawSize = new THREE.Vector3();
            rawBox.getSize(rawSize);
            let s = scale;
            if (opts.fitHeight && rawSize.y > 0.001) {
                s = opts.fitHeight / rawSize.y;
            } else if (opts.fitWidth && Math.max(rawSize.x, rawSize.z) > 0.001) {
                s = opts.fitWidth / Math.max(rawSize.x, rawSize.z);
            }
            model.scale.setScalar(s);
            model.updateMatrixWorld(true);
            const scaledBox = new THREE.Box3().setFromObject(model);
            const center = new THREE.Vector3();
            scaledBox.getCenter(center);
            model.position.set(-center.x, -scaledBox.min.y, -center.z);
            holder.add(model);
        } else {
            model.scale.setScalar(scale);
            holder.add(model);
        }

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                if (opts.inspectText) {
                    child.userData.isInspectableDecoration = true;
                    child.userData.inspectText = opts.inspectText;
                    child.userData.gridRow = row;
                    child.userData.gridCol = col;
                    interactables.push(child);
                }
                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });
        scene.add(holder);
    });
}

function _loadBreakablePropMesh(entry, modelPath, scale, offsetY, { hidden = false, onReady = null } = {}) {
    const _spawnGen = _spawnGeneration;
    entry.loader.load(asset(modelPath), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.setScalar(scale);
        model.position.set(entry.col * CELL + entry.offsetX, offsetY, entry.row * CELL + entry.offsetZ);
        model.rotation.y = entry.rotY;
        model.visible = !hidden;
        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isBreakableProp = true;
                child.userData.breakableProp = entry;
                if (!hidden) interactables.push(child);
                if (child.material) {
                    const isArr = Array.isArray(child.material);
                    const mats = isArr ? child.material : [child.material];
                    const upgraded = mats.map(mat => {
                        let m = mat;
                        if (entry.materialStyle === 'wetIce') {
                            m = new THREE.MeshPhysicalMaterial({
                                map: mat.map || null,
                                normalMap: mat.normalMap || null,
                                normalScale: mat.normalScale
                                    ? mat.normalScale.clone().multiplyScalar(1.2)
                                    : new THREE.Vector2(1.2, 1.2),
                                roughnessMap: mat.roughnessMap || null,
                                metalnessMap: mat.metalnessMap || null,
                                aoMap: mat.aoMap || null,
                                aoMapIntensity: mat.aoMapIntensity ?? 1.0,
                                color: new THREE.Color(0xdcf6ff),
                                roughness: 0.75,
                                metalness: 0.12,
                                clearcoat: 1.0,
                                clearcoatRoughness: 0.05,
                                ior: 1.31,
                                reflectivity: 0.92,
                                specularIntensity: 1.0,
                                specularColor: new THREE.Color(0xeefcff),
                                envMapIntensity: 3.4,
                                emissive: new THREE.Color(0x1b6d96),
                                emissiveIntensity: 0.28,
                                side: entry.doubleSide ? THREE.DoubleSide : mat.side,
                            });
                            mat.dispose();
                        } else if (entry.doubleSide) {
                            m.side = THREE.DoubleSide;
                        }
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (m[mapName]) {
                                m[mapName].magFilter = THREE.LinearFilter;
                                m[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                m[mapName].anisotropy = 16;
                            }
                        });
                        return m;
                    });
                    child.material = isArr ? upgraded : upgraded[0];
                }
            }
        });
        entry.scene.add(model);
        if (hidden) {
            entry.smashedMesh = model;
        } else {
            entry.mesh = model;
        }
        if (onReady) onReady(model);
    });
}

function _completeBreakableSwap(entry) {
    // Remove intact mesh and its interactables in the exact same frame the smashed mesh appears.
    if (entry.mesh) {
        entry.mesh.traverse((child) => {
            const idx = interactables.indexOf(child);
            if (idx !== -1) interactables.splice(idx, 1);
        });
        if (entry.mesh.parent) entry.mesh.parent.remove(entry.mesh);
        entry.mesh = null;
    }

    const smashed = entry.smashedMesh;
    if (!smashed) return;
    entry.mesh = smashed;
    entry.smashedMesh = null;

    smashed.visible = true;
    smashed.traverse((child) => {
        if (child.isMesh && !interactables.includes(child)) {
            interactables.push(child);
        }
    });

    // Quick settle pop-in: starts slightly squashed/wide and springs into resting scale
    const s = entry.smashedScale;
    smashed.scale.set(s * 1.12, s * 0.62, s * 1.12);
    new Tween(smashed.scale, tweenGroup)
        .to({ x: s, y: s, z: s }, 180)
        .easing(Easing.Back.Out)
        .start();
}

function _playBreakableHitFeedback(entry) {
    if (entry.hitSound) {
        playSoundByUrl(asset(entry.hitSound), 0.9);
    }

    const mesh = entry.mesh;
    if (!mesh) return;

    const baseX = entry.col * CELL + entry.offsetX;
    const baseZ = entry.row * CELL + entry.offsetZ;
    const s = entry.scale;
    const dir = entry.hitsTaken % 2 === 1 ? 1 : -1;

    // Quick recoil shake on position
    mesh.position.x = baseX;
    mesh.position.z = baseZ;
    new Tween(mesh.position, tweenGroup)
        .to({ x: baseX + 0.08 * dir, z: baseZ - 0.05 * dir }, 45)
        .easing(Easing.Quadratic.Out)
        .chain(
            new Tween(mesh.position, tweenGroup)
                .to({ x: baseX - 0.05 * dir, z: baseZ + 0.03 * dir }, 45)
                .easing(Easing.Quadratic.InOut)
                .chain(
                    new Tween(mesh.position, tweenGroup)
                        .to({ x: baseX, z: baseZ }, 55)
                        .easing(Easing.Quadratic.Out)
                )
        )
        .start();

    // Quick tactile impact squash & spring back
    mesh.scale.setScalar(s);
    new Tween(mesh.scale, tweenGroup)
        .to({ x: s * 1.09, y: s * 0.86, z: s * 1.09 }, 55)
        .easing(Easing.Quadratic.Out)
        .chain(
            new Tween(mesh.scale, tweenGroup)
                .to({ x: s, y: s, z: s }, 110)
                .easing(Easing.Back.Out)
        )
        .start();

    // Progressive permanent damage lean so the prop visibly tilts more with each hit
    const tiltAmount = 0.075 * entry.hitsTaken * dir;
    new Tween(mesh.rotation, tweenGroup)
        .to({ z: tiltAmount }, 120)
        .easing(Easing.Quadratic.Out)
        .start();
}

/**
 * Spawns a breakable dungeon prop (e.g. barrels/crates) that can be inspected
 * by clicking and smashed by normal weapon attacks when facing it.
 * Preloads the smashed model hidden so the swap on break is instant with zero gap.
 * Smashed state persists in `_collections.smashedProps` keyed by "level,col,row".
 */
export function addBreakableProp(scene, loader, col, row, rotY = 0, intactPath, smashedPath, opts = {}) {
    const level = window.currentLevel ?? 0;
    const key = `${level},${col},${row}`;
    const alreadySmashed = _collections.smashedProps.has(key);
    const blockCell = opts.blockCell ?? true;
    const unblockOnSmash = opts.unblockOnSmash ?? true;
    const isCobweb = opts.isCobweb ?? false;

    if (blockCell && !(alreadySmashed && unblockOnSmash)) {
        (isCobweb ? _cobwebGridCells : _statueGridCells).add(`${row},${col}`);
    }

    const scale = opts.scale ?? 0.72;
    const smashedScale = opts.smashedScale ?? scale;
    const offsetX = opts.offsetX ?? 0;
    const offsetZ = opts.offsetZ ?? 0;
    const offsetY = opts.offsetY ?? 0.40;
    const smashedOffsetY = opts.smashedOffsetY ?? offsetY;
    const hitsToBreak = Math.max(1, opts.hitsToBreak ?? 1);

    const entry = {
        key,
        level,
        col,
        row,
        rotY,
        scene,
        loader,
        intactPath,
        smashedPath,
        scale,
        smashedScale,
        offsetX,
        offsetZ,
        offsetY,
        smashedOffsetY,
        blockCell,
        unblockOnSmash,
        isCobweb,
        doubleSide: opts.doubleSide ?? false,
        materialStyle: opts.materialStyle ?? null,
        hitsToBreak,
        hitsTaken: alreadySmashed ? hitsToBreak : 0,
        hitSound: opts.hitSound ?? null,
        inspectSound: opts.inspectSound ?? null,
        inspectText: opts.inspectText ?? 'Empty wooden barrels.',
        smashedInspectText: opts.smashedInspectText ?? 'Smashed-up barrels and splintered rubble.',
        smashMessage: opts.smashMessage ?? 'You smash the barrels to splinters!',
        smashSound: opts.smashSound ?? '/sounds/barrel-smash.mp3',
        smashed: alreadySmashed,
        mesh: null,
        smashedMesh: null,
        _pendingSwap: false,
    };

    _breakableProps.push(entry);
    if (alreadySmashed) {
        _loadBreakablePropMesh(entry, smashedPath, smashedScale, smashedOffsetY);
    } else {
        _loadBreakablePropMesh(entry, intactPath, scale, offsetY);
        // Preload smashed variant hidden so smashing swaps seamlessly on the exact frame
        _loadBreakablePropMesh(entry, smashedPath, smashedScale, smashedOffsetY, {
            hidden: true,
            onReady: () => {
                if (entry._pendingSwap) {
                    entry._pendingSwap = false;
                    _completeBreakableSwap(entry);
                }
            },
        });
    }
    return entry;
}

/**
 * Called on a weapon or offensive spell attack when no monster is targeted.
 * If an intact breakable prop occupies a cell in front of the player within maxRange:
 * - On non-final hits: plays hitSound and shakes/tilts the prop.
 * - On the final hit: plays smashSound, squashes & seamlessly swaps to the smashed model,
 *   unblocks the tile, and persists state in `_collections.smashedProps`.
 */
export function trySmashPropInFront(maxRange = 1) {
    const inFront = _breakableProps.filter(p => !p.smashed && isInFrontOfPlayer(p.row, p.col, maxRange));
    if (inFront.length === 0) return false;
    const entry = inFront.reduce((best, p) => {
        const pd = Math.abs(p.row - player.gridRow) + Math.abs(p.col - player.gridCol);
        const bd = Math.abs(best.row - player.gridRow) + Math.abs(best.col - player.gridCol);
        return pd < bd ? p : best;
    });

    entry.hitsTaken += 1;

    // Non-final hit: tactile recoil, progressive damage lean, and hit SFX
    if (entry.hitsTaken < entry.hitsToBreak) {
        _playBreakableHitFeedback(entry);
        return true;
    }

    // Final hit: smash the prop
    entry.smashed = true;
    _collections.smashedProps.add(entry.key);

    if (entry.unblockOnSmash) {
        (entry.isCobweb ? _cobwebGridCells : _statueGridCells).delete(`${entry.row},${entry.col}`);
    }

    if (entry.smashSound) {
        playSoundByUrl(asset(entry.smashSound), 0.9);
    }

    const finishSwap = () => {
        if (entry.smashedMesh) {
            _completeBreakableSwap(entry);
        } else {
            // Still preloading (rare: hit right after load) — keep intact mesh until ready
            entry._pendingSwap = true;
        }
    };

    // Quick 85ms impact recoil + squash on the intact mesh before the instant swap
    if (entry.mesh) {
        const s = entry.scale;
        new Tween(entry.mesh.scale, tweenGroup)
            .to({ x: s * 1.14, y: s * 0.72, z: s * 1.14 }, 85)
            .easing(Easing.Quadratic.In)
            .onComplete(finishSwap)
            .start();
    } else {
        finishSwap();
    }

    return true;
}

// Interactive cauldron (Level 2 west annex). Behaves like a decoration but is
// clickable: feeding it 3 Ancient Tree Sap (see the isCauldron branch in the
// click handler) opens the hidden passage behind it. Intentionally does NOT block
// its grid cell — the revealed door at (17,3) sits directly behind it, so the
// party must be able to step through this cell to reach the passage.
function addInteractiveCauldron(scene, loader, col, row, rotY = 0, scale = 0.5, offsetX = 0, offsetZ = 0, offsetY = 0, gridRow = Math.round(row), gridCol = Math.round(col), cauldronLevel = 2) {
    registerCauldronSmoke(scene, col * CELL + offsetX, row * CELL + offsetZ, cauldronLevel);
    const _spawnGen = _spawnGeneration;
    const sapCount = cauldronLevel === 4 ? _state.level4CauldronBloodCount
        : cauldronLevel === 3 ? _state.level3CauldronCoreCount
        : _state.level2CauldronSapCount;
    loader.load(asset('/items/cauldron.glb'), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.setScalar(scale);
        model.position.set(col * CELL + offsetX, offsetY, row * CELL + offsetZ);
        model.rotation.y = rotY;
        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isCauldron = true;
                child.userData.cauldronLevel = cauldronLevel;
                child.userData.gridRow = gridRow;
                child.userData.gridCol = gridCol;
                child.userData.cauldronModel = model;
                interactables.push(child);
                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });
        _applyCauldronGlow(model, sapCount);
        scene.add(model);
    });
}

// Cosmetic: grind the cauldron's centre rear-wall grid down into the floor over
// ~7s to match the 7-second tomb-door sound. The map cell is already floor by the
// time this runs (the rebuild removed the instanced wall), so this is purely a
// visual slab and never affects movement or saved state. If the player saves
// mid-animation, the wall is already flagged open and reloads open.
function _animateCauldronWallOpen(scene, col = 3, row = 18, texUrl = '/textures/wood-demon-wall.webp') {
    if (!scene) return;
    const geo = new THREE.BoxGeometry(CELL, WALL_H, CELL);
    geo.setAttribute('uv1', geo.attributes.uv);
    const mat = createPbrSurfaceMaterial(asset(texUrl));
    const slab = new THREE.Mesh(geo, mat);
    slab.castShadow = true;
    slab.receiveShadow = true;
    const startY = WALL_H / 2, endY = -WALL_H / 2; // sink until the top reaches floor level
    slab.position.set(col * CELL, startY, row * CELL);
    scene.add(slab);

    const duration = 7000;
    const t0 = performance.now();
    function step(now) {
        const t = Math.min((now - t0) / duration, 1);
        const e = t * t * (3 - 2 * t); // smoothstep — heavy, mechanical grind
        slab.position.y = startY + (endY - startY) * e;
        if (t < 1) {
            requestAnimationFrame(step);
        } else {
            scene.remove(slab);
            geo.dispose();
        }
    }
    requestAnimationFrame(step);
}

// Amber glow that brightens with each Ancient Tree Sap fed to the cauldron.
function _applyCauldronGlow(model, sapCount) {
    if (!model) return;
    const intensity = Math.min(sapCount, 4) * 0.2; // 0 → 0.8 over 4 saps
    const color = new THREE.Color(1.0, 0.55, 0.12);
    model.traverse(child => {
        if (!child.isMesh || !child.material) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach(m => {
            if (!('emissive' in m)) return;
            if (intensity > 0) {
                m.emissive.copy(color);
                m.emissiveIntensity = intensity;
            } else {
                m.emissive.set(0, 0, 0);
                m.emissiveIntensity = 0;
            }
        });
    });
}

function addCrystalShrine(scene, loader, col, row, rotY, scale, offsetX, offsetZ, offsetY) {
    registerMinimapMarker({ type: 'crystal', row, col });
    const modelPath = _state.crystalShrineState === 2
        ? asset('/items/crystal-shrine/crysta-temple-red-and-blue.glb')
        : _state.crystalShrineState === 1
            ? asset('/items/crystal-shrine/crysta-temple-red.glb')
            : asset('/items/crystal-shrine/crystal-temple-empty.glb');

    _crystalShrineScene = scene;
    _crystalShrineLoader = loader;
    _crystalShrineParams = { col, row, rotY, scale, offsetX, offsetZ, offsetY };

    loader.load(asset(modelPath), (gltf) => {
        const model = gltf.scene;
        model.scale.setScalar(scale);
        model.position.set(col * CELL + offsetX, offsetY, row * CELL + offsetZ);
        model.rotation.y = rotY;
        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isCrystalShrine = true;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
                interactables.push(child);
            }
        });
        scene.add(model);
        _crystalShrineMesh = model;
    });
}

function _swapCrystalShrine() {
    if (_crystalShrineMesh) {
        _crystalShrineMesh.traverse((child) => {
            const idx = interactables.indexOf(child);
            if (idx !== -1) interactables.splice(idx, 1);
        });
        if (_crystalShrineMesh.parent) _crystalShrineMesh.parent.remove(_crystalShrineMesh);
        _crystalShrineMesh = null;
    }
    const p = _crystalShrineParams;
    if (p) addCrystalShrine(_crystalShrineScene, _crystalShrineLoader, p.col, p.row, p.rotY, p.scale, p.offsetX, p.offsetZ, p.offsetY);
}

function _activateStarterPortal() {
    _state.starterPortalEnabled = true;
    if (_disabledPortalMesh) {
        _disabledPortalMesh.traverse((child) => {
            const idx = interactables.indexOf(child);
            if (idx !== -1) interactables.splice(idx, 1);
        });
        if (_disabledPortalMesh.parent) _disabledPortalMesh.parent.remove(_disabledPortalMesh);
        _disabledPortalMesh = null;
    }
    addPortal(objectsGroup, _gltfLoader, 13, 13, 2, 0, 0, 0.85); // Left -> Level 2
    // Reset shrine to empty so it can be reused for the level 3 portal
    _state.crystalShrineState = 0;
    _swapCrystalShrine();
    showMessage("The crystal shrine blazes with power — a portal has opened!");
}

function _activateLevel3Portal() {
    _state.level3PortalEnabled = true;
    if (_level3DisabledPortalMesh) {
        _level3DisabledPortalMesh.traverse((child) => {
            const idx = interactables.indexOf(child);
            if (idx !== -1) interactables.splice(idx, 1);
        });
        if (_level3DisabledPortalMesh.parent) _level3DisabledPortalMesh.parent.remove(_level3DisabledPortalMesh);
        _level3DisabledPortalMesh = null;
    }
    addPortal(objectsGroup, _gltfLoader, 12, 13, 3, 0, 0, 0.85, 21, 11, 0); // Middle -> Level 3
    // Reset shrine to empty
    _state.crystalShrineState = 0;
    _swapCrystalShrine();
    showMessage("The crystal shrine blazes with power — the portal to the Abyssal Crypts has opened!");
}

function _activateLevel4Portal() {
    _state.level4PortalEnabled = true;
    if (_level4DisabledPortalMesh) {
        _level4DisabledPortalMesh.traverse((child) => {
            const idx = interactables.indexOf(child);
            if (idx !== -1) interactables.splice(idx, 1);
        });
        if (_level4DisabledPortalMesh.parent) _level4DisabledPortalMesh.parent.remove(_level4DisabledPortalMesh);
        _level4DisabledPortalMesh = null;
    }
    addPortal(objectsGroup, _gltfLoader, 11, 13, 4, 0, 0, 0.85, 14, 10, 2); // Right -> Level 4
    // Reset shrine to empty
    _state.crystalShrineState = 0;
    _swapCrystalShrine();
    showMessage("The crystal shrine blazes with power — the portal to the Egg Chamber has opened!");
}

let _activeShrineLootObj = null;

function openShrineLootModal(shrineObj) {
    _activeShrineLootObj = shrineObj;
    _activeSentLabelId = null;
    _chestPartyMemberIdx = party.findIndex(m => !m.isEmpty);
    if (_chestPartyMemberIdx === -1) _chestPartyMemberIdx = 0;

    const overlay = document.getElementById('shrine-loot-overlay');
    if (!overlay) return;
    overlay.classList.remove('chest-hidden');

    const contents = shrineObj.userData.contents || [];
    const slot = document.querySelector('.shrine-loot-slot');
    if (slot) _bindChestSlots(equip, [slot], contents);
}

function addHeroDoor(scene, loader, col, row, rotY = Math.PI, targetLevel = 5) {
    registerMinimapMarker({ type: 'door', row, col });
    loader.load(asset('/items/hero-door.glb'), (gltf) => {
        const model = gltf.scene;
        model.scale.setScalar(0.7);
        model.position.set(col * CELL, 0.0, row * CELL + 0.95);
        model.rotation.y = rotY;
        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isHeroDoor = true;
                child.userData.targetLevel = targetLevel;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                interactables.push(child);
                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });
        scene.add(model);
    });
}

// ─────────────────────────────────────────────────────────────────────────────
//  TRAP SYSTEM
// ─────────────────────────────────────────────────────────────────────────────

/** Base chance to successfully disarm a trap (15%). */
const TRAP_DISARM_CHANCE = 0.15;

function _getTrapDef(trapObj) {
    const type = trapObj.userData.trapType ?? 'trap1';
    return TRAPS_DATA[type] ?? TRAPS_DATA.trap1;
}

// Look up the laidTraps record for a placed trap (so we can read layerLevel/element).
function _getLaidTrapRecord(trapObj) {
    const row = trapObj.userData.gridRow;
    const col = trapObj.userData.gridCol;
    const level = window.currentLevel ?? 0;
    return _collections.laidTraps.find(t => t.level === level && t.row === row && t.col === col) ?? null;
}

function _rollTrapDamage(def, trapObj = null) {
    const dungeonLevel = window.currentLevel ?? 1;
    const tierKeys = Object.keys(def.damage ?? {}).map(Number).filter(Number.isFinite);
    const maxTier = tierKeys.length ? Math.max(...tierKeys) : 1;
    const effectiveLevel = Math.min(maxTier, Math.max(1, dungeonLevel));
    const range = def.damage?.[effectiveLevel] ?? def.damage?.[1] ?? { min: 1, max: 1 };
    const base = Math.floor(range.min + Math.random() * (range.max - range.min + 1));
    const laid = trapObj ? _getLaidTrapRecord(trapObj) : null;
    const dmgMult = laid?.damageMult ?? 1;
    const flatBonus = laid?.trapDamageBonus ?? 0;
    return Math.max(1, Math.round(base * dmgMult) + flatBonus);
}

// ── Trap mitigation vs monsters ─────────────────────────────────────────────
// Traps used to deal their full rolled damage to monsters, bypassing the
// VIT/DEF mitigation that weapons and spells respect. That let traps trivialise
// high-mitigation "wall" monsters (every weapon floored to 1, but a trap landed
// full). Traps now obey a *share* of the target's physical mitigation, so the
// tankier the monster the more it shrugs off a trap, while low-VIT/DEF trash
// mobs feel almost nothing — keeping normal combat pacing intact. All tunable:
const TRAP_VIT_MITIGATION = 0.5;        // fraction of the weapon-strength VIT soak curve traps obey (0 = ignore VIT, 1 = full)
const TRAP_DEF_MITIGATION = 1.0;        // fraction of the monster's flat DEF subtracted from a trap hit
const TRAP_MIN_DAMAGE_FRACTION = 0.25;  // a trap always lands at least this share of its raw roll, so no wall fully nullifies it

// Reduce a raw trap roll by a portion of the monster's physical mitigation.
// Mirrors the weapon path (VIT soak curve, then flat DEF), but softened by the
// constants above so traps stay the strongest answer to a wall without being a
// free win. damageReduction (armour plating that deflects blades/arrows) is
// intentionally ignored — spikes strike from below, they aren't turned aside.
function _applyTrapMitigation(rawDmg, monster) {
    const vit = monster?.stats?.vitality ?? 0;
    const def = monster?.defence ?? 0;
    const fullCurve = MITIGATION_K / (MITIGATION_K + vit);          // weapon-strength VIT soak (0..1)
    const vitFactor = 1 - (1 - fullCurve) * TRAP_VIT_MITIGATION;    // softened toward 1
    const afterDef = rawDmg * vitFactor - def * TRAP_DEF_MITIGATION;
    const floor = rawDmg * TRAP_MIN_DAMAGE_FRACTION;
    return Math.max(1, Math.round(Math.max(floor, afterDef)));
}

function _getTrapFreezeMs(def, trapObj) {
    const base = def.freezeMs ?? 10000;
    const laid = trapObj ? _getLaidTrapRecord(trapObj) : null;
    const mult = laid?.freezeMult ?? 1;
    return Math.round(base * mult);
}

function _getTrapElement(trapObj) {
    const laid = _getLaidTrapRecord(trapObj);
    const e = laid?.element;
    return (e && e !== 'none') ? e : null;
}

function _markTrapTriggered(trapObj) {
    const row = trapObj.userData.gridRow;
    const col = trapObj.userData.gridCol;
    const key = `${row},${col}`;
    _collections.disarmedTraps.add(key);
    const level = window.currentLevel ?? 0;
    const lt = _collections.laidTraps;
    for (let i = lt.length - 1; i >= 0; i--) {
        if (lt[i].level === level && lt[i].row === row && lt[i].col === col) {
            lt.splice(i, 1);
        }
    }
}

function _removeTrapModel(trapObj) {
    const model = trapObj.userData.modelContainer;
    if (model) {
        objectsGroup.remove(model);
        model.traverse((child) => {
            const idx = interactables.indexOf(child);
            if (idx !== -1) interactables.splice(idx, 1);
        });
    }
}

/**
 * Spawn the closed-trap (sprung) variant at the given cell. Pure visual — not
 * interactable, no userData hooks. Returns the model so the caller can remove
 * it later.
 */
function _spawnClosedTrapModel(def, row, col, rotY = 0, element = null) {
    if (!def.closedModel) return null;
    const useScale = def.scale ?? 0.6;
    const holder = new THREE.Group();
    holder.position.set(col * CELL, 0.0, row * CELL);
    holder.rotation.y = rotY;
    objectsGroup.add(holder);
    _gltfLoader.load(asset(def.closedModel), (gltf) => {
        const model = gltf.scene;
        model.scale.setScalar(useScale);
        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });
        _applyTrapElementTint(model, element);
        holder.add(model);
    });
    return holder;
}

/**
 * Marks the trap as logically triggered (so it won't fire again or respawn on
 * level reload), swaps the open-trap model for the sprung "closed" variant,
 * and removes the closed model after `delayMs` (the freeze duration).
 */
function _consumeTrap(trapObj, delayMs = 0, spawnClosed = true) {
    const element = _getTrapElement(trapObj);
    _markTrapTriggered(trapObj);
    _removeTrapModel(trapObj);
    if (!spawnClosed) return;
    const def = _getTrapDef(trapObj);
    const row = trapObj.userData.gridRow;
    const col = trapObj.userData.gridCol;
    const rotY = trapObj.userData.modelContainer?.rotation?.y ?? 0;
    const closed = _spawnClosedTrapModel(def, row, col, rotY, element);
    if (closed && delayMs > 0) {
        setTimeout(() => objectsGroup.remove(closed), delayMs);
    } else if (closed) {
        objectsGroup.remove(closed);
    }
}

/**
 * Fires the trap on the party: deals level-scaled damage to the whole party,
 * freezes movement, plays the trap sound, and removes the trap model.
 */
function _fireTrap(trapObj) {
    const row = trapObj.userData.gridRow;
    const col = trapObj.userData.gridCol;
    const key = `${row},${col}`;
    if (_collections.disarmedTraps.has(key)) return;
    if (trapObj.userData.armedAt && performance.now() < trapObj.userData.armedAt) return;

    const def = _getTrapDef(trapObj);
    if (def.triggerSound !== false) playTrapSound();

    const element = _getTrapElement(trapObj);
    let anyHit = false;
    party.forEach((m, i) => {
        if (m.isEmpty || m.isDead) return;
        let dmg = _rollTrapDamage(def, trapObj);
        let heal = 0;
        if (element) {
            const resist = m.elementalResistances?.[element] ?? 0;
            const resolved = resolveElementalAmount(dmg, resist);
            dmg = resolved.damage;
            heal = resolved.heal;
            if (dmg === 0 && heal === 0) return; // immune — unaffected
        }
        if (heal > 0) {
            // Absorption: same element popup/flash, but HP is restored — only up
            // to the cap, so a full-health member gains (and shows) nothing.
            const before = m.hp;
            setHp(i, m.hp + heal);
            const gained = m.hp - before;
            if (gained <= 0) return; // already full — no absorb to show
            showMemberDamage(i, gained, false, element, true);
            flashPortraitHit(i);
            addLogEntry({
                type: 'trap', target: m.name, amount: gained,
                element: element ?? null, trapLabel: def.label ?? 'Trap',
                time: Date.now(), absorbed: true,
            });
        } else {
            setHp(i, m.hp - dmg);
            showMemberDamage(i, dmg, false, element);
            flashPortraitHit(i);
            addLogEntry({
                type: 'trap', target: m.name, amount: dmg,
                element: element ?? null, trapLabel: def.label ?? 'Trap',
                time: Date.now(),
            });
        }
        anyHit = true;
    });
    if (anyHit) playPartyHitSound();
    showMessage('<b>Trapped!</b>');

    party.forEach((m) => {
        if (m.isEmpty || m.isDead) return;
        applyStatusEffect(m.id, 'trapped');
        addLogEntry({
            type: 'status-effect',
            target: m.name,
            effectName: 'Trapped',
            attacker: 'a trap',
            effectColor: '#c07030',
            time: Date.now(),
        });
    });

    const freezeMs = _getTrapFreezeMs(def, trapObj);
    setPlayerTrapped(true);
    setTimeout(() => {
        setPlayerTrapped(false);
        showMessage('The party recovers and can move again.');
    }, freezeMs);

    if (def.consumeOnTrigger !== false) _consumeTrap(trapObj, freezeMs, false);
}

/**
 * Fires the trap on a monster: damage + immobilize via m.trappedUntil.
 */
function _fireTrapOnMonster(trapObj, monster) {
    const key = `${trapObj.userData.gridRow},${trapObj.userData.gridCol}`;
    if (_collections.disarmedTraps.has(key)) return;
    if (trapObj.userData.armedAt && performance.now() < trapObj.userData.armedAt) return;

    const def = _getTrapDef(trapObj);
    if (def.triggerSound !== false) playTrapSound();

    const element = _getTrapElement(trapObj);
    let dmg = _rollTrapDamage(def, trapObj);
    let absorbHeal = 0;
    // Tough monsters resist traps — apply a share of their physical mitigation
    // to the raw roll before any elemental scaling (see _applyTrapMitigation).
    dmg = _applyTrapMitigation(dmg, monster);
    if (element) {
        // Elemental traps are weaker than non-elemental by default (0.75× base)
        // so non-elemental traps win against normal/resistant mobs. The unified
        // weak/vulnerable multipliers (resistance < 0 → >1× damage) make elemental
        // traps pay off only when the monster actually has the weakness.
        const ELEMENTAL_TRAP_BASE_PENALTY = 0.75;
        dmg = Math.max(1, Math.round(dmg * ELEMENTAL_TRAP_BASE_PENALTY));
        const mult = getMonsterTrapElementMultiplier(monster, element);
        if (mult < 0) {
            // Absorption (resistance > 100): the trap's element heals the monster.
            absorbHeal = Math.max(1, Math.round(dmg * -mult));
            dmg = 0;
        } else if (mult === 0) {
            dmg = 0; // immune
        } else {
            dmg = Math.max(1, Math.round(dmg * mult));
        }
    }
    const freezeMs = _getTrapFreezeMs(def, trapObj);
    monster.trappedUntil = performance.now() + freezeMs;
    // Attribute to a synthetic "Traps" actor so trap damage shows up in the
    // battle-stats DMG OUT source breakdown (traps have no owning party member).
    if (dmg > 0) hitMonster(monster.id, dmg, element ? `${element}-trap` : 'trap', false, 'Traps');
    if (absorbHeal > 0) healMonster(monster.id, absorbHeal, element, 'Traps');
    addLogEntry({
        type: 'trap',
        target: monster.name,
        amount: absorbHeal > 0 ? absorbHeal : dmg,
        element: element ?? null,
        trapLabel: def.label ?? 'Trap',
        time: Date.now(),
        absorbed: absorbHeal > 0 || undefined,
    });

    if (def.consumeOnTrigger !== false) _consumeTrap(trapObj, freezeMs);
}

/**
 * Called from main.js onMoved (arrival only) to check if the player stepped on a trap.
 */
export function checkTrapAtPosition(row, col) {
    for (const obj of interactables) {
        if (obj.userData.isDamageTrap &&
            obj.userData.gridRow === row &&
            obj.userData.gridCol === col) {
            _fireTrap(obj);
            return;
        }
    }
}

/**
 * Places a trap at (row, col). Returns true on success, or a string reason on
 * failure. Async — model loads in the background but the placement is committed
 * synchronously via the disarmedTraps reservation? No: the reservation only
 * happens on trigger. Here we just gate by passability / existing trap.
 */
export function placeTrap(type, row, col, rotY = 0, opts = {}) {
    if (row == null || col == null) return 'no-cell';
    if (!isPassable(row, col)) return 'blocked';
    if (isStatueAt(row, col)) return 'blocked';
    const key = `${row},${col}`;
    if (_collections.disarmedTraps.has(key)) return 'scarred';
    for (const obj of interactables) {
        if (obj.userData.isDamageTrap &&
            obj.userData.gridRow === row &&
            obj.userData.gridCol === col) {
            return 'already-trap';
        }
    }
    if (!TRAPS_DATA[type]) return 'unknown-type';
    const level = window.currentLevel ?? 0;
    const element = (opts.element && opts.element !== 'none') ? opts.element : null;
    const damageMult = opts.damageMult ?? 1;
    const freezeMult = opts.freezeMult ?? 1;
    const delay = opts.delay ?? false;
    const trapDamageBonus = opts.trapDamageBonus ?? 0;
    _collections.laidTraps.push({ level, row, col, type, rotY, element, damageMult, freezeMult, delay, trapDamageBonus });
    addTrap(type, objectsGroup, _gltfLoader, row, col, rotY, null, element, delay);
    return true;
}

/**
 * Called from monster.js when a monster commits to a new grid cell. If a trap
 * exists at that cell, the monster takes damage and is immobilized.
 */
export function checkTrapForMonster(monster, row, col) {
    for (const obj of interactables) {
        if (obj.userData.isDamageTrap &&
            obj.userData.gridRow === row &&
            obj.userData.gridCol === col) {
            _fireTrapOnMonster(obj, monster);
            return;
        }
    }
}

/**
 * Opens the trap disarm modal for an adjacent trap object.
 */
function openTrapDisarmModal(trapObj) {
    _activeTrapObj = trapObj;

    const overlay = document.getElementById('trap-disarm-overlay');
    if (!overlay) return;

    // Sum trapDisarmBonus from all living party members' equipped items
    const partyTrapBonus = party.reduce((total, m) => {
        if (m.isEmpty || m.isDead) return total;
        let bonus = 0;
        Object.values(m.equipment || {}).forEach(item => {
            if (item) bonus += getItemDef(item.name)?.trapDisarmBonus ?? 0;
        });
        return total + bonus;
    }, 0);
    const effectiveChance = Math.min(TRAP_DISARM_CHANCE + partyTrapBonus, 1);

    const chanceEl = document.getElementById('trap-disarm-chance');
    if (chanceEl) {
        if (partyTrapBonus > 0) {
            chanceEl.innerHTML = `<span style="color:#ffd700">${Math.round(effectiveChance * 100)}%</span> <span style="color:#aaa;font-size:0.85em">(${Math.round(TRAP_DISARM_CHANCE * 100)}% + ${Math.round(partyTrapBonus * 100)}% bonus)</span>`;
        } else {
            chanceEl.textContent = `${Math.round(effectiveChance * 100)}%`;
        }
    }

    const resultEl = document.getElementById('trap-disarm-result');
    if (resultEl) { resultEl.textContent = ''; resultEl.className = ''; }

    overlay.classList.remove('chest-hidden');

    // Wire up buttons (replace to avoid duplicate listeners)
    const attemptBtn = document.getElementById('trap-disarm-attempt');
    const leaveBtn = document.getElementById('trap-disarm-leave');

    const newAttempt = attemptBtn.cloneNode(true);
    const newLeave = leaveBtn.cloneNode(true);
    newAttempt.disabled = false;
    attemptBtn.replaceWith(newAttempt);
    leaveBtn.replaceWith(newLeave);

    const closeOverlay = () => {
        _activeTrapObj = null;
        overlay.classList.add('chest-hidden');
    };

    newAttempt.addEventListener('click', () => {
        if (!_activeTrapObj) return;
        const success = Math.random() < effectiveChance;
        const resultEl2 = document.getElementById('trap-disarm-result');

        if (success) {
            playSuccessSound();
            if (resultEl2) {
                resultEl2.textContent = 'Success! The trap has been disarmed.';
                resultEl2.className = 'trap-result-success';
            }
            // Mark disarmed and remove model
            const key = `${_activeTrapObj.userData.gridRow},${_activeTrapObj.userData.gridCol}`;
            _collections.disarmedTraps.add(key);

            const model = _activeTrapObj.userData.modelContainer;
            if (model) {
                objectsGroup.remove(model);
                _activeTrapObj.userData.modelContainer.traverse((child) => {
                    const idx = interactables.indexOf(child);
                    if (idx !== -1) interactables.splice(idx, 1);
                });
            }
            _activeTrapObj = null;

            setTimeout(closeOverlay, 1500);
        } else {
            playSoundByUrl(asset('/sounds/actions/disarm-trap.mp3'));
            if (resultEl2) {
                resultEl2.textContent = 'Failed! The trap goes off!';
                resultEl2.className = 'trap-result-fail';
            }
            const trapToFire = _activeTrapObj;
            _activeTrapObj = null;
            setTimeout(() => {
                closeOverlay();
                _fireTrap(trapToFire);
            }, 1200);
        }
        // Disable attempt button after first try
        newAttempt.disabled = true;
    });

    newLeave.addEventListener('click', closeOverlay);

    const closeBtn = document.getElementById('trap-disarm-close');
    if (closeBtn) {
        const newClose = closeBtn.cloneNode(true);
        closeBtn.replaceWith(newClose);
        newClose.addEventListener('click', closeOverlay);
    }
}

function _applyTrapElementTint(model, element) {
    if (!element) return;
    const color = getElementColorHex(element);
    if (color == null) return;
    model.traverse((child) => {
        if (child.isMesh && child.material) {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            const cloned = mats.map(mat => {
                const m = mat.clone();
                if ('emissive' in m) {
                    m.emissive = new THREE.Color(color);
                    m.emissiveIntensity = 0.6;
                }
                return m;
            });
            child.material = Array.isArray(child.material) ? cloned : cloned[0];
        }
    });
    const light = createVirtualPointLight(color, 0.8, 1.5);
    light.position.set(0, 0.3, 0);
    model.add(light);
}

function addTrap(type, scene, loader, row, col, rotY = 0, scale = null, element = null, delay = false) {
    const key = `${row},${col}`;
    if (_collections.disarmedTraps.has(key)) return; // already disarmed — don't spawn

    const def = TRAPS_DATA[type];
    if (!def) { console.warn(`Unknown trap type: ${type}`); return; }
    const useScale = scale ?? def.scale ?? 0.6;

    loader.load(asset(def.model), (gltf) => {
        const model = gltf.scene;
        model.scale.setScalar(useScale);
        model.position.set(col * CELL, 0.0, row * CELL);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isDamageTrap = true;
                child.userData.trapType = type;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                child.userData.modelContainer = model;
                if (delay) child.userData.armedAt = performance.now() + 2000;
                interactables.push(child);
                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });

        _applyTrapElementTint(model, element);
        objectsGroup.add(model);
    });
}

function addTrap1(scene, loader, row, col, rotY = 0, scale) {
    addTrap('trap1', scene, loader, row, col, rotY, scale);
}

let _collapsedWallTex = null;
function addCollapsedEntrance(container, loader, col, row, {
    rotY = 0,
    blockCell = true,
    rubbleModelPath = null,
    rubbleScale = 1.0,
    message = "The passage is blocked — there is no way back.",
} = {}) {
    if (blockCell) _statueGridCells.add(`${row},${col}`);

    const entranceGroup = new THREE.Group();
    entranceGroup.position.set(col * CELL, 0, row * CELL);
    entranceGroup.rotation.y = rotY;

    const tagInteractable = (mesh) => {
        mesh.userData.isCollapsedEntrance = true;
        mesh.userData.gridRow = row;
        mesh.userData.gridCol = col;
        mesh.userData.message = message;
        interactables.push(mesh);
    };

    // 1. Textured collapsed-tunnel wall panel flush against the east wall face
    if (!_collapsedWallTex) {
        const tl = new THREE.TextureLoader();
        tl.setCrossOrigin('anonymous');
        _collapsedWallTex = tl.load(asset('/textures/collapsed-entrance.webp'));
        _collapsedWallTex.anisotropy = 16;
    }
    const wallMat = new THREE.MeshStandardMaterial({
        map: _collapsedWallTex,
        roughness: 0.90,
        metalness: 0.04,
    });
    const wallPanel = new THREE.Mesh(new THREE.PlaneGeometry(CELL, WALL_H), wallMat);
    wallPanel.position.set(CELL / 2 - 0.015, WALL_H / 2, 0);
    wallPanel.rotation.y = -Math.PI / 2; // faces West (-X)
    wallPanel.receiveShadow = true;
    tagInteractable(wallPanel);
    entranceGroup.add(wallPanel);

    // 2. 3D rubble pile at the base — uses a Meshy GLB if provided, otherwise
    //    a layered stone-and-timber rubble cluster matching the dungeon stonework.
    if (rubbleModelPath) {
        const _spawnGen = _spawnGeneration;
        loader.load(asset(rubbleModelPath), (gltf) => {
            if (_spawnGen !== _spawnGeneration) return;
            const model = gltf.scene;
            model.scale.setScalar(rubbleScale);
            model.position.set(0.55, 0, 0);
            model.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                    tagInteractable(child);
                }
            });
            entranceGroup.add(model);
        });
    } else {
        const rockMat = createPbrSurfaceMaterial(asset('/textures/wall.webp'), {
            roughness: 0.93,
            metalness: 0.03,
            color: 0x8f928e,
        });
        const timberMat = new THREE.MeshStandardMaterial({
            color: 0x3b2a1c,
            roughness: 0.92,
            metalness: 0.02,
        });

        // Deterministic boulder layout piled highest against the wall (x ≈ 0.85)
        // and spilling forward toward the room (x ≈ 0.25)
        const rocks = [
            // [x, y, z, sx, sy, sz, rx, ry, rz]
            [0.80, 0.26, -0.05, 0.34, 0.28, 0.38, 0.3, 0.6, 0.2],
            [0.78, 0.22,  0.34, 0.30, 0.24, 0.32, 0.5, 1.2, 0.4],
            [0.82, 0.20, -0.40, 0.28, 0.22, 0.30, 0.2, 2.1, 0.3],
            [0.84, 0.46,  0.10, 0.24, 0.20, 0.26, 0.7, 0.4, 0.5],
            [0.83, 0.42, -0.24, 0.22, 0.18, 0.24, 0.4, 1.8, 0.2],
            [0.54, 0.16,  0.14, 0.26, 0.18, 0.28, 0.2, 0.9, 0.4],
            [0.56, 0.15, -0.22, 0.25, 0.17, 0.24, 0.6, 2.4, 0.1],
            [0.58, 0.12,  0.52, 0.20, 0.14, 0.22, 0.3, 1.5, 0.6],
            [0.60, 0.13, -0.58, 0.22, 0.15, 0.20, 0.8, 0.3, 0.2],
            [0.36, 0.10, -0.04, 0.18, 0.12, 0.20, 0.4, 1.1, 0.3],
            [0.32, 0.08,  0.30, 0.15, 0.10, 0.16, 0.1, 2.7, 0.5],
            [0.38, 0.09, -0.36, 0.16, 0.11, 0.15, 0.5, 0.8, 0.4],
            [0.22, 0.06,  0.12, 0.11, 0.07, 0.12, 0.2, 1.9, 0.2],
            [0.26, 0.05, -0.18, 0.10, 0.06, 0.11, 0.6, 0.5, 0.3],
        ];
        const rockGeo = new THREE.DodecahedronGeometry(1, 0);
        for (const [x, y, z, sx, sy, sz, rx, ry, rz] of rocks) {
            const rock = new THREE.Mesh(rockGeo, rockMat);
            rock.position.set(x, y, z);
            rock.scale.set(sx, sy, sz);
            rock.rotation.set(rx, ry, rz);
            rock.castShadow = true;
            rock.receiveShadow = true;
            tagInteractable(rock);
            entranceGroup.add(rock);
        }

        // Splintered mine-support beams wedged into the rubble
        const timbers = [
            // [x, y, z, w, h, d, rx, ry, rz]
            [0.68, 0.34,  0.22, 0.10, 0.08, 0.82,  0.42, -0.55,  0.38],
            [0.72, 0.26, -0.26, 0.09, 0.07, 0.74, -0.35,  0.48, -0.45],
            [0.44, 0.08,  0.04, 0.08, 0.06, 0.58,  0.08,  0.95,  0.12],
        ];
        for (const [x, y, z, w, h, d, rx, ry, rz] of timbers) {
            const beam = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), timberMat);
            beam.position.set(x, y, z);
            beam.rotation.set(rx, ry, rz);
            beam.castShadow = true;
            beam.receiveShadow = true;
            tagInteractable(beam);
            entranceGroup.add(beam);
        }
    }

    container.add(entranceGroup);
}

function addDroppedTorch(container, loader, col, row, rotY = 0, offsetX = 0, offsetZ = 0) {
    const torchGroup = new THREE.Group();
    torchGroup.position.set(col * CELL + offsetX, 0.25, row * CELL + offsetZ);
    torchGroup.rotation.y = rotY;

    // Add PointLight synchronously so NUM_POINT_LIGHTS is settled before first render
    const light = createVirtualPointLight(0xffaa00, 2.5, 4);
    light.position.set(0, 0.14, 0);
    torchGroup.add(light);
    container.add(torchGroup);

    const _spawnGen = _spawnGeneration;
    loader.load(asset('/items/torch.glb'), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.setScalar(0.35);

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isDroppedItem = true;
                child.userData.itemName = 'Torch';
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                child.userData.modelContainer = torchGroup;
                interactables.push(child);

                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });

        torchGroup.add(model);
    });
}

function addStairs(scene, loader, col, row, rotY = 0, scale = 0.7, offsetX = 0, offsetZ = 0) {
    loader.load(asset('/items/stairs-up.glb'), (gltf) => {
        const model = gltf.scene;
        if (typeof scale === 'number') {
            model.scale.setScalar(scale);
        } else {
            model.scale.set(scale.x ?? 0.7, scale.y ?? 0.7, scale.z ?? 0.7);
        }
        model.position.set(col * CELL + offsetX, 0.0, row * CELL + offsetZ);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });

        scene.add(model);
    });
}




export function spawnObjectsForLevel() {
    const level = window.currentLevel ?? 0;
    objects.length = 0; // clear logical array

    // Check if the minotaur (id 300) has been defeated — used to activate the egg portal
    const minotaur = monsters.find(m => m.id === 300);
    const minotaurDead = minotaur ? !minotaur.alive : false;

    // Build context object — passes all spawn helpers and current state flags to
    // per-level files so they stay completely decoupled from objects.js internals.
    const ctx = {
        group: objectsGroup,
        loader: _gltfLoader,
        // Spawn helpers
        addChest, addTreasurePile, addWeaponRack, addSpellCabinet, addShop,
        addCrystals, addBonePile, addDecoration, addBreakableProp, addInteractiveCauldron, addCrystalShrine, addHeroDoor,
        addPortal, addDisabledPortal, addPortcullis, addBossGateDecor, addKeyhole,
        addStatue, addPortalActivatorStatue, addPartyConfirmNPC, addDialogueNPC, addCustomNPC,
        addAnvil, addAlchemyWorkshop, addDroppedTorch, addCollapsedEntrance, addEtherealEgg, addStairs,
        addTrap1, addTrap, createWallButton, addArmourStand, addTrainingConsole, addPitLadder,
        addPlaque, addWallAlcove,
        // Level 1 state flags
        starterPortalEnabled: _state.starterPortalEnabled,
        starterGateOpened: _state.starterGateOpened,
        mummyGateOpened: _state.mummyGateOpened,
        mummyEscapeGateOpened: _state.mummyEscapeGateOpened,
        crystalShrineState: _state.crystalShrineState,
        level1HoleRoomSpawned: _state.level1HoleRoomSpawned,
        level1BtnPortcullisOpened: _state.level1BtnPortcullisOpened,
        level1OgrePortcullisOpened: _state.level1OgrePortcullisOpened,
        level1OgreGateLocked: _state.level1OgreGateLocked,
        isLevel1OgreDead: () => isBossKilled(1, 21),
        level1ShrineGateOpened: _state.level1ShrineGateOpened,
        level1SarcophagusRoomGateOpened: _state.level1SarcophagusRoomGateOpened,
        level1GoblinNorthDoorOpened: _state.level1GoblinNorthDoorOpened,
        level1GoblinSouthDoorOpened: _state.level1GoblinSouthDoorOpened,
        level1Goblin2WestDoorOpened: _state.level1Goblin2WestDoorOpened,
        level1Goblin2EastDoorOpened: _state.level1Goblin2EastDoorOpened,
        monsterNpcSaved: _state.monsterNpcSaved,
        stanceNpcDeparted: _state.stanceNpcDeparted,
        setStanceNpcDeparted: (val) => { _state.stanceNpcDeparted = val; },
        scrollNpcDeparted: _state.scrollNpcDeparted,
        setScrollNpcDeparted: (val) => { _state.scrollNpcDeparted = val; },
        crowRealmPortcullisOpened: _state.crowRealmPortcullisOpened,
        // Level 2 state flags
        level2PortcullisOpened: _state.level2PortcullisOpened,
        level2GiantPortcullisOpened: _state.level2GiantPortcullisOpened,
        level2WardenGateOpened: _state.level2WardenGateOpened,
        level2HoleClosed: _state.level2HoleClosed,
        // Level 3 state flags
        level3PortalEnabled: _state.level3PortalEnabled,
        // Level 4 state flags
        level4PortalEnabled: _state.level4PortalEnabled,
        minotaurDead,
        // Trial-gate state (schematic trials, level 50)
        openedTrialGates: _collections.openedTrialGates,
        // State setters (values written back to objects.js module scope)
        setStarterGate: (g) => { _starterGate = g; },
        setLevel1HoleRoomSpawned: (val) => { _state.level1HoleRoomSpawned = val; },
        // Shared refs for custom object loading code in level files
        interactables,
    };

    if (level === 0) spawnLevel0Objects(ctx);
    else if (level === 1) spawnLevel1Objects(ctx);
    else if (level === 2) spawnLevel2Objects(ctx);
    else if (level === 3) spawnLevel3Objects(ctx);
    else if (level === 4) spawnLevel4Objects(ctx);
    else if (level === 5) spawnLevel5Objects(ctx);
    else if (level === 50) spawnSchematicTrialsObjects(ctx);
    else if (level === CROW_REALM_LEVEL) spawnCrowRealmObjects(ctx);
    else if (level === FLAME_ZONE_LEVEL) spawnFlameZoneObjects(ctx);
    else if (level === ICE_ZONE_LEVEL) spawnIceZoneObjects(ctx);
    else if (level === 99) {
        // Arena – place 4 torches evenly around the edge
        addDroppedTorch(objectsGroup, _gltfLoader, 1, 1, 0);
        addDroppedTorch(objectsGroup, _gltfLoader, 1, 7, 0);
        addDroppedTorch(objectsGroup, _gltfLoader, 7, 1, 0);
        addDroppedTorch(objectsGroup, _gltfLoader, 7, 7, 0);
    }

    // Disperse 3D architectural wall dressing (pilasters, grates, chains, banners,
    // roots, rubble, and occasional flickering wall torches) across dungeon walls.
    populateLevelWallDressing(objectsGroup, _gltfLoader, level, {
        occupiedCells: _statueGridCells,
    });

    // Sparingly disperse ceiling chains/hooks, ceiling roots, and very sparse floor drains.
    populateLevelSurfaceDressing(objectsGroup, _gltfLoader, level, {
        occupiedCells: _statueGridCells,
    });

    // Re-spawn player-laid traps for this level (survives save/load).
    // addTrap itself skips cells already in disarmedTraps, so triggered laid
    // traps stay gone — but we also prune laidTraps on consume for clarity.
    for (const t of _collections.laidTraps) {
        if (t.level === level) {
            addTrap(t.type ?? 'trap1', objectsGroup, _gltfLoader, t.row, t.col, t.rotY ?? 0, null, t.element ?? null);
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
//  WALL BUTTON FACTORY
//  Single source of truth for every portcullis button in the dungeon.
//  To restyle all buttons at once, edit only this function.
//
//  protrusionDir  +1 = button face points east  (+X) or south (+Z)
//                 -1 = button face points west  (-X) or north (-Z)
//  userData       merged onto the interactive sphere (must include `target`)
//  axis           'x' (default, east/west wall) or 'z' (north/south wall)
//  opts           optional customization for special wall buttons:
//                 { modelPath, targetSize, hitRadius, offsetY, embedDepth,
//                   glowColor, glowIntensity, baseEmissive, baseEmissiveIntensity,
//                   accentLight: { color, intensity, distance } }
// ─────────────────────────────────────────────────────────────────────────────
function createWallButton(protrusionDir, userData, axis = 'x', opts = {}) {
    const group = new THREE.Group();
    const isCustomModel = Boolean(opts.modelPath);
    const hitRadius = opts.hitRadius ?? (isCustomModel ? 0.21 : 0.10);
    const offsetY = opts.offsetY ?? (isCustomModel ? -0.10 : -0.2);

    // ── Invisible interaction hitbox (available immediately for raycasting) ──
    const hitGeo = new THREE.SphereGeometry(hitRadius, 8, 6);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const btn = new THREE.Mesh(hitGeo, hitMat);
    const hitOffset = isCustomModel ? 0.06 : 0.04;
    if (axis === 'z') btn.position.z = protrusionDir * hitOffset;
    else btn.position.x = protrusionDir * hitOffset;
    btn.position.y = offsetY;

    // Container for custom 3D button visual so _animateButtonPress visibly depresses it
    const visualGroup = isCustomModel ? new THREE.Group() : null;
    if (visualGroup) {
        visualGroup.position.y = offsetY;
        group.add(visualGroup);
    }

    btn.userData = {
        isButton: true, animAxis: axis, animDir: protrusionDir, ...userData,
        pressTarget: visualGroup ?? btn,
        glowMeshes: [],
        ...(opts.glowColor !== undefined ? { glowColor: opts.glowColor } : {}),
        ...(opts.glowIntensity !== undefined ? { glowIntensity: opts.glowIntensity } : {}),
        ...(opts.baseEmissive !== undefined ? { baseEmissive: opts.baseEmissive } : {}),
        ...(opts.baseEmissiveIntensity !== undefined ? { baseEmissiveIntensity: opts.baseEmissiveIntensity } : {}),
        ...(opts.hoverScale !== undefined ? { hoverScale: opts.hoverScale } : {}),
    };
    interactables.push(btn);
    group.add(btn);

    // Optional subtle point light in front of a special boss button (flickers with boss gate lights)
    if (opts.accentLight) {
        const light = createVirtualPointLight(
            opts.accentLight.color ?? 0xff3416,
            opts.accentLight.intensity ?? 0.65,
            opts.accentLight.distance ?? 1.8,
            1.8
        );
        if (axis === 'z') light.position.set(0, offsetY, protrusionDir * 0.28);
        else light.position.set(protrusionDir * 0.28, offsetY, 0);
        group.add(light);
        if (opts.accentLight.bossGate !== false) {
            registerBossGateLight(light, {
                baseIntensity: opts.accentLight.intensity ?? 0.65,
                isSpill: false,
            });
        }
    }

    // ── Load GLB model asynchronously ──
    const gen = _spawnGeneration;
    _gltfLoader.load(asset(opts.modelPath ?? '/items/button.glb'), (gltf) => {
        if (gen !== _spawnGeneration) return;
        const model = gltf.scene;

        if (isCustomModel) {
            if (opts.modelRotX) model.rotation.x = opts.modelRotX;
            if (opts.modelRotY) model.rotation.y = opts.modelRotY;
            if (opts.modelRotZ) model.rotation.z = opts.modelRotZ;
            model.updateMatrixWorld(true);

            // Normalize scale to targetSize and align flat backplate (-Z) flush with wall
            const rawBox = new THREE.Box3().setFromObject(model);
            const rawSize = new THREE.Vector3();
            rawBox.getSize(rawSize);
            const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);
            const orientGroup = new THREE.Group();
            orientGroup.add(model);
            orientGroup.scale.setScalar((opts.targetSize ?? 0.38) / maxDim);
            orientGroup.updateMatrixWorld(true);

            const scaledBox = new THREE.Box3().setFromObject(orientGroup);
            const center = new THREE.Vector3();
            scaledBox.getCenter(center);
            const embedDepth = opts.embedDepth ?? 0.01;
            orientGroup.position.set(-center.x, -center.y, -scaledBox.min.z - embedDepth);

            // Orient +Z front relief outward along protrusionDir
            const rotGroup = new THREE.Group();
            if (axis === 'z' && protrusionDir === +1) rotGroup.rotation.y = 0;
            else if (axis === 'z' && protrusionDir === -1) rotGroup.rotation.y = Math.PI;
            else if (axis === 'x' && protrusionDir === +1) rotGroup.rotation.y = Math.PI / 2;
            else if (axis === 'x' && protrusionDir === -1) rotGroup.rotation.y = -Math.PI / 2;
            rotGroup.add(orientGroup);

            const glowMeshes = [];
            model.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                    if (child.material) {
                        const mats = Array.isArray(child.material) ? child.material : [child.material];
                        child.material = Array.isArray(child.material)
                            ? mats.map(m => m.clone())
                            : mats[0].clone();
                        const cloned = Array.isArray(child.material) ? child.material : [child.material];
                        if (opts.baseEmissive !== undefined) {
                            cloned.forEach(m => {
                                if (m.emissive !== undefined) {
                                    m.emissive.setHex(opts.baseEmissive);
                                    m.emissiveIntensity = opts.baseEmissiveIntensity ?? 0.3;
                                }
                            });
                        }
                    }
                    glowMeshes.push(child);
                }
            });

            btn.userData.glowMeshes = glowMeshes;
            visualGroup.add(rotGroup);
        } else {
            model.scale.setScalar(0.12);

            // Rotate model so the button face points in protrusionDir along the correct axis.
            // GLB default: assume button face points +Z.
            if (axis === 'z' && protrusionDir === +1) { /* default — faces south (+Z) */ }
            else if (axis === 'z' && protrusionDir === -1) model.rotation.y = Math.PI;
            else if (axis === 'x' && protrusionDir === +1) model.rotation.y = -Math.PI / 2;
            else if (axis === 'x' && protrusionDir === -1) model.rotation.y = Math.PI / 2;

            const glowMeshes = [];
            model.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                    glowMeshes.push(child);
                }
            });

            // Update hitbox userData with loaded glow meshes
            btn.userData.glowMeshes = glowMeshes;

            model.position.y = offsetY;
            group.add(model);
        }
    });

    return { group, btn };
}

function addPortcullis(scene, loader, col, row, rotY = 0, startOpen = false, opts = {}) {
    const isBossGate = Boolean(opts.isBossGate);
    const customModelPath = opts.modelPath ? asset(opts.modelPath) : null;
    const fitDoorway = Boolean(opts.fitDoorway);
    const closedY = opts.closedY ?? (fitDoorway ? 0 : 1.1);
    const openY = opts.openY ?? (fitDoorway ? WALL_H + 0.04 : 3.3);
    const portcullis = {
        name: 'Portcullis',
        path: customModelPath ?? asset('/items/Meshy_AI_Iron_Portcullis_0221184348_texture.glb'),
        gridRow: row,
        gridCol: col,
        x: col * CELL,
        z: row * CELL,
        isOpen: startOpen,
        isBossGate,
        isDoor: Boolean(opts.fitDoorway),
        closedY,
        openY,
    };
    // Sync map cell with portcullis state
    if (startOpen) {
        if (dungeonMap[row]?.[col] === CELL_PORTCULLIS) {
            dungeonMap[row][col] = CELL_FLOOR;
        }
    } else {
        if (dungeonMap[row]?.[col] !== undefined) {
            dungeonMap[row][col] = CELL_PORTCULLIS;
        }
    }
    const gen = _spawnGeneration;
    loader.load(portcullis.path, (gltf) => {
        if (gen !== _spawnGeneration) return;
        const model = gltf.scene;
        let rootObj = model;
        if (fitDoorway) {
            model.updateMatrixWorld(true);
            const rawBox = new THREE.Box3().setFromObject(model);
            const rawSize = new THREE.Vector3();
            rawBox.getSize(rawSize);
            const targetW = opts.doorWidth ?? (CELL * 1.03);
            const targetH = opts.doorHeight ?? (WALL_H * 1.02);
            const targetD = opts.doorDepth ?? 0.34;
            const sx = rawSize.x > 0.001 ? targetW / rawSize.x : 1;
            const sy = rawSize.y > 0.001 ? targetH / rawSize.y : 1;
            const sz = rawSize.z > 0.001 ? Math.min(targetD / rawSize.z, sx) : 1;
            model.scale.set(sx, sy, sz);
            model.updateMatrixWorld(true);
            const sBox = new THREE.Box3().setFromObject(model);
            const center = new THREE.Vector3();
            sBox.getCenter(center);
            model.position.set(-center.x, -sBox.min.y, -center.z);

            const holder = new THREE.Group();
            holder.add(model);
            holder.position.set(portcullis.x, startOpen ? openY : closedY, portcullis.z);
            holder.rotation.y = rotY;
            model.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                    if (child.material) {
                        const mats = Array.isArray(child.material) ? child.material : [child.material];
                        mats.forEach(mat => {
                            ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                                if (mat[mapName]) {
                                    mat[mapName].magFilter = THREE.LinearFilter;
                                    mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                    mat[mapName].anisotropy = 16;
                                }
                            });
                        });
                    }
                }
            });
            rootObj = holder;
        } else {
            model.scale.set(1.15, 0.9, 1.15);
            model.position.set(portcullis.x, startOpen ? openY : closedY, portcullis.z);
            model.rotation.y = rotY;
        }
        if (isBossGate) {
            // Darker, blood-rusted iron patina to distinguish boss gates from standard iron gates
            model.traverse((child) => {
                if (child.isMesh && child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    child.material = Array.isArray(child.material)
                        ? mats.map(m => m.clone())
                        : mats[0].clone();
                    const cloned = Array.isArray(child.material) ? child.material : [child.material];
                    cloned.forEach(m => {
                        if (m.color) m.color.multiply(new THREE.Color(0x88544a));
                        if (m.emissive) {
                            m.emissive.setHex(0x280604);
                            m.emissiveIntensity = 0.45;
                        }
                    });
                }
            });
        }
        scene.add(rootObj);
        portcullis.mesh = rootObj;
    });
    objects.push(portcullis);
    if (isBossGate) {
        registerMinimapMarker({ type: 'boss-portcullis', row, col, isBossDead: opts.isBossDead });
    } else {
        registerMinimapMarker({ type: 'portcullis', row, col });
    }
    return portcullis;
}

/**
 * Frames a boss portcullis with a horned ogre skull archway crest, flanking
 * crimson blood braziers with flickering firelight, and a deep-red spill light
 * radiating out from behind the iron bars.
 */
function addBossGateDecor(scene, loader, col, row, { isBossDead = false } = {}) {
    const gen = _spawnGeneration;
    const cx = col * CELL;
    const cz = row * CELL;

    // 1. Horned Ogre Skull Boss Gate Crest mounted high on the southern archway lintel
    loader.load(asset('/items/props/boss-gate-crest.glb'), (gltf) => {
        if (gen !== _spawnGeneration) return;
        const crest = gltf.scene;
        const box = new THREE.Box3().setFromObject(crest);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const targetSize = 0.56;
        crest.scale.setScalar(targetSize / maxDim);

        // Re-center after scaling
        const scaledBox = new THREE.Box3().setFromObject(crest);
        const center = new THREE.Vector3();
        scaledBox.getCenter(center);
        crest.position.set(cx - center.x, 1.68 - center.y, cz + 0.44 - center.z);
        crest.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = false;
                child.receiveShadow = true;
            }
        });
        scene.add(crest);
    });

    // 2. Flanking Blood Braziers tucked against the W & E corridor walls outside the gate
    const brazierOffsets = [-0.74, 0.74];
    for (const dx of brazierOffsets) {
        loader.load(asset('/items/props/blood-brazier.glb'), (gltf) => {
            if (gen !== _spawnGeneration) return;
            const brazier = gltf.scene;
            const box = new THREE.Box3().setFromObject(brazier);
            const size = new THREE.Vector3();
            box.getSize(size);
            const maxDim = Math.max(size.x, size.y, size.z, 0.001);
            const scale = 0.72 / maxDim;
            brazier.scale.setScalar(scale);

            const sBox = new THREE.Box3().setFromObject(brazier);
            brazier.position.set(cx + dx, -sBox.min.y, cz + 0.88);
            brazier.rotation.y = dx < 0 ? Math.PI * 0.25 : -Math.PI * 0.25;
            brazier.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                }
            });
            scene.add(brazier);
        });

        const brazierLight = createVirtualPointLight(
            isBossDead ? 0xff8c3a : 0xff3416,
            isBossDead ? 1.45 : 2.35,
            4.6,
            1.7
        );
        brazierLight.position.set(cx + dx * 0.92, 0.95, cz + 0.88);
        scene.add(brazierLight);
        registerBossGateLight(brazierLight, {
            baseIntensity: isBossDead ? 1.45 : 2.35,
            isSpill: false,
        });
    }

    // 3. Ominous crimson lair spill light just behind the iron bars
    const spillLight = createVirtualPointLight(
        isBossDead ? 0xff8844 : 0xd81e12,
        isBossDead ? 0.55 : 2.0,
        6.8,
        1.5
    );
    spillLight.position.set(cx, 1.18, cz - 0.85);
    scene.add(spillLight);
    registerBossGateLight(spillLight, {
        baseIntensity: isBossDead ? 0.55 : 2.0,
        isSpill: true,
    });
}

/**
 * Called on every player grid step from main.js.
 * Slams the Level 1 Ogre boss gate shut behind the party once they step into
 * the Ogre's chamber while the Ogre is still alive.
 */
export function checkBossGateStep() {
    if (window.currentLevel !== 1) return;
    if (!_state.level1OgrePortcullisOpened || _state.level1OgreGateLocked) return;
    if (isBossKilled(1, 21)) return;

    const inOgreChamber = player.gridRow >= 3 && player.gridRow <= 7
        && player.gridCol >= 3 && player.gridCol <= 7;
    if (!inOgreChamber) return;

    const ogreAlive = monsters.some(m => m.id === 21 && (m.level ?? 1) === 1 && m.alive);
    if (!ogreAlive) return;

    const p = objects.find(o => o.name === 'Portcullis' && o.gridRow === 8 && o.gridCol === 3);
    if (p && p.isOpen) {
        _state.level1OgreGateLocked = true;
        playBossGateSlam({
            camera: _camera,
            tweenGroup,
            portcullis: p,
            subtitle: 'The iron gate crashes shut behind you — there is no retreat!',
        });
        drawMinimap();
    }
}

/**
 * Called from monster.js when a boss is slain. Reopens any sealed boss gate
 * and calms the crimson braziers.
 */
export function onBossKilled(monster) {
    if (!monster) return;
    if ((monster.level ?? 1) === 1 && monster.id === 21) {
        _state.level1OgreGateLocked = false;
        _state.level1OgrePortcullisOpened = true;
        const p = objects.find(o => o.name === 'Portcullis' && o.gridRow === 8 && o.gridCol === 3);
        unlockBossGateOnVictory({
            tweenGroup,
            portcullis: p,
            bossName: 'The Two-Headed Ogre',
        });
        drawMinimap();
    }
}

function addKeyhole(scene, loader, col, row, rotY, offsetX = 0, offsetZ = 0, targetRow = null, targetCol = null, requiredKey = 'Bronze Key') {
    loader.load(asset('/items/keyhole.glb'), (gltf) => {
        const model = gltf.scene;
        model.scale.setScalar(0.2); // half the previous size (0.4)
        model.position.set(col * CELL + offsetX, 0.95, row * CELL + offsetZ);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isKeyhole = true;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                // Which portcullis does it open? If not specified, open the one on its own cell
                child.userData.targetRow = targetRow !== null ? targetRow : row;
                child.userData.targetCol = targetCol !== null ? targetCol : col;
                child.userData.requiredKey = requiredKey;
                interactables.push(child);

                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });

        scene.add(model);
    });
}

export function spawnArenaPortal(row, col) {
    addPortal(objectsGroup, _gltfLoader, col, row, 0, 0, 0, 0, null, null, null, true);
}

const _alcoveIconLoader = new THREE.TextureLoader();
const _alcoveIconTexCache = new Map();

function _getAlcoveIconTexture(iconPath) {
    if (_alcoveIconTexCache.has(iconPath)) return _alcoveIconTexCache.get(iconPath);
    const tex = _alcoveIconLoader.load(asset(iconPath));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    _alcoveIconTexCache.set(iconPath, tex);
    return tex;
}

/**
 * Carves a recessed stone wall alcove into the wall bordering floor cell
 * `(row, col)` on `face` ('north' | 'south' | 'east' | 'west') and populates
 * its stone shelf with interactive items.
 *
 * - Clicking an item on the shelf picks it up directly into party inventory.
 * - Clicking the alcove opening opens the container modal so items can also
 *   be inspected or deposited back onto the shelf.
 */
export function addWallAlcove(container, col, row, face, contents = [], opts = {}) {
    const mapScene = container.parent ?? container;
    const metrics = carveWallAlcove(mapScene, row, col, face, opts);
    if (!metrics) return null;

    const persistenceKey = `${window.currentLevel ?? 0},alcove,${row},${col},${face}`;
    let liveContents;
    if (_containerContentsPersistence[persistenceKey] !== undefined) {
        liveContents = _containerContentsPersistence[persistenceKey];
    } else {
        liveContents = Array.isArray(contents) ? [...contents] : [];
        _containerContentsPersistence[persistenceKey] = liveContents;
    }

    // Anchor at the exterior wall face so wall-dressing automatically avoids it
    const alcoveGroup = new THREE.Group();
    alcoveGroup.name = `wall-alcove:${row},${col}:${face}`;
    alcoveGroup.position.set(metrics.faceCenterWorld.x, 0, metrics.faceCenterWorld.z);
    container.add(alcoveGroup);

    // Local coordinates relative to alcoveGroup:
    // +Z is outward into the room, -Z is deeper into the carved recess.
    const localRotY = metrics.facingRotY;
    const innerGroup = new THREE.Group();
    innerGroup.rotation.y = localRotY;
    alcoveGroup.add(innerGroup);

    const shelfY = metrics.shelfY;
    const shelfZ = -metrics.depth * 0.46;

    // Subtle warm accent light aimed low across the shelf & items (not blowing out the arch ceiling)
    const accentLight = createVirtualPointLight(0xffe0aa, 0.38, 1.35, 1.8);
    accentLight.position.set(0, shelfY + 0.24, shelfZ + 0.16);
    innerGroup.add(accentLight);

    // Backing hitbox covering the recessed opening (opens container modal on click)
    const hitGeo = new THREE.BoxGeometry(metrics.openW, metrics.openH, metrics.depth);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(0, shelfY + metrics.openH / 2, -metrics.depth / 2);
    innerGroup.add(hitMesh);

    const itemsGroup = new THREE.Group();
    innerGroup.add(itemsGroup);
    let spawnedSprites = [];

    const syncVisuals = () => {
        // Remove previous item sprites from interactables and scene
        for (const sp of spawnedSprites) {
            const idx = interactables.indexOf(sp);
            if (idx !== -1) interactables.splice(idx, 1);
            if (sp.material) sp.material.dispose();
        }
        spawnedSprites = [];
        while (itemsGroup.children.length > 0) {
            const ch = itemsGroup.children.pop();
            if (ch.isMesh && ch.geometry && !ch.userData?._sharedGeo) ch.geometry.dispose();
        }

        // Collect up to 3 non-null items to display side-by-side on the shelf
        const visibleEntries = [];
        for (let i = 0; i < liveContents.length; i++) {
            if (liveContents[i] != null) {
                visibleEntries.push({ entry: liveContents[i], slotIdx: i });
                if (visibleEntries.length >= 3) break;
            }
        }

        accentLight.intensity = visibleEntries.length > 0 ? 0.38 : 0.10;

        const layoutsByCount = {
            1: [{ x: 0, z: 0 }],
            2: [{ x: -0.18, z: 0.025 }, { x: 0.18, z: -0.02 }],
            3: [{ x: -0.25, z: 0.02 }, { x: 0, z: -0.03 }, { x: 0.25, z: 0.025 }],
        };
        const layout = layoutsByCount[visibleEntries.length] ?? [];

        visibleEntries.forEach(({ entry, slotIdx }, visIdx) => {
            const itemName = typeof entry === 'string' ? entry : entry.name;
            const itemDef = getItemDef(itemName);
            const iconPath = itemDef?.icon || (itemName === 'Gold Coins' ? '/icons/loot/gold_coins.webp' : null);
            const slotPos = layout[visIdx] ?? { x: 0, z: 0 };
            const xOff = slotPos.x;
            const zPos = shelfZ + slotPos.z;

            // Grounding contact shadow directly on the stone shelf slab
            const shadow = createBlobShadow(0.16);
            shadow.position.set(xOff, shelfY + 0.005, zPos);
            itemsGroup.add(shadow);

            const spriteSize = visibleEntries.length === 3 ? 0.26 : 0.30;
            const spriteMat = iconPath
                ? new THREE.SpriteMaterial({
                    map: _getAlcoveIconTexture(iconPath),
                    transparent: true,
                    alphaTest: 0.15,
                    depthWrite: true,
                })
                : new THREE.SpriteMaterial({ color: 0xffd27d });

            const sprite = new THREE.Sprite(spriteMat);
            sprite.scale.set(spriteSize, spriteSize, 1);
            // Seat slightly below half-height to compensate for transparent bottom padding in item icons
            sprite.position.set(xOff, shelfY + spriteSize * 0.43, zPos);
            sprite.userData = {
                isAlcoveItem: true,
                gridRow: row,
                gridCol: col,
                face,
                slotIdx,
                itemName,
                contents: liveContents,
                persistenceKey,
                syncVisuals,
            };
            itemsGroup.add(sprite);
            interactables.push(sprite);
            spawnedSprites.push(sprite);
        });

        opts.onContentsChange?.(liveContents);
    };

    hitMesh.userData = {
        isWallAlcove: true,
        gridRow: row,
        gridCol: col,
        face,
        title: opts.title ?? 'Wall Alcove',
        contents: liveContents,
        persistenceKey,
        syncVisuals,
    };
    interactables.push(hitMesh);

    syncVisuals();
    return { group: alcoveGroup, hitMesh, syncVisuals };
}

// Wall-mounted plaque: a weathered stone slab with text chiselled into it.
// The "engraved" look is faked by drawing the title twice — a dark offset
// below-right (the shadowed pit of the chisel cut) and a faint highlight
// above-left (where light catches the upper edge of the cut).
function addPlaque(scene, col, row, rotY, offsetX, offsetZ, title) {
    // Two canvases: one is the stone (RGB+alpha, edges feathered), the other
    // is a wider drop-shadow halo behind it that fades into the wall.
    const W = 640, H = 256;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Margin of empty pixels around the slab so the shadow has room to fall off.
    const PAD = 64;
    const slabX = PAD, slabY = PAD;
    const slabW = W - PAD * 2, slabH = H - PAD * 2;
    const slabCX = slabX + slabW / 2, slabCY = slabY + slabH / 2;

    // --- Drop shadow halo (drawn first, behind everything) ---
    // Soft elliptical darkening offset slightly down/right.
    const shadowGrad = ctx.createRadialGradient(
        slabCX + 6, slabCY + 8, Math.min(slabW, slabH) * 0.2,
        slabCX + 6, slabCY + 8, Math.max(slabW, slabH) * 0.85
    );
    shadowGrad.addColorStop(0, 'rgba(0,0,0,0.55)');
    shadowGrad.addColorStop(0.6, 'rgba(0,0,0,0.18)');
    shadowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shadowGrad;
    ctx.fillRect(0, 0, W, H);

    // --- Build the slab on an offscreen canvas, then blit it through a
    //     feathered alpha mask so the edges fade into the wall texture. ---
    const slab = document.createElement('canvas');
    slab.width = slabW; slab.height = slabH;
    const sctx = slab.getContext('2d');

    // Mottled stone fill
    const bg = sctx.createRadialGradient(slabW / 2, slabH / 2, 30, slabW / 2, slabH / 2, slabW / 1.3);
    bg.addColorStop(0, '#6e6657');
    bg.addColorStop(1, '#3a342b');
    sctx.fillStyle = bg;
    sctx.fillRect(0, 0, slabW, slabH);

    // Per-pixel grain
    const img = sctx.getImageData(0, 0, slabW, slabH);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
        const n = (Math.random() - 0.5) * 40;
        d[i] = Math.max(0, Math.min(255, d[i] + n));
        d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
    sctx.putImageData(img, 0, 0);

    // Cracks
    sctx.strokeStyle = 'rgba(20,15,10,0.55)';
    for (let i = 0; i < 6; i++) {
        sctx.lineWidth = 0.5 + Math.random() * 1.2;
        sctx.beginPath();
        let x = Math.random() * slabW;
        let y = Math.random() * slabH;
        sctx.moveTo(x, y);
        const segs = 3 + Math.floor(Math.random() * 4);
        for (let s = 0; s < segs; s++) {
            x += (Math.random() - 0.5) * 90;
            y += (Math.random() - 0.5) * 30;
            sctx.lineTo(x, y);
        }
        sctx.stroke();
    }

    // Moss / lichen blobs
    for (let i = 0; i < 4; i++) {
        sctx.fillStyle = `rgba(${40 + Math.random() * 30},${50 + Math.random() * 25},${30 + Math.random() * 20},${0.12 + Math.random() * 0.15})`;
        sctx.beginPath();
        const cx = Math.random() * slabW;
        const cy = Math.random() * slabH;
        const r = 20 + Math.random() * 40;
        sctx.ellipse(cx, cy, r, r * (0.5 + Math.random() * 0.5), Math.random() * Math.PI, 0, Math.PI * 2);
        sctx.fill();
    }

    // Chiselled title
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.font = '700 52px "Trajan Pro", "Cinzel", Georgia, serif';
    const tcx = slabW / 2, tcy = slabH / 2;
    sctx.fillStyle = 'rgba(8,6,4,0.88)';
    sctx.fillText(title, tcx + 2, tcy + 2);
    sctx.fillStyle = 'rgba(15,12,8,0.55)';
    sctx.fillText(title, tcx + 1, tcy + 1);
    sctx.globalCompositeOperation = 'lighter';
    sctx.fillStyle = 'rgba(190,178,148,0.18)';
    sctx.fillText(title, tcx - 1, tcy - 1);
    sctx.globalCompositeOperation = 'source-over';

    // Vignette darkening toward the slab edges
    const vignette = sctx.createRadialGradient(slabW / 2, slabH / 2, slabH * 0.3, slabW / 2, slabH / 2, slabW * 0.65);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.55)');
    sctx.fillStyle = vignette;
    sctx.fillRect(0, 0, slabW, slabH);

    // Nail / rivet marks in each corner — small dark pit + bright glint
    const drawNail = (nx, ny) => {
        // dark pit
        sctx.fillStyle = 'rgba(10,7,4,0.9)';
        sctx.beginPath();
        sctx.arc(nx, ny, 5, 0, Math.PI * 2);
        sctx.fill();
        // wider soft shadow ring
        sctx.fillStyle = 'rgba(0,0,0,0.35)';
        sctx.beginPath();
        sctx.arc(nx, ny, 8, 0, Math.PI * 2);
        sctx.fill();
        // metal head glint (upper-left)
        sctx.fillStyle = 'rgba(180,160,130,0.8)';
        sctx.beginPath();
        sctx.arc(nx - 1.2, ny - 1.2, 1.6, 0, Math.PI * 2);
        sctx.fill();
    };
    const nm = 22; // corner inset
    drawNail(nm, nm);
    drawNail(slabW - nm, nm);
    drawNail(nm, slabH - nm);
    drawNail(slabW - nm, slabH - nm);

    // --- Composite slab onto main canvas with a feathered alpha mask so the
    //     edges blend into the wall rather than ending in a hard rectangle. ---
    // Build the mask on a temp canvas: irregular blobby shape + radial fade.
    const mask = document.createElement('canvas');
    mask.width = slabW; mask.height = slabH;
    const mctx = mask.getContext('2d');
    // Slightly irregular rounded-rect outline for the slab silhouette
    mctx.fillStyle = '#fff';
    mctx.beginPath();
    const r = 14;
    const points = [
        [r + Math.random() * 6, Math.random() * 4],
        [slabW - r - Math.random() * 6, Math.random() * 4],
        [slabW - Math.random() * 4, r + Math.random() * 6],
        [slabW - Math.random() * 4, slabH - r - Math.random() * 6],
        [slabW - r - Math.random() * 6, slabH - Math.random() * 4],
        [r + Math.random() * 6, slabH - Math.random() * 4],
        [Math.random() * 4, slabH - r - Math.random() * 6],
        [Math.random() * 4, r + Math.random() * 6],
    ];
    mctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) mctx.lineTo(points[i][0], points[i][1]);
    mctx.closePath();
    mctx.fill();

    // Multiply by a radial fade so corners fall off softly
    mctx.globalCompositeOperation = 'destination-in';
    const fade = mctx.createRadialGradient(slabW / 2, slabH / 2, slabH * 0.35, slabW / 2, slabH / 2, slabW * 0.55);
    fade.addColorStop(0, 'rgba(255,255,255,1)');
    fade.addColorStop(0.7, 'rgba(255,255,255,0.9)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    mctx.fillStyle = fade;
    mctx.fillRect(0, 0, slabW, slabH);
    mctx.globalCompositeOperation = 'source-over';

    // Apply the mask to the slab canvas
    sctx.globalCompositeOperation = 'destination-in';
    sctx.drawImage(mask, 0, 0);
    sctx.globalCompositeOperation = 'source-over';

    // Blit the masked slab on top of the shadow halo
    ctx.drawImage(slab, slabX, slabY);

    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 16;

    // Plane covers the whole canvas (including shadow padding); the alpha
    // outside the slab fades into the wall texture behind it.
    const plaqueW = 0.78, plaqueH = 0.31;
    const geo = new THREE.PlaneGeometry(plaqueW, plaqueH);
    const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 1.0,
        metalness: 0.0,
        transparent: true,
        alphaTest: 0.01,
        depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(col * CELL + offsetX, 1.15, row * CELL + offsetZ);
    mesh.rotation.y = rotY;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    // Render slightly in front of the wall to avoid z-fighting at this offset.
    mesh.renderOrder = 1;
    scene.add(mesh);
}

export function addPortal(scene, loader, col, row, targetLevel, rotY = 0, offsetX = 0, offsetZ = 0, targetRow = null, targetCol = null, targetFacing = null, isArenaExit = false) {
    registerMinimapMarker({ type: 'portal', row, col });
    // Add PointLight synchronously so NUM_POINT_LIGHTS is settled before first render
    const light = createVirtualPointLight(0x0088ff, 4, 4);
    light.position.set(col * CELL + offsetX, 0.6, row * CELL + offsetZ);
    scene.add(light);

    const _spawnGen = _spawnGeneration;
    loader.load(asset('/items/Meshy_AI_Blue_Portal_0222102604_texture.glb'), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.setScalar(0.7);
        model.position.set(col * CELL + offsetX, 0.6, row * CELL + offsetZ);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = false;
                child.userData = {}; // Ensure a clean, isolated userData on the clone
                child.userData.isPortal = true;
                child.userData.targetLevel = targetLevel;
                child.userData.targetRow = targetRow;
                child.userData.targetCol = targetCol;
                child.userData.targetFacing = targetFacing;
                child.userData.isArenaExit = isArenaExit;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                interactables.push(child);

                console.log(`Antigravity: Portal spawned at col=${col} row=${row} -> Level ${targetLevel}`);

                // Ensure smooth texture filtering
                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });

        scene.add(model);
    });
}

function addDisabledPortal(scene, loader, col, row, rotY = 0, offsetX = 0, offsetZ = 0, tag = 'default') {
    loader.load(asset('/items/disabled-portal.glb'), (gltf) => {
        const model = gltf.scene.clone(); // Clone to avoid shared userData with other disabled portals
        model.scale.setScalar(0.7);
        model.position.set(col * CELL + offsetX, 0.6, row * CELL + offsetZ);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = false;
                child.userData.isDisabledPortal = true;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                interactables.push(child);
            }
        });

        scene.add(model);
        if (tag === 'level3') {
            _level3DisabledPortalMesh = model;
        } else if (tag === 'level4') {
            _level4DisabledPortalMesh = model;
        } else {
            _disabledPortalMesh = model;
        }
    });
}

function _applyEggGlow(model, contents) {
    if (!model) return;
    const crystal = contents ? contents.find(c => c != null) : null;
    let emissiveColor = null;
    if (crystal === 'Red Crystal')       emissiveColor = new THREE.Color(1.0, 0.15, 0.05);
    else if (crystal === 'Blue Crystal') emissiveColor = new THREE.Color(0.05, 0.3, 1.0);

    model.traverse(child => {
        if (!child.isMesh || !child.material) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach(m => {
            if (!('emissive' in m)) return;
            if (emissiveColor) {
                m.emissive.copy(emissiveColor);
                m.emissiveIntensity = 0.7;
            } else {
                m.emissive.set(0, 0, 0);
                m.emissiveIntensity = 0;
            }
        });
    });
}

function addPortalActivatorStatue(scene, loader, col, row, rotY = 0, scale = 0.45, initialContents = ['Red Crystal'], offsetX = 0, offsetZ = 0) {
    _statueGridCells.add(`${row},${col}`); // block player movement through this cell
    // Prefix with "statue:" so eggs/shrines never collide with a chest sharing
    // the same grid cell (e.g. the chest + Blue Crystal egg at L2 col 28 row 32).
    const persistenceKey = `statue:${window.currentLevel},${col},${row}`;
    let contents = [...initialContents];
    if (_containerContentsPersistence[persistenceKey]) {
        contents = _containerContentsPersistence[persistenceKey];
    }
    _containerContentsPersistence[persistenceKey] = contents;
    const _spawnGen = _spawnGeneration;
    loader.load(asset('/items/containers/ethereal_egg.glb'), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.setScalar(scale);
        model.position.set(col * CELL + offsetX, 0.02, row * CELL + offsetZ);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isPortalActivatorStatue = true;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                child.userData.contents = contents;
                child.userData.persistenceKey = persistenceKey;
                child.userData.eggModel = model;
                interactables.push(child);
            }
        });

        _applyEggGlow(model, contents);
        scene.add(model);
    });
}

let _arcaneGlowTex = null;
function _getArcaneGlowTexture() {
    if (_arcaneGlowTex) return _arcaneGlowTex;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0,    'rgba(176, 152, 255, 0.45)');
    g.addColorStop(0.35, 'rgba(116, 168, 255, 0.22)');
    g.addColorStop(0.7,  'rgba(92, 118, 235, 0.07)');
    g.addColorStop(1,    'rgba(70, 90, 210, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    _arcaneGlowTex = new THREE.CanvasTexture(c);
    return _arcaneGlowTex;
}

/**
 * Attach a faint, gently pulsing arcane glow (soft point light, ground aura
 * disc, and slow-drifting violet/blue motes) as a child of a wizard NPC model
 * so it moves, scales, and despawns cleanly with the NPC.
 */
function _attachArcaneWizardGlow(model) {
    const invScale = 1 / (model.scale.x || 1);
    const auraGroup = new THREE.Group();
    auraGroup.scale.setScalar(invScale);

    // 1. Faint pulsing arcane point light (virtual — served by light pool)
    const light = createVirtualPointLight(0x8c78ff, 1.2, 4.2, 1.8);
    light.position.set(0, 1.05, 0.15);
    auraGroup.add(light);

    // 2. Soft breathing ground aura disc
    const tex = _getArcaneGlowTexture();
    const discMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
    });
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), discMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.03;
    auraGroup.add(disc);

    // 3. Subtle floating arcane motes orbiting slowly upward around the wizard
    const count = 12;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const radii = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        phases[i] = (i / count) * Math.PI * 2;
        radii[i] = 0.34 + (i % 3) * 0.12;
        positions[i * 3]     = Math.cos(phases[i]) * radii[i];
        positions[i * 3 + 1] = 0.25 + (i / count) * 1.25;
        positions[i * 3 + 2] = Math.sin(phases[i]) * radii[i];
    }
    const ptsGeo = new THREE.BufferGeometry();
    ptsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const ptsMat = new THREE.PointsMaterial({
        map: tex,
        color: 0xb8a8ff,
        size: 0.16,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    const motes = new THREE.Points(ptsGeo, ptsMat);
    auraGroup.add(motes);

    disc.onBeforeRender = () => {
        const t = performance.now() * 0.0014;
        light.intensity = 1.15 + Math.sin(t) * 0.28;
        discMat.opacity = 0.45 + Math.sin(t * 0.9) * 0.14;
        const posAttr = ptsGeo.attributes.position;
        for (let i = 0; i < count; i++) {
            const ang = phases[i] + t * 0.45;
            const y = 0.2 + ((t * 0.22 + i / count) % 1) * 1.35;
            posAttr.setXYZ(i, Math.cos(ang) * radii[i], y, Math.sin(ang) * radii[i]);
        }
        posAttr.needsUpdate = true;
    };

    model.add(auraGroup);
}

export function addShop(scene, loader, col, row, rotY = 0, offsetX = 0, offsetZ = 0, shopType = 'weapons', modelPath = null, options = {}) {
    _shopGridCells.add(`${row},${col}`); // block player movement through this cell
    registerMinimapMarker({ type: 'merchant', shopType, row, col });

    let mixer = null;
    let idleAction = null;
    let greetingAction = null;
    let audioIndex = 0;
    let greetingPlayed = false;

    const greetingCallback = (options.greetingAudio?.length || options.greetingModel) ? () => {
        if (options.playOnce && greetingPlayed) return;
        greetingPlayed = true;

        if (options.greetingAudio?.length) {
            if (!isNpcDialoguePlaying(row, col)) {
                playNpcDialogue(row, col, options.greetingAudio[audioIndex % options.greetingAudio.length]);
                audioIndex++;
            }
        }
        if (mixer && idleAction && greetingAction) {
            idleAction.stop();
            greetingAction.reset().play();
        }
        if (typeof options.onGreeting === 'function') {
            try { options.onGreeting(); } catch (e) { console.warn('[shop] onGreeting failed:', e); }
        }
    } : null;

    if (options.questNpcId) {
        _npcGestureTriggers.set(options.questNpcId, () => {
            if (mixer && idleAction && greetingAction) {
                idleAction.stop();
                greetingAction.reset().play();
                return true;
            }
            return false;
        });
    }

    const shopGroup = new THREE.Group();
    shopGroup.position.set(col * CELL + offsetX, 0, row * CELL + offsetZ);
    shopGroup.rotation.y = rotY;

    // Solid invisible click hitbox covering the NPC torso/silhouette so clicks
    // always register reliably — even before the async GLB finishes loading or
    // if a raycast fires before the first render updates SkinnedMesh bones.
    const hitGeo = new THREE.BoxGeometry(0.9, 1.7, 0.9);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(0, 0.85, 0);
    hitMesh.userData.isShop = true;
    hitMesh.userData.shopType = shopType;
    hitMesh.userData.gridRow = row;
    hitMesh.userData.gridCol = col;
    if (options.questNpcId) hitMesh.userData.questNpcId = options.questNpcId;
    if (greetingCallback) hitMesh.userData.greetingCallback = greetingCallback;
    shopGroup.add(hitMesh);

    const _mBlob = createBlobShadow(0.5);
    _mBlob.position.set(0, 0.05, 0);
    shopGroup.add(_mBlob);

    scene.add(shopGroup);
    shopGroup.updateMatrixWorld(true);
    interactables.push(hitMesh);

    const _spawnGen = _spawnGeneration;
    loader.load(asset(modelPath ?? '/npcs/merchant1/merchant-idle.glb'), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.setScalar(options.scale ?? 0.5);

        if (gltf.animations && gltf.animations.length > 0) {
            mixer = new THREE.AnimationMixer(model);
            idleAction = mixer.clipAction(gltf.animations[0]);
            idleAction.play();
            mixer.update(0);
            _mixers.push(mixer);
        }

        if (options.greetingModel && mixer) {
            loader.load(asset(options.greetingModel), (greetGltf) => {
                if (_spawnGen !== _spawnGeneration) return;
                if (greetGltf.animations && greetGltf.animations.length > 0) {
                    greetingAction = mixer.clipAction(greetGltf.animations[0]);
                    greetingAction.setLoop(THREE.LoopOnce, 1);
                    greetingAction.clampWhenFinished = true;
                    mixer.addEventListener('finished', (e) => {
                        if (e.action === greetingAction) {
                            greetingAction.stop();
                            if (idleAction) idleAction.reset().play();
                        }
                    });
                }
            });
        }

        if (shopType === 'scrolls' || (modelPath && modelPath.includes('scroll-merchant'))) {
            _attachArcaneWizardGlow(model);
        }

        // Mount into the scene and update world/bone matrices BEFORE registering
        // meshes in `interactables` so an early raycast cannot poison a
        // SkinnedMesh's cached boundingSphere with identity bone matrices.
        shopGroup.add(model);
        shopGroup.updateMatrixWorld(true);

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.frustumCulled = false;
                child.userData.isShop = true;
                child.userData.shopType = shopType;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                if (options.questNpcId) child.userData.questNpcId = options.questNpcId;
                if (greetingCallback) child.userData.greetingCallback = greetingCallback;
                if (child.isSkinnedMesh) {
                    child.boundingSphere = null;
                    child.computeBoundingSphere();
                }
                interactables.push(child);

                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });
    });
}





export function addWeaponRack(scene, loader, col, row, rotY, offsetX = 0, offsetZ = 0, contents = []) {
    _registerContainerCameraOffset(col, row, rotY, offsetX, offsetZ, { preferOffset: true });
    const persistenceKey = `rack:${window.currentLevel},${col},${row}`;
    if (_containerContentsPersistence[persistenceKey]) {
        contents = _containerContentsPersistence[persistenceKey];
    }
    _containerContentsPersistence[persistenceKey] = contents;
    registerMinimapMarker({
        type: 'rack',
        row,
        col,
        isEmpty: () => {
            const arr = _containerContentsPersistence[persistenceKey];
            return !Array.isArray(arr) || !arr.some(Boolean);
        },
    });
    const _spawnGen = _spawnGeneration;
    loader.load(asset('/items/weapon-rack.glb'), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.setScalar(0.46);
        model.position.set(col * CELL + offsetX, 0.02, row * CELL + offsetZ);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isWeaponRack = true;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                child.userData.contents = contents;
                child.userData.persistenceKey = persistenceKey;
                interactables.push(child);

                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });

        scene.add(model);
    });
}

export function addSpellCabinet(scene, loader, col, row, rotY, offsetX = 0, offsetZ = 0, contents = []) {
    _registerContainerCameraOffset(col, row, rotY, offsetX, offsetZ, { preferOffset: true });
    const persistenceKey = `cabinet:${window.currentLevel},${col},${row}`;
    if (_containerContentsPersistence[persistenceKey]) {
        contents = _containerContentsPersistence[persistenceKey];
    }
    _containerContentsPersistence[persistenceKey] = contents;
    registerMinimapMarker({
        type: 'cabinet',
        row,
        col,
        isEmpty: () => {
            const arr = _containerContentsPersistence[persistenceKey];
            return !Array.isArray(arr) || !arr.some(Boolean);
        },
    });
    const _spawnGen = _spawnGeneration;
    loader.load(asset('/items/spell-cabinet.glb'), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.setScalar(0.7);
        model.position.set(col * CELL + offsetX, 0.0, row * CELL + offsetZ);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isSpellCabinet = true;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                child.userData.contents = contents;
                child.userData.persistenceKey = persistenceKey;
                interactables.push(child);

                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });

        scene.add(model);
    });
}

function addCrystals(scene, loader, col, row, rotY, offsetX = 0) {
    _statueGridCells.add(`${row},${col}`);
    registerMinimapMarker({ type: 'crystal', row, col });

    // Add mystical light synchronously so NUM_POINT_LIGHTS is settled before first render
    const light = createVirtualPointLight(0x00ffff, 5, 3);
    light.position.set(col * CELL + offsetX, 0.3, row * CELL);
    scene.add(light);

    const _spawnGen = _spawnGeneration;
    loader.load(asset('/items/Meshy_AI_Crystals_0221193313_texture.glb'), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.setScalar(0.7);
        // Positioned at 0.0 to touch the floor
        model.position.set(col * CELL + offsetX, 0.0, row * CELL);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isCrystal = true;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                child.userData.light = light; // Store light reference for animation
                interactables.push(child);

                if (child.material) {
                    // Give them a nice cyan mystical glow
                    child.material.emissive = new THREE.Color(0x00ffff);
                    child.material.emissiveIntensity = 0.5;

                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });

        scene.add(model);
    });
}

function addEtherealEgg(scene, loader, col, row, rotY = 0, isActive = false, targetLevel = 4, targetRow = null, targetCol = null, decorative = false, targetFacing = null) {
    _statueGridCells.add(`${row},${col}`);

    // Active eggs glow gold (portal to next level); inactive glow purple (restore)
    const lightColor = isActive ? 0xffaa00 : 0xff00ff;
    const pulseMax = isActive ? 12 : 8;
    const emissiveColor = isActive ? 0xaa6600 : 0xaa00aa;

    // Add PointLight synchronously so NUM_POINT_LIGHTS is settled before first render
    const light = createVirtualPointLight(lightColor, 4, 3);
    light.position.set(col * CELL, 0.3, row * CELL);
    scene.add(light);

    // Pulsing light effect
    new Tween({ i: 4 })
        .to({ i: pulseMax }, 1500)
        .easing(Easing.Quadratic.InOut)
        .yoyo(true)
        .repeat(Infinity)
        .onUpdate((o) => { light.intensity = o.i; })
        .start();

    const _spawnGen = _spawnGeneration;
    loader.load(asset('/items/containers/ethereal_egg.glb'), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.setScalar(0.5);
        // Put it on the floor
        model.position.set(col * CELL, 0.0, row * CELL);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                if (child.material) {
                    child.material.emissive = new THREE.Color(emissiveColor);
                    child.material.emissiveIntensity = 0.3;
                }
                // Always register for raycasting so hover cursor works regardless of
                // when the minotaur dies — activation is checked at click time.
                child.userData.isEgg = true;
                child.userData.isActive = isActive;
                child.userData.decorative = decorative;
                child.userData.targetLevel = targetLevel;
                child.userData.targetFacing = targetFacing;
                child.userData.targetRow = targetRow;
                child.userData.targetCol = targetCol;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                interactables.push(child);
            }
        });

        scene.add(model);
    });
}

function addAlchemyWorkshop(scene, loader, col, row, rotY = 0, offsetX = 0, offsetZ = 0, interactive = true) {
    if (interactive) registerMinimapMarker({ type: 'alchemy', row, col });
    const unlockedInitially = !interactive || isQuestCompleted('alchemy-workshop-repair');
    // Add alchemical glow synchronously so NUM_POINT_LIGHTS is settled before first render
    const light = createVirtualPointLight(0x44ff44, unlockedInitially ? 3 : 0, 4);
    light.position.set(col * CELL + offsetX, 1.2, row * CELL + offsetZ);
    scene.add(light);

    const station = interactive ? {
        light,
        action: null,
        baseLightIntensity: 3,
        origMaterials: new Map(),
    } : null;
    if (station) _alchemyStation = station;

    const _spawnGen = _spawnGeneration;
    loader.load(asset('/items/Alchemy_Workshop.glb'), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.setScalar(0.7);
        model.position.set(col * CELL + offsetX, 0.0, row * CELL + offsetZ);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                if (interactive) {
                    child.userData.isAlchemyWorkshop = true;
                    child.userData.gridRow = row;
                    child.userData.gridCol = col;
                    interactables.push(child);
                }

                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });

        if (gltf.animations && gltf.animations.length > 0) {
            const mixer = new THREE.AnimationMixer(model);
            const action = mixer.clipAction(gltf.animations[0]);
            action.play();
            if (station) station.action = action;
            _mixers.push(mixer);
        }

        if (station) {
            _captureStationMaterials(model, station.origMaterials);
            _applyStationVisualState(station, isQuestCompleted('alchemy-workshop-repair'));
        }

        const _alchBlob = createBlobShadow(0.7);
        _alchBlob.position.set(model.position.x, 0.015, model.position.z);
        scene.add(_alchBlob);
        scene.add(model);
    });
}

// ── Training Console (dev tool) ────────────────────────────────────────────
// Places a clickable pedestal near the Training Dummy. Opens a stat editor.
let _trainingConsoleOpen = false;

const _TC_PRESETS = {
    weak: { strength: 8, dexterity: 5, attackSpeed: 0.8, effects: [] },
    medium: { strength: 20, dexterity: 15, attackSpeed: 1.2, effects: [{ effectId: 'poison', chance: 0.2 }] },
    strong: { strength: 35, dexterity: 25, attackSpeed: 2.0, effects: [{ effectId: 'poison', chance: 0.4 }, { effectId: 'rot', chance: 0.2 }] },
    boss: { strength: 45, dexterity: 30, attackSpeed: 2.5, effects: [{ effectId: 'poison', chance: 0.5 }, { effectId: 'frozen', chance: 0.15 }, { effectId: 'stun', chance: 0.1 }] },
};

// Training Console — elemental / attack-type config options.
const _TC_ELEMENTS = ['fire', 'ice', 'lightning', 'water', 'holy', 'dark'];
const _TC_ATTACK_TYPES = ['swipe', 'bash', 'shoot', 'punch'];

// Builds the elemental-resistance selects, attack-type multiplier steppers and
// the elemental-attack dropdown once. The rows are generated rather than hand-
// authored in HTML so the element/attack-type lists stay single-sourced.
let _tcDynamicBuilt = false;
function _tcInitDynamicControls() {
    if (_tcDynamicBuilt) return;

    // ── Elemental resistance: one numeric input per element (-100..+200) ────
    const resistContainer = document.getElementById('tc-resist-rows');
    if (resistContainer) {
        resistContainer.innerHTML = '';
        for (const el of _TC_ELEMENTS) {
            const row = document.createElement('div');
            row.className = 'tc-row';
            const label = document.createElement('label');
            label.textContent = ELEMENTS[el]?.name ?? el;
            const controls = document.createElement('div');
            controls.className = 'tc-controls';
            const input = document.createElement('input');
            input.type = 'number';
            input.className = 'tc-select';
            input.dataset.element = el;
            input.min = '-100';
            input.max = '200';
            input.step = '10';
            input.title = '-100 vulnerable · 0 none · 50 resist · 100 immune · 200 absorb';
            input.oninput = () => {
                const dummy = _getDummy();
                if (!dummy) return;
                if (!dummy.elementalResistances) dummy.elementalResistances = {};
                const v = parseInt(input.value, 10);
                if (!v) delete dummy.elementalResistances[el]; // 0 / blank → neutral
                else dummy.elementalResistances[el] = v;
            };
            controls.appendChild(input);
            row.appendChild(label);
            row.appendChild(controls);
            resistContainer.appendChild(row);
        }
    }

    // ── Physical attack-type multipliers: ± steppers per attack type ────────
    const atkContainer = document.getElementById('tc-atktype-rows');
    if (atkContainer) {
        atkContainer.innerHTML = '';
        for (const type of _TC_ATTACK_TYPES) {
            const row = document.createElement('div');
            row.className = 'tc-row';
            const label = document.createElement('label');
            label.textContent = type.charAt(0).toUpperCase() + type.slice(1);
            const controls = document.createElement('div');
            controls.className = 'tc-controls';
            const mkBtn = (delta, text) => {
                const b = document.createElement('button');
                b.className = 'tc-btn';
                b.textContent = text;
                b.onclick = () => _tcAdjustAtkType(type, delta);
                return b;
            };
            const val = document.createElement('span');
            val.className = 'tc-value';
            val.id = `tc-atktype-${type}`;
            val.textContent = '1.0';
            controls.appendChild(mkBtn(-0.5, '-0.5'));
            controls.appendChild(mkBtn(-0.1, '-0.1'));
            controls.appendChild(val);
            controls.appendChild(mkBtn(0.1, '+0.1'));
            controls.appendChild(mkBtn(0.5, '+0.5'));
            row.appendChild(label);
            row.appendChild(controls);
            atkContainer.appendChild(row);
        }
    }

    // ── Elemental attack: single dropdown (none → 100% of one element) ──────
    const elAttack = document.getElementById('tc-element-attack');
    if (elAttack) {
        elAttack.innerHTML = '';
        const none = document.createElement('option');
        none.value = '';
        none.textContent = 'Physical (none)';
        elAttack.appendChild(none);
        for (const el of _TC_ELEMENTS) {
            const opt = document.createElement('option');
            opt.value = el;
            opt.textContent = ELEMENTS[el]?.name ?? el;
            elAttack.appendChild(opt);
        }
        elAttack.onchange = () => {
            const dummy = _getDummy();
            if (!dummy) return;
            dummy.damageType = elAttack.value || null;
        };
    }

    _tcDynamicBuilt = true;
}

function _tcAdjustAtkType(type, delta) {
    const dummy = _getDummy();
    if (!dummy) return;
    if (!dummy.attackTypeMultipliers) dummy.attackTypeMultipliers = {};
    const cur = dummy.attackTypeMultipliers[type] ?? 1;
    const next = Math.max(0, Math.min(3, Math.round((cur + delta) * 10) / 10));
    // 1.0 is neutral — drop the key so it falls back to family/default.
    if (next === 1) delete dummy.attackTypeMultipliers[type];
    else dummy.attackTypeMultipliers[type] = next;
    _tcSyncUI();
}

function addTrainingConsole(scene, loader, col, row, rotY = 0, offsetX = 0, offsetZ = 0) {
    const light = createVirtualPointLight(0xe94560, 2, 3);
    light.position.set(col * CELL + offsetX, 1.2, row * CELL + offsetZ);
    scene.add(light);

    const _spawnGen = _spawnGeneration;
    loader.load(asset('/items/dummy-controller.glb'), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.setScalar(0.5);
        model.position.set(col * CELL + offsetX, 0.0, row * CELL + offsetZ);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isTrainingConsole = true;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                interactables.push(child);
            }
        });

        scene.add(model);
    });
}

function _getDummy() {
    return monsters.find(m => m.name === 'Training Dummy' && m.alive);
}

function _tcUpdatePreview() {
    const dummy = _getDummy();
    if (!dummy) return;
    const str = dummy.stats?.strength ?? 0;
    const dex = dummy.stats?.dexterity ?? 0;
    // Est. damage vs 0 defence: raw = STR + 4, min 1
    const estDmg = Math.max(1, str + 4);
    document.getElementById('tc-est-dmg').textContent = estDmg;
    // Hit chance vs 10 DEX target
    const hitPct = Math.min(0.97, Math.max(0.15, 0.45 + (dex - 10) * 0.015));
    document.getElementById('tc-est-hit').textContent = Math.round(hitPct * 100) + '%';
}

function _tcSyncUI() {
    const dummy = _getDummy();
    if (!dummy) return;
    document.getElementById('tc-strength').textContent = dummy.stats?.strength ?? 0;
    document.getElementById('tc-dexterity').textContent = dummy.stats?.dexterity ?? 0;
    document.getElementById('tc-attackSpeed').textContent = dummy.attackSpeed ?? 1;

    const toggle = document.getElementById('tc-combat-toggle');
    toggle.textContent = dummy.combatMode ? 'ON' : 'OFF';
    toggle.classList.toggle('active', !!dummy.combatMode);

    const drainToggle = document.getElementById('tc-stamina-toggle');
    if (drainToggle) {
        drainToggle.textContent = dummy.drainStamina ? 'ON' : 'OFF';
        drainToggle.classList.toggle('active', !!dummy.drainStamina);
    }

    // Keep window flag in sync for party.js SP regen (avoids circular import)
    window._dummyCombatDrain = !!(dummy.combatMode && dummy.drainStamina);

    // Sync on-hit effect checkboxes
    const effects = dummy.onHitEffects ?? [];
    for (const eid of ['poison', 'rot', 'frozen', 'stun']) {
        const eff = effects.find(e => e.effectId === eid);
        const cb = document.getElementById(`tc-eff-${eid}`);
        const range = document.getElementById(`tc-eff-${eid}-chance`);
        const valSpan = document.getElementById(`tc-eff-${eid}-val`);
        if (cb) cb.checked = !!eff;
        if (range && eff) range.value = Math.round(eff.chance * 100);
        if (valSpan) valSpan.textContent = (eff ? Math.round(eff.chance * 100) : range ? range.value : 30) + '%';
    }

    // Sync elemental resistance inputs (unified -100..+200 scale)
    for (const el of _TC_ELEMENTS) {
        const inp = document.querySelector(`#tc-resist-rows input[data-element="${el}"]`);
        if (inp) {
            const rv = dummy.elementalResistances?.[el];
            inp.value = (typeof rv === 'number') ? rv : 0;
        }
    }
    // Sync attack-type multiplier values
    for (const type of _TC_ATTACK_TYPES) {
        const span = document.getElementById(`tc-atktype-${type}`);
        if (span) span.textContent = (dummy.attackTypeMultipliers?.[type] ?? 1).toFixed(1);
    }
    // Sync elemental-attack dropdown
    const elAttack = document.getElementById('tc-element-attack');
    if (elAttack) elAttack.value = dummy.damageType ?? '';

    _tcUpdatePreview();
}

function _tcBuildEffectsArray() {
    const effects = [];
    for (const eid of ['poison', 'rot', 'frozen', 'stun']) {
        const cb = document.getElementById(`tc-eff-${eid}`);
        const range = document.getElementById(`tc-eff-${eid}-chance`);
        if (cb && cb.checked) {
            effects.push({ effectId: eid, chance: (parseInt(range.value, 10) || 30) / 100 });
        }
    }
    return effects;
}

function openTrainingConsole() {
    const dummy = _getDummy();
    if (!dummy) { showMessage('No Training Dummy found.'); return; }
    _trainingConsoleOpen = true;
    const overlay = document.getElementById('training-console-overlay');
    overlay.classList.remove('tc-hidden');
    _tcInitDynamicControls();
    _tcSyncUI();
}

function closeTrainingConsole() {
    _trainingConsoleOpen = false;
    document.getElementById('training-console-overlay').classList.add('tc-hidden');
}

export function isTrainingConsoleOpen() { return _trainingConsoleOpen; }

/** Returns true when the dummy is in combat mode AND stamina drain is enabled.
 *  Also exposed as window._dummyCombatDrain to avoid circular imports in party.js. */
export function isDummyCombatActive() {
    const dummy = _getDummy();
    return !!(dummy && dummy.combatMode && dummy.drainStamina);
}

function addAnvil(scene, loader, col, row, rotY = 0, offsetX = 0, offsetZ = 0, contents = []) {
    const persistenceKey = `anvil:${window.currentLevel},${col},${row}`;
    if (_containerContentsPersistence[persistenceKey]) {
        contents = _containerContentsPersistence[persistenceKey];
    }
    _containerContentsPersistence[persistenceKey] = contents;
    registerMinimapMarker({ type: 'anvil', row, col });

    // Subtle warm forge ember glow — added synchronously to avoid mid-level shader recompiles
    const forgeUnlocked = isQuestCompleted('blacksmith-forge-repair');
    const forgeLight = createVirtualPointLight(0xff7722, forgeUnlocked ? 2.2 : 0, 4.5, 1.6);
    forgeLight.position.set(col * CELL + offsetX, 1.15, row * CELL + offsetZ);
    scene.add(forgeLight);

    const forgeStation = {
        light: forgeLight,
        action: null,
        baseLightIntensity: 2.2,
        origMaterials: new Map(),
    };
    _forgeStation = forgeStation;

    const _spawnGen = _spawnGeneration;
    loader.load(asset('/items/forge.glb'), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.setScalar(0.7);
        model.position.set(col * CELL + offsetX, 0.0, row * CELL + offsetZ);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isAnvil = true;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                child.userData.contents = contents;
                child.userData.persistenceKey = persistenceKey;
                interactables.push(child);

                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });

        _captureStationMaterials(model, forgeStation.origMaterials);
        _applyStationVisualState(forgeStation, isQuestCompleted('blacksmith-forge-repair'));

        const _anvilBlob = createBlobShadow(0.65);
        _anvilBlob.position.set(model.position.x, 0.015, model.position.z);
        scene.add(_anvilBlob);
        scene.add(model);
    });
}

function addJester(scene, loader, col, row, rotY = 0, offsetX = 0, offsetZ = 0) {
    const path = asset('/npcs/otter/Meshy_AI_Animation_Idle_withSkin.glb');
    loader.load(path, (gltf) => {
        const model = gltf.scene;
        model.scale.setScalar(0.7);
        model.position.set(col * CELL + offsetX, 0, row * CELL + offsetZ);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isJester = true;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                interactables.push(child);
                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });

        if (gltf.animations && gltf.animations.length > 0) {
            const mixer = new THREE.AnimationMixer(model);
            const idleAction = mixer.clipAction(gltf.animations[0]);
            idleAction.setLoop(THREE.LoopRepeat);
            idleAction.play();

            model.userData.mixer = mixer;
            model.userData.idleAction = idleAction;
            _mixers.push(mixer);

            // Preload talking animation on the same mixer
            (loader.loadAnimations ? loader.loadAnimations.bind(loader) : loader.load.bind(loader))(asset('/npcs/otter/talking.glb'), (talkGltf) => {
                if (talkGltf.animations && talkGltf.animations.length > 0) {
                    const talkAction = mixer.clipAction(talkGltf.animations[0]);
                    talkAction.setLoop(THREE.LoopRepeat);
                    model.userData.talkAction = talkAction;
                }
            });
        }

        const _jBlob = createBlobShadow(0.5);
        _jBlob.position.set(model.position.x, 0.05, model.position.z);
        scene.add(_jBlob);
        scene.add(model);
    });
}

function addPartyConfirmNPC(scene, loader, col, row, rotY = 0, offsetX = 0, offsetZ = 0) {
    const blockedKey = `${row},${col}`;
    _statueGridCells.add(blockedKey);
    registerMinimapMarker({ type: 'npc', row, col });

    // Warm focal lantern light slightly in front of the Otter — added synchronously
    // so NUM_POINT_LIGHTS is settled before first render.
    const _pcLight = createVirtualPointLight(0xffb866, 3.2, 7, 1.5);
    _pcLight.position.set(col * CELL + offsetX + 0.45, 1.45, row * CELL + offsetZ);
    scene.add(_pcLight);

    const _spawnGen = _spawnGeneration;
    const path = asset('/npcs/otter/Meshy_AI_Animation_Idle_withSkin.glb');
    loader.load(path, (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.setScalar(0.55);
        model.position.set(col * CELL + offsetX, 0, row * CELL + offsetZ);
        model.rotation.y = rotY;
        model.userData._blockedCellKey = blockedKey;

        if (gltf.animations && gltf.animations.length > 0) {
            const mixer = new THREE.AnimationMixer(model);
            _npcMixer = mixer;
            const idleAction = mixer.clipAction(gltf.animations[0]);
            idleAction.setLoop(THREE.LoopRepeat);
            idleAction.play();
            mixer.update(0);
            _npcIdleAction = idleAction;
            _mixers.push(mixer);

            // Preload talking animation from separate GLB, registered on the same mixer
            (loader.loadAnimations ? loader.loadAnimations.bind(loader) : loader.load.bind(loader))(asset('/npcs/otter/talking.glb'), (talkGltf) => {
                if (_spawnGen !== _spawnGeneration) return;
                if (talkGltf.animations && talkGltf.animations.length > 0) {
                    const talkAction = mixer.clipAction(talkGltf.animations[0]);
                    talkAction.setLoop(THREE.LoopRepeat);
                    _npcTalkAction = talkAction;
                }
            });
        }

        model.name = 'PartyConfirmNPCModel';
        _partyConfirmNPCModel = model;
        const _pcBlob = createBlobShadow(0.5);
        _pcBlob.position.set(model.position.x, 0.05, model.position.z);
        model.userData._pcBlob = _pcBlob;
        scene.add(_pcBlob);

        model.userData._pcLight = _pcLight;

        scene.add(model);
        model.updateMatrixWorld(true);

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.frustumCulled = false;
                child.userData.isPartyConfirmNPC = true;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                if (child.isSkinnedMesh) {
                    child.boundingSphere = null;
                    child.computeBoundingSphere();
                }
                interactables.push(child);
                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });
    });
}

function addCustomNPC(scene, loader, col, row, glbPath, dialogue, scale = 0.55, rotY = 0, offsetX = 0, offsetZ = 0, proximityAudio = null, proximityRange = 2) {
    registerMinimapMarker({ type: 'npc', row, col });
    // Determine the initial clickAudio: if the party has already spoken to
    // this NPC (tracked in _collections.spokenToNpcs), start with the fallback
    // line so the first-click intro doesn't replay on respawn / save-load.
    const firstClickAudio = arguments[12] ?? null;
    const talkAnimPath = arguments[13] ?? null;
    const fallbackClick = arguments[14] ?? null;
    const onAudioEnd = arguments[15];
    const onModelLoaded = arguments[16];
    const npcKey = `${window.currentLevel},${col},${row}`;
    const alreadySpoken = _collections.spokenToNpcs.has(npcKey);
    const initialClickAudio = (alreadySpoken && fallbackClick) ? fallbackClick : firstClickAudio;
    const _spawnGen = _spawnGeneration;
    loader.load(asset(glbPath), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.setScalar(scale);
        model.position.set(col * CELL + offsetX, 0, row * CELL + offsetZ);
        model.rotation.y = rotY;

        if (gltf.animations && gltf.animations.length > 0) {
            const mixer = new THREE.AnimationMixer(model);
            const idleAction = mixer.clipAction(gltf.animations[0]);
            idleAction.setLoop(THREE.LoopRepeat).play();
            mixer.update(0);
            model.userData.mixer = mixer;
            model.userData.idleAction = idleAction;
            _mixers.push(mixer);

            if (talkAnimPath) {
                loader.load(asset(talkAnimPath), (talkGltf) => {
                    if (_spawnGen !== _spawnGeneration) return;
                    if (talkGltf.animations && talkGltf.animations.length > 0) {
                        const talkAction = mixer.clipAction(talkGltf.animations[0]);
                        talkAction.setLoop(THREE.LoopRepeat);
                        model.userData.talkAction = talkAction;
                    }
                });
            }
        }

        if (proximityAudio) {
            _proximityAudios.push({
                row: row,
                col: col,
                audioUrl: asset(proximityAudio),
                range: proximityRange,
                lastPlayTime: 0,
                isPlaying: false
            });
        }

        const _cnBlob = createBlobShadow(0.5);
        _cnBlob.position.set(model.position.x, 0.05, model.position.z);
        scene.add(_cnBlob);
        if (glbPath && glbPath.includes('scroll-merchant')) {
            _attachArcaneWizardGlow(model);
        }
        scene.add(model);
        model.updateMatrixWorld(true);

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.frustumCulled = false;
                child.userData.isDialogueNPC = true;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                child.userData.dialogue = dialogue;
                child.userData.proximityAudio = proximityAudio;
                child.userData.proximityRange = proximityRange;
                child.userData.clickAudio = initialClickAudio;
                child.userData.fallbackClickAudio = fallbackClick;
                child.userData.onAudioEnd = onAudioEnd; // optional one-shot callback after click audio ends
                if (child.isSkinnedMesh) {
                    child.boundingSphere = null;
                    child.computeBoundingSphere();
                }
                interactables.push(child);
                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });

        if (typeof onModelLoaded === 'function') onModelLoaded(model);
    });
}

function addDialogueNPC(scene, loader, col, row, dialogue, rotY = 0, offsetX = 0, offsetZ = 0) {
    addCustomNPC(scene, loader, col, row, '/npcs/otter/Meshy_AI_Animation_Idle_withSkin.glb', dialogue, 0.55, rotY, offsetX, offsetZ);
}


export function openPortcullis(p, skipEverything = false) {
    if (p.isOpen) return;
    p.isOpen = true;
    // Schematic-trial gates (level 50) have no level-specific _state flag —
    // they're tracked generically here so the open state survives save/load
    // and level revisits. Other levels' gates use their existing _state flags.
    if (window.currentLevel === 50) {
        _collections.openedTrialGates.add(`${p.gridCol},${p.gridRow}`);
    }
    if (!skipEverything) {
        playGateOpeningSound();
    }

    // Animate mesh up
    new Tween(p.mesh.position, tweenGroup)
        .to({ y: p.openY ?? 3.3 }, 2500)
        .easing(Easing.Quadratic.InOut)
        .onComplete(() => {
            // Update map passability
            dungeonMap[p.gridRow][p.gridCol] = CELL_FLOOR;
        })
        .start();
}

export function closePortcullis(p, skipEverything = false) {
    if (!p.isOpen) return;
    p.isOpen = false;
    if (!skipEverything) {
        playGateOpeningSound();
    }

    // Update map passability immediately to block movement
    dungeonMap[p.gridRow][p.gridCol] = 4; // CELL_PORTCULLIS

    // Animate mesh down
    new Tween(p.mesh.position, tweenGroup)
        .to({ y: p.closedY ?? 1.1 }, 1000)
        .easing(Easing.Quadratic.In)
        .start();
}

function _renderChestPartyInv() {
    const tabsEl = document.getElementById('chest-party-tabs');
    const gridEl = document.getElementById('chest-party-inv-grid');
    if (!tabsEl || !gridEl) return;

    // ── Tabs ──
    tabsEl.innerHTML = '';
    party.forEach((m, i) => {
        if (m.isEmpty) return;
        const btn = document.createElement('button');
        btn.className = 'chest-party-tab' + (i === _chestPartyMemberIdx ? ' active' : '');
        btn.title = m.name;
        const canvas = document.createElement('canvas');
        canvas.width = 30;
        canvas.height = 30;
        drawPortrait(canvas, m);
        btn.appendChild(canvas);
        btn.addEventListener('click', () => {
            _chestPartyMemberIdx = i;
            _renderChestPartyInv();
        });
        tabsEl.appendChild(btn);
    });

    // ── Inventory grid ──
    gridEl.innerHTML = '';
    const m = party[_chestPartyMemberIdx];
    if (!m || m.isEmpty) return;

    m.inventory.forEach((item, invIdx) => {
        const slot = document.createElement('div');
        slot.className = 'chest-inv-slot' + (item ? ' occupied' : '');
        if (item) {
            const def = getItemDef(item.name);
            if (def) {
                // Render icon and count badge using shared logic
                equip.renderItemIcon(item, slot);

                // Left-click → deposit into chest
                slot.addEventListener('click', () => {
                    if (!_activeChestContents || !_activeChestSlots) return;

                    // Scan all currently available chest slots for a hole
                    let freeIdx = -1;
                    for (let ci = 0; ci < _activeChestSlots.length; ci++) {
                        if (_activeChestContents[ci] == null) {
                            freeIdx = ci;
                            break;
                        }
                    }

                    // If no empty slot found among existing ones, grow the chest
                    if (freeIdx === -1) {
                        freeIdx = _activeChestContents.length;
                        
                        // Dynamically add a new slot to the DOM to match
                        const grid = document.getElementById('chest-grid');
                        if (grid) {
                            const newSlot = document.createElement('div');
                            newSlot.className = 'chest-slot';
                            newSlot.dataset.index = freeIdx;
                            grid.appendChild(newSlot);
                            // Refresh our reference to the slots
                            _activeChestSlots = grid.querySelectorAll('.chest-slot');
                        }
                    }

                    // Transfer item(s). HQ items are stored as { name, hq: true }
                    // so the flag survives the chest round-trip; stacks keep their
                    // quantity shape. HQ never stacks so the two branches don't overlap.
                    const currentCount = item.count ?? 1;
                    if (currentCount > 1) {
                        _activeChestContents[freeIdx] = { name: item.name, quantity: currentCount };
                        m.inventory[invIdx] = null;
                    } else if (item.hq) {
                        _activeChestContents[freeIdx] = { name: item.name, hq: true };
                        m.inventory[invIdx] = null;
                    } else {
                        _activeChestContents[freeIdx] = item.name;
                        m.inventory[invIdx] = null;
                    }

                    equip.updateEffectiveStats(m);
                    refreshPartyCards();
                    playItemSound(item.name, item.slot);
                    _bindChestSlots(equip, _activeChestSlots, _activeChestContents);
                    _renderChestPartyInv();

                    // Save state immediately if it's a persistent container
                    if (_activeShrineLootObj?.userData.persistenceKey) {
                        _containerContentsPersistence[_activeShrineLootObj.userData.persistenceKey] = _activeChestContents;
                    }
                    _activeShrineLootObj?.userData.syncVisuals?.();
                });

                equip.attachTooltipListeners(slot, () => ({ 
                    name: item.name,
                    quantity: item.count || null 
                }));
            }
        }
        gridEl.appendChild(slot);
    });

    const targetSlots = _activeChestSlots ? _activeChestSlots.length : m.inventory.length;
    for (let i = m.inventory.length; i < targetSlots; i++) {
        const slot = document.createElement('div');
        slot.className = 'chest-inv-slot';
        gridEl.appendChild(slot);
    }
}

function _renderArmorStandPartyInv() {
    const tabsEl = document.getElementById('armor-stand-party-tabs');
    const gridEl = document.getElementById('armor-stand-party-inv-grid');
    if (!tabsEl || !gridEl) return;

    // ── Tabs ──
    tabsEl.innerHTML = '';
    party.forEach((m, i) => {
        if (m.isEmpty) return;
        const btn = document.createElement('button');
        btn.className = 'armor-stand-party-tab' + (i === _armorStandPartyMemberIdx ? ' active' : '');
        btn.title = m.name;
        const canvas = document.createElement('canvas');
        canvas.width = 30;
        canvas.height = 30;
        drawPortrait(canvas, m);
        btn.appendChild(canvas);
        btn.addEventListener('click', () => {
            _armorStandPartyMemberIdx = i;
            _renderArmorStandPartyInv();
        });
        tabsEl.appendChild(btn);
    });

    // ── Inventory grid ──
    gridEl.innerHTML = '';
    const m = party[_armorStandPartyMemberIdx];
    if (!m || m.isEmpty) return;

    m.inventory.forEach((item, invIdx) => {
        const slot = document.createElement('div');
        slot.className = 'armor-stand-inv-slot' + (item ? ' occupied' : '');
        if (item) {
            const def = getItemDef(item.name);
            if (def) {
                const img = document.createElement('img');
                img.src = asset(def.icon);
                slot.appendChild(img);

                // Left-click → place on armor stand if slot is available
                slot.addEventListener('click', () => {
                    if (!_activeArmorStandObj) return;
                    const slotType = def.slot;
                    if (!slotType) {
                        showMessage(`${def.name} cannot be equipped on an armor stand.`);
                        return;
                    }
                    // Check if that slot is already occupied
                    const contents = _activeArmorStandObj.userData.contents;
                    if (contents[slotType]) {
                        showMessage(`The ${slotType} slot is already occupied.`);
                        return;
                    }
                    contents[slotType] = item.name;
                    m.inventory[invIdx] = null;
                    playItemSound(item.name, slotType);
                    equip.updateEffectiveStats(m);
                    refreshPartyCards();
                    _bindArmorStandSlots(equip, contents);
                    _renderArmorStandPartyInv();

                    // Save state immediately
                    if (_activeShrineLootObj?.userData.persistenceKey) {
                        _containerContentsPersistence[_activeShrineLootObj.userData.persistenceKey] = contents;
                    }
                });

                equip.attachTooltipListeners(slot, () => ({ name: item.name }));
            }
        }
        gridEl.appendChild(slot);
    });
}

export function openChestModal(chestObj) {
    _activeShrineLootObj = chestObj;
    const isTreasurePile = !!chestObj.userData.isTreasurePile;
    if (isTreasurePile) {
        playTreasurePileOpenSound();
    } else if (!chestObj.userData.isWallAlcove) {
        playChestOpenSound();
    }
    _activeSentLabelId = 'chest-sent-label';
    const overlay = document.getElementById('chest-overlay');
    overlay.classList.remove('chest-hidden');
    // Swap the header banner art for treasure piles / fire chests.
    document.getElementById('chest-header').classList.toggle('treasure-pile-header', isTreasurePile);
    document.getElementById('chest-header').classList.toggle('fire-chest-header', !!chestObj.userData.isFireChest);
    document.getElementById('chest-header').classList.toggle('ice-chest-header', !!chestObj.userData.isIceChest);
    document.getElementById('chest-header').classList.toggle('crow-chest-header', !!chestObj.userData.isCrowChest);
    document.getElementById('chest-header').classList.toggle('demon-chest-header', !!chestObj.userData.isDemonChest);
    document.getElementById('chest-sent-label').textContent = '';
    let chestTitle = chestObj.userData.title || 'Chest';
    if (chestTitle === 'Chest') {
        if (chestObj.userData.isIceChest) chestTitle = 'Ice Chest';
        else if (chestObj.userData.isFireChest) chestTitle = 'Fire Chest';
        else if (chestObj.userData.isCrowChest) chestTitle = 'Crow Chest';
        else if (chestObj.userData.isDemonChest) chestTitle = 'Demonic Chest';
    }
    document.getElementById('chest-title').textContent = chestTitle;

    document.getElementById('chest-body').scrollTop = 0;

    // Default to first non-empty party member
    _chestPartyMemberIdx = party.findIndex(m => !m.isEmpty);
    if (_chestPartyMemberIdx === -1) _chestPartyMemberIdx = 0;

    const m = party[_chestPartyMemberIdx];
    const partyInvLen = (m && !m.isEmpty && m.inventory) ? m.inventory.length : 40;

    const grid = document.getElementById('chest-grid');
    const contents = chestObj.userData.contents || [];
    // Treasure piles always show a fixed 4 rows (5 cols × 4 = 20 slots) so the
    // modal stays a constant height; chests size to the party inventory.
    const targetSlots = isTreasurePile
        ? Math.max(20, contents.length)
        : Math.max(partyInvLen, contents.length);
    
    let slots = grid.querySelectorAll('.chest-slot');
    // Dynamically adjust slots to match targetSlots exactly
    if (slots.length < targetSlots) {
        for (let i = slots.length; i < targetSlots; i++) {
            const newSlot = document.createElement('div');
            newSlot.className = 'chest-slot';
            newSlot.dataset.index = i;
            grid.appendChild(newSlot);
        }
    } else if (slots.length > targetSlots) {
        for (let i = slots.length - 1; i >= targetSlots; i--) {
            grid.removeChild(slots[i]);
        }
    }
    slots = grid.querySelectorAll('.chest-slot');

    _activeChestContents = contents;
    _activeChestSlots = slots;

    const sortBtn = document.getElementById('chest-sort-btn');
    if (sortBtn) {
        sortBtn.onclick = (e) => {
            e.stopPropagation();
            _sortChest(chestObj);
        };
    }

    {
        _bindChestSlots(equip, slots, contents);
    }
    _renderChestPartyInv();
}

function _sortChest(chestObj) {
    playInventorySortSound();
    let contents = chestObj.userData.contents || [];
    console.log("[sortChest] start contents:", JSON.stringify(contents));

    // Filter out null/empty entries, sort them, then repack
    const items = contents.filter(item => {
        if (!item) return false;
        if (typeof item === 'string') return true;
        if (typeof item === 'object' && item.name) return true;
        return false;
    });

    console.log("[sortChest] filtered items:", JSON.stringify(items));

    items.sort((a, b) => {
        const nameA = typeof a === 'string' ? a : a.name;
        const nameB = typeof b === 'string' ? b : b.name;
        const pa = equip._getItemSortPriority({ name: nameA });
        const pb = equip._getItemSortPriority({ name: nameB });
        if (pa !== pb) return pa - pb;
        return nameA.localeCompare(nameB);
    });

    console.log("[sortChest] sorted items:", JSON.stringify(items));

    // Replace contents with sorted items
    for (let i = 0; i < contents.length; i++) {
        contents[i] = items[i] ?? null;
    }

    // Since contents was modified in place (it's the same array reference), 
    // we just need to re-bind the slots to the DOM.
    const grid = document.getElementById('chest-grid');
    const slots = grid.querySelectorAll('.chest-slot');
    _bindChestSlots(equip, slots, contents);
}


export function openWeaponRackModal(rackObj) {
    _activeShrineLootObj = rackObj;
    playWeaponRackSound();
    _activeSentLabelId = 'weapon-rack-sent-label';
    const overlay = document.getElementById('weapon-rack-overlay');
    overlay.classList.remove('chest-hidden');
    document.getElementById('weapon-rack-sent-label').textContent = '';

    const slots = document.querySelectorAll('.weapon-rack-slot');
    const contents = rackObj.userData.contents || [];

    {
        _bindChestSlots(equip, slots, contents);
    }
}

export function openSpellCabinetModal(cabinetObj) {
    _activeShrineLootObj = cabinetObj;
    playSpellCabinetSound();
    _activeSentLabelId = 'cabinet-sent-label';
    const overlay = document.getElementById('cabinet-overlay');
    overlay.classList.remove('chest-hidden');
    document.getElementById('cabinet-sent-label').textContent = '';

    const slots = document.querySelectorAll('.cabinet-slot');
    const contents = cabinetObj.userData.contents || [];

    {
        _bindChestSlots(equip, slots, contents);
    }
}

export function openArmorStandModal(armorStandObj) {
    playItemSound('armor-stand');
    _activeSentLabelId = 'armor-stand-sent-label';
    const overlay = document.getElementById('armor-stand-overlay');
    overlay.classList.remove('chest-hidden');
    document.getElementById('armor-stand-sent-label').textContent = '';
    document.getElementById('armor-stand-title').textContent = armorStandObj.userData.title || 'Armor Stand';

    _activeArmorStandObj = armorStandObj;
    const contents = armorStandObj.userData.contents || {};

    // Default to first non-empty party member
    _armorStandPartyMemberIdx = party.findIndex(m => !m.isEmpty);
    if (_armorStandPartyMemberIdx === -1) _armorStandPartyMemberIdx = 0;

    {
        _bindArmorStandSlots(equip, contents);
    }
    _renderArmorStandPartyInv();
}

export function addArmorStand(scene, loader, col, row, rotY, modelPath = asset('/items/armour-stand1.glb'), scale = 0.4, offsetX = 0, offsetZ = 0, contents = {}, title = 'Armor Stand', offsetY = 0) {
    const persistenceKey = `${window.currentLevel},${col},${row}`;
    if (_containerContentsPersistence[persistenceKey]) {
        contents = _containerContentsPersistence[persistenceKey];
    }
    loader.load(asset(modelPath), (gltf) => {
        const model = gltf.scene;
        model.scale.setScalar(scale);
        model.position.set(col * CELL + offsetX, 0.3 + offsetY, row * CELL + offsetZ);
        model.rotation.y = rotY;

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isArmorStand = true;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                child.userData.contents = contents;
                child.userData.persistenceKey = persistenceKey;
                child.userData.title = title;
                interactables.push(child);

                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(mapName => {
                            if (mat[mapName]) {
                                mat[mapName].magFilter = THREE.LinearFilter;
                                mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                                mat[mapName].anisotropy = 16;
                            }
                        });
                    });
                }
            }
        });

        scene.add(model);
    });
}

// British spelling alias for compatibility with level files
export const addArmourStand = addArmorStand;

export function openAnvilModal() {
    _forgeModalOpen = true;
    _forgeOpenOrigin = { row: player.gridRow, col: player.gridCol };
    playAnvilSound();
    _clearForgeMessage();
    const overlay = document.getElementById('anvil-overlay');
    overlay.classList.remove('chest-hidden');
    _renderForgeSlots();
    _renderKnownForgeRecipes();
}

export function closeAnvilModal() {
    const overlay = document.getElementById('anvil-overlay');
    if (overlay) overlay.classList.add('chest-hidden');
    _forgeModalOpen = false;
    _forgeOpenOrigin = null;
    _hideForgeItemPicker();
    _hideAnvilParchmentPicker();
    _hideChestCtxMenu();
    equip.hideTooltip();
}

// ── Forge message bar ──────────────────────────────────────────────────────────
let _forgeMsgTimer = null;

function showForgeMessage(text, type = 'info') {
    const bar = document.getElementById('anvil-message-bar');
    const span = document.getElementById('anvil-message-text');
    if (!bar || !span) return;

    if (_forgeMsgTimer) { clearTimeout(_forgeMsgTimer); _forgeMsgTimer = null; }

    span.textContent = text;
    bar.className = `anvil-msg-visible anvil-msg-${type}`;

    _forgeMsgTimer = setTimeout(() => {
        bar.className = '';
        _forgeMsgTimer = null;
    }, 4000);
}

function _clearForgeMessage() {
    if (_forgeMsgTimer) { clearTimeout(_forgeMsgTimer); _forgeMsgTimer = null; }
    const bar = document.getElementById('anvil-message-bar');
    if (bar) bar.className = '';
}

// ── Forge recipes from forge.json ─────────────────────────────────────────────
function _getForgeRecipes() {
    return FORGE_DATA.filter(r => Array.isArray(r.ingredients) && r.ingredients.length > 0);
}

function _forge() {
    if (_forgeContents[8] !== null) {
        showForgeMessage('Take the item from the result slot before forging again.', 'info');
        return;
    }

    const materials = _forgeContents.slice(0, 8).filter(Boolean);

    if (materials.length === 0) {
        showForgeMessage('Add materials before forging.', 'info');
        return;
    }

    playSoundByUrl(asset('/sounds/forge-fire.mp3'));
    const _forgeImgs = [
        document.getElementById('anvil-header-icon'),
        document.querySelector('.workbench-deco-forge .workbench-deco-img'),
    ].filter(Boolean);
    const _forgeFlame = asset('/icons/forge-flame.webp');
    _forgeImgs.forEach(img => { img._origSrc = img.src; img.src = _forgeFlame; });
    setTimeout(() => _forgeImgs.forEach(img => { img.src = img._origSrc; }), 500);
    const recipes = _getForgeRecipes();

    let matchedResult = null;
    for (const recipe of recipes) {
        const pool = [...materials];
        let matched = true;
        for (const needed of recipe.ingredients) {
            let remaining = needed.quantity;
            while (remaining > 0) {
                const idx = pool.indexOf(needed.name);
                if (idx === -1) { matched = false; break; }
                pool.splice(idx, 1);
                remaining--;
            }
            if (!matched) break;
        }
        if (matched && pool.length === 0) {
            matchedResult = recipe.name;
            break;
        }
    }

    if (matchedResult) {
        const outcome = rollCraftOutcome('forge');
        const usedMaterials = [...materials];

        if (outcome === 'fail') {
            for (let i = 0; i < 8; i++) {
                if (_forgeContents[i] && isEssenceIngredient(_forgeContents[i])) {
                    _forgeContents[i] = null;
                }
            }
            addLogEntry({ type: 'item', subtype: 'forge-fail', materials: usedMaterials, time: Date.now() });
            setTimeout(() => {
                showForgeMessage('The forge sputters — the essences are ruined.', 'fail');
                playCraftFailSound();
                _renderForgeSlots();
            }, 500);
        } else {
            const isHQ = outcome === 'hq';
            for (let i = 0; i < 8; i++) _forgeContents[i] = null;
            const isNew = !_collections.knownForgeRecipes.has(matchedResult);
            _collections.knownForgeRecipes.delete(matchedResult);
            _collections.knownForgeRecipes.add(matchedResult);
            addLogEntry({ type: 'item', subtype: 'forge', itemName: matchedResult, hq: isHQ, materials: usedMaterials, time: Date.now() });
            _renderKnownForgeRecipes();
            setTimeout(() => {
                _forgeContents[8] = { name: matchedResult, hq: isHQ };
                const displayName = isHQ ? hqDisplayName(matchedResult) : matchedResult;
                const msg = isHQ
                    ? `Forging complete! You crafted an ${displayName}!`
                    : (isNew
                        ? `Forging complete! You discovered the recipe for ${matchedResult}!`
                        : `Forging complete! You crafted a ${matchedResult}.`);
                showForgeMessage(msg, 'success');
                if (isHQ) playCraftHqSound();
                else playSuccessSound();
                _renderForgeSlots();
            }, 500);
        }
    } else {
        setTimeout(() => {
            showForgeMessage('These materials cannot be forged into anything.', 'fail');
            playAnvilSound();
        }, 500);
    }

    _renderForgeSlots();
}

function _renderForgeSlots() {
    const slots = document.querySelectorAll('.anvil-slot');
    slots.forEach((slot, i) => {
        slot.innerHTML = '';
        slot.classList.remove('occupied');
        slot.onclick = null;
        slot.oncontextmenu = null;

        const entry = _forgeContents[i];
        if (!entry) {
            if (i < 8) {
                slot.onclick = (e) => _showForgeItemPicker(e.clientX, e.clientY, i);
                equip.attachTooltipListeners(slot, () => ({ name: "Empty Material Slot", description: "Click to select a material from your party's inventory." }));
            }
            return;
        }

        const itemName = typeof entry === 'string' ? entry : entry.name;
        const isHQ = typeof entry === 'object' && !!entry.hq;
        const itemDef = getItemDef(itemName);
        if (!itemDef) return;

        slot.classList.add('occupied');
        equip.renderItemIcon({ name: itemName, hq: isHQ }, slot, { showCount: false });

        // Left-click → return to first available party member
        slot.onclick = () => {
            const defaultIdx = party.findIndex(m => !m.isEmpty);
            if (defaultIdx !== -1) {
                const success = equip.addItemToInventory(defaultIdx, itemName, 1, { hq: isHQ });
                if (success) {
                    _forgeContents[i] = null;
                    _renderForgeSlots();
                    equip.hideTooltip();
                    playItemSound(itemName);
                } else {
                    showForgeMessage(`${party[defaultIdx].name}'s inventory is full!`, 'info');
                }
            }
        };

        // Right-click → pick recipient
        slot.oncontextmenu = (e) => {
            e.preventDefault();
            _showForgeCtxMenu(e.clientX, e.clientY, equip, i, itemDef, isHQ);
        };

        if (i === 8) {
            equip.attachTooltipListeners(slot, () => _forgeContents[8]
                ? { name: itemName, hq: isHQ, description: 'Click to take into your inventory. Right-click to choose who receives it.' }
                : null);
        } else {
            equip.attachTooltipListeners(slot, () => _forgeContents[i]
                ? { name: itemName, hq: isHQ, description: 'Click to return to inventory. Right-click to choose who receives it.' }
                : null);
        }
    });
}

function _showForgeCtxMenu(x, y, equip, slotIdx, itemDef, isHQ = false) {
    const menu = document.getElementById('chest-ctx-menu');
    const list = document.getElementById('chest-ctx-list');
    list.innerHTML = '';

    party.filter(m => !m.isEmpty).forEach(target => {
        const targetIdx = party.indexOf(target);
        const row = document.createElement('div');
        row.className = 'inv-ctx-give-item' + (target.isDead ? ' dead' : '');

        const canvas = document.createElement('canvas');
        canvas.width = 26;
        canvas.height = 26;
        drawPortrait(canvas, target);

        const nameSpan = document.createElement('span');
        nameSpan.textContent = target.name;

        row.appendChild(canvas);
        row.appendChild(nameSpan);
        if (!target.isDead) {
            row.addEventListener('click', () => {
                const success = equip.addItemToInventory(targetIdx, itemDef.name, 1, { hq: isHQ });
                if (success) {
                    _forgeContents[slotIdx] = null;
                    _renderForgeSlots();
                    equip.hideTooltip();
                    playItemSound(itemDef.name);
                } else {
                    showForgeMessage(`${target.name}'s inventory is full!`, 'info');
                }
                _hideChestCtxMenu();
            });
        }
        list.appendChild(row);
    });

    menu.classList.remove('chest-ctx-hidden');
    _chestCtxOpen = true;
    document.addEventListener('mousedown', _outsideClickHandler);

    const mw = menu.offsetWidth || 160;
    const mh = menu.offsetHeight || 100;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let lx = x + 6;
    let ly = y + 4;
    if (lx + mw > vw - 8) lx = x - mw - 6;
    if (ly + mh > vh - 8) ly = y - mh - 4;
    menu.style.left = lx + 'px';
    menu.style.top = ly + 'px';
}

function _showForgeItemPicker(x, y, slotIdx) {
    const picker = document.getElementById('anvil-picker');
    const grid = document.getElementById('anvil-picker-grid');
    grid.innerHTML = '';

    let hasItems = false;

    party.forEach((member, memberIdx) => {
        if (member.isEmpty) return;

        member.inventory.forEach((item, invIdx) => {
            if (!item) return;
            const itemName = item.name;
            const def = getItemDef(itemName);
            if (!def) return;

            hasItems = true;
            const slot = document.createElement('div');
            slot.className = 'picker-slot';

            const img = document.createElement('img');
            img.src = asset(def.icon);
            slot.appendChild(img);

            const count = item.count ?? 1;
            if (count > 1) {
                const badge = document.createElement('div');
                badge.className = 'inv-count-badge';
                badge.textContent = count;
                slot.appendChild(badge);
            }

            slot.onclick = () => {
                _forgeContents[slotIdx] = itemName;
                const currentCount = item.count ?? 1;
                if (currentCount > 1) {
                    item.count = currentCount - 1;
                } else {
                    member.inventory[invIdx] = null;
                }
                _renderForgeSlots();
                _hideForgeItemPicker();
                equip.hideTooltip();
                playItemSound(itemName);
            };

            equip.attachTooltipListeners(slot, () => ({ name: def.name, description: `Held by ${member.name}. Click to add to forge.` }));
            grid.appendChild(slot);
        });
    });

    if (!hasItems) {
        const msg = document.createElement('div');
        msg.className = 'picker-empty-msg';
        msg.textContent = "No items found in party inventory.";
        grid.appendChild(msg);
    }

    picker.classList.remove('picker-hidden');

    const pw = picker.offsetWidth || 280;
    const ph = picker.offsetHeight || 200;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let lx = x - (pw / 2);
    let ly = y - ph - 10;

    if (lx < 10) lx = 10;
    if (lx + pw > vw - 10) lx = vw - pw - 10;
    if (ly < 10) ly = y + 20;
    if (ly + ph > vh - 10) ly = vh - ph - 10;

    picker.style.left = lx + 'px';
    picker.style.top = ly + 'px';
}

function _hideForgeItemPicker() {
    const picker = document.getElementById('anvil-picker');
    if (picker) picker.classList.add('picker-hidden');
}

export function isForgeModalOpen() {
    return _forgeModalOpen;
}

export function openCorpseModal(corpseObj) {
    _activeSentLabelId = 'corpse-sent-label';
    const overlay = document.getElementById('corpse-overlay');
    overlay.classList.remove('chest-hidden');
    document.getElementById('corpse-sent-label').textContent = '';

    const ud = corpseObj.userData;
    const piles = _getBonePilesAtCell(ud.gridCol, ud.gridRow);
    const startIdx = Math.max(0, piles.findIndex(p => p.pileId === ud.pileId));
    _bindCorpsePile(piles, startIdx);
}

function _bindCorpsePile(piles, index) {
    const slots = document.querySelectorAll('.corpse-slot');
    const pile = piles[index];
    if (!pile) return;
    // Re-resolve the active mesh so persistence + slot binding work for the selected pile.
    _activeShrineLootObj = pile.mesh;
    _bindChestSlots(equip, slots, pile.contents);

    const indicator = document.getElementById('corpse-pile-indicator');
    const prevBtn = document.getElementById('corpse-pile-prev');
    const nextBtn = document.getElementById('corpse-pile-next');
    if (piles.length > 1) {
        prevBtn.classList.remove('corpse-pile-nav-hidden');
        nextBtn.classList.remove('corpse-pile-nav-hidden');
        indicator.classList.remove('corpse-pile-nav-hidden');
        indicator.textContent = `${index + 1} / ${piles.length}`;
        prevBtn.onclick = (e) => {
            e.stopPropagation();
            _bindCorpsePile(piles, (index - 1 + piles.length) % piles.length);
        };
        nextBtn.onclick = (e) => {
            e.stopPropagation();
            _bindCorpsePile(piles, (index + 1) % piles.length);
        };
    } else {
        prevBtn.classList.add('corpse-pile-nav-hidden');
        nextBtn.classList.add('corpse-pile-nav-hidden');
        indicator.classList.add('corpse-pile-nav-hidden');
        prevBtn.onclick = null;
        nextBtn.onclick = null;
    }
}

export function closeMerchantModal() {
    const overlay = document.getElementById('merchant-overlay');
    if (overlay) overlay.classList.add('merchant-hidden');
    const parchmentOverlay = document.getElementById('parchment-viewer-overlay');
    if (parchmentOverlay) parchmentOverlay.classList.add('merchant-hidden');
    _merchantOpenOrigin = null;
    _hideChestCtxMenu();
    equip.hideTooltip();
}

export function openMerchantModal(shopType = 'weapons', questNpcId = null) {
    _merchantOpenOrigin = { row: player.gridRow, col: player.gridCol };
    _merchantBasket = [];
    _merchantSellBasket = [];
    _merchantMode = 'buy';
    _merchantShopTab = 'weapons';
    if (shopType === 'potions') _activeMerchantAvailable = _potionMerchantAvailable;
    else if (shopType === 'stances') _activeMerchantAvailable = _stanceMerchantAvailable;
    else if (shopType === 'scrolls') _activeMerchantAvailable = _scrollMerchantAvailable;
    else _activeMerchantAvailable = _merchantAvailable;

    let title = 'Quartermaster';
    if (shopType === 'potions') title = 'Apothecary';
    else if (shopType === 'stances') title = 'Stance Master';
    else if (shopType === 'scrolls') title = 'Aldous Vane';
    else if (shopType === 'none' || shopType === 'barnaby') title = 'Barnaby';

    document.getElementById('merchant-title').textContent = title;

    const header = document.getElementById('merchant-header');
    if (header) {
        header.classList.remove('merchant-header-weapons', 'merchant-header-potions', 'merchant-header-stances', 'merchant-header-scrolls', 'merchant-header-barnaby');
        if (questNpcId === 'monster-npc' || shopType === 'barnaby') header.classList.add('merchant-header-barnaby');
        else if (shopType === 'potions') header.classList.add('merchant-header-potions');
        else if (shopType === 'stances') header.classList.add('merchant-header-stances');
        else if (shopType === 'scrolls') header.classList.add('merchant-header-scrolls');
        else if (shopType === 'weapons') header.classList.add('merchant-header-weapons');
    }

    const portrait = document.getElementById('merchant-portrait');
    if (portrait) {
        let portraitSrc = null;
        if (questNpcId === 'monster-npc' || shopType === 'barnaby') portraitSrc = asset('/icons/npc-profile/monster-npc-barnaby.webp');
        else if (shopType === 'potions') portraitSrc = asset('/icons/npc-profile/potion-merchant.webp');
        else if (shopType === 'stances') portraitSrc = asset('/icons/npc-profile/stance-npc.webp');
        else if (shopType === 'scrolls') portraitSrc = asset('/icons/npc-profile/scroll-merchant.webp');
        else if (shopType === 'weapons') portraitSrc = asset('/icons/npc-profile/merchant.webp');
        if (portraitSrc) {
            portrait.src = portraitSrc;
            portrait.style.display = '';
        } else {
            portrait.removeAttribute('src');
            portrait.style.display = 'none';
        }
    }

    const modal = document.getElementById('merchant-modal');
    const questPanel = document.getElementById('merchant-quest-panel');
    modal.classList.add('merchant-has-quests');
    modal.classList.toggle('merchant-theme-dark', questNpcId === 'monster-npc' || !['potions', 'stances', 'scrolls'].includes(shopType));
    questPanel.classList.remove('merchant-hidden');
    renderMerchantQuestPanel(questNpcId);

    document.getElementById('merchant-overlay').classList.remove('merchant-hidden');

    // Show / hide the Essentiary shortcut for Barnaby
    const essentiaryBtn = document.getElementById('barnaby-essentiary-btn');
    if (essentiaryBtn) {
        const isBarnabyShop = (questNpcId === 'monster-npc' || shopType === 'barnaby');
        essentiaryBtn.style.display = isBarnabyShop ? '' : 'none';
        essentiaryBtn.onclick = () => {
            closeMerchantModal();
            window.openEssentiary?.();
        };
    }

    const tabs = document.getElementById('merchant-tabs');
    const mainCol = document.getElementById('merchant-main-col');
    if (shopType === 'none' && questNpcId !== 'monster-npc') {
        tabs.style.display = 'none';
        document.getElementById('merchant-body').style.display = 'none';
        document.getElementById('merchant-sell-body').style.display = 'none';
    } else {
        tabs.style.display = 'flex';
        if (questNpcId === 'monster-npc' || shopType === 'barnaby') {
            title = 'Barnaby';
            document.getElementById('merchant-title').textContent = title;
            // tabs.style.display = 'none'; // allow selling to Barnaby now

            _activeMerchantAvailable = _monsterNpcStock;

            // Check for new essences to update stock
            const essencesHeld = [];
            party.forEach(member => {
                if (member.isEmpty) return;
                member.inventory.forEach(item => {
                    if (item && item.name.endsWith(' Essence') && item.name !== 'Life Essence') {
                        essencesHeld.push(item.name);
                    }
                });
            });

            let playNewAudio = false;
            essencesHeld.forEach(essence => {
                if (!_collections.seenEssences.has(essence)) {
                    _collections.seenEssences.add(essence);
                    playNewAudio = true;
                    const baseName = essence.replace(' Essence', '');
                    for (const suffix of ['Armour Parchment', 'Weapons Parchment']) {
                        const pName = `${baseName} ${suffix}`;
                        if (getItemDef(pName) && !_monsterNpcStock.some(e => e.name === pName)) {
                            _monsterNpcStock.push({ name: pName, hq: false });
                            showMessage(`Barnaby recognises the ${essence}! A ${pName} is now available in his shop.`);
                        }
                    }
                }
            });

            if (playNewAudio) {
                playSuccessSound();
                setTimeout(() => {
                    playSoundByUrl(asset('/npcs/monster-npc/new-essence.mp3'), 1.0);
                    showNpcSubtitleForAudio('/npcs/monster-npc/new-essence.mp3');
                }, 1000);
            }
        }

        const shopSubtabs = document.getElementById('merchant-shop-subtabs');
        if (shopSubtabs) {
            shopSubtabs.style.display = (shopType === 'weapons') ? 'flex' : 'none';
            document.getElementById('merchant-shop-tab-weapons')?.classList.add('merchant-shop-subtab-active');
            document.getElementById('merchant-shop-tab-armour')?.classList.remove('merchant-shop-subtab-active');
        }

        _switchMerchantTab('buy');
    }
}

function _switchShopTab(tab) {
    _merchantShopTab = tab;
    document.getElementById('merchant-shop-tab-weapons')?.classList.toggle('merchant-shop-subtab-active', tab === 'weapons');
    document.getElementById('merchant-shop-tab-armour')?.classList.toggle('merchant-shop-subtab-active', tab === 'armour');
    _renderMerchantShop();
    _renderMerchantBasket();
    _updateMerchantTotals();
}

function _switchMerchantTab(mode) {
    _merchantMode = mode;
    const buyBody = document.getElementById('merchant-body');
    const sellBody = document.getElementById('merchant-sell-body');
    const tabBuy = document.getElementById('merchant-tab-buy');
    const tabSell = document.getElementById('merchant-tab-sell');

    if (mode === 'buy') {
        buyBody.style.display = 'flex';
        sellBody.style.display = 'none';
        tabBuy.classList.add('merchant-tab-active');
        tabSell.classList.remove('merchant-tab-active');
        _renderMerchantShop();
        _renderMerchantBasket();
        _updateMerchantTotals();
    } else {
        buyBody.style.display = 'none';
        sellBody.style.display = 'flex';
        tabBuy.classList.remove('merchant-tab-active');
        tabSell.classList.add('merchant-tab-active');
        _renderMerchantPartyItems();
        _renderMerchantSellBasket();
        _updateMerchantSellTotals();
    }
}

// HQ items cost double the base item's buy price. Change HQ_PRICE_MULT to
// tune (or move into crafting.json if you want it data-driven).
const HQ_PRICE_MULT = 2;
function _entryPrice(entry) {
    const base = getItemDef(entry.name)?.value ?? 0;
    return entry.hq ? base * HQ_PRICE_MULT : base;
}

// Find the first stock entry that matches a basket entry by both name and hq,
// so HQ and regular copies are tracked independently.
function _findStockIdx(stockArr, target) {
    return stockArr.findIndex(e => e.name === target.name && !!e.hq === !!target.hq);
}

function _renderMerchantShop() {
    const grid = document.getElementById('merchant-grid');
    grid.innerHTML = '';

    {
        // Build display list: remove one entry per basket item (not all copies)
        const displayAvailable = _activeMerchantAvailable.map(e => ({ ...e }));
        for (const basketItem of _merchantBasket) {
            const idx = _findStockIdx(displayAvailable, basketItem);
            if (idx > -1) displayAvailable.splice(idx, 1);
        }

        // Filter by sub-tab for the weapons merchant, then sort by price ascending
        let filtered = displayAvailable;
        if (_activeMerchantAvailable === _merchantAvailable) {
            filtered = _merchantShopTab === 'weapons'
                ? filtered.filter(e => _WEAPON_TAB_NAMES.has(e.name))
                : filtered.filter(e => !_WEAPON_TAB_NAMES.has(e.name));
        }
        filtered = filtered.slice().sort((a, b) => _entryPrice(a) - _entryPrice(b));

        filtered.forEach(entry => {
            const { name, hq } = entry;
            const itemDef = getItemDef(name);
            if (!itemDef) return;

            const slot = document.createElement('div');
            slot.className = 'merch-slot';

            // Add "eye" icon for parchments in the monster shop to view ingredients
            if (_activeMerchantAvailable === _monsterNpcStock && itemDef.type === 'parchment'
                    && (itemDef.recipeName || itemDef.essenceName)) {
                const eye = document.createElement('div');
                eye.className = 'merchant-slot-inspect';
                eye.innerHTML = '👁';
                eye.title = 'View Ingredients';
                eye.onclick = (e) => {
                    e.stopPropagation();
                    const recipes = _getForgeRecipesForParchment(itemDef.parchmentType, itemDef.recipeName, itemDef.essenceName);
                    _showParchmentViewer(recipes);
                };
                slot.appendChild(eye);
            }

            // Render icon into a sub-container so the eye icon / price appended
            // to the outer slot aren't wiped by renderItemIcon's innerHTML reset.
            const iconBox = document.createElement('div');
            iconBox.className = 'merch-icon-box';
            slot.appendChild(iconBox);
            equip.renderItemIcon({ name, hq }, iconBox, { showCount: false });

            const price = document.createElement('div');
            price.className = 'merch-price';
            price.textContent = `${_entryPrice(entry)}g`;
            slot.appendChild(price);

            slot.addEventListener('click', () => {
                playItemSound(name);
                _merchantBasket.push({ name, hq });
                equip.hideTooltip();
                _renderMerchantShop();
                _renderMerchantBasket();
                _updateMerchantTotals();
            });

            equip.attachTooltipListeners(slot, () => ({ name, hq }), false, true);

            grid.appendChild(slot);
        });
    }
}

function _renderMerchantBasket() {
    const grid = document.getElementById('merchant-basket-grid');
    grid.innerHTML = '';

    {
        _merchantBasket.forEach((entry, idx) => {
            const { name, hq } = entry;
            const itemDef = getItemDef(name);
            if (!itemDef) return;

            const slot = document.createElement('div');
            slot.className = 'merch-slot';

            const iconBox = document.createElement('div');
            iconBox.className = 'merch-icon-box';
            slot.appendChild(iconBox);
            equip.renderItemIcon({ name, hq }, iconBox, { showCount: false });

            const price = document.createElement('div');
            price.className = 'merch-price';
            price.textContent = `${_entryPrice(entry)}g`;
            slot.appendChild(price);

            // Click basket item → return it to the shop
            slot.addEventListener('click', () => {
                playItemSound(name);
                _merchantBasket.splice(idx, 1);
                equip.hideTooltip();
                _renderMerchantShop();
                _renderMerchantBasket();
                _updateMerchantTotals();
            });

            equip.attachTooltipListeners(slot, () => ({ name, hq }), false, true);

            grid.appendChild(slot);
        });
    }
}

function _updateMerchantTotals() {
    const total = _merchantBasket.reduce((sum, e) => sum + _entryPrice(e), 0);

    document.getElementById('merchant-total-val').textContent = total;
    document.getElementById('merchant-gold-val').textContent = partyGold;

    const buyBtn = document.getElementById('merchant-buy-btn');
    buyBtn.disabled = _merchantBasket.length === 0 || partyGold < total;
}

function _buyItems() {
    const total = _merchantBasket.reduce((sum, e) => sum + _entryPrice(e), 0);
    if (partyGold < total) return;

    {
        const boughtItems = [];
        const failedItems = [];

        // Try to add each item to inventory
        for (const entry of _merchantBasket) {
            let added = false;
            // Try to find a slot in any party member's inventory
            for (let i = 0; i < 4; i++) {
                if (party[i].isEmpty) continue;
                if (equip.addItemToInventory(i, entry.name, 1, { hq: entry.hq })) {
                    added = true;
                    boughtItems.push(entry);
                    break;
                }
            }
            if (!added) {
                failedItems.push(entry);
            }
        }

        // Calculate cost of successfully bought items
        const spent = boughtItems.reduce((sum, e) => sum + _entryPrice(e), 0);

        if (spent > 0) {
            removeGold(spent);
            for (const entry of boughtItems) {
                const displayName = entry.hq ? `HQ ${entry.name}` : entry.name;
                addLogEntry({ type: 'item', subtype: 'buy', itemName: displayName, gold: _entryPrice(entry), time: Date.now() });
            }
        }

        if (failedItems.length > 0) {
            showMessage(`Could not carry ${failedItems.length} items (inventory full).`);
        }

        // Remove bought items from available stock (match on name + hq).
        for (const entry of boughtItems) {
            const stockIdx = _findStockIdx(_activeMerchantAvailable, entry);
            if (stockIdx > -1) _activeMerchantAvailable.splice(stockIdx, 1);
        }

        // Basket should now only contain failed items
        _merchantBasket = failedItems;

        _renderMerchantShop();
        _renderMerchantBasket();
        _updateMerchantTotals();
    }
}

// ── Sell-side helpers ────────────────────────────────────────────────────

// Sell price is 1/10th of the item's buy value, ceiled. HQ items sell for
// HQ_PRICE_MULT× more to match the buy-side multiplier.
function _getMerchantSellPrice(name, isHQ = false) {
    const def = getItemDef(name);
    if (!def) return 0;
    const base = Math.ceil((def.value ?? 0) / 10);
    return isHQ ? base * HQ_PRICE_MULT : base;
}

function _renderMerchantPartyItems() {
    const grid = document.getElementById('merchant-party-grid');
    grid.innerHTML = '';

    const CHARACTER_LABELS = ['A', 'B', 'C', 'D'];

    {
        for (let ci = 0; ci < 4; ci++) {
            const member = party[ci];
            if (!member || member.isEmpty) continue;

            member.inventory.forEach((item, invIdx) => {
                if (!item) return;
                // Skip if already in the sell basket
                if (_merchantSellBasket.some(e => e.charIndex === ci && e.invIndex === invIdx)) return;

                const def = getItemDef(item.name);
                if (!def || def.sellable === false) return;

                const stackQty = item.count ?? 1;
                const sellPrice = _getMerchantSellPrice(item.name, !!item.hq) * stackQty;

                const slot = document.createElement('div');
                slot.className = 'merch-slot';

                const tag = document.createElement('div');
                tag.className = 'merch-char-tag';
                tag.textContent = CHARACTER_LABELS[ci];
                slot.appendChild(tag);

                // Render icon into a sub-container so the char tag / price
                // aren't wiped by renderItemIcon's innerHTML reset. The shared
                // renderer draws the icon, count badge, and HQ star overlay.
                const iconBox = document.createElement('div');
                iconBox.className = 'merch-icon-box';
                slot.appendChild(iconBox);
                equip.renderItemIcon(item, iconBox);

                const price = document.createElement('div');
                price.className = 'merch-price';
                price.textContent = `${sellPrice}g`;
                slot.appendChild(price);

                slot.addEventListener('click', () => {
                    playItemSound(item.name);
                    _merchantSellBasket.push({ charIndex: ci, invIndex: invIdx, name: item.name, hq: !!item.hq });
                    equip.hideTooltip();
                    _renderMerchantPartyItems();
                    _renderMerchantSellBasket();
                    _updateMerchantSellTotals();
                });

                equip.attachTooltipListeners(slot, () => ({ name: item.name, hq: !!item.hq }));

                grid.appendChild(slot);
            });
        }
    }
}

function _renderMerchantSellBasket() {
    const grid = document.getElementById('merchant-sell-basket-grid');
    grid.innerHTML = '';

    {
        _merchantSellBasket.forEach((entry, idx) => {
            const def = getItemDef(entry.name);
            if (!def) return;

            const invItem = party[entry.charIndex]?.inventory?.[entry.invIndex];
            const stackQty = invItem?.count ?? 1;
            const sellPrice = _getMerchantSellPrice(entry.name, !!entry.hq) * stackQty;

            const slot = document.createElement('div');
            slot.className = 'merch-slot';

            // Prefer the live inventory entry so render picks up the actual
            // stack count and HQ flag; fall back to the basket entry if the
            // inventory slot was somehow cleared between renders.
            const renderItem = invItem ?? { name: entry.name, hq: !!entry.hq, count: stackQty };
            const iconBox = document.createElement('div');
            iconBox.className = 'merch-icon-box';
            slot.appendChild(iconBox);
            equip.renderItemIcon(renderItem, iconBox);

            const price = document.createElement('div');
            price.className = 'merch-price';
            price.textContent = `${sellPrice}g`;
            slot.appendChild(price);

            // Click → return item to party panel
            slot.addEventListener('click', () => {
                playItemSound(entry.name);
                _merchantSellBasket.splice(idx, 1);
                equip.hideTooltip();
                _renderMerchantPartyItems();
                _renderMerchantSellBasket();
                _updateMerchantSellTotals();
            });

            equip.attachTooltipListeners(slot, () => ({ name: entry.name, hq: !!entry.hq }));

            grid.appendChild(slot);
        });
    }
}

function _updateMerchantSellTotals() {
    const total = _merchantSellBasket.reduce((sum, e) => {
        const invItem = party[e.charIndex]?.inventory?.[e.invIndex];
        const stackQty = invItem?.count ?? 1;
        return sum + _getMerchantSellPrice(e.name, !!e.hq) * stackQty;
    }, 0);

    document.getElementById('merchant-sell-total-val').textContent = total;
    document.getElementById('merchant-sell-gold-val').textContent = partyGold;

    const sellBtn = document.getElementById('merchant-sell-btn');
    sellBtn.disabled = _merchantSellBasket.length === 0;
}

function _sellItems() {
    if (_merchantSellBasket.length === 0) return;

    // Snapshot stack counts up front so price & per-item log entries agree.
    const entries = _merchantSellBasket.map(e => {
        const invItem = party[e.charIndex]?.inventory?.[e.invIndex];
        return { ...e, stackQty: invItem?.count ?? 1 };
    });
    const total = entries.reduce((sum, e) => sum + _getMerchantSellPrice(e.name, !!e.hq) * e.stackQty, 0);
    const totalUnits = entries.reduce((sum, e) => sum + e.stackQty, 0);

    // Remove items from inventory (whole stack per slot; reverse order to keep indices stable).
    const byChar = {};
    for (const entry of entries) {
        if (!byChar[entry.charIndex]) byChar[entry.charIndex] = [];
        byChar[entry.charIndex].push(entry.invIndex);
    }
    for (const ci of Object.keys(byChar)) {
        const indices = byChar[ci].sort((a, b) => b - a); // descending so splicing doesn't shift
        for (const idx of indices) {
            party[ci].inventory[idx] = null;
        }
    }

    addGold(total);
    for (const e of entries) {
        const displayName = e.hq ? `HQ ${e.name}` : e.name;
        addLogEntry({ type: 'item', subtype: 'sell', itemName: displayName, gold: _getMerchantSellPrice(e.name, !!e.hq) * e.stackQty, time: Date.now() });
    }

    _merchantSellBasket = [];
    _renderMerchantPartyItems();
    _renderMerchantSellBasket();
    _updateMerchantSellTotals();
}

function _bindArmorStandSlots(equip, contents) {
    const slots = document.querySelectorAll('.armor-stand-slot');
    slots.forEach((slot) => {
        const slotType = slot.getAttribute('data-slot');
        slot.innerHTML = '';
        slot.classList.remove('occupied');
        slot.onclick = null;

        const itemName = contents[slotType];
        if (itemName) {
            const itemDef = getItemDef(itemName);
            if (itemDef) {
                slot.classList.add('occupied');
                const img = document.createElement('img');
                img.src = asset(itemDef.icon);
                slot.appendChild(img);

                // Left-click → remove from armor stand back to inventory
                slot.onclick = () => {
                    const targetIdx = _armorStandPartyMemberIdx;
                    const target = party[targetIdx];
                    const success = equip.addItemToInventory(targetIdx, itemName);
                    if (success) {
                        playItemSound(itemName);
                        if (_activeSentLabelId) {
                            const label = document.getElementById(_activeSentLabelId);
                            if (label) label.textContent = `Taken by ${target.name}`;
                        }
                        contents[slotType] = null;
                        equip.hideTooltip();
                        equip.updateEffectiveStats(target);
                        refreshPartyCards();
                        _bindArmorStandSlots(equip, contents);
                        _renderArmorStandPartyInv();
                    } else {
                        showMessage(`${target.name}'s inventory is full!`);
                    }
                };
            }
        }

        // Hover tooltip
        equip.attachTooltipListeners(slot, () => {
            if (!contents[slotType]) return null;
            return {
                name: contents[slotType]
            };
        });
    });
}

function _bindChestSlots(equip, slots, contents) {
    slots.forEach((slot, i) => {
        slot.innerHTML = '';
        slot.classList.remove('occupied');
        slot.onclick = null;
        slot.oncontextmenu = null;

        const entry = contents[i];
        const itemName = typeof entry === 'string' ? entry : entry?.name;
        const isHQ = typeof entry === 'object' && !!entry?.hq;
        if (itemName) {
            const itemDef = getItemDef(itemName);
            if (itemDef) {
                slot.classList.add('occupied');

                // Construct a temporary item object for the shared renderer
                const tempItem = {
                    name: itemName,
                    hq: isHQ,
                    count: typeof entry === 'object' ? entry.quantity : 1
                };
                equip.renderItemIcon(tempItem, slot);

                // Left-click → send to the currently selected party member tab
                slot.onclick = () => {
                    _sendChestItem(equip, slots, contents, i, itemDef, _chestPartyMemberIdx);
                };

                // Right-click → pick recipient
                if (itemName !== 'Gold Coins') {
                    slot.oncontextmenu = (e) => {
                        e.preventDefault();
                        _showChestCtxMenu(e.clientX, e.clientY, equip, slots, contents, i, itemDef);
                    };
                } else {
                    slot.oncontextmenu = (e) => { e.preventDefault(); };
                }
            }
        }

        // Hover tooltip — call this for ALL slots to ensure listeners are updated or cleared
        equip.attachTooltipListeners(slot, () => {
            if (!contents[i]) return null;
            const entry = contents[i];
            const isObj = typeof entry === 'object';
            return {
                name: itemName,
                hq: isObj && !!entry.hq,
                quantity: isObj && entry.quantity ? entry.quantity : null
            };
        });
    });
}

function _sendChestItem(equip, slots, contents, slotIdx, itemDef, targetIdx) {
    const entry = contents[slotIdx];
    const isGold = (typeof entry === 'string' ? entry : entry?.name) === 'Gold Coins';
    if (isGold) {
        const amount = typeof entry === 'object' && entry.quantity ? entry.quantity : 1;
        addGold(amount);
        contents[slotIdx] = null;
        const slot = slots[slotIdx];
        slot.innerHTML = '';
        slot.classList.remove('occupied');
        slot.onclick = null;
        slot.oncontextmenu = null;
        equip.hideTooltip();
        if (_activeShrineLootObj?.userData.isPortalActivatorStatue) {
            _applyEggGlow(_activeShrineLootObj.userData.eggModel, contents);
            if (contents.filter(c => c !== null).length === 0) {
                const ud = _activeShrineLootObj.userData;
                _collections.eggEmptied.add(`${window.currentLevel},${ud.gridRow},${ud.gridCol}`);
            }
        }
        // Save state immediately
        if (_activeShrineLootObj?.userData.persistenceKey) {
            _containerContentsPersistence[_activeShrineLootObj.userData.persistenceKey] = contents;
        }
        _activeShrineLootObj?.userData.syncVisuals?.();
        return;
    }

    const target = party[targetIdx];
    const itemQuantity = typeof entry === 'object' && entry.quantity ? entry.quantity : 1;
    const isHQ = typeof entry === 'object' && !!entry.hq;
    const success = equip.addItemToInventory(targetIdx, itemDef.name, itemQuantity, { hq: isHQ });
    if (success) {
        addLogEntry({ type: 'item', subtype: 'loot', itemName: itemDef.name, time: Date.now() });
        playItemSound(itemDef.name);
        if (_activeSentLabelId) {
            const label = document.getElementById(_activeSentLabelId);
            if (label) {
                const wsSuffix = itemDef.weaponSkill?.name ? ` · Skill: ${itemDef.weaponSkill.name}` : '';
                label.textContent = `Sent to ${target.name}${wsSuffix}`;
            }
        }
        if (itemDef.weaponSkill) {
            showInlineHelp('first-wskill-pickup', {
                text: `<strong>${itemDef.name}</strong> has a Weapon Skill (<strong>${itemDef.weaponSkill.name}</strong>), marked by the glowing corner emblem on its icon. Equip it and <strong>right-click</strong> the hand slot in combat to unleash it!`
            });
        }
        contents[slotIdx] = null;
        const slot = slots[slotIdx];
        slot.innerHTML = '';
        slot.classList.remove('occupied');
        slot.onclick = null;
        slot.oncontextmenu = null;
        equip.hideTooltip();
        if (_activeShrineLootObj?.userData.isPortalActivatorStatue) {
            _applyEggGlow(_activeShrineLootObj.userData.eggModel, contents);
            // If empty, mark as emptied in persistence
            if (contents.filter(c => c !== null).length === 0) {
                const ud = _activeShrineLootObj.userData;
                _collections.eggEmptied.add(`${window.currentLevel},${ud.gridRow},${ud.gridCol}`);
            }
        }
        // Save state immediately
        if (_activeShrineLootObj?.userData.persistenceKey) {
            _containerContentsPersistence[_activeShrineLootObj.userData.persistenceKey] = contents;
        }
        _activeShrineLootObj?.userData.syncVisuals?.();
        // Refresh the deposit panel so the received item shows up
        if (targetIdx === _chestPartyMemberIdx) _renderChestPartyInv();
    } else {
        showMessage(`${target.name}'s inventory is full!`);
    }
}

function _outsideClickHandler(e) {
    const menu = document.getElementById('chest-ctx-menu');
    if (!menu.contains(e.target)) {
        _hideChestCtxMenu();
        document.removeEventListener('mousedown', _outsideClickHandler);
    }
}

function _showChestCtxMenu(x, y, equip, slots, contents, slotIdx, itemDef) {
    const menu = document.getElementById('chest-ctx-menu');
    const list = document.getElementById('chest-ctx-list');
    list.innerHTML = '';

    party.filter(m => !m.isEmpty).forEach(target => {
        const targetIdx = party.indexOf(target);
        const row = document.createElement('div');
        row.className = 'inv-ctx-give-item' + (target.isDead ? ' dead' : '');

        const canvas = document.createElement('canvas');
        canvas.width = 26;
        canvas.height = 26;
        drawPortrait(canvas, target);

        const nameSpan = document.createElement('span');
        nameSpan.textContent = target.name;

        row.appendChild(canvas);
        row.appendChild(nameSpan);
        if (!target.isDead) {
            row.addEventListener('click', () => {
                _sendChestItem(equip, slots, contents, slotIdx, itemDef, targetIdx);
                _hideChestCtxMenu();
            });
        }
        list.appendChild(row);
    });

    menu.classList.remove('chest-ctx-hidden');
    _chestCtxOpen = true;
    document.addEventListener('mousedown', _outsideClickHandler);

    // Position near cursor, flip if near viewport edges
    const mw = menu.offsetWidth || 160;
    const mh = menu.offsetHeight || 100;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let lx = x + 6;
    let ly = y + 4;
    if (lx + mw > vw - 8) lx = x - mw - 6;
    if (ly + mh > vh - 8) ly = y - mh - 4;
    menu.style.left = lx + 'px';
    menu.style.top = ly + 'px';
}

// ── Alchemy message bar ───────────────────────────────────────────────────────
// Displays feedback inside the modal rather than using the global showMessage.
// type: 'success' | 'fail' | 'info'
let _alchemyMsgTimer = null;

function showAlchemyMessage(text, type = 'info') {
    const bar = document.getElementById('alchemy-message-bar');
    const span = document.getElementById('alchemy-message-text');
    if (!bar || !span) return;

    if (_alchemyMsgTimer) { clearTimeout(_alchemyMsgTimer); _alchemyMsgTimer = null; }

    span.textContent = text;
    bar.className = `alchemy-msg-visible alchemy-msg-${type}`;

    _alchemyMsgTimer = setTimeout(() => {
        bar.className = '';
        _alchemyMsgTimer = null;
    }, 4000);
}

function _clearAlchemyMessage() {
    if (_alchemyMsgTimer) { clearTimeout(_alchemyMsgTimer); _alchemyMsgTimer = null; }
    const bar = document.getElementById('alchemy-message-bar');
    if (bar) bar.className = '';
}

// ── Recipes: derived at runtime from potions.json entries that have an
//    "ingredients" field. To add or change a recipe, edit potions.json only.
//    Ingredient entries: { name: string, quantity: number }
function _getAlchemyRecipes() {
    return POTIONS_DATA
        .filter(p => Array.isArray(p.ingredients) && p.ingredients.length > 0)
        .map(p => ({ ingredients: p.ingredients, result: p.name }));
}

function _transmute() {
    // Block if a potion is already waiting in the result slot
    if (_alchemyContents[8] !== null) {
        showAlchemyMessage('Take the potion from the result slot before transmuting again.', 'info');
        return;
    }

    // Gather ingredients (slots 0-7)
    const ingredients = _alchemyContents.slice(0, 8).filter(Boolean);

    if (ingredients.length === 0) {
        showAlchemyMessage('Add ingredients before transmuting.', 'info');
        return;
    }

    playAlchemySound();
    const _alchemyImgs = [
        document.getElementById('alchemy-header-icon'),
        document.querySelector('.workbench-deco-alchemy .workbench-deco-img'),
    ].filter(Boolean);
    const _alchemyFlame = asset('/icons/alchemy2.webp');
    _alchemyImgs.forEach(img => { img._origSrc = img.src; img.src = _alchemyFlame; });
    setTimeout(() => _alchemyImgs.forEach(img => { img.src = img._origSrc; }), 500);
    const recipes = _getAlchemyRecipes();

    // Try each recipe — quantity-aware matching
    let matchedResult = null;
    for (const recipe of recipes) {
        const pool = [...ingredients];
        let matched = true;
        for (const needed of recipe.ingredients) {
            let remaining = needed.quantity;
            while (remaining > 0) {
                const idx = pool.indexOf(needed.name);
                if (idx === -1) { matched = false; break; }
                pool.splice(idx, 1);
                remaining--;
            }
            if (!matched) break;
        }
        if (matched && pool.length === 0) {
            matchedResult = recipe.result;
            break;
        }
    }

    if (matchedResult) {
        const outcome = rollCraftOutcome('alchemy');
        const usedIngredients = [...ingredients];

        if (outcome === 'fail') {
            // Lose only essence ingredients; everything else stays in its slot
            for (let i = 0; i < 8; i++) {
                if (_alchemyContents[i] && isEssenceIngredient(_alchemyContents[i])) {
                    _alchemyContents[i] = null;
                }
            }
            addLogEntry({ type: 'item', subtype: 'alchemy-fail', ingredients: usedIngredients, time: Date.now() });
            setTimeout(() => {
                showAlchemyMessage('The reaction fails — the essences are spoiled.', 'fail');
                playCraftFailSound();
                _renderAlchemySlots();
            }, 500);
        } else {
            const isHQ = outcome === 'hq';
            for (let i = 0; i < 8; i++) _alchemyContents[i] = null;
            const isNew = !_collections.knownAlchemyRecipes.has(matchedResult);
            _collections.knownAlchemyRecipes.delete(matchedResult);
            _collections.knownAlchemyRecipes.add(matchedResult);
            addLogEntry({ type: 'item', subtype: 'alchemy', itemName: matchedResult, hq: isHQ, ingredients: usedIngredients, time: Date.now() });
            _renderKnownAlchemyRecipes();
            setTimeout(() => {
                _alchemyContents[8] = { name: matchedResult, hq: isHQ };
                const displayName = isHQ ? hqDisplayName(matchedResult) : matchedResult;
                const msg = isHQ
                    ? `Transmutation successful! You created an ${displayName}!`
                    : (isNew
                        ? `Transmutation successful! You discovered the recipe for ${matchedResult}!`
                        : `Transmutation successful! You created a ${matchedResult}.`);
                showAlchemyMessage(msg, 'success');
                if (isHQ) playCraftHqSound();
                else playSuccessSound();
                _renderAlchemySlots();
            }, 500);
        }
    } else {
        // Ingredients are preserved — nothing is consumed
        showAlchemyMessage('The ingredients do not react — nothing happens.', 'fail');
    }

    _renderAlchemySlots();
}

export function openAlchemyModal() {
    _alchemyModalOpen = true;
    _alchemyOpenOrigin = { row: player.gridRow, col: player.gridCol };
    playAlchemySound();
    _activeSentLabelId = null;
    _clearAlchemyMessage();
    const overlay = document.getElementById('alchemy-overlay');
    overlay.classList.remove('chest-hidden');

    _renderAlchemySlots();
    _renderKnownAlchemyRecipes();
}

export function closeAlchemyModal() {
    const overlay = document.getElementById('alchemy-overlay');
    if (overlay) overlay.classList.add('chest-hidden');
    _alchemyModalOpen = false;
    _alchemyOpenOrigin = null;
    _hideAlchemyItemPicker();
    _hideAlchemyParchmentPicker();
    _hideChestCtxMenu();
    equip.hideTooltip();
}

/**
 * Renders the current _alchemyContents into the alchemy modal slots.
 */
function _renderAlchemySlots() {
    const slots = document.querySelectorAll('.alchemy-slot');
    {
        slots.forEach((slot, i) => {
            slot.innerHTML = '';
            slot.classList.remove('occupied');
            slot.onclick = null;
            slot.oncontextmenu = null;

            const entry = _alchemyContents[i];
            if (!entry) {
                // Empty slot hint
                if (i < 8) { // Only for ingredient slots, not result
                    slot.onclick = (e) => _showAlchemyItemPicker(e.clientX, e.clientY, i);
                    equip.attachTooltipListeners(slot, () => ({ name: "Empty Ingredient Slot", description: "Click to select an ingredient from your party's inventory." }));
                }
                return;
            }

            const itemName = typeof entry === 'string' ? entry : entry.name;
            const isHQ = typeof entry === 'object' && !!entry.hq;
            const itemDef = getItemDef(itemName);
            if (!itemDef) return;

            slot.classList.add('occupied');
            equip.renderItemIcon({ name: itemName, hq: isHQ }, slot, { showCount: false });

            // Left-click → send to first available party member (remove from academy)
            slot.onclick = () => {
                const defaultIdx = party.findIndex(m => !m.isEmpty);
                if (defaultIdx !== -1) {
                    const success = equip.addItemToInventory(defaultIdx, itemName, 1, { hq: isHQ });
                    if (success) {
                        _alchemyContents[i] = null;
                        _renderAlchemySlots();
                        equip.hideTooltip();
                        playItemSound(itemName);
                    } else {
                        showAlchemyMessage(`${party[defaultIdx].name}'s inventory is full!`, 'info');
                    }
                }
            };

            // Right-click → pick recipient
            slot.oncontextmenu = (e) => {
                e.preventDefault();
                _showAlchemyCtxMenu(e.clientX, e.clientY, equip, i, itemDef, isHQ);
            };

            // Hover tooltip — result slot gets a "take it" hint
            if (i === 8) {
                equip.attachTooltipListeners(slot, () => _alchemyContents[8]
                    ? { name: itemName, hq: isHQ, description: 'Click to take into your inventory. Right-click to choose who receives it.' }
                    : null);
            } else {
                equip.attachTooltipListeners(slot, () => _alchemyContents[i]
                    ? { name: itemName, hq: isHQ, description: 'Click to return to inventory. Right-click to choose who receives it.' }
                    : null);
            }
        });
    }
}

/**
 * Shows a context menu to pick which party member takes the item from alchemy.
 */
function _showAlchemyCtxMenu(x, y, equip, slotIdx, itemDef, isHQ = false) {
    const menu = document.getElementById('chest-ctx-menu');
    const list = document.getElementById('chest-ctx-list');
    list.innerHTML = '';

    party.filter(m => !m.isEmpty).forEach(target => {
        const targetIdx = party.indexOf(target);
        const row = document.createElement('div');
        row.className = 'inv-ctx-give-item' + (target.isDead ? ' dead' : '');

        const canvas = document.createElement('canvas');
        canvas.width = 26;
        canvas.height = 26;
        drawPortrait(canvas, target);

        const nameSpan = document.createElement('span');
        nameSpan.textContent = target.name;

        row.appendChild(canvas);
        row.appendChild(nameSpan);
        if (!target.isDead) {
            row.addEventListener('click', () => {
                const success = equip.addItemToInventory(targetIdx, itemDef.name, 1, { hq: isHQ });
                if (success) {
                    _alchemyContents[slotIdx] = null;
                    _renderAlchemySlots();
                    equip.hideTooltip();
                    playItemSound(itemDef.name);
                } else {
                    showAlchemyMessage(`${target.name}'s inventory is full!`, 'info');
                }
                _hideChestCtxMenu();
            });
        }
        list.appendChild(row);
    });

    menu.classList.remove('chest-ctx-hidden');
    _chestCtxOpen = true;
    document.addEventListener('mousedown', _outsideClickHandler);

    // Position near cursor
    const mw = menu.offsetWidth || 160;
    const mh = menu.offsetHeight || 100;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let lx = x + 6;
    let ly = y + 4;
    if (lx + mw > vw - 8) lx = x - mw - 6;
    if (ly + mh > vh - 8) ly = y - mh - 4;
    menu.style.left = lx + 'px';
    menu.style.top = ly + 'px';
}

/**
 * Shows a picker with all unequipped loot items from the party's collective inventory.
 */
function _showAlchemyItemPicker(x, y, slotIdx) {
    const picker = document.getElementById('alchemy-picker');
    const grid = document.getElementById('alchemy-picker-grid');
    grid.innerHTML = '';

    let hasLoot = false;

    {
        party.forEach((member, memberIdx) => {
            if (member.isEmpty) return;

            member.inventory.forEach((item, invIdx) => {
                if (!item) return;
                const itemName = item.name; // inventory stores { name, slot } objects
                const def = getItemDef(itemName);
                if (def?.slot !== 'loot') return;

                hasLoot = true;
                const slot = document.createElement('div');
                slot.className = 'picker-slot';

                const img = document.createElement('img');
                img.src = asset(def.icon);
                slot.appendChild(img);

                const count = item.count ?? 1;
                if (count > 1) {
                    const badge = document.createElement('div');
                    badge.className = 'inv-count-badge';
                    badge.textContent = count;
                    slot.appendChild(badge);
                }

                slot.onclick = () => {
                    _alchemyContents[slotIdx] = itemName;
                    const currentCount = item.count ?? 1;
                    if (currentCount > 1) {
                        item.count = currentCount - 1;
                    } else {
                        member.inventory[invIdx] = null;
                    }
                    _renderAlchemySlots();
                    _hideAlchemyItemPicker();
                    equip.hideTooltip();
                    playItemSound(itemName);
                };

                equip.attachTooltipListeners(slot, () => ({ name: def.name, description: `Held by ${member.name}. Click to add to workshop.` }));
                grid.appendChild(slot);
            });
        });

        if (!hasLoot) {
            const msg = document.createElement('div');
            msg.className = 'picker-empty-msg';
            msg.textContent = "No ingredients found in party inventory.";
            grid.appendChild(msg);
        }

        picker.classList.remove('picker-hidden');

        // Position near clicked slot
        const pw = picker.offsetWidth || 280;
        const ph = picker.offsetHeight || 200;
        const vw = window.innerWidth;
        const vh = window.innerHeight;

        // Prefer showing it above the clicked point
        let lx = x - (pw / 2);
        let ly = y - ph - 10;

        if (lx < 10) lx = 10;
        if (lx + pw > vw - 10) lx = vw - pw - 10;
        if (ly < 10) ly = y + 20; // Flip below if no space above
        if (ly + ph > vh - 10) ly = vh - ph - 10;

        picker.style.left = lx + 'px';
        picker.style.top = ly + 'px';
    }
}

function _hideAlchemyItemPicker() {
    const picker = document.getElementById('alchemy-picker');
    if (picker) picker.classList.add('picker-hidden');
}

/**
 * Returns true if the alchemy modal is currently visible.
 */
export function isAlchemyModalOpen() {
    return _alchemyModalOpen;
}

/**
 * Tries to add an item to the first available ingredient slot (0-7).
 */
export function addItemToAlchemy(itemName) {
    for (let i = 0; i < 8; i++) {
        if (_alchemyContents[i] === null) {
            _alchemyContents[i] = itemName;
            if (_alchemyModalOpen) _renderAlchemySlots();
            return true;
        }
    }
    showAlchemyMessage('The ingredient slots are full!', 'info');
    return false;
}

function _hideChestCtxMenu() {
    document.getElementById('chest-ctx-menu').classList.add('chest-ctx-hidden');
    _chestCtxOpen = false;
}

let _bonePileIdSeq = 0;
function _nextPileId() { return ++_bonePileIdSeq; }

// Returns unique bone piles at the given cell, ordered by pileId.
function _getBonePilesAtCell(col, row) {
    const seen = new Map();
    for (const obj of interactables) {
        const ud = obj.userData;
        if (!ud || !ud.isBonePile) continue;
        if (ud.gridCol !== col || ud.gridRow !== row) continue;
        if (!seen.has(ud.pileId)) {
            seen.set(ud.pileId, { pileId: ud.pileId, contents: ud.contents, mesh: obj });
        }
    }
    return [...seen.values()].sort((a, b) => a.pileId - b.pileId);
}

// Small sub-cell XZ offset so stacked piles on the same cell don't perfectly overlap.
function _stackedPileOffset(col, row) {
    const count = _getBonePilesAtCell(col, row).length;
    if (count === 0) return { x: 0, z: 0 };
    const positions = [
        { x:  0.18, z:  0.0  },
        { x: -0.18, z:  0.0  },
        { x:  0.0,  z:  0.18 },
        { x:  0.0,  z: -0.18 },
        { x:  0.14, z:  0.14 },
        { x: -0.14, z: -0.14 },
        { x:  0.14, z: -0.14 },
        { x: -0.14, z:  0.14 },
    ];
    return positions[(count - 1) % positions.length];
}

function _mountCorpseModel(parentScene, loader, col, row, contents, pileId, stagger, corpseType = 'bone', persistenceKey = null) {
    const cfg = getCorpseConfig(corpseType);
    const _spawnGen = _spawnGeneration;
    loader.load(asset(cfg.modelPath), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const wrapper = new THREE.Group();
        wrapper.position.set(col * CELL + stagger.x, 0, row * CELL + stagger.z);
        wrapper.rotation.y = Math.random() * Math.PI * 2;

        const model = gltf.scene;
        if (cfg.targetSize != null) {
            model.updateMatrixWorld(true);
            const rawBox = new THREE.Box3().setFromObject(model);
            const rawSize = new THREE.Vector3();
            rawBox.getSize(rawSize);
            const maxHoriz = Math.max(rawSize.x, rawSize.z);
            const scaleFactor = maxHoriz > 1e-4 ? cfg.targetSize / maxHoriz : (cfg.scale ?? 0.45);
            model.scale.setScalar(scaleFactor);
        } else {
            model.scale.setScalar(cfg.scale ?? 0.4);
        }
        if (cfg.autoGround) {
            model.updateMatrixWorld(true);
            const groundedBox = new THREE.Box3().setFromObject(model);
            const minY = Number.isFinite(groundedBox.min.y) ? groundedBox.min.y : 0;
            model.position.set(0, -minY + (cfg.offsetY ?? 0.01), 0);
        } else {
            model.position.set(0, cfg.offsetY ?? 0.05, 0);
        }
        applyCorpseMaterialStyle(model, cfg, THREE);
        wrapper.add(model);
        parentScene.add(wrapper);
        // Ensure world matrices (and SkinnedMesh bone matrices, e.g. bone pile GLB)
        // are updated before registering in `interactables`. Otherwise a raycast
        // firing before the next render frame poisons SkinnedMesh.boundingSphere
        // using identity bone matrices, permanently breaking clicks on that corpse.
        wrapper.updateMatrixWorld(true);

        wrapper.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.userData.isBonePile = true;
                child.userData.corpseType = cfg.id;
                child.userData.pileId = pileId;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                child.userData.contents = contents;
                if (persistenceKey) {
                    child.userData.persistenceKey = persistenceKey;
                }
                if (child.isSkinnedMesh) {
                    child.boundingSphere = null;
                    child.computeBoundingSphere();
                }
                interactables.push(child);
            }
        });
    });
}

function addBonePile(scene, loader, col, row, contents = [], corpseType = 'bone') {
    const persistenceKey = `bone:${window.currentLevel},${col},${row}`;
    if (_containerContentsPersistence[persistenceKey]) {
        contents = _containerContentsPersistence[persistenceKey];
    }
    _containerContentsPersistence[persistenceKey] = contents;
    const pileId = _nextPileId();
    const stagger = _stackedPileOffset(col, row);
    _mountCorpseModel(scene, loader, col, row, contents, pileId, stagger, corpseType, persistenceKey);
}

/**
 * Spawn a corpse pile at the given grid cell.
 *
 * Two call modes:
 *   • Fresh kill — pass `droppedItems` (a flat list of item names). A new
 *     25-slot inventory array is built and the items go into the first slots.
 *   • Reload — pass `existingContents` (an already-built 25-slot array, e.g.
 *     `m.corpseContents` from a saved monster). It's used directly so that any
 *     later loot/deposit edits the same array the monster holds a reference to.
 *
 * Returns the corpseContents array so callers can stash it on `m.corpseContents`.
 */
export function spawnCorpse(col, row, droppedItems = [], existingContents = null, corpseType = 'bone') {
    let corpseContents;
    if (Array.isArray(existingContents) && existingContents.length > 0) {
        corpseContents = existingContents;
    } else {
        corpseContents = [
            null, null, null, null, null,
            null, null, null, null, null,
            null, null, null, null, null,
            null, null, null, null, null,
            null, null, null, null, null
        ];
        let slotIdx = 0;
        for (const itemName of droppedItems) {
            if (slotIdx >= corpseContents.length) break;
            corpseContents[slotIdx] = itemName;
            slotIdx++;
        }
    }

    const pileId = _nextPileId();
    const stagger = _stackedPileOffset(col, row);
    _mountCorpseModel(objectsGroup, _gltfLoader, col, row, corpseContents, pileId, stagger, corpseType, null);
    return corpseContents;
}

/**
 * Spawns a small critter corpse on the floor. Clicking it picks the critter up
 * into the party's inventory as an alchemical ingredient item.
 */
export function spawnCritterCorpse(col, row, critterName, modelPath = null, scale = 0.22, onPickup = null) {
    if (!objectsGroup) return;
    const _spawnGen = _spawnGeneration;
    const wrapper = new THREE.Group();
    wrapper.position.set(col * CELL, 0, row * CELL);
    wrapper.rotation.y = Math.random() * Math.PI * 2;

    // Invisible click hitbox so tiny critters are easy to pick up off the floor
    const hitGeo = new THREE.BoxGeometry(0.45, 0.25, 0.45);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.y = 0.12;
    hitMesh.userData.isCritterCorpse = true;
    hitMesh.userData.critterName = critterName;
    hitMesh.userData.gridRow = row;
    hitMesh.userData.gridCol = col;
    hitMesh.userData.corpseWrapper = wrapper;
    hitMesh.userData.onPickup = onPickup;
    wrapper.add(hitMesh);
    interactables.push(hitMesh);
    objectsGroup.add(wrapper);

    if (!modelPath) return;
    _gltfLoader.load(modelPath, (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        // If already picked up before the GLB finished loading, abort cleanly
        if (!wrapper.parent) return;
        const model = gltf.scene;
        model.scale.setScalar(scale);
        // Lay the critter on its side on the dungeon floor (except Dungeon Bat,
        // whose wide wingspan should rest flat on its back instead of upright on one wing)
        if (critterName === 'Dungeon Bat') {
            model.rotation.x = -Math.PI / 2;
        } else {
            model.rotation.z = Math.PI / 2;
        }
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        model.position.y = -box.min.y + 0.01;
        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                if (child.material) {
                    const mat = child.material.clone ? child.material.clone() : child.material;
                    if (mat.color) mat.color.multiplyScalar(0.65);
                    if (mat.roughness !== undefined) mat.roughness = 1.0;
                    if (mat.metalness !== undefined) mat.metalness = 0.0;
                    child.material = mat;
                }
                child.userData.isCritterCorpse = true;
                child.userData.critterName = critterName;
                child.userData.gridRow = row;
                child.userData.gridCol = col;
                child.userData.corpseWrapper = wrapper;
                child.userData.onPickup = onPickup;
                interactables.push(child);
            }
        });
        wrapper.add(model);
    });
}

export function spawnDroppedItem(col, row, itemName, quantity = 1) {
    if (itemName === 'Gold Coins') {
        const spriteMat = new THREE.SpriteMaterial({ color: 0xffffff });
        const sprite = new THREE.Sprite(spriteMat);

        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = asset('/icons/gold_coins.webp');
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = 256;
            canvas.height = 256;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, 256, 256);

            ctx.font = 'bold 80px Arial';
            ctx.fillStyle = 'white';
            ctx.strokeStyle = 'black';
            ctx.lineWidth = 6;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            ctx.strokeText(quantity.toString(), 128, 128);
            ctx.fillText(quantity.toString(), 128, 128);

            const tex = new THREE.CanvasTexture(canvas);
            tex.minFilter = THREE.LinearFilter;
            sprite.material.map = tex;
            sprite.material.needsUpdate = true;
        };

        sprite.position.set(col * CELL, 0.5, row * CELL);
        sprite.scale.set(0.8, 0.8, 0.8);

        sprite.userData.isDroppedItem = true;
        sprite.userData.itemName = itemName;
        sprite.userData.quantity = quantity;
        sprite.userData.gridCol = col;
        sprite.userData.gridRow = row;
        interactables.push(sprite);

        const light = createVirtualPointLight(0xffaa00, 1, 3);
        light.position.set(0, 0.2, 0);
        sprite.add(light);

        const originY = sprite.position.y;
        new Tween(sprite.position, tweenGroup)
            .to({ y: originY + 0.2 }, 1000)
            .easing(Easing.Quadratic.InOut)
            .yoyo(true)
            .repeat(Infinity)
            .start();

        objectsGroup.add(sprite);
        return;
    }

    const geometry = new THREE.SphereGeometry(0.15, 8, 8);
    const material = new THREE.MeshLambertMaterial({
        color: 0xffff00,
        emissive: 0xff8800,
        emissiveIntensity: 0.8
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(col * CELL, 0.5, row * CELL);

    mesh.userData.isDroppedItem = true;
    mesh.userData.itemName = itemName;
    mesh.userData.gridCol = col;
    mesh.userData.gridRow = row;
    interactables.push(mesh);

    // Optional: add a light
    const light = createVirtualPointLight(0xffaa00, 1, 3);
    light.position.set(0, 0.2, 0);
    mesh.add(light);

    // Animation
    const originY = mesh.position.y;
    new Tween(mesh.position, tweenGroup)
        .to({ y: originY + 0.2 }, 1000)
        .easing(Easing.Quadratic.InOut)
        .yoyo(true)
        .repeat(Infinity)
        .start();

    objectsGroup.add(mesh);
}

// ─────────────────────────────────────────────────────────────────────────────
//  SAVE GAME — world state serialization
// ─────────────────────────────────────────────────────────────────────────────

/** Returns all gate/portal progression flags. */
export function getWorldFlags() {
    return {
        ..._state,
        disarmedTraps: [..._collections.disarmedTraps],
        seenEssences: [..._collections.seenEssences],
        unlockedRecipes: [..._collections.unlockedRecipes],
        monsterNpcStock: _monsterNpcStock.map(e => ({ ...e })),
    };
}

export function setLevel1HoleRoomSpawned(val) { _state.level1HoleRoomSpawned = val; }
export function setStanceNpcDeparted(val) { _state.stanceNpcDeparted = val; }
export function setScrollNpcDeparted(val) { _state.scrollNpcDeparted = val; }
export function setHeroDoorUnlocked(val) { _state.heroDoorUnlocked = !!val; }

/** Restores gate/portal flags. Call BEFORE spawnObjectsForLevel(). */
export function setWorldFlags(flags) {
    if (!flags) return;
    // Reset _state to its initial defaults, then overlay any keys present in
    // the incoming flags. This ensures a save with fewer keys doesn't leave
    // stale values from a prior session on _state.
    for (const key of Object.keys(_state)) {
        if (flags[key] !== undefined) {
            _state[key] = flags[key];
        } else {
            // Default: 0 for crystalShrineState (number), false otherwise.
            _state[key] = (typeof _state[key] === 'number') ? 0 : false;
        }
    }
    _collections.seenEssences = new Set(flags.seenEssences ?? []);
    _collections.unlockedRecipes = new Set(flags.unlockedRecipes ?? []);
    _collections.disarmedTraps = new Set(flags.disarmedTraps ?? []);
    _monsterNpcStock = (flags.monsterNpcStock ?? []).map(_normStock).filter(Boolean);
    // The Aqua Man pit lives at (32, 33) on level 2. Restoring the "hole closed"
    // flag must mutate that cell so the pit stops swallowing the party after a
    // save+refresh. (Shifted to col 33 from col 23 due to column shift).
    if (_state.level2HoleClosed) level2Map[32][33] = CELL_FLOOR;
    // The west-annex cauldron's hidden passage: opening it knocks out the centre
    // rear-wall grid at (18,3). Re-apply on restore so the passage stays walkable.
    if (_state.level2CauldronWallOpened) level2Map[18][3] = CELL_FLOOR;
    // The swamp-room cauldron's hidden passage on Level 3: opening it knocks out
    // the centre rear-wall grid at (3,20). Re-apply on restore so it stays walkable.
    if (_state.level3CauldronWallOpened) level3Map[3][20] = CELL_FLOOR;
    // The demon-room cauldron's hidden passage on Level 4: opening it knocks out
    // the rear-wall grid at (11,30). Re-apply on restore so it stays walkable.
    if (_state.level4CauldronWallOpened) level4Map[11][30] = CELL_FLOOR;
    if (_state.level1HoleRoomSpawned) {
        for (let r = 51; r <= 53; r++) {
            for (let c = 3; c <= 5; c++) {
                level1Map[r][c] = CELL_FLOOR;
            }
        }
    }
}

export function addPitLadder(scene, loader, col, row, rotY, offsetX = 0, offsetZ = 0, scale = 0.5) {
    _registerContainerCameraOffset(col, row, rotY, offsetX, offsetZ, { preferOffset: true });
    // Punch an opening in the ceiling above the ladder so it visibly leads up
    // into a shaft back to the upper level.
    addCeilingHole(scene, row, col, { offsetX, offsetZ });

    const ladderGroup = new THREE.Group();
    ladderGroup.position.set(col * CELL + offsetX, 0, row * CELL + offsetZ);
    ladderGroup.rotation.y = rotY;

    // Solid invisible click hitbox covering the full ladder face (including gaps
    // between rails and rungs) so clicking anywhere on the ladder works reliably
    // without missing through open rungs or raycasting the high-poly SkinnedMesh.
    const hitWidth = Math.max(0.75, 0.55 * scale);
    const hitGeo = new THREE.BoxGeometry(0.35, WALL_H, hitWidth);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(0, WALL_H / 2, 0);
    hitMesh.userData.isPitLadder = true;
    hitMesh.userData.gridRow = row;
    hitMesh.userData.gridCol = col;
    ladderGroup.add(hitMesh);
    interactables.push(hitMesh);
    scene.add(ladderGroup);

    const _spawnGen = _spawnGeneration;
    loader.load(asset('/items/ladder.glb'), (gltf) => {
        if (_spawnGen !== _spawnGeneration) return;
        const model = gltf.scene;
        model.scale.set(scale, scale * 1.5, scale);
        model.traverse((child) => {
            if (child.isMesh) {
                // Prevent SkinnedMesh bounding-sphere frustum culling when up close
                child.frustumCulled = false;
            }
        });
        ladderGroup.add(model);
    });
}

/** Returns a snapshot of merchant stock. */
export function getMerchantStock() { return _merchantAvailable.map(e => ({ ...e })); }

/** Restores merchant stock. Accepts legacy string-array saves via _normStock. */
export function setMerchantStock(stock) { if (stock) _merchantAvailable = stock.map(_normStock).filter(Boolean); }

/** Returns a snapshot of potion merchant stock. */
export function getPotionMerchantStock() { return _potionMerchantAvailable.map(e => ({ ...e })); }

/** Restores potion merchant stock. Accepts legacy string-array saves via _normStock. */
export function setPotionMerchantStock(stock) { if (stock) _potionMerchantAvailable = stock.map(_normStock).filter(Boolean); }

function _applyPotionLevelUnlock(minLevel, addToAvailable) {
  const unlock = POTION_LEVEL_UNLOCKS.find(u => u.minLevel === minLevel);
  if (!unlock) return;
  for (const it of unlock.stock) {
    const k = `${it.name}|${it.hq ? 1 : 0}`;
    POTION_MERCHANT_INITIAL_COUNTS.set(k, (POTION_MERCHANT_INITIAL_COUNTS.get(k) ?? 0) + 1);
    if (addToAvailable) _potionMerchantAvailable.push({ name: it.name, hq: it.hq });
  }
  _potionMerchantUnlockedLevels.add(minLevel);
}

/**
 * Tops up the potion merchant's stock toward initial counts. Adds at most `units`
 * items per call, preferring slots with the largest deficit so refill stays balanced.
 * Never exceeds the per-slot initial count, so unbought stock stays unchanged.
 * Unlocks any level-gated stock for levels the player has now reached.
 */
export function replenishPotionMerchant(units = 2) {
  const currentLevel = window.currentLevelReached ?? 0;
  for (const unlock of POTION_LEVEL_UNLOCKS) {
    if (unlock.minLevel <= currentLevel && !_potionMerchantUnlockedLevels.has(unlock.minLevel)) {
      _applyPotionLevelUnlock(unlock.minLevel, true);
    }
  }
  const cur = new Map();
  for (const it of _potionMerchantAvailable) {
    const k = `${it.name}|${it.hq ? 1 : 0}`;
    cur.set(k, (cur.get(k) ?? 0) + 1);
  }
  // Priority items refill an extra +2 (toward initial + bonus) every trigger,
  // independent of the shared `units` budget below.
  for (const [k, init] of POTION_MERCHANT_INITIAL_COUNTS) {
    const [name, hqFlag] = k.split('|');
    if (!POTION_MERCHANT_PRIORITY_RESTOCK.has(name)) continue;
    const target = init + POTION_MERCHANT_PRIORITY_BONUS;
    const have = cur.get(k) ?? 0;
    const add = Math.min(POTION_MERCHANT_PRIORITY_BONUS, target - have);
    for (let i = 0; i < add; i++) {
      _potionMerchantAvailable.push({ name, hq: hqFlag === '1' });
      cur.set(k, (cur.get(k) ?? 0) + 1);
    }
  }
  const deficits = [];
  for (const [k, init] of POTION_MERCHANT_INITIAL_COUNTS) {
    const have = cur.get(k) ?? 0;
    if (have < init) deficits.push({ k, missing: init - have });
  }
  deficits.sort((a, b) => b.missing - a.missing);
  let added = 0;
  while (added < units && deficits.some(d => d.missing > 0)) {
    for (const d of deficits) {
      if (added >= units) break;
      if (d.missing <= 0) continue;
      const [name, hqFlag] = d.k.split('|');
      _potionMerchantAvailable.push({ name, hq: hqFlag === '1' });
      d.missing--;
      added++;
    }
  }
}

/** Returns a snapshot of stance merchant stock. */
export function getStanceMerchantStock() { return _stanceMerchantAvailable.map(e => ({ ...e })); }

/** Restores stance merchant stock. */
export function setStanceMerchantStock(stock) { if (stock) _stanceMerchantAvailable = stock.map(_normStock).filter(Boolean); }

/** Returns a snapshot of scroll merchant stock. */
export function getScrollMerchantStock() { return _scrollMerchantAvailable.map(e => ({ ...e })); }

/** Restores scroll merchant stock. */
export function setScrollMerchantStock(stock) { if (stock) _scrollMerchantAvailable = stock.map(_normStock).filter(Boolean); }

// ─────────────────────────────────────────────
//  KNOWN RECIPES — RENDER
// ─────────────────────────────────────────────

function _countPartyItem(itemName) {
    let count = 0;
    for (const member of party) {
        if (member.isEmpty) continue;
        for (const item of member.inventory) {
            if (item && item.name === itemName) count += (item.count ?? 1);
        }
    }
    return count;
}

function _renderKnownAlchemyRecipes() {
    const list = document.getElementById('alchemy-known-recipes-list');
    if (!list) return;
    list.innerHTML = '';
    if (_collections.knownAlchemyRecipes.size === 0) {
        list.innerHTML = '<div class="bench-no-recipes">No recipes discovered yet.</div>';
        return;
    }
    const allNames = [..._collections.knownAlchemyRecipes].reverse();
    const filtered = _alchemyRecipeFilter === 'craftable'
        ? allNames.filter(name => {
              const r = POTIONS_DATA.find(p => p.name === name);
              return r && r.ingredients.every(ing => _countPartyItem(ing.name) >= ing.quantity);
          })
        : allNames;
    if (filtered.length === 0) {
        list.innerHTML = '<div class="bench-no-recipes">No craftable recipes available.</div>';
        return;
    }
    filtered.forEach(resultName => {
        const recipe = POTIONS_DATA.find(p => p.name === resultName);
        if (!recipe) return;
        const entry = document.createElement('div');
        entry.className = 'bench-recipe-entry';
        entry.title = 'Click to load ingredients';

        let canCraft = true;
        let ingredientsHtml = '';
        for (const ing of recipe.ingredients) {
            const hasQty = _countPartyItem(ing.name);
            const isSufficient = hasQty >= ing.quantity;
            if (!isSufficient) canCraft = false;

            const colorClass = isSufficient ? 'bench-ing-have' : 'bench-ing-missing';
            ingredientsHtml += `<span class="bench-recipe-ing ${colorClass}">• ${ing.quantity}× ${ing.name}</span>`;
        }

        entry.innerHTML = `<span class="bench-recipe-name ${canCraft ? 'recipe-ready' : ''}">${resultName}</span>` + ingredientsHtml;
        entry.onclick = () => _autoPopulateAlchemySlots(recipe);
        list.appendChild(entry);
    });
}

function _renderKnownForgeRecipes() {
    const list = document.getElementById('anvil-known-recipes-list');
    if (!list) return;
    list.innerHTML = '';
    if (_collections.knownForgeRecipes.size === 0) {
        list.innerHTML = '<div class="bench-no-recipes">No recipes discovered yet.</div>';
        return;
    }
    const allNames = [..._collections.knownForgeRecipes].reverse();
    const filtered = _forgeRecipeFilter === 'craftable'
        ? allNames.filter(name => {
              const r = FORGE_DATA.find(r => r.name === name);
              return r && r.ingredients.every(ing => _countPartyItem(ing.name) >= ing.quantity);
          })
        : allNames;
    if (filtered.length === 0) {
        list.innerHTML = '<div class="bench-no-recipes">No craftable recipes available.</div>';
        return;
    }
    filtered.forEach(resultName => {
        const recipe = FORGE_DATA.find(r => r.name === resultName);
        if (!recipe) return;
        const entry = document.createElement('div');
        entry.className = 'bench-recipe-entry';
        entry.title = 'Click to load materials';

        let canCraft = true;
        let ingredientsHtml = '';
        for (const ing of recipe.ingredients) {
            const hasQty = _countPartyItem(ing.name);
            const isSufficient = hasQty >= ing.quantity;
            if (!isSufficient) canCraft = false;

            const colorClass = isSufficient ? 'bench-ing-have' : 'bench-ing-missing';
            ingredientsHtml += `<span class="bench-recipe-ing ${colorClass}">• ${ing.quantity}× ${ing.name}</span>`;
        }

        entry.innerHTML = `<span class="bench-recipe-name ${canCraft ? 'recipe-ready' : ''}">${resultName}</span>` + ingredientsHtml;
        entry.onclick = () => _autoPopulateForgeSlots(recipe);
        list.appendChild(entry);
    });
}

function _returnItemToParty(itemName) {
    for (let pi = 0; pi < party.length; pi++) {
        if (party[pi].isEmpty) continue;
        if (equip.addItemToInventory(pi, itemName)) return true;
    }
    return false;
}

function _returnAlchemyIngredients() {
    let returnedAny = false;
    let fullInventory = false;
    for (let i = 0; i < 8; i++) {
        if (_alchemyContents[i]) {
            if (_returnItemToParty(_alchemyContents[i])) {
                _alchemyContents[i] = null;
                returnedAny = true;
            } else {
                fullInventory = true;
            }
        }
    }
    if (fullInventory) {
        showMessage('Not enough room in party inventory to return all items!');
    }
    if (returnedAny) {
        _renderAlchemySlots();
    }
}

function _returnForgeIngredients() {
    let returnedAny = false;
    let fullInventory = false;
    for (let i = 0; i < 8; i++) {
        if (_forgeContents[i]) {
            if (_returnItemToParty(_forgeContents[i])) {
                _forgeContents[i] = null;
                returnedAny = true;
            } else {
                fullInventory = true;
            }
        }
    }
    if (fullInventory) {
        showMessage('Not enough room in party inventory to return all items!');
    }
    if (returnedAny) {
        _renderForgeSlots();
    }
}

function _autoPopulateAlchemySlots(recipe) {
    // Move to most recently used
    _collections.knownAlchemyRecipes.delete(recipe.name);
    _collections.knownAlchemyRecipes.add(recipe.name);
    _renderKnownAlchemyRecipes();

    // Return any existing ingredient slot contents to inventory
    for (let i = 0; i < 8; i++) {
        if (_alchemyContents[i]) {
            if (_returnItemToParty(_alchemyContents[i])) {
                _alchemyContents[i] = null;
            }
        }
    }
    // Fill slots from party inventory, ingredient by ingredient.
    // Stacked slots (count > 1) may feed multiple alchemy slots from one inventory entry.
    let slotIdx = 0;
    for (const needed of recipe.ingredients) {
        let remaining = needed.quantity;
        outer: for (const member of party) {
            if (member.isEmpty) continue;
            for (let invIdx = 0; invIdx < member.inventory.length; invIdx++) {
                while (remaining > 0 && slotIdx < 8) {
                    const item = member.inventory[invIdx];
                    if (!item || item.name !== needed.name) break;
                    _alchemyContents[slotIdx++] = item.name;
                    equip.consumeItemAt(member, invIdx, 1);
                    remaining--;
                }
                if (remaining === 0 || slotIdx >= 8) break outer;
            }
        }
    }
    _renderAlchemySlots();
}

function _autoPopulateForgeSlots(recipe) {
    // Move to most recently used
    _collections.knownForgeRecipes.delete(recipe.name);
    _collections.knownForgeRecipes.add(recipe.name);
    _renderKnownForgeRecipes();

    // Return any existing material slot contents to inventory
    for (let i = 0; i < 8; i++) {
        if (_forgeContents[i]) {
            if (_returnItemToParty(_forgeContents[i])) {
                _forgeContents[i] = null;
            }
        }
    }
    // Fill slots from party inventory, ingredient by ingredient.
    // Stacked slots (count > 1) may feed multiple forge slots from one inventory entry.
    let slotIdx = 0;
    for (const needed of recipe.ingredients) {
        let remaining = needed.quantity;
        outer: for (const member of party) {
            if (member.isEmpty) continue;
            for (let invIdx = 0; invIdx < member.inventory.length; invIdx++) {
                while (remaining > 0 && slotIdx < 8) {
                    const item = member.inventory[invIdx];
                    if (!item || item.name !== needed.name) break;
                    _forgeContents[slotIdx++] = item.name;
                    equip.consumeItemAt(member, invIdx, 1);
                    remaining--;
                }
                if (remaining === 0 || slotIdx >= 8) break outer;
            }
        }
    }
    _renderForgeSlots();
}

// ─────────────────────────────────────────────
//  KNOWN RECIPES — PARCHMENT SUBMISSION
// ─────────────────────────────────────────────

const _ALCHEMY_PARCHMENT_TYPES = new Set(['minor-potions', 'party-potions', 'potions']);
const _FORGE_PARCHMENT_TYPES = new Set(['forge-armour', 'forge-weapons', 'essence-armour', 'essence-weapons', 'essence-recipe']);

function _getAlchemyRecipesForParchment(parchmentType) {
    return POTIONS_DATA.filter(p => {
        if (parchmentType === 'minor-potions') return !p.partyPotion && p.name.startsWith('Minor');
        if (parchmentType === 'party-potions') return p.partyPotion;
        if (parchmentType === 'potions') return !p.partyPotion && !p.name.startsWith('Minor');
        return false;
    }).map(p => p.name);
}

function _getForgeRecipesForParchment(parchmentType, recipeName, essenceName) {
    if (parchmentType === 'essence-recipe' && recipeName) {
        return [recipeName];
    }
    if ((parchmentType === 'essence-armour' || parchmentType === 'essence-weapons') && essenceName) {
        return [...new Set(FORGE_DATA
            .filter(item => item.ingredients.some(i => i.name === essenceName))
            .filter(item => parchmentType === 'essence-weapons'
                ? _FORGE_WEAPON_NAMES.has(item.name)
                : !_FORGE_WEAPON_NAMES.has(item.name))
            .map(item => item.name))];
    }
    return FORGE_DATA.filter(item => {
        if (parchmentType === 'forge-weapons') return _FORGE_WEAPON_NAMES.has(item.name);
        if (parchmentType === 'forge-armour') return !_FORGE_WEAPON_NAMES.has(item.name);
        return false;
    }).map(item => item.name);
}

function _submitParchmentToAlchemy(parchmentDef, memberIdx, invIdx) {
    const names = _getAlchemyRecipesForParchment(parchmentDef.parchmentType);
    const newCount = names.filter(n => !_collections.knownAlchemyRecipes.has(n)).length;
    names.forEach(n => {
        _collections.knownAlchemyRecipes.delete(n);
        _collections.knownAlchemyRecipes.add(n);
    });
    party[memberIdx].inventory[invIdx] = null;
    _renderKnownAlchemyRecipes();
    _hideAlchemyParchmentPicker();
    const msg = newCount > 0
        ? `Parchment studied! ${newCount} new recipe${newCount > 1 ? 's' : ''} learned.`
        : 'Parchment studied — all recipes already known.';
    showAlchemyMessage(msg, newCount > 0 ? 'success' : 'info');
    playLearntSound();
}

function _submitParchmentToForge(parchmentDef, memberIdx, invIdx) {
    const names = _getForgeRecipesForParchment(parchmentDef.parchmentType, parchmentDef.recipeName, parchmentDef.essenceName);
    const newCount = names.filter(n => !_collections.knownForgeRecipes.has(n)).length;
    names.forEach(n => {
        _collections.knownForgeRecipes.delete(n);
        _collections.knownForgeRecipes.add(n);
    });
    party[memberIdx].inventory[invIdx] = null;
    _renderKnownForgeRecipes();
    _hideAnvilParchmentPicker();
    const msg = newCount > 0
        ? `Parchment studied! ${newCount} new recipe${newCount > 1 ? 's' : ''} learned.`
        : 'Parchment studied — all recipes already known.';
    showForgeMessage(msg, newCount > 0 ? 'success' : 'info');
    playLearntSound();
}

function _showAlchemyParchmentPicker(x, y) {
    const picker = document.getElementById('alchemy-parchment-picker');
    const grid = document.getElementById('alchemy-parchment-picker-grid');
    grid.innerHTML = '';
    let found = false;
    party.forEach((member, memberIdx) => {
        if (member.isEmpty) return;
        member.inventory.forEach((item, invIdx) => {
            if (!item) return;
            const def = getItemDef(item.name);
            if (!def || def.type !== 'parchment' || !_ALCHEMY_PARCHMENT_TYPES.has(def.parchmentType)) return;
            found = true;
            const slot = document.createElement('div');
            slot.className = 'picker-slot';
            const img = document.createElement('img');
            img.src = asset(def.icon);
            slot.appendChild(img);
            const owner = document.createElement('div');
            owner.className = 'picker-slot-owner';
            const canvas = document.createElement('canvas');
            canvas.width = 14; canvas.height = 14;
            drawPortrait(canvas, member);
            owner.appendChild(canvas);
            slot.appendChild(owner);
            slot.onclick = () => _submitParchmentToAlchemy(def, memberIdx, invIdx);
            equip.attachTooltipListeners(slot, () => ({ name: def.name, description: `Held by ${member.name}. Click to study.` }));
            grid.appendChild(slot);
        });
    });
    if (!found) {
        const msg = document.createElement('div');
        msg.className = 'picker-empty-msg';
        msg.textContent = 'No alchemy parchments in party inventory.';
        grid.appendChild(msg);
    }
    picker.classList.remove('picker-hidden');
    const pw = picker.offsetWidth || 280;
    const ph = picker.offsetHeight || 160;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let lx = x - pw / 2;
    let ly = y - ph - 10;
    if (lx < 10) lx = 10;
    if (lx + pw > vw - 10) lx = vw - pw - 10;
    if (ly < 10) ly = y + 20;
    if (ly + ph > vh - 10) ly = vh - ph - 10;
    picker.style.left = lx + 'px';
    picker.style.top = ly + 'px';
}

function _hideAlchemyParchmentPicker() {
    const picker = document.getElementById('alchemy-parchment-picker');
    if (picker) picker.classList.add('picker-hidden');
}

/**
 * Shows the visual parchment viewer for one or more forge recipes.
 * @param {string[]} recipeNames - array of recipe names to display
 */
function _showParchmentViewer(recipeNames) {
    const overlay = document.getElementById('parchment-viewer-overlay');
    const content = document.getElementById('parchment-viewer-content');
    if (!overlay || !content) return;

    content.innerHTML = '';
    const recipes = recipeNames.map(n => FORGE_DATA.find(r => r.name === n)).filter(Boolean);
    if (recipes.length === 0) return;

    const wrapper = document.createElement('div');
    wrapper.className = 'essence-parchment-wrapper';

    const parchment = document.createElement('div');
    parchment.className = 'essence-parchment';

    recipes.forEach((recipe, i) => {
        const headerContainer = document.createElement('div');
        headerContainer.className = 'parchment-header';
        headerContainer.innerHTML = `
            <h3 class="parchment-title">${recipe.name}</h3>
            <div class="parchment-subtitle">Ancient Crafting Recipe</div>
        `;
        parchment.appendChild(headerContainer);

        const ingredientsList = document.createElement('div');
        ingredientsList.className = 'parchment-ingredients';

        recipe.ingredients.forEach(ing => {
            const itemDef = getItemDef(ing.name);
            if (!itemDef) return;

            const itemDiv = document.createElement('div');
            itemDiv.className = 'parchment-item';
            itemDiv.innerHTML = `
                <img src="${asset(itemDef.icon)}" alt="${ing.name}">
                <div class="parchment-item-info">
                    <span class="parchment-item-name">${ing.name}</span>
                    <span class="parchment-item-qty">Quantity: ${ing.quantity}</span>
                </div>
            `;
            ingredientsList.appendChild(itemDiv);
        });

        parchment.appendChild(ingredientsList);

        if (i < recipes.length - 1) {
            const divider = document.createElement('hr');
            divider.className = 'parchment-divider';
            parchment.appendChild(divider);
        }
    });

    const footer = document.createElement('div');
    footer.className = 'parchment-footer';
    footer.textContent = "The monster's scribbles are hard to read, but the instructions are clear.";
    parchment.appendChild(footer);

    wrapper.appendChild(parchment);
    content.appendChild(wrapper);

    overlay.classList.remove('merchant-hidden');
}

function _showAnvilParchmentPicker(x, y) {
    const picker = document.getElementById('anvil-parchment-picker');
    const grid = document.getElementById('anvil-parchment-picker-grid');
    grid.innerHTML = '';
    let found = false;
    party.forEach((member, memberIdx) => {
        if (member.isEmpty) return;
        member.inventory.forEach((item, invIdx) => {
            if (!item) return;
            const def = getItemDef(item.name);
            if (!def || def.type !== 'parchment') return;
            if (_FORGE_PARCHMENT_TYPES.has(def.parchmentType)) {
                found = true;
                const slot = document.createElement('div');
                slot.className = 'picker-slot';
                const img = document.createElement('img');
                img.src = asset(def.icon);
                slot.appendChild(img);
                const owner = document.createElement('div');
                owner.className = 'picker-slot-owner';
                const canvas = document.createElement('canvas');
                canvas.width = 14; canvas.height = 14;
                drawPortrait(canvas, member);
                owner.appendChild(canvas);
                slot.appendChild(owner);
                slot.onclick = () => _submitParchmentToForge(def, memberIdx, invIdx);
                equip.attachTooltipListeners(slot, () => ({ name: def.name, description: `Held by ${member.name}. Click to study.` }));
                grid.appendChild(slot);
            }
        });
    });
    if (!found) {
        const msg = document.createElement('div');
        msg.className = 'picker-empty-msg';
        msg.textContent = 'No forge parchments in party inventory.';
        grid.appendChild(msg);
    }
    picker.classList.remove('picker-hidden');
    const pw = picker.offsetWidth || 280;
    const ph = picker.offsetHeight || 160;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let lx = x - pw / 2;
    let ly = y - ph - 10;
    if (lx < 10) lx = 10;
    if (lx + pw > vw - 10) lx = vw - pw - 10;
    if (ly < 10) ly = y + 20;
    if (ly + ph > vh - 10) ly = vh - ph - 10;
    picker.style.left = lx + 'px';
    picker.style.top = ly + 'px';
}

function _hideAnvilParchmentPicker() {
    const picker = document.getElementById('anvil-parchment-picker');
    if (picker) picker.classList.add('picker-hidden');
}

// ─────────────────────────────────────────────
//  SAVE / RESTORE
// ─────────────────────────────────────────────

/**
 * Capture this module's world state for a future save system. Pure getter —
 * no side effects, no orchestration. Pair with `restoreWorldState`.
 */
export function captureWorldState() {
    return {
        flags: getWorldFlags(),
        merchantStock: getMerchantStock(),
        potionMerchantStock: getPotionMerchantStock(),
        potionMerchantUnlockedLevels: [..._potionMerchantUnlockedLevels],
        stanceMerchantStock: getStanceMerchantStock(),
        scrollMerchantStock: getScrollMerchantStock(),
        knownAlchemyRecipes: [..._collections.knownAlchemyRecipes],
        knownForgeRecipes: [..._collections.knownForgeRecipes],
        eggEmptied: Array.from(_collections.eggEmptied),
        openedTrialGates: Array.from(_collections.openedTrialGates),
        spokenToNpcs: Array.from(_collections.spokenToNpcs),
        smashedProps: Array.from(_collections.smashedProps),
        laidTraps: _collections.laidTraps.map(t => ({ ...t })),
        containerContents: _containerContentsPersistence,
        starterStashItems: _persistedStarterStashItems,
    };
}

export function restoreWorldState(data) {
    if (!data) return;
    setWorldFlags(data.flags ?? null);
    if (data.merchantStock) setMerchantStock(data.merchantStock);
    if (data.potionMerchantStock) setPotionMerchantStock(data.potionMerchantStock);
    _potionMerchantUnlockedLevels = new Set(data.potionMerchantUnlockedLevels ?? []);
    for (const level of _potionMerchantUnlockedLevels) _applyPotionLevelUnlock(level, false);
    if (data.stanceMerchantStock) setStanceMerchantStock(data.stanceMerchantStock);
    if (data.scrollMerchantStock) setScrollMerchantStock(data.scrollMerchantStock);
    _collections.knownAlchemyRecipes = new Set(data.knownAlchemyRecipes ?? []);
    _collections.knownForgeRecipes = new Set(data.knownForgeRecipes ?? []);
    _collections.eggEmptied = new Set(data.eggEmptied ?? []);
    _collections.openedTrialGates = new Set(data.openedTrialGates ?? []);
    _collections.spokenToNpcs = new Set(data.spokenToNpcs ?? []);
    _collections.smashedProps = new Set(data.smashedProps ?? []);
    _collections.laidTraps = (data.laidTraps ?? []).map(t => ({ ...t }));
    _containerContentsPersistence = data.containerContents ?? {};
    // Only apply starterStashItems if the field is explicitly present in the
    // payload. An old save without the field would otherwise clobber the
    // live `_persistedStarterStashItems` to null, causing the stash to
    // respawn with the level-def defaults.
    if ('starterStashItems' in data) {
        setPersistedStarterStashItems(data.starterStashItems);
    }
    // If the warden gate was already opened in this save, immediately unfreeze monsters 900/901
    if (_state.level2WardenGateOpened) {
        monsters.filter(m => m.id === 900 || m.id === 901).forEach(m => {
            m._frozen = false;
            if (m.mixer) m.mixer.timeScale = 1;
        });
    }
}

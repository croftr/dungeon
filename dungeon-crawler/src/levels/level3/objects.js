// ─────────────────────────────────────────────────────────────────────────────
//  LEVEL 3 – The Abyssal Crypts (Expanded 49×53 layout)
//  Object/container/portal/gate placement + redistributed loot & breakable props.
//  Called by spawnObjectsForLevel() in objects.js with a ctx containing all
//  helper functions and level-state flags.
// ─────────────────────────────────────────────────────────────────────────────

import { asset } from '../../assets.js';
import { FLAME_ZONE_LEVEL, ICE_ZONE_LEVEL } from '../../map.js';
import { addSwirlPortal } from '../swirl-portal.js';
import { FLAME_ZONE_ARRIVAL } from '../flame-zone/map.js';
import { ICE_ZONE_ARRIVAL } from '../ice-zone/map.js';
import { addBreakablePropPreset } from '../breakable-props.js';

export function spawnLevel3Objects(ctx) {
    const {
        group, loader,
        addChest, addTreasurePile, addWeaponRack, addSpellCabinet, addPortalActivatorStatue,
        addPortal, addTrap1, addDroppedTorch, addInteractiveCauldron,
        interactables,
    } = ctx;

    // ── Portals ───────────────────────────────────────────────────────────────
    // Return portal to Level 0 — lands next to the Level 3 portal in the starter room, facing north
    addPortal(group, loader, 11, 27, 0, Math.PI, 0, 0.85, 13, 12, 0);

    // Exit portal (game end) at the far end of the exit corridor
    addPortal(group, loader, 20, 27, -1, Math.PI, 0, 0.85);

    // ── Core Rooms Loot (exact same total item pool, de-stacked) ─────────────
    // South-West room (row 25, col 1 against west wall)
    addWeaponRack(group, loader, 1, 25, -Math.PI / 2, -0.75, 0, [
        'Vampiric Dagger',
    ]);

    // North-East room (row 8, col 19)
    addSpellCabinet(group, loader, 19, 8, 0, 0.45, -1.0, [
        'Scroll of Sleep',
    ]);

    // South-East room (row 24, col 19)
    addChest(group, loader, 19, 24, 0, -0.8, [
        'Greatsword',
    ]);

    // Water Room with crocodiles (row 12, col 15)
    addChest(group, loader, 15, 12, -Math.PI / 2, 0.7, [
        'Water Dagger',
        'Scroll of Waterbolt',
    ]);

    // ── Portal Activator Eggs ─────────────────────────────────────────────────
    // Inside the hidden NE cauldron passage treasure room — contains Blue Crystal
    addPortalActivatorStatue(group, loader, 24, 4, 0, 0.45, ['Blue Crystal']);

    // Across the east crystal bridge, centre of the far room (col 24, row 16) — Red Crystal
    addPortalActivatorStatue(group, loader, 24, 16, 0, 0.45, ['Red Crystal']);

    // Weapon rack next to the egg, against the east wall (col 25, row 16)
    addWeaponRack(group, loader, 25, 16, Math.PI / 2, 0.75, 0, [
        "Warden's Shield",
    ]);

    // ── Swamp-room cauldron (far NE corner) ───────────────────────────────────
    addDroppedTorch(group, loader, 19, 2, -Math.PI / 2, 0.6, 0);
    addDroppedTorch(group, loader, 19, 4, -Math.PI / 2, 0.6, 0);
    addInteractiveCauldron(group, loader, 19, 3, Math.PI, 0.5, -0.1, 0, 0, 3, 19, 3);

    // Hidden cauldron treasure room (rows 2–4, cols 23–25) — key & gold reward
    addChest(group, loader, 24, 2, 0, -0.6, [
        'Schematic Key',
    ], asset('/items/containers/dark-red-chest.glb'), true, -0.45);

    addTreasurePile(group, loader, 24, 2, 0, -0.6, [
        'Balance Pendant',
        { name: 'Gold Coins', quantity: 200 },
    ], 0.45);

    // ── Spread-out Crypt Wing Containers (same original Level 3 items) ────────
    // South-Central Vault (col 18, row 45) — guarded by the line of 5 spiked heads at row 43
    addChest(group, loader, 18, 45, Math.PI, 0.7, [
        'Plate Cloak',
        "Tracker's Medallion",
    ]);

    // Far-NE Crypt Chamber (col 45, row 3)
    addChest(group, loader, 45, 3, 0, -0.7, [
        'Rune Pendant',
        'Chain Cloak',
    ]);

    // Far-SE Crypt End (col 44, row 44)
    addWeaponRack(group, loader, 44, 44, Math.PI, 0, 0.65, [
        'Silver Mace',
        'Silver Bolts',
        'Poison Arrows',
    ]);

    // East-Mid Side Crypt (col 28, row 22)
    addSpellCabinet(group, loader, 28, 22, Math.PI / 2, -0.7, 0, [
        "Trapper's Manual",
    ]);

    // ── Breakable Crypt Props & Smashable Barricades ──────────────────────────
    // Swamp Room organic dressing
    addBreakablePropPreset(ctx, 'fungusPod', 1, 1, 0.3, { offsetX: -0.15, offsetZ: -0.15 });
    addBreakablePropPreset(ctx, 'fungusPod', 10, 5, -0.5, { offsetZ: 0.15 });
    addBreakablePropPreset(ctx, 'slimeBlob', 18, 1, 0.4, { offsetX: 0.15, offsetZ: -0.15 });

    // Ancient Skull & Bone Totem Shrines (3 hits)
    addBreakablePropPreset(ctx, 'skullTotem', 29, 3, Math.PI / 4, { offsetX: -0.15, offsetZ: -0.15 });   // NE Ossuary Hall
    addBreakablePropPreset(ctx, 'skullTotem', 5, 44, -Math.PI / 4, { offsetX: -0.15, offsetZ: 0.15 });   // SW Deep Tomb
    addBreakablePropPreset(ctx, 'skullTotem', 34, 44, -Math.PI * 0.75, { offsetX: 0.15, offsetZ: 0.15 }); // Deep SE Chamber

    // Cracked Stone Crypt Urns on Pedestals (2 hits)
    addBreakablePropPreset(ctx, 'stoneUrn', 11, 30, -0.3, { offsetX: 0.15, offsetZ: -0.15 });            // SW Crypt Hall
    addBreakablePropPreset(ctx, 'stoneUrn', 25, 31, 0.4, { offsetX: 0.15, offsetZ: -0.15 });             // Central-South Ossuary
    addBreakablePropPreset(ctx, 'stoneUrn', 44, 29, -0.5, { offsetX: 0.15, offsetZ: -0.15 });            // SE Inner Crypt

    // Corridor Barricades (must be smashed to pass)
    addBreakablePropPreset(ctx, 'cratesAndUrns', 26, 9, Math.PI / 2);                                    // Blocks Far-East corridor
    addBreakablePropPreset(ctx, 'barrels', 3, 34, 0.2);                                                  // Blocks SW catacomb descent
    addBreakablePropPreset(ctx, 'rustyCage', 33, 36, 0);                                                 // Heavy 4-hit barricade on SE shortcut

    // Line of 5 Spiked Monster Heads (3 hits each) facing North toward party entering South-Central Vault
    for (let c = 16; c <= 20; c++) {
        addBreakablePropPreset(ctx, 'headOnSpike', c, 43, Math.PI);
    }

    // Extra crypt clutter
    addBreakablePropPreset(ctx, 'barrels', 51, 23, -Math.PI / 3, { offsetX: 0.2, offsetZ: 0.2 });        // Far-East Gallery
    addBreakablePropPreset(ctx, 'rustyCage', 35, 6, -Math.PI / 4, { offsetX: 0.2, offsetZ: 0.2 });       // NE Ossuary Hall

    // ── Trap ──────────────────────────────────────────────────────────────────
    // Guards the entry corridor to the central minotaur room
    addTrap1(group, loader, 22, 10);

    // ── Flame alcove (bottom corridor) ────────────────────────────────────────
    addSwirlPortal(group, interactables, 20, 25, FLAME_ZONE_LEVEL,
        FLAME_ZONE_ARRIVAL.row, FLAME_ZONE_ARRIVAL.col, FLAME_ZONE_ARRIVAL.facing, { variant: 'red' });

    // ── Ice alcove (east corridor) ────────────────────────────────────────────
    addSwirlPortal(group, interactables, 19, 19, ICE_ZONE_LEVEL,
        ICE_ZONE_ARRIVAL.row, ICE_ZONE_ARRIVAL.col, ICE_ZONE_ARRIVAL.facing, { variant: 'ice' });
}

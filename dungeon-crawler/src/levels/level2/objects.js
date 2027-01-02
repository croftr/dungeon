import { CELL, CROW_REALM_LEVEL } from '../../map.js';
import { asset } from '../../assets.js';
import { addMistPortal } from '../mist-portal.js';
import { CROW_ENTRY } from '../crow-realm/map.js';
import { addBreakablePropPreset } from '../breakable-props.js';

// ─────────────────────────────────────────────────────────────────────────────
//  LEVEL 2 – The Deep Passage (Expanded 50×58 layout)
//  Object/container/portal/gate placement + redistributed loot & breakable props.
//  Called by spawnObjectsForLevel() in objects.js with a ctx containing all
//  helper functions and level-state flags.
// ─────────────────────────────────────────────────────────────────────────────

export function spawnLevel2Objects(ctx) {
    const {
        group, loader,
        addChest, addTreasurePile, addStairs, addTrap1,
        addPortal, addPortcullis, addKeyhole,
        addSpellCabinet, addWeaponRack, addPortalActivatorStatue,
        createWallButton, addCustomNPC,
        addDroppedTorch, addDecoration, addInteractiveCauldron,
        level2PortcullisOpened,
        level2GiantPortcullisOpened,
        level2WardenGateOpened,
        stanceNpcDeparted,
        setStanceNpcDeparted,
        interactables,
    } = ctx;

    // ── Portal back to Level 0 ────────────────────────────────────────────────
    addPortal(group, loader, 12, 1, 0, Math.PI / 2, -0.85, 0, 13, 13, 0);

    // ── New passage: Portcullis & Wall Button ─────────────────────────────────
    addPortcullis(group, loader, 6, 4, Math.PI / 2, level2WardenGateOpened);

    // Bear trap in the chest room — springs when the wardens come alive
    if (!level2WardenGateOpened) addTrap1(group, loader, 4, 5);

    // Button to open the gate, placed on south face of north wall of anteroom at col 8, row 2
    const { group: gateBtn } = createWallButton(+1, {
        portcullisRow: 4,
        portcullisCol: 6,
        wallRow: 2,
        wallCol: 8,
        animAxis: 'z',
        animDir: +1
    }, 'z');
    gateBtn.position.set(8 * CELL, 1.25, 2 * CELL + 1.0);
    group.add(gateBtn);

    // ── Spell Cabinets (core + expanded wings) ────────────────────────────────
    addSpellCabinet(group, loader, 15, 3, 0, 0, -0.7, ['Scroll of Resist Ice']);
    addSpellCabinet(group, loader, 12, 8, Math.PI / 2, -0.7, 0, ['Scroll of Fireball']);
    // Spread into NE Hall A (Wing 1)
    addSpellCabinet(group, loader, 28, 1, 0, 0, -0.7, ['Scroll of Resist Fire']);
    // Spread into West-South Crypt (Wing 3)
    addSpellCabinet(group, loader, 7, 34, Math.PI, 0, 0.7, ['Scroll of Resist Water']);

    // ── Core Iconic Chests ────────────────────────────────────────────────────
    // Behind Warden gate (col 3, row 4)
    addChest(group, loader, 3, 4, Math.PI / 2, 0, [
        'Three Eyed Familiar',
    ], asset('/items/containers/dark-red-chest.glb'), true, -0.7);

    // Room C (col 19, row 13) — early Level 2 Blacksmith's Forge repair item
    addChest(group, loader, 19, 13, Math.PI, 0.7, [
        'Life Orb',
        'Runed Forge Bellows',
    ]);

    // Ice gauntlet reward chest (col 13, row 14)
    addChest(group, loader, 13, 14, Math.PI, 0.7, [
        'Hoarfrost Mantle',
    ], asset('/items/containers/ice-chest.glb'));

    // ── Portcullises & Keys ───────────────────────────────────────────────────
    addPortcullis(group, loader, 17, 23, 0, level2PortcullisOpened);
    addKeyhole(group, loader, 17, 23, Math.PI / 2, -0.85, -2.0);

    // Portcullis on WEST wall of demon room (col 12, row 32)
    addPortcullis(group, loader, 12, 32, Math.PI / 2);

    // Button on EAST face of col-12 wall, one row south of portcullis
    const { group: demonBtn } = createWallButton(+1, { target: 'demon_room' });
    demonBtn.position.set(12 * CELL + 1.0, 1.25, 33 * CELL);
    group.add(demonBtn);

    // ── Giant Room ────────────────────────────────────────────────────────────
    addPortcullis(group, loader, 19, 30, Math.PI / 2, level2GiantPortcullisOpened);
    addKeyhole(group, loader, 19, 30, -Math.PI / 2, -1.1, -1.3, 30, 19, 'Bone Key');

    // ── Demon Vault, Hole Corridor & Giant Room Loot ──────────────────────────
    // Demon vault (single chest — secondary items spread to West-Mid & Far-East wings)
    addChest(group, loader, 11, 34, Math.PI, 0.7, [
        'Bulwark of the Ancestors',
    ]);

    // Portal Activator Statue in centre of demon room (Red Crystal)
    addPortalActivatorStatue(group, loader, 15, 31, 0, 0.45, ['Red Crystal']);

    // Hole corridor chest (col 37, row 32 — north wall, one cell west of the egg statue
    // so the statue at (38, 32) neither obscures nor blocks player reach to the chest)
    addChest(group, loader, 37, 32, 0, -0.7, [
        'Bloodstone Amulet',
    ], asset('/items/containers/treasure-chest.glb'), true, 0);

    // Portal Activator Statue at col 38 south side (Blue Crystal)
    addPortalActivatorStatue(group, loader, 38, 32, Math.PI / 2, 0.45, ['Blue Crystal'], 0, 0.5);

    // Giant room chest & treasure pile
    addChest(group, loader, 34, 17, -Math.PI / 2, 0.7, [
        'Starlight Nectar',
    ], asset('/items/containers/treasure-chest.glb'), true, -0.5);

    addTreasurePile(group, loader, 34, 18, -Math.PI / 2, 0.7, [
        'Ring of Balance',
        { name: 'Gold Coins', quantity: 200 },
    ], -0.5);

    // ── Pit Back-Passage Chest Rooms (quest sap stays here) ───────────────────
    addChest(group, loader, 23, 40, Math.PI, 0.7, [
        'Ancient Tree Sap',
    ], asset('/items/containers/green-chest.glb'));

    addChest(group, loader, 30, 40, Math.PI, 0.7, [
        'Ancient Tree Sap',
    ], asset('/items/containers/green-chest.glb'));

    // ── East Chasm-Bridge Far Room ────────────────────────────────────────────
    // Shifted 1 cell south to (col 36, row 13) so (36, 12) opens east into Far-East Deep Halls.
    addChest(group, loader, 36, 13, -Math.PI / 2, 0, [
        'Testament of Faith',
    ], asset('/items/containers/magic-chest.glb'), true, 0.5, 'Chest', 0.4);

    addWeaponRack(group, loader, 36, 11, -Math.PI / 2, 0.7, 0, [
        'Poison Dagger',
    ]);

    // ── Sparse Loot Across the Expansion Wings (plain chests/racks, no elemental chests) ──
    // Wing 2: Far-East Dead-End Vault weapon rack (col 42, row 29)
    addWeaponRack(group, loader, 42, 29, Math.PI, 0, 0.65, ['Aegis Shard']);

    // Wing 3: West-Mid North Chamber (col 9, row 21)
    addChest(group, loader, 9, 21, 0, -0.7, ['Ring of Strength']);

    // Wing 4: Deep South Undercroft (col 37, row 47)
    addChest(group, loader, 37, 47, Math.PI, 0.7, ['Plate Cuirass']);

    // ── Stairs ────────────────────────────────────────────────────────────────
    addStairs(group, loader, 13, 41, Math.PI, { x: 1.25, y: 0.7, z: 0.7 }, 0, 0.25);

    // ── Buttons ───────────────────────────────────────────────────────────────
    const { group: closeHoleBtn } = createWallButton(+1, { target: 'close_hole', gridRow: 31, gridCol: 38 });
    closeHoleBtn.position.set(35 * CELL, 1.25, 31 * CELL + 1.0);
    closeHoleBtn.rotation.y = -Math.PI / 2;
    group.add(closeHoleBtn);

    // ── Traps ─────────────────────────────────────────────────────────────────
    addTrap1(group, loader, 32, 20);
    addTrap1(group, loader, 32, 27);

    // ── West Annex Demon Alcove & Hidden Cauldron Chest Room ──────────────────
    addDroppedTorch(group, loader, 4, 17, Math.PI / 2, -0.6, 0);
    addDroppedTorch(group, loader, 4, 19, Math.PI / 2, -0.6, 0);
    addInteractiveCauldron(group, loader, 4, 18, 0, 0.5, 0.1, 0, 0, 18, 4);

    addChest(group, loader, 3, 8, 0, -0.5, [
        'Schematic Key',
    ], asset('/items/containers/magic-chest.glb'), true, -0.5, 'Chest', 0.4);

    addTreasurePile(group, loader, 3, 8, 0, -0.5, [
        'Ring of Resilience',
        { name: 'Gold Coins', quantity: 200 },
    ], 0.5);

    addSpellCabinet(group, loader, 2, 9, Math.PI / 2, -0.7, 0, [
        'Scroll of Shell',
    ]);

    addWeaponRack(group, loader, 4, 9, -Math.PI / 2, 0.7, 0, [
        'Life Staff', 'Lightning Dagger',
    ]);

    // ── Breakable Decorative Props & Smashable Barricades ────────────────────
    // Glowing Ice Crystal Clusters — strictly inside the Ice Area (ice walls/floors)
    addBreakablePropPreset(ctx, 'iceCrystal', 17, 8, 0.2);                                         // Barricade in icy corridor west of Room B
    addBreakablePropPreset(ctx, 'iceCrystal', 13, 11, -0.4);                                       // Barricade in Ice Gauntlet passage toward ice chest
    addBreakablePropPreset(ctx, 'iceCrystal', 24, 7, 0.5, { offsetX: 0.15, offsetZ: -0.15 });      // Room B NE icy corner

    // Giant Glowing Fungus Pods
    addBreakablePropPreset(ctx, 'fungusPod', 2, 23, 0.4, { offsetX: -0.15, offsetZ: -0.15 });      // West-Mid Pillared Hall
    addBreakablePropPreset(ctx, 'fungusPod', 51, 38, -0.5, { offsetX: 0.15, offsetZ: -0.15 });     // Pit Undercroft Hall B
    addBreakablePropPreset(ctx, 'fungusPod', 42, 40, 0.1);                                         // Barricade blocking Pit Undercroft south corridor

    // Wooden Barrels
    addBreakablePropPreset(ctx, 'barrels', 20, 1, Math.PI / 5, { offsetX: -0.2, offsetZ: -0.2 });  // Entry Antechamber
    addBreakablePropPreset(ctx, 'barrels', 42, 10, Math.PI / 4, { offsetX: -0.2, offsetZ: -0.2 }); // Far-East Pillared Hall
    addBreakablePropPreset(ctx, 'barrels', 12, 25, Math.PI / 2);                                   // Barricade blocking West-Mid Vaults entrance corridor

    // Wooden Crates & Clay Urns
    addBreakablePropPreset(ctx, 'cratesAndUrns', 6, 21, Math.PI / 6, { offsetX: -0.2, offsetZ: -0.2 });  // West-Mid North Chamber
    addBreakablePropPreset(ctx, 'cratesAndUrns', 35, 38, Math.PI / 5, { offsetX: -0.2, offsetZ: -0.2 }); // Pit Undercroft Hall A
    addBreakablePropPreset(ctx, 'cratesAndUrns', 32, 4, Math.PI / 2);                                    // Barricade blocking NE Crypt Wing corridor

    // Monster Heads on Spikes
    addBreakablePropPreset(ctx, 'headOnSpike', 48, 14, -Math.PI * 0.75, { offsetX: 0.2, offsetZ: 0.2 }); // Far-East Pillared Hall
    // Line of 5 Spiked Monster Heads guarding the Far-East Dead-End Vault weapon rack at (42, 29)
    for (let c = 40; c <= 44; c++) {
        addBreakablePropPreset(ctx, 'headOnSpike', c, 28, Math.PI);
    }

    // Bloated Slime Sac
    addBreakablePropPreset(ctx, 'slimeBlob', 34, 44, 0.3, { offsetX: -0.15, offsetZ: -0.15 });     // Deep South Undercroft

    // Rusty Iron Bone Cages
    addBreakablePropPreset(ctx, 'rustyCage', 39, 21, Math.PI / 3, { offsetX: -0.2, offsetZ: 0.2 });  // East-West Alcove
    addBreakablePropPreset(ctx, 'rustyCage', 45, 5, -Math.PI / 3, { offsetX: 0.2, offsetZ: 0.2 });   // NE End Vault

    // ── Mist portal into the Crow Realm ───────────────────────────────────────
    addMistPortal(group, interactables, 25, 8, {
        axis: 'ew',
        enterDir: +1,
        targetLevel: CROW_REALM_LEVEL,
        enterRow: CROW_ENTRY.row,
        enterCol: CROW_ENTRY.col,
        enterFacing: CROW_ENTRY.facing,
        offsetX: -CELL / 2,
    });
}

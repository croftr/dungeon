import { CELL } from '../../map.js';
import { asset } from '../../assets.js';
import { showDramaticUnlock } from '../../dramatic-banner.js';
import { addSwirlPortal } from '../swirl-portal.js';
import { addSanctuaryThreshold } from '../sanctuary-threshold.js';
import { addBreakablePropPreset } from '../breakable-props.js';
import { registerMinimapMarker } from '../../minimap-markers.js';

// ─────────────────────────────────────────────────────────────────────────────
//  LEVEL 1 – The Western Dungeon (Expanded 56×54 layout)
//  The starter room and east merchant room have moved to Level 0.
//  Loot is redistributed across smaller 1–2 item containers spread throughout
//  the expanded corridors and wings, while preserving all Level 1 set-pieces.
// ─────────────────────────────────────────────────────────────────────────────

export function spawnLevel1Objects(ctx) {
    const {
        group, loader,
        addChest, addTreasurePile, addWeaponRack, addSpellCabinet,
        addBonePile, addDecoration, addBreakableProp,
        addPortal, addPortcullis, addBossGateDecor, addKeyhole,
        addStatue, addPortalActivatorStatue,
        addTrap1, addCustomNPC, addDialogueNPC, addPitLadder, addShop,
        createWallButton,
        mummyGateOpened,
        mummyEscapeGateOpened,
        crystalShrineState,
        level1HoleRoomSpawned,
        level1BtnPortcullisOpened,
        level1OgrePortcullisOpened,
        level1OgreGateLocked,
        isLevel1OgreDead,
        level1ShrineGateOpened,
        level1SarcophagusRoomGateOpened,
        monsterNpcSaved,
        interactables,
    } = ctx;

    // ── Return Threshold to Level 0 (east end of entry corridor, col 23, row 24) ──
    // Raised open iron portcullis + warm golden sanctuary mist over the black
    // wall behind the return tile (col 22, row 24) so the way back to base is clear.
    addSanctuaryThreshold(group, loader, 23, 24, 'west');
    registerMinimapMarker({
        type: 'base-camp',
        row: 24,
        col: 22,
        label: 'Base Camp',
    });

    // ── Schematic Trials entry swirl (SW corner alcove at col 3, row 47) ─────
    // Flat floor portal — teleports the party to the trials hub at (col 7,
    // row 6) facing north into the N corridor.
    addSwirlPortal(group, interactables, 3, 47, 50, 6, 7, 0);

    // ── Monster NPC ──────────────────────────────────────────────────────────
    // In the hidden basement arrival room at (row 53, col 4).
    if (level1HoleRoomSpawned && !monsterNpcSaved) {
        // Monster here - col 4, row 53, face South (Math.PI)
        addShop(group, loader, 4, 53, Math.PI, 0, 0, 'barnaby', '/npcs/monster-npc/idle.glb', {
            questNpcId: 'monster-npc',
            scale: 0.6,
            greetingModel: '/npcs/monster-npc/agree-gesture.glb',
            greetingAudio: ['/npcs/monster-npc/thank-you.mp3'],
            playOnce: true,
            onGreeting: () => {
                setTimeout(() => {
                    showDramaticUnlock(
                        'Essentiary Unlocked',
                        'The Essentiary is a compendium of all monsters you have encountered, with information on their stats, abilities, and lore. You can access it from the menu to review monsters youve met and plan for future encounters.'
                    );
                }, 2000);
            }
        });
    }

    // ── Pit Ladder ───────────────────────────────────────────────────────────
    if (level1HoleRoomSpawned) {
        // Place ladder against the north wall of the basement room (col 4, row 51)
        addPitLadder(group, loader, 4, 51, Math.PI / 2, 0, -0.8, 1.3);
    }

    // ── Chests (spread across wings, 1–2 items each) ─────────────────────────
    // 1. North passage corner (col 21, row 3)
    addChest(group, loader, 21, 3, 0, -0.7, [
        { name: 'Gold Coins', quantity: 10 },
        'Leather Gloves',
    ], asset('/items/containers/dark-red-chest.glb'));

    // 2. North-central side chamber beyond the portcullis (col 25, row 6)
    addChest(group, loader, 25, 6, 0, -0.7, [
        'Cloth Trousers', 'Worn Boots',
    ]);

    // 3. NW Ogre room — boss reward chest (col 7, row 3)
    addChest(group, loader, 7, 3, 0, -0.65, [
        'Dwarf Crossbow', 'Steel Arrows',
    ]);

    // 4. NW Ogre room — Treasure Pile beside north wall (col 5, row 3)
    addTreasurePile(group, loader, 5, 3, 0, -0.65, [
        { name: 'Gold Coins', quantity: 50 },
        'Ring of Vigour',
    ]);

    // 5. NW loop north chamber (col 13, row 6)
    addChest(group, loader, 13, 6, 0, -0.7, [
        'Leather Belt', "Adventurer's Belt",
    ]);

    // 6. West corridor side chamber (col 7, row 14)
    addChest(group, loader, 7, 14, 0, -0.7, [
        "Trapper's Manual", 'Elven Dagger',
    ]);

    // 7. West-mid chamber (col 7, row 27)
    addChest(group, loader, 7, 27, 0, -0.7, [
        'Ring of Dexterity',
    ]);

    // 8. Secret Mummy room chest (col 43, row 3)
    addChest(group, loader, 43, 3, 0, -0.7, [
        'Chain Shirt', 'Iron Gauntlets',
    ]);

    // 9. North crypt alcove south of north corridor (col 31, row 7)
    addChest(group, loader, 31, 7, Math.PI, 0.7, [
        'Chainmail Leggings', 'Iron-Shod Boots',
    ]);

    // 10. Sarcophagus southern extension chest (col 37, row 10)
    addChest(group, loader, 37, 10, Math.PI, 0.7, [
        'Mummified Hand', 'Ring of Wisdom',
    ]);

    // 11. Far-east north hall (col 44, row 13)
    addChest(group, loader, 44, 13, 0, -0.7, [
        'Healers Vest',
    ]);

    // 12. SW pillared hall (col 8, row 34)
    addChest(group, loader, 8, 34, 0, -0.7, [
        'Shawl', 'Leather Cap',
    ]);

    // 13. SW quiet room north of grand southern corridor (col 7, row 43)
    addChest(group, loader, 7, 43, 0, -0.7, [
        'Iron Helm',
    ]);

    // 14. South-east chamber north of row 41 hallway (col 32, row 37)
    addChest(group, loader, 32, 37, 0, -0.7, [
        'Travelling Cloak', 'Ashen Shroud',
    ]);

    // 15. South alcove off grand southern corridor (col 20, row 49)
    addChest(group, loader, 20, 49, Math.PI, 0.7, [
        'Cloth Trousers',
    ]);

    // ── Bone pile ────────────────────────────────────────────────────────────
    addBonePile(group, loader, 3, 53);

    // ── Weapon Racks (1–2 items each) ────────────────────────────────────────
    // Mummy room dead-end east passage (col 49, row 6)
    addWeaponRack(group, loader, 49, 6, Math.PI / 2, 0.65, 0, [
        'Dwarven Axe', 'Spiked Shield',
    ]);

    // Far-east chamber (col 51, row 20)
    addWeaponRack(group, loader, 51, 20, Math.PI / 2, 0.65, 0, [
        'Goblin Shiv', 'Mace',
    ]);

    // Grand southern corridor east end (col 49, row 46)
    addWeaponRack(group, loader, 49, 46, Math.PI / 2, 0.65, 0, [
        'War Hammer',
    ]);

    // Southeast hall (col 50, row 39)
    addWeaponRack(group, loader, 50, 39, Math.PI / 2, 0.65, 0, [
        'Longbow', 'Steel Bolts',
    ]);

    // ── Spell Cabinets (2 items each) ────────────────────────────────────────
    // Goblin room (col 39, row 24)
    addSpellCabinet(group, loader, 39, 24, 0, 0, -0.7, [
        'Scroll of Resist Poison', 'Scroll of Cure Poison',
    ]);

    // Dead-end passage east of zombie room (col 48, row 33)
    addSpellCabinet(group, loader, 48, 33, -Math.PI / 2, 0.7, 0, [
        'Scroll of Regeneration', 'Scroll of Rejuvenate',
    ]);

    // Fungal Spell Cabinet room at north end of thin corridor (col 29, row 22)
    addSpellCabinet(group, loader, 29, 22, 0, 0, -0.7, [
        'Scroll of Resist Fear', 'Scroll of Frostbolt',
    ]);

    // Southeast alcove off grand southern corridor (col 34, row 49)
    addSpellCabinet(group, loader, 34, 49, Math.PI, 0, 0.7, [
        'Potions Parchment', 'Minor Potions Parchment',
    ]);

    // ── Traps ─────────────────────────────────────────────────────────────────
    addTrap1(group, loader, 46, 24);  // grand southern corridor

    // ── Breakable Decorative Props & Smashable Barricades ────────────────────
    // Wooden Barrels
    addBreakablePropPreset(ctx, 'barrels', 19, 28, -Math.PI / 4, { offsetX: 0.2, offsetZ: 0.25 });   // Entry South Antechamber
    addBreakablePropPreset(ctx, 'barrels', 26, 15, -Math.PI / 6, { offsetX: 0.2, offsetZ: -0.2 });   // North Spine East Chamber
    addBreakablePropPreset(ctx, 'barrels', 8, 11, 0.2);                                               // Barricade blocking NW loop corridor

    // Monster Head on a Spike
    addBreakablePropPreset(ctx, 'headOnSpike', 15, 20, Math.PI / 6, { offsetX: -0.2, offsetZ: -0.2 }); // Entry North Guardroom
    addBreakablePropPreset(ctx, 'headOnSpike', 9, 17, -Math.PI * 0.75, { offsetX: 0.2, offsetZ: 0.2 }); // West Corridor Side Chamber

    // Line of 5 Spiked Monster Heads guarding the NW Loop North Chamber chest at (13, 6)
    for (let c = 11; c <= 15; c++) {
        addBreakablePropPreset(ctx, 'headOnSpike', c, 7, 0);
    }

    // Bloated Slime Sac
    addBreakablePropPreset(ctx, 'slimeBlob', 25, 27, 0.4, { offsetX: 0.15, offsetZ: -0.2 });          // Central-South North Chamber
    addBreakablePropPreset(ctx, 'slimeBlob', 35, 27, -0.5, { offsetX: 0.15, offsetZ: -0.2 });         // Fungal-Goblin Guard Chamber

    // Rusty Iron Bone Cage
    addBreakablePropPreset(ctx, 'rustyCage', 16, 15, Math.PI / 4, { offsetX: -0.2, offsetZ: -0.25 }); // North Spine West Vault
    addBreakablePropPreset(ctx, 'rustyCage', 20, 34, -Math.PI / 4, { offsetX: 0.2, offsetZ: -0.25 }); // Central-South Big Room

    // Wooden Crates & Clay Urns
    addBreakablePropPreset(ctx, 'cratesAndUrns', 5, 20, Math.PI / 5, { offsetX: -0.2, offsetZ: -0.2 }); // West Hall
    addBreakablePropPreset(ctx, 'cratesAndUrns', 11, 38, -Math.PI * 0.8, { offsetX: 0.2, offsetZ: 0.2 }); // SW Pillared Hall
    addBreakablePropPreset(ctx, 'cratesAndUrns', 35, 31, Math.PI / 2);                                    // Barricade blocking Fungal → Goblin corridor
    addBreakablePropPreset(ctx, 'cratesAndUrns', 32, 40, 0);                                              // Barricade blocking SE chamber doorway (chest inside)

    // ── Ogre Room Boss Portcullis, Crest, Braziers & Button ──────────────────
    // Portcullis at col 3, row 8 — blocks passage into NW ogre boss lair.
    const ogreDead = isLevel1OgreDead();
    const ogreGateStartOpen = ogreDead || (level1OgrePortcullisOpened && !level1OgreGateLocked);
    addPortcullis(group, loader, 3, 8, 0, ogreGateStartOpen, {
        isBossGate: true,
        isBossDead: isLevel1OgreDead,
    });
    addBossGateDecor(group, loader, 3, 8, { isBossDead: ogreDead });

    // Custom Ogre Boss Button on west face of col-4 wall at row 9 — player at (9, 3) faces east
    const { group: ogrePortcullisBtn } = createWallButton(
        -1,
        { target: 'portcullis_ogre_room' },
        'x',
        {
            modelPath: '/items/props/ogre-boss-button.glb',
            targetSize: 0.38,
            hitRadius: 0.21,
            offsetY: -0.10,
            embedDepth: 0.01,
            glowColor: ogreDead ? 0xe8c87a : 0xff3818,
            glowIntensity: 0.75,
            baseEmissive: ogreDead ? 0x1a0e06 : 0x380804,
            baseEmissiveIntensity: ogreDead ? 0.2 : 0.35,
            accentLight: {
                color: ogreDead ? 0xff8c3a : 0xff3416,
                intensity: ogreDead ? 0.45 : 0.85,
                distance: 1.9,
            },
        }
    );
    ogrePortcullisBtn.position.set(4 * CELL - 1.0, 1.25, 9 * CELL);
    group.add(ogrePortcullisBtn);

    // ── North Passage Portcullis & Button ────────────────────────────────────
    // Portcullis at col 21, row 13 (opened by wall button). Persists via level1BtnPortcullisOpened.
    addPortcullis(group, loader, 21, 13, 0, level1BtnPortcullisOpened);

    // Button on east face of col-22 wall at row 14 — player at (14, 21) faces east
    const { group: portcullisBtn } = createWallButton(-1, { target: 'portcullis' });
    portcullisBtn.position.set(22 * CELL - 1.0, 1.25, 14 * CELL);
    group.add(portcullisBtn);

    // ── Mummy Ambush Portcullises & Escape Button ────────────────────────────
    // Sarcophagus entrance portcullis (starts open; closes on ambush; reopens once escape button pressed)
    addPortcullis(group, loader, 34, 3, Math.PI / 2, !mummyGateOpened || mummyEscapeGateOpened);

    // Three-wide portcullis on east side of the 5x5 sarcophagus room — stays open once triggered
    addPortcullis(group, loader, 40, 4, Math.PI / 2, mummyGateOpened);
    addPortcullis(group, loader, 40, 5, Math.PI / 2, mummyGateOpened);
    addPortcullis(group, loader, 40, 6, Math.PI / 2, mummyGateOpened);

    // Escape button on east face of col-45 wall at row 5 — player at (5, 44) faces east
    const { group: mummyBtn } = createWallButton(-1, { target: 'escape_mummy_room', targetRow: 5, targetCol: 45 });
    mummyBtn.position.set(45 * CELL - 1.0, 1.25, 5 * CELL);
    group.add(mummyBtn);

    // ── Goblin Room Shrine Passage Portcullis (Bronze Key) ───────────────────
    // Portcullis at col 41, row 23 leading north to shrine alcove
    addPortcullis(group, loader, 41, 23, 0, level1ShrineGateOpened);

    // Keyhole on south face of north wall at col 42, row 24 — visible from inside goblin room
    addKeyhole(group, loader, 42, 24, 0, 0, -0.85, 23, 41, 'Bronze Key');

    // ── Statues ───────────────────────────────────────────────────────────────
    // Statue in center of the 5x5 sarcophagus room (col 37, row 5)
    addStatue(group, loader, 37, 5);

    // ── Sarcophagus Room Southern Extension ────────────────────────────────────
    // Portcullis on south wall at col 37, row 8
    addPortcullis(group, loader, 37, 8, 0, level1SarcophagusRoomGateOpened);

    // Wall button on north face of wall at col 36, row 8 — player at (7, 36) faces south
    const { group: sarcophagusGateBtn } = createWallButton(-1, { target: 'sarcophagus_room_gate' }, 'z');
    sarcophagusGateBtn.position.set(36 * CELL, 1.25, 8 * CELL - 1.0);
    group.add(sarcophagusGateBtn);

    // Portal Activator Statue in secret mummy room (col 43, row 4) — contains Red Crystal
    addPortalActivatorStatue(group, loader, 43, 4, 0);

    // Portal Activator Statue in shrine alcove north of goblin room (col 41, row 20) — contains Blue Crystal
    addPortalActivatorStatue(group, loader, 41, 20, 1.5 * Math.PI, 0.45, ['Blue Crystal']);
}

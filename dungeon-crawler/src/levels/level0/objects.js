import { asset } from '../../assets.js';
import { CELL } from '../../map.js';
import { addSanctuaryThreshold } from '../sanctuary-threshold.js';

// ─────────────────────────────────────────────────────────────────────────────
//  LEVEL 0 – The Starter Room
//  Contains the starter room and the large east merchant room.
//  Called by spawnObjectsForLevel() in objects.js.
// ─────────────────────────────────────────────────────────────────────────────

export function spawnLevel0Objects(ctx) {
    const {
        group, loader,
        addChest, addWeaponRack, addSpellCabinet, addShop,
        addCrystals,
        addPortal, addDisabledPortal, addPortcullis,
        addPartyConfirmNPC,
        addAnvil, addAlchemyWorkshop, addDroppedTorch, addCollapsedEntrance, addTrap1, addCustomNPC, addDialogueNPC,
        addDecoration, addCrystalShrine, addHeroDoor, addTrainingConsole,
        createWallButton,
        starterPortalEnabled, starterGateOpened,
        level3PortalEnabled, level4PortalEnabled,
        setStarterGate,
        monsterNpcSaved,
        stanceNpcDeparted,
        scrollNpcDeparted,
        interactables,
    } = ctx;

    // ── Crystal Temple decoration against south wall, next to the stash ─────
    addCrystalShrine(group, loader, 13, 12, -Math.PI / 2, 0.5, 0.9, 0, 0);

    // ── Starter Stash in the starter room ─────────────────────────────────────────────
    const starterStashItems = import.meta.env.DEV ? [
        { name: 'Gold Coins', quantity: 10000 },
        'Potion of Unseen', 'Potion of Unseen', 'Potion of Unseen', { "name": "Elixir of Rage", "hq": true }, { "name": "Elixir of Rage", "hq": true }, { "name": "Elixir of Rage", "hq": true }, { "name": "Elixir of Rage", "hq": true }, { "name": "Elixir of Rage", "hq": true }, { "name": "Elixir of Rage", "hq": true }, { "name": "Elixir of Rage", "hq": true }, { "name": "Elixir of Rage", "hq": true }, { "name": "Elixir of Rage", "hq": true }, { "name": "Elixir of Rage", "hq": true }, { "name": "Elixir of Rage", "hq": true }, { "name": "Elixir of Rage", "hq": true }, { "name": "Elixir of Rage", "hq": true }
    ] : [];
    addChest(group, loader, 13.4, 10, Math.PI / 2, -0.1, starterStashItems, asset('/items/containers/stash.glb'), true, 0, 'Stash');

    // ── TEMPORARY TEST WARP BUTTON — east wall right beside Starter Stash ────
    // West face of wall at (row 9, col 14). Opens level warp + god-stats toggle.
    // Remove once testing is finished.
    const { group: stashWarpBtn } = createWallButton(-1, { target: 'teleport_level4_test' }, 'x');
    stashWarpBtn.position.set(14 * CELL - 1.0, 1.25, 9 * CELL);
    group.add(stashWarpBtn);

    // ── Crystals in the east room (center) ────────────────────────────────────
    addCrystals(group, loader, 19, 11, 0);

    // ── Teleport Torch in starter room ────────────────────────────────────────
    addDroppedTorch(group, loader, 12, 11, Math.PI / 2);

    // ── Portal to Level 2 — only after Portal Activator Statue is used ────────
    if (starterPortalEnabled) {
        addPortal(group, loader, 13, 13, 2, 0, 0, 0.85); // Left
    } else {
        addDisabledPortal(group, loader, 13, 13, 0, 0, 0.85);
    }

    // ── Portal to Level 3 (The Abyssal Crypts) — south wall, beside Level 2 portal ──
    if (level3PortalEnabled) {
        addPortal(group, loader, 12, 13, 3, 0, 0, 0.85, 27, 11, 0); // Middle
    } else {
        addDisabledPortal(group, loader, 12, 13, 0, 0, 0.85, 'level3');
    }

    // ── Portal to Level 4 (The Egg Chamber) — south wall, beside Level 3 portal ──
    if (level4PortalEnabled) {
        addPortal(group, loader, 11, 13, 4, 0, 0, 0.85, 14, 10, 2); // Right
    } else {
        addDisabledPortal(group, loader, 11, 13, 0, 0, 0.85, 'level4');
    }

    // ── Starter gate (portcullis) — closed until party is confirmed ───────────
    const starterGate = addPortcullis(group, loader, 8, 13, Math.PI / 2, starterGateOpened);
    setStarterGate(starterGate);

    // ── Threshold mist & flanking wall torches over black wall (col 6, row 13) ─
    // Mirrors the Level 1 return threshold; starterGate already occupies col 8.
    addSanctuaryThreshold(group, loader, 6, 13, 'east', { includePortcullis: false });

    // ── Party Confirm NPC — skip if gate was already opened ───────────────────
    if (!starterGateOpened) {
        addPartyConfirmNPC(group, loader, 9, 13, Math.PI / 2, -1, 0);
    }

    // ── Aldous Vane + arcane scribing lectern — only appear after rescuing him from the Crow Realm
    if (scrollNpcDeparted) {
        addShop(group, loader, 9, 9, Math.PI / 4, 0, 0, 'scrolls',
            asset('/npcs/scroll-merchant/idle.glb'),
            {
                scale: 0.55,
                greetingModel: asset('/npcs/scroll-merchant/greeting.glb'),
                greetingAudio: [
                    asset('/npcs/scroll-merchant/bark1.mp3'),
                    asset('/npcs/scroll-merchant/bark2.mp3'),
                    asset('/npcs/scroll-merchant/bark3.mp3'),
                ],
            }
        );
        addDecoration(group, loader, 10, 9, 0.15, asset('/items/scribing-lectern.glb'), 0.40, true, -1.25, -0.35, 0.38);
    }

    // ── Weapons & Armour merchant (east wall, centre) ─────────────────────────
    addShop(group, loader, 23, 9, -Math.PI / 2, -0.2, 0, 'weapons', null, {
        greetingAudio: [
            asset('/npcs/merchant1/quality-steel.mp3'),
            asset('/npcs/merchant1/shield-dents.mp3'),
            asset('/npcs/merchant1/what-can-i-do-for-you.mp3'),
        ],
        questNpcId: 'weapons-merchant',
    });

    // ── Weapons & armour display rack behind the quartermaster ────────────────
    addDecoration(group, loader, 23, 9, -Math.PI / 2, asset('/items/quartermaster-rack.glb'), 0.75, false, 0.68, 0, 0.543);

    // ── Collapsed dungeon entrance (east wall, behind initial spawn) ──────────
    addCollapsedEntrance(group, loader, 23, 11);

    // ── Potion & herb display stand behind the apothecary ─────────────────────
    addDecoration(group, loader, 17, 14, Math.PI, asset('/items/apothecary-stand.glb'), 0.65, false, 0, 0.68, 0.618);

    // ── Apothecary (SW corner of east room) — potions, scrolls & ingredients ──
    addShop(group, loader, 17, 14, Math.PI, 0, -0.2, 'potions',
        asset('/npcs/potion-merchant/Meshy_AI_Verdant_Veil_Enchantr_biped_Animation_Idle_9_withSkin.glb'),
        {
            greetingAudio: [
                asset('/npcs/potion-merchant/greting1.mp3'),
                asset('/npcs/potion-merchant/greeting2.mp3'),
            ],
            questNpcId: 'potion-merchant',
        });

    // ── Alchemy workshop and anvil (east room) ────────────────────────────────
    addAlchemyWorkshop(group, loader, 19, 14, 0, 0, 0.85);

    // ── Hero door — south wall of east room, leads to Hall of Heroes (level 5) ─
    addHeroDoor(group, loader, 21, 14);
    addDroppedTorch(group, loader, 22, 14, Math.PI, 0, 0.8);
    addAnvil(group, loader, 19, 7, 0, 0, -0.85, ['Life Essence', 'Life Essence']);

    // ── Dev/test tools — only spawned in dev mode ─────────────────────────────
    if (import.meta.env.DEV) {
        // Training Console — next to the training dummy at (7, 23)
        addTrainingConsole(group, loader, 22, 7, Math.PI);

        // WARP BUTTON — west face of the pillar at (row 11, col 11)
        // Player stands at (row 11, col 10) facing east to press it.
        // Opens a teleport menu to choose a destination level.
        const { group: lv4TestBtn } = createWallButton(-1, { target: 'teleport_level4_test' }, 'x');
        lv4TestBtn.position.set(11 * CELL - 1.0, 1.25, 11 * CELL);
        group.add(lv4TestBtn);

        // ESSENTIARY TEST BUTTON — east face of the wall at (row 12, col 8)
        // Player stands at (row 12, col 9) facing west to press it.
        // Opens the Essentiary screen with all monsters unlocked.
        const { group: essentiaryBtn } = createWallButton(1, { target: 'essentiary_unlock_all' }, 'x');
        essentiaryBtn.position.set(8 * CELL + 1.0, 1.25, 12 * CELL);
        group.add(essentiaryBtn);
    }

    // ── Stance NPC + shelf — only appear after completing the level 2 dialogue
    if (stanceNpcDeparted) {
        addShop(group, loader, 23, 13, -Math.PI / 2 + 0.45, 0, 0, 'stances',
            asset('/npcs/stance-npc/Meshy_AI_Dragonborn_Magier_mit_biped_Animation_Stand_and_Chat_withSkin.glb'),
            {
                scale: 0.55,
                greetingAudio: [
                    asset('/npcs/stance-npc/bark1.mp3'),
                    asset('/npcs/stance-npc/bark2.mp3'),
                    asset('/npcs/stance-npc/bark3.mp3'),
                ],
            }
        );
        addDecoration(group, loader, 23, 12, -Math.PI / 2, asset('/items/stance-shelf.glb'), 1.0, true, 0.8, 0.5, 0);
    }

    // ── Relocated Monster — NW corner of east room ────────────────────────────────
    if (monsterNpcSaved) {
        // Monster relocated here - col 17, row 7, face North (0)
        // Now using addShop with idle base and agree-gesture greeting
        addShop(group, loader, 17, 7, 0, 0, 0, 'barnaby', asset('/npcs/monster-npc/idle.glb'), {
            questNpcId: 'monster-npc',
            scale: 0.6,
            greetingModel: asset('/npcs/monster-npc/agree-gesture.glb'),
            greetingAudio: [
                asset('/npcs/monster-npc/greeting1.mp3'),
                asset('/npcs/monster-npc/greeting2.mp3')
            ]
        });
    }
}

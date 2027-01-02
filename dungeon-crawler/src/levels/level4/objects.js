import * as THREE from 'three';
import { asset } from '../../assets.js';
import { acquireDynamicLight, releaseDynamicLight } from '../../light-pool.js';
import { playNpcDialogue } from '../../audio.js';
import { showDramaticUnlock } from '../../dramatic-banner.js';
import { addBreakablePropPreset } from '../breakable-props.js';

// ─────────────────────────────────────────────────────────────────────────────
//  LEVEL 4 – The Forgotten Vault (Expanded 44×54 layout)
//  Object/container/portal/breakable-prop placement.
//  Called by spawnObjectsForLevel() in objects.js with a ctx containing all
//  helper functions and level-state flags.
// ─────────────────────────────────────────────────────────────────────────────

export function spawnLevel4Objects(ctx) {
    const {
        group, loader,
        addPortal, addTrap1, addChest, addCustomNPC, addSpellCabinet,
        addWeaponRack, addDroppedTorch, addInteractiveCauldron,
        stanceNpcDeparted,
        setStanceNpcDeparted,
    } = ctx;

    // ── Blue Portal ───────────────────────────────────────────────────────────
    // South area of the entry room (col 10, row 15) → Level 0 (col 11, row 13), facing north.
    addPortal(group, loader, 10, 15, 0, 0, 0, 0.4, 13, 11, 0);

    // ── Otter NPC ─────────────────────────────────────────────────────────────
    addCustomNPC(group, loader, 9, 15, '/npcs/otter/Meshy_AI_Animation_Idle_withSkin.glb', null, 0.55, -Math.PI / 2, 0, 0, null, 2, '/npcs/otter/post-minotaur.mp3', '/npcs/otter/talking.glb', '/npcs/otter/post-mino-bark.mp3');

    // ── Trap ──────────────────────────────────────────────────────────────────
    // Centre of the narrow N-passage (row 7, col 10) — guards the route to the vault.
    addTrap1(group, loader, 7, 10);

    // ── Chests & Spell Cabinets (exact same Level 4 item pool, spread across wings) ─
    // The 4 Ancient Demon Blood offerings are scattered across the Vault, Lizard Man
    // lair, Demon Ogre lair, and Far-NE Chamber in the Obsidian Citadel.

    // North-east corner of the Vault room
    addChest(group, loader, 13, 3, 0, -0.8, ['Aether-Glass Silt', 'Ancient Demon Blood'], asset('/items/containers/demon-chest.glb'));

    // West boss room (Lizard Man lair) — against the north wall
    addChest(group, loader, 5, 17, 0, -0.8, ['Ancient Demon Blood'], asset('/items/containers/demon-chest.glb'));

    // Demon Ogre room — Spell Cabinet against east wall
    addSpellCabinet(group, loader, 32, 5, -Math.PI / 2, 0.7, 0, [
        'Scroll of Holybolt', 'Ancient Demon Blood',
    ]);

    // Far-NE Chamber (Obsidian Citadel) — 4th Ancient Demon Blood
    addChest(group, loader, 49, 2, 0, -0.7, ['Ancient Demon Blood'], asset('/items/containers/demon-chest.glb'));

    // South-Central Guarded Vault (col 18, row 41) — behind the line of 5 spiked heads
    addChest(group, loader, 18, 41, Math.PI, 0.7, ['Crescent Moon Charm', "Trapper's Manual"], asset('/items/containers/demon-chest.glb'));

    // SW Obsidian Vault (col 8, row 29) — Spell Cabinet
    addSpellCabinet(group, loader, 8, 29, 0, 0, -0.7, ['Scroll of Darkbolt']);

    // Far-East Crypt (col 52, row 23) — Chest
    addChest(group, loader, 52, 23, -Math.PI / 2, 0, ["Trapper's Manual"], asset('/items/containers/demon-chest.glb'), true, 0.65);

    // ── Demon-room cauldron (alcove off the Demon Ogre room's south wall) ──────
    addDroppedTorch(group, loader, 29, 10, 0, 0, 0.6);
    addDroppedTorch(group, loader, 31, 10, 0, 0, 0.6);
    addInteractiveCauldron(group, loader, 30, 10, 0, 0.5, 0, -0.1, 0, 10, 30, 4);

    // Reward room weapon rack against the east wall (col 31, row 15), behind the cauldron
    addWeaponRack(group, loader, 31, 15, Math.PI / 2, 0.75, 0, [
        'Holy Dagger', 'Holy Arrows', 'Holy Bolts',
        'Dark Dagger', 'Dark Arrows', 'Dark Bolts',
    ]);

    // ── Breakable Demonic Props & Smashable Barricades ────────────────────────
    // Obsidian Blood Braziers (3 hits)
    addBreakablePropPreset(ctx, 'bloodBrazier', 25, 12, 0.2, { offsetX: 0.15, offsetZ: -0.15 });      // Obsidian Antechamber
    addBreakablePropPreset(ctx, 'bloodBrazier', 37, 2, Math.PI / 4, { offsetX: -0.15, offsetZ: -0.15 }); // NE Obsidian Sanctum
    addBreakablePropPreset(ctx, 'bloodBrazier', 46, 41, -Math.PI / 3, { offsetX: 0.15, offsetZ: 0.15 }); // Deep SE Obsidian Vault

    // Torture Racks (3 hits — replaces old static torture-statue in Vault NW + new wings)
    addBreakablePropPreset(ctx, 'tortureRack', 6, 3, Math.PI / 3, { offsetX: -0.2, offsetZ: -0.2 });  // Vault NW corner
    addBreakablePropPreset(ctx, 'tortureRack', 15, 19, Math.PI / 5, { offsetX: -0.15, offsetZ: -0.15 }); // Torture Hall
    addBreakablePropPreset(ctx, 'tortureRack', 33, 28, -Math.PI / 4, { offsetX: 0.15, offsetZ: -0.15 }); // SE Ritual Hall

    // Skull & Bone Totems (3 hits — replaces old static skull-column in Demon Alcove + Ossuary)
    addBreakablePropPreset(ctx, 'skullTotem', 19, 7, 0, { offsetX: 0.15, offsetZ: 0.15 });            // Demon Alcove
    addBreakablePropPreset(ctx, 'skullTotem', 32, 20, -Math.PI / 4, { offsetX: 0.15, offsetZ: -0.15 }); // Demon Ossuary

    // Cracked Stone Crypt Urns (2 hits)
    addBreakablePropPreset(ctx, 'stoneUrn', 22, 3, 0.2, { offsetZ: -0.2 });                           // East Room
    addBreakablePropPreset(ctx, 'stoneUrn', 46, 13, -0.4, { offsetX: 0.15, offsetZ: -0.15 });         // East Pillared Hall

    // Bloated Slime Sacs (1 hit — organic corners of the Lizard Man lair)
    addBreakablePropPreset(ctx, 'slimeBlob', 0, 17, 0.3, { offsetX: -0.15, offsetZ: -0.15 });
    addBreakablePropPreset(ctx, 'slimeBlob', 10, 25, -0.5, { offsetX: 0.15, offsetZ: 0.15 });

    // Corridor Barricades (must be smashed to pass)
    addBreakablePropPreset(ctx, 'rustyCage', 17, 14, Math.PI / 2);                                    // Heavy 4-hit barricade off Entry Room east
    addBreakablePropPreset(ctx, 'skullTotem', 36, 22, 0);                                             // 3-hit barricade entering Far-East Citadel
    addBreakablePropPreset(ctx, 'barrels', 10, 35, 0.2);                                              // 2-hit barricade on SW Southern Spine

    // Line of 5 Spiked Monster Heads (3 hits each) facing North toward party entering South-Central Vault
    for (let c = 16; c <= 20; c++) {
        addBreakablePropPreset(ctx, 'headOnSpike', c, 39, Math.PI);
    }

    // ── Stance Master NPC (Obsidian Antechamber, north wall at col 22, row 12) ─
    if (!stanceNpcDeparted) {
        addCustomNPC(
            group,
            loader,
            22,          // col
            12,          // row
            '/npcs/stance-npc/Meshy_AI_Dragonborn_Magier_mit_biped_Animation_Stand_and_Chat_withSkin.glb',
            null,
            0.55,
            0,           // face south into the Obsidian Antechamber
            0,
            0,
            null,
            2,
            '/npcs/stance-npc/intro.mp3',
            '/npcs/stance-npc/Meshy_AI_Dragonborn_Magier_mit_biped_Animation_Talk_with_Left_Hand_on_Hip_withSkin.glb',
            null,
            null,
            (model) => {
                model.traverse(child => {
                    if (!child.userData?.isDialogueNPC) return;
                    child.userData.onAudioEnd = () => {
                        if (model.userData.talkAction && model.userData.idleAction) {
                            model.userData.idleAction.fadeOut(0.2);
                            model.userData.talkAction.reset().fadeIn(0.2).play();
                        }
                        setTimeout(() => {
                            playNpcDialogue(12, 22, '/npcs/stance-npc/outro.mp3', 0.8, () => {
                                _despawnWithFlash(model, group, () => {
                                    setStanceNpcDeparted(true);
                                    showDramaticUnlock(
                                        'Stances Unlocked',
                                        'A new tutor has set up shop in town — visit him to learn combat stances'
                                    );
                                });
                            });
                        }, 2000);
                    };
                });
            }
        );
    }
}

function _despawnWithFlash(model, scene, onComplete) {
    const light = acquireDynamicLight(0xffffff, 14, 7);
    light.position.copy(model.position);
    light.position.y += 1.2;

    const startScale = model.scale.x;
    const start = performance.now();
    const duration = 600;

    function tick() {
        if (!model.parent) {
            releaseDynamicLight(light);
            return;
        }
        const t = Math.min((performance.now() - start) / duration, 1);
        model.scale.setScalar(startScale * (1 - t));
        light.intensity = 14 * (1 - t);
        if (t < 1) {
            requestAnimationFrame(tick);
        } else {
            model.visible = false;
            releaseDynamicLight(light);
            if (onComplete) onComplete();
        }
    }
    requestAnimationFrame(tick);
}

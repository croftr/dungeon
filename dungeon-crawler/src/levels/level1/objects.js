import * as THREE from 'three';
import { CELL } from '../../map.js';
import { asset } from '../../assets.js';
import { showDramaticUnlock } from '../../dramatic-banner.js';
import { addSwirlPortal } from '../swirl-portal.js';
import { addSanctuaryThreshold, addWallTorch } from '../sanctuary-threshold.js';
import { addBreakablePropPreset } from '../breakable-props.js';
import { addWallDressing } from '../../wall-dressing.js';
import { addSurfaceDressing } from '../../surface-dressing.js';
import { registerMinimapMarker } from '../../minimap-markers.js';

const CAMPFIRE_FLAME_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CAMPFIRE_FLAME_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  void main() {
    vec2 uv = vUv;
    float t = uTime * 3.8;
    float sway = (noise(vec2(uv.y * 2.8 - t, 1.7)) - 0.5) * 0.24 * uv.y;
    float x = (uv.x - 0.5 + sway) * 2.15;
    float y = uv.y;
    float taper = mix(0.85, 0.08, pow(y, 0.85));
    float d = abs(x) / max(taper, 0.05);
    float n = noise(vec2(uv.x * 5.0, uv.y * 4.5 - t * 1.4));
    float tongue = 1.0 - smoothstep(0.32, 0.96, d + (n - 0.5) * 0.42);
    float vert = smoothstep(0.0, 0.14, y) * (1.0 - smoothstep(0.62, 1.0, y + n * 0.16));
    float alpha = clamp(tongue * vert, 0.0, 1.0);
    if (alpha < 0.02) discard;
    vec3 col = mix(vec3(1.0, 0.30, 0.04), vec3(1.0, 0.72, 0.18), smoothstep(0.05, 0.65, 1.0 - y));
    col = mix(col, vec3(1.0, 0.96, 0.75), smoothstep(0.65, 1.0, tongue * (1.0 - y * 0.55)));
    gl_FragColor = vec4(col * alpha * 1.15, alpha * 0.92);
  }
`;

function _addGoblinCampfireEffects(parentGroup, x, z) {
    const fxGroup = new THREE.Group();
    fxGroup.position.set(x, 0.24, z);

    const flameUniforms = { uTime: { value: 0 } };
    const flameMat = new THREE.ShaderMaterial({
        uniforms: flameUniforms,
        vertexShader: CAMPFIRE_FLAME_VERT,
        fragmentShader: CAMPFIRE_FLAME_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
    });

    const planeGeo = new THREE.PlaneGeometry(0.56, 0.68);
    const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
    let firstFlame = null;
    for (const ang of angles) {
        const mesh = new THREE.Mesh(planeGeo, flameMat);
        mesh.position.y = 0.26;
        mesh.rotation.y = ang;
        mesh.userData.noAO = true;
        fxGroup.add(mesh);
        if (!firstFlame) firstFlame = mesh;
    }

    // Warm flickering hearth firelight illuminating the Goblin Hideout
    const fireLight = new THREE.PointLight(0xff7d26, 2.25, 9.5, 1.65);
    fireLight.position.set(0, 0.42, 0);
    fxGroup.add(fireLight);

    if (firstFlame) {
        firstFlame.onBeforeRender = () => {
            const t = performance.now() * 0.001;
            flameUniforms.uTime.value = t;
            fireLight.intensity = 2.15
                + Math.sin(t * 7.8) * 0.24
                + Math.sin(t * 16.3) * 0.12;
        };
    }

    parentGroup.add(fxGroup);
    return fxGroup;
}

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
        level1GoblinNorthDoorOpened,
        level1GoblinSouthDoorOpened,
        level1Goblin2WestDoorOpened,
        level1Goblin2EastDoorOpened,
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
    // 1. Mid-West Goblin War-Camp (Hideout #2) — moved from North passage corner (col 21, row 3)
    addChest(group, loader, 7, 27, 0, -0.7, [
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

    // 7. Central-South Big Room (Goblin Hideout/Den) — moved from West-mid chamber (col 7, row 27)
    addChest(group, loader, 18, 34, 0, -0.7, [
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

    // 13. Central-South Big Room (Goblin Hideout/Den) — moved from SW quiet room (col 7, row 43)
    addChest(group, loader, 16, 37, Math.PI, 0.7, [
        'Iron Helm',
    ]);

    // 14. South-east chamber north of row 41 hallway (col 32, row 37)
    addChest(group, loader, 32, 37, 0, -0.7, [
        'Travelling Cloak', 'Ashen Shroud',
    ]);

    // 15. Mid-West Goblin War-Camp (Hideout #2) — moved from South alcove (col 20, row 49)
    addChest(group, loader, 6, 30, Math.PI, 0.7, [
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

    // Mid-West Goblin War-Camp (Hideout #2) weapon rack (col 9, row 28)
    addWeaponRack(group, loader, 9, 28, Math.PI / 2, 0.65, 0, [
        'Goblin Shiv', 'Goblin Club',
    ]);

    // Central-South Big Room (Goblin Hideout/Den) — moved from grand southern corridor east end (col 49, row 46)
    addWeaponRack(group, loader, 20, 35, Math.PI / 2, 0.65, 0, [
        'War Hammer', 'Goblin Club',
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

    // ── Goblin Hideout / Den (Central-South Big Room: rows 34–37, cols 15–20) ──
    // Two bespoke goblin timber-and-scrap-iron barricade doors (no key required)
    const goblinDoorOpts = {
        modelPath: '/items/props/goblin-hideout-door.glb',
        fitDoorway: true,
    };
    // North entrance door at (col 16, row 33)
    addPortcullis(group, loader, 16, 33, 0, level1GoblinNorthDoorOpened, goblinDoorOpts);
    // South entrance door at (col 18, row 38)
    addPortcullis(group, loader, 18, 38, 0, level1GoblinSouthDoorOpened, goblinDoorOpts);

    // Custom goblin wall buttons on both sides of each hideout door
    // Neutral subtle brightness + micro-scale hover (no colored glow tint)
    const goblinOutsideBtnOpts = {
        modelPath: '/items/props/goblin-door-button.glb',
        modelRotX: Math.PI / 2,
        targetSize: 0.36,
        hitRadius: 0.22,
        offsetY: -0.10,
        embedDepth: 0.015,
        glowColor: 0xffffff,
        glowIntensity: 0.14,
        hoverScale: 1.05,
        accentLight: {
            color: 0xff9838,
            intensity: 0.42,
            distance: 1.8,
            bossGate: false,
        },
    };
    const goblinInsideBtnOpts = {
        modelPath: '/items/props/goblin-door-button.glb',
        modelRotX: Math.PI / 2,
        targetSize: 0.36,
        hitRadius: 0.22,
        offsetY: -0.10,
        embedDepth: 0.015,
        glowColor: 0xffffff,
        glowIntensity: 0.14,
        hoverScale: 1.05,
    };

    // North door outside button — west face of wall (row 32, col 17); player at (32, 16)
    const { group: goblinNorthOutBtn } = createWallButton(
        -1,
        { target: 'goblin_hideout_north_door', wallRow: 32, wallCol: 17, standRow: 32, standCol: 16 },
        'x',
        goblinOutsideBtnOpts
    );
    goblinNorthOutBtn.position.set(17 * CELL - 1.0, 1.25, 32 * CELL);
    group.add(goblinNorthOutBtn);

    // North door inside button — south face of wall (row 33, col 17); player at (34, 17)
    const { group: goblinNorthInBtn } = createWallButton(
        +1,
        { target: 'goblin_hideout_north_door', wallRow: 33, wallCol: 17, standRow: 34, standCol: 17 },
        'z',
        goblinInsideBtnOpts
    );
    goblinNorthInBtn.position.set(17 * CELL, 1.25, 33 * CELL + 1.0);
    group.add(goblinNorthInBtn);

    // South door outside button — west face of wall (row 39, col 19); player at (39, 18)
    const { group: goblinSouthOutBtn } = createWallButton(
        -1,
        { target: 'goblin_hideout_south_door', wallRow: 39, wallCol: 19, standRow: 39, standCol: 18 },
        'x',
        goblinOutsideBtnOpts
    );
    goblinSouthOutBtn.position.set(19 * CELL - 1.0, 1.25, 39 * CELL);
    group.add(goblinSouthOutBtn);

    // South door inside button — north face of wall (row 38, col 19); player at (37, 19)
    const { group: goblinSouthInBtn } = createWallButton(
        -1,
        { target: 'goblin_hideout_south_door', wallRow: 38, wallCol: 19, standRow: 37, standCol: 19 },
        'z',
        goblinInsideBtnOpts
    );
    goblinSouthInBtn.position.set(19 * CELL, 1.25, 38 * CELL - 1.0);
    group.add(goblinSouthInBtn);

    // Flickering corridor wall torches framing both outside approaches
    addWallTorch(group, loader, 32, 16, 'west', { seed: 11.3, withLight: true });
    addWallTorch(group, loader, 39, 18, 'west', { seed: 23.7, withLight: true });

    // Centerpiece: Goblin King / Chieftain Stone Idol at (col 17, row 35)
    addDecoration(
        group, loader, 17, 35, 0,
        '/items/props/goblin-king-statue.glb',
        1.0, true, 0, 0, 0,
        {
            fitHeight: 1.72,
            inspectText: 'A crudely carved stone idol of a crowned Goblin King, smeared with ochre war-paint and draped in bone fetishes. The goblins of this den clearly revere it.',
        }
    );

    // Goblin Campfire Pit at (col 15, row 36) with flickering hearth flames & firelight
    addDecoration(
        group, loader, 15, 36, 0.35,
        '/items/props/goblin-campfire.glb',
        1.0, true, -0.22, 0, 0,
        {
            fitWidth: 1.12,
            inspectText: 'A smoky goblin campfire built from splintered crates and gnawed bones. Orange embers still crackle warmly inside the soot-blackened stones.',
        }
    );
    _addGoblinCampfireEffects(group, 15 * CELL - 0.22, 36 * CELL);

    // Goblin hideout breakable clutter tucked neatly into corners and walls
    addBreakablePropPreset(ctx, 'barrels', 15, 34, Math.PI * 0.2, { offsetX: -0.32, offsetZ: -0.32 });
    addBreakablePropPreset(ctx, 'headOnSpike', 15, 35, Math.PI / 2, { offsetX: -0.45, offsetZ: 0 });
    addBreakablePropPreset(ctx, 'skullTotem', 15, 37, Math.PI * 0.3, { offsetX: -0.32, offsetZ: 0.32 });
    addBreakablePropPreset(ctx, 'cratesAndUrns', 20, 37, -Math.PI * 0.75, { offsetX: 0.32, offsetZ: 0.32 });

    // Interior wall torches, banners, chains, rubble, and hanging ceiling chains
    addWallTorch(group, loader, 34, 15, 'north', { seed: 31.4, withLight: false });
    addWallTorch(group, loader, 37, 20, 'south', { seed: 47.9, withLight: true });
    addWallDressing(group, loader, 'banner', 34, 19, 'north');
    addWallDressing(group, loader, 'rubble', 34, 19, 'north');
    addWallDressing(group, loader, 'banner', 37, 17, 'south');
    addWallDressing(group, loader, 'rubble', 37, 17, 'south');
    addWallDressing(group, loader, 'chains', 36, 20, 'east');
    addSurfaceDressing(group, loader, 'ceilingChains', 35, 16, { rotY: 0.4 });
    addSurfaceDressing(group, loader, 'ceilingChains', 36, 18, { rotY: 2.1 });
    addSurfaceDressing(group, loader, 'ceilingChains', 34, 19, { rotY: 1.2 });

    // ── Goblin Hideout #2 / War-Camp (Mid-West Room: rows 27–30, cols 5–9) ──
    // Two E–W goblin barricade doors (rotated 90° to span vertical doorways)
    addPortcullis(group, loader, 4, 29, Math.PI / 2, level1Goblin2WestDoorOpened, goblinDoorOpts);
    addPortcullis(group, loader, 10, 30, Math.PI / 2, level1Goblin2EastDoorOpened, goblinDoorOpts);

    // Custom goblin wall buttons on both sides of each door (no extra PointLights for perf)
    // West door outside — west face of wall (28, 4); player approaches from (28, 3) or (29, 3)
    const { group: goblin2WestOutBtn } = createWallButton(
        -1,
        { target: 'goblin_hideout2_west_door', wallRow: 28, wallCol: 4, standRow: 29, standCol: 3 },
        'x',
        goblinInsideBtnOpts
    );
    goblin2WestOutBtn.position.set(4 * CELL - 1.0, 1.25, 28 * CELL);
    group.add(goblin2WestOutBtn);

    // West door inside — east face of wall (28, 4); player at (28, 5)
    const { group: goblin2WestInBtn } = createWallButton(
        +1,
        { target: 'goblin_hideout2_west_door', wallRow: 28, wallCol: 4, standRow: 28, standCol: 5 },
        'x',
        goblinInsideBtnOpts
    );
    goblin2WestInBtn.position.set(4 * CELL + 1.0, 1.25, 28 * CELL);
    group.add(goblin2WestInBtn);

    // East door outside — south face of wall (29, 11); player at (30, 11)
    const { group: goblin2EastOutBtn } = createWallButton(
        +1,
        { target: 'goblin_hideout2_east_door', wallRow: 29, wallCol: 11, standRow: 30, standCol: 11 },
        'z',
        goblinInsideBtnOpts
    );
    goblin2EastOutBtn.position.set(11 * CELL, 1.25, 29 * CELL + 1.0);
    group.add(goblin2EastOutBtn);

    // East door inside — west face of wall (29, 10); player at (29, 9)
    const { group: goblin2EastInBtn } = createWallButton(
        -1,
        { target: 'goblin_hideout2_east_door', wallRow: 29, wallCol: 10, standRow: 29, standCol: 9 },
        'x',
        goblinInsideBtnOpts
    );
    goblin2EastInBtn.position.set(10 * CELL - 1.0, 1.25, 29 * CELL);
    group.add(goblin2EastInBtn);

    // Centerpiece: Goblin War-Totem Trophy Pole at (col 7, row 28) — distinct from Hideout #1's stone statue
    addDecoration(
        group, loader, 7, 28, Math.PI * 0.15,
        '/items/props/goblin-war-totem.glb',
        1.0, true, 0, 0, 0,
        {
            fitHeight: 1.78,
            inspectText: 'A jagged goblin war-totem lashed from dark timber, rusted shields, notched blades, and yellowed skulls — the rallying banner of a raiding pack.',
        }
    );

    // Single flickering ember PointLight + subtle glowing ember halo over the Blood Brazier
    addBreakablePropPreset(ctx, 'bloodBrazier', 8, 27, 0.2, { offsetX: 0, offsetZ: -0.32 });
    const brazierLight = new THREE.PointLight(0xff6b24, 2.05, 9.0, 1.65);
    brazierLight.position.set(8 * CELL, 0.95, 27 * CELL - 0.32);
    const brazierGlowMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: /* glsl */ `
            varying vec2 vUv;
            void main() {
                float d = length(vUv - 0.5) * 2.0;
                float g = pow(max(0.0, 1.0 - d), 2.5) * 0.42;
                gl_FragColor = vec4(vec3(1.0, 0.36, 0.08) * g, g);
            }
        `,
    });
    const brazierHalo = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), brazierGlowMat);
    brazierHalo.position.set(8 * CELL, 0.68, 27 * CELL - 0.32);
    brazierHalo.rotation.x = -Math.PI / 2;
    brazierHalo.userData.noAO = true;
    brazierHalo.onBeforeRender = () => {
        const t = performance.now() * 0.001;
        brazierLight.intensity = 1.95 + Math.sin(t * 7.1 + 1.4) * 0.22 + Math.sin(t * 14.9) * 0.10;
    };
    group.add(brazierLight, brazierHalo);

    // Distinct Hideout #2 breakable clutter (Torture Rack in NE corner, Barrels NW, Head on Spike SW)
    addBreakablePropPreset(ctx, 'barrels', 5, 27, Math.PI * 0.25, { offsetX: -0.32, offsetZ: -0.32 });
    addBreakablePropPreset(ctx, 'tortureRack', 9, 27, -Math.PI * 0.25, { offsetX: 0.25, offsetZ: -0.25 });
    addBreakablePropPreset(ctx, 'headOnSpike', 5, 30, Math.PI * 0.75, { offsetX: -0.35, offsetZ: 0.35 });

    // Zero-cost additive-glow wall torches outside & inside + distinct wall/ceiling dressing
    addWallTorch(group, loader, 28, 3, 'west', { seed: 52.1, withLight: false });
    addWallTorch(group, loader, 30, 11, 'south', { seed: 63.8, withLight: false });
    addWallTorch(group, loader, 27, 6, 'north', { seed: 74.2, withLight: false });
    addWallTorch(group, loader, 30, 8, 'south', { seed: 85.6, withLight: false });
    addWallDressing(group, loader, 'banner', 30, 7, 'south');
    addWallDressing(group, loader, 'rubble', 30, 7, 'south');
    addWallDressing(group, loader, 'grateThin', 27, 8, 'north');
    addSurfaceDressing(group, loader, 'ceilingChains', 28, 6, { rotY: 0.8 });
    addSurfaceDressing(group, loader, 'ceilingChains', 29, 8, { rotY: 2.4 });
    addSurfaceDressing(group, loader, 'ceilingRoots', 29, 6, { rotY: 1.5 });
}

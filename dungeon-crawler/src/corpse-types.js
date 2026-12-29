// ─────────────────────────────────────────────────────────────────────────────
//  CORPSE TYPES REGISTRY
//  Maps monster types/families to distinct floor corpse models, material
//  treatments, procedural 3D accents, and looting sound effects.
// ─────────────────────────────────────────────────────────────────────────────

const BONE_PILE_GLB = '/items/Meshy_AI_Bone_pile_0221211647_texture.glb';

// ── Procedural Accent Builders ───────────────────────────────────────────────
// All accent geometry is placed in floor-relative coordinates (y = 0 is floor)
// inside the corpse wrapper group so puddles, embers, horns, and scraps sit
// cleanly on the dungeon tiles regardless of the base GLB's scale.

function _buildGreenskinAccents(THREE) {
    const group = new THREE.Group();

    // Torn olive/muddy cloth rag scraps underneath the bones
    const ragMat = new THREE.MeshStandardMaterial({
        color: 0x3b4a26,
        roughness: 0.95,
        metalness: 0.05,
        side: THREE.DoubleSide,
    });
    const ragAngles = [0.2, 2.3, 4.4];
    ragAngles.forEach((a, i) => {
        const rag = new THREE.Mesh(
            new THREE.PlaneGeometry(0.24 + i * 0.04, 0.16 + (i % 2) * 0.05),
            ragMat
        );
        rag.rotation.x = -Math.PI / 2 + (i - 1) * 0.08;
        rag.rotation.z = a;
        rag.position.set(Math.cos(a) * 0.18, 0.015 + i * 0.004, Math.sin(a) * 0.18);
        group.add(rag);
    });

    // Notched rusty goblin shiv sticking out of the pile
    const rustMat = new THREE.MeshStandardMaterial({
        color: 0x6b4430,
        roughness: 0.75,
        metalness: 0.65,
    });
    const handleMat = new THREE.MeshStandardMaterial({
        color: 0x3a2818,
        roughness: 0.9,
    });
    const shiv = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.24, 4), rustMat);
    blade.scale.set(0.35, 1, 1);
    blade.position.y = 0.12;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.09, 6), handleMat);
    hilt.position.y = -0.04;
    shiv.add(blade, hilt);
    shiv.position.set(0.14, 0.12, -0.08);
    shiv.rotation.set(0.55, 0.4, -0.65);
    group.add(shiv);

    return group;
}

function _buildSlimeAccents(THREE) {
    const group = new THREE.Group();

    // Glossy translucent ooze puddle on the floor
    const puddleMat = new THREE.MeshStandardMaterial({
        color: 0x3a9e24,
        emissive: 0x164a0a,
        emissiveIntensity: 0.35,
        roughness: 0.15,
        metalness: 0.05,
        transparent: true,
        opacity: 0.82,
    });
    const mainPuddle = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.018, 16), puddleMat);
    mainPuddle.position.y = 0.01;
    mainPuddle.scale.set(1.15, 1, 0.9);
    group.add(mainPuddle);

    // Secondary smaller ooze splatters
    const splats = [
        { x: 0.38, z: 0.18, r: 0.12 },
        { x: -0.34, z: -0.22, r: 0.14 },
        { x: 0.12, z: -0.40, r: 0.09 },
    ];
    for (const s of splats) {
        const splat = new THREE.Mesh(new THREE.CylinderGeometry(s.r, s.r * 1.1, 0.014, 10), puddleMat);
        splat.position.set(s.x, 0.009, s.z);
        group.add(splat);
    }

    // Glossy slime bubbles
    const bubbleMat = new THREE.MeshStandardMaterial({
        color: 0x6ce846,
        emissive: 0x266e14,
        emissiveIntensity: 0.4,
        roughness: 0.1,
        metalness: 0.1,
        transparent: true,
        opacity: 0.78,
    });
    const bubbles = [
        { x: 0.18, y: 0.04, z: 0.20, r: 0.055 },
        { x: -0.22, y: 0.035, z: 0.14, r: 0.045 },
        { x: 0.05, y: 0.03, z: -0.24, r: 0.038 },
        { x: -0.10, y: 0.05, z: -0.12, r: 0.04 },
    ];
    for (const b of bubbles) {
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(b.r, 10, 8), bubbleMat);
        mesh.position.set(b.x, b.y, b.z);
        group.add(mesh);
    }

    // Half-dissolved pale bone sticking out of the ooze
    const boneMat = new THREE.MeshStandardMaterial({
        color: 0xcfd6b8,
        roughness: 0.6,
    });
    const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.22, 6), boneMat);
    bone.position.set(-0.18, 0.09, -0.06);
    bone.rotation.set(0.65, 0.3, 0.5);
    group.add(bone);

    return group;
}

function _buildDemonAccents(THREE) {
    const group = new THREE.Group();

    // Scorched ash/soot ring on the floor
    const ashMat = new THREE.MeshStandardMaterial({
        color: 0x1a1214,
        roughness: 0.98,
        transparent: true,
        opacity: 0.85,
    });
    const ashRing = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.48, 0.012, 16), ashMat);
    ashRing.position.y = 0.008;
    group.add(ashRing);

    // Pair of dark curved demon horns protruding from the charred bones
    const hornMat = new THREE.MeshStandardMaterial({
        color: 0x26171a,
        emissive: 0x3b0800,
        emissiveIntensity: 0.35,
        roughness: 0.45,
        metalness: 0.2,
    });
    [-1, 1].forEach((side) => {
        const horn = new THREE.Group();
        const base = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.24, 7), hornMat);
        base.position.y = 0.12;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.16, 7), hornMat);
        tip.position.set(side * 0.045, 0.24, -0.02);
        tip.rotation.z = -side * 0.55;
        horn.add(base, tip);
        horn.position.set(side * 0.16, 0.08, 0.04);
        horn.rotation.set(0.35, side * 0.3, -side * 0.5);
        group.add(horn);
    });

    // Glowing hellfire ember chunks scattered around the base
    const emberMat = new THREE.MeshStandardMaterial({
        color: 0xff4400,
        emissive: 0xff2a00,
        emissiveIntensity: 1.4,
        roughness: 0.4,
    });
    const embers = [
        { x: 0.24, z: 0.14, s: 0.04 },
        { x: -0.20, z: 0.22, s: 0.032 },
        { x: 0.08, z: -0.25, s: 0.036 },
        { x: -0.28, z: -0.10, s: 0.028 },
        { x: 0.0, z: 0.06, s: 0.045 },
    ];
    for (const e of embers) {
        const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(e.s, 0), emberMat);
        chunk.position.set(e.x, e.s * 0.65, e.z);
        chunk.rotation.set(e.x * 5, e.z * 5, 0.4);
        group.add(chunk);
    }

    return group;
}

function _buildIceAccents(THREE) {
    const group = new THREE.Group();

    // Frosted rime sheen on the dungeon floor
    const frostMat = new THREE.MeshStandardMaterial({
        color: 0xbceeff,
        emissive: 0x1a5c80,
        emissiveIntensity: 0.3,
        roughness: 0.18,
        metalness: 0.1,
        transparent: true,
        opacity: 0.65,
    });
    const frostPatch = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.01, 14), frostMat);
    frostPatch.position.y = 0.008;
    group.add(frostPatch);

    // Extra sharp translucent frost shards
    const shardMat = new THREE.MeshStandardMaterial({
        color: 0xa8e8ff,
        emissive: 0x2277aa,
        emissiveIntensity: 0.45,
        roughness: 0.1,
        metalness: 0.15,
        transparent: true,
        opacity: 0.85,
    });
    const shards = [
        { x: 0.22, z: 0.12, h: 0.22, r: 0.045, rx: 0.5, rz: -0.4 },
        { x: -0.20, z: -0.16, h: 0.19, r: 0.04, rx: -0.45, rz: 0.55 },
        { x: 0.06, z: -0.26, h: 0.15, r: 0.032, rx: -0.7, rz: 0.15 },
        { x: -0.14, z: 0.24, h: 0.16, r: 0.035, rx: 0.65, rz: 0.35 },
    ];
    for (const s of shards) {
        const shard = new THREE.Mesh(new THREE.ConeGeometry(s.r, s.h, 5), shardMat);
        shard.position.set(s.x, s.h * 0.35, s.z);
        shard.rotation.set(s.rx, s.x * 4, s.rz);
        group.add(shard);
    }

    return group;
}

function _buildFireAccents(THREE) {
    const group = new THREE.Group();

    // Charred soot bed on the floor
    const sootMat = new THREE.MeshStandardMaterial({
        color: 0x171110,
        roughness: 1.0,
        transparent: true,
        opacity: 0.88,
    });
    const soot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.50, 0.012, 16), sootMat);
    soot.position.y = 0.008;
    group.add(soot);

    // Glowing molten magma chunks and bright orange-yellow embers
    const magmaMat = new THREE.MeshStandardMaterial({
        color: 0xff7b00,
        emissive: 0xff4500,
        emissiveIntensity: 1.8,
        roughness: 0.35,
    });
    const hotCoreMat = new THREE.MeshStandardMaterial({
        color: 0xffd040,
        emissive: 0xff9900,
        emissiveIntensity: 2.0,
        roughness: 0.25,
    });
    const slagMat = new THREE.MeshStandardMaterial({
        color: 0x2a1b18,
        emissive: 0x661800,
        emissiveIntensity: 0.5,
        roughness: 0.85,
    });

    const rocks = [
        { x: 0.0, z: 0.0, s: 0.085, mat: hotCoreMat },
        { x: 0.16, z: 0.10, s: 0.065, mat: magmaMat },
        { x: -0.15, z: 0.14, s: 0.055, mat: magmaMat },
        { x: 0.12, z: -0.18, s: 0.07, mat: slagMat },
        { x: -0.22, z: -0.12, s: 0.065, mat: slagMat },
        { x: 0.28, z: -0.04, s: 0.04, mat: magmaMat },
        { x: -0.06, z: -0.28, s: 0.038, mat: hotCoreMat },
    ];
    for (const r of rocks) {
        const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(r.s, 0), r.mat);
        mesh.position.set(r.x, r.s * 0.65, r.z);
        mesh.rotation.set(r.x * 7, r.z * 7, 0.3);
        group.add(mesh);
    }

    return group;
}

function _buildIronAccents(THREE) {
    const group = new THREE.Group();

    const plateMat = new THREE.MeshStandardMaterial({
        color: 0x4c5661,
        roughness: 0.38,
        metalness: 0.88,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
        color: 0x2f363e,
        roughness: 0.45,
        metalness: 0.82,
    });

    // Scattered shattered iron armor plates
    const plates = [
        { x: 0.20, y: 0.03, z: 0.14, w: 0.20, h: 0.024, d: 0.14, rx: 0.18, ry: 0.5, rz: -0.2 },
        { x: -0.20, y: 0.035, z: -0.12, w: 0.22, h: 0.026, d: 0.15, rx: -0.22, ry: 1.9, rz: 0.15 },
        { x: -0.06, y: 0.05, z: 0.22, w: 0.16, h: 0.022, d: 0.12, rx: 0.35, ry: 2.7, rz: 0.1 },
        { x: 0.10, y: 0.025, z: -0.22, w: 0.18, h: 0.022, d: 0.13, rx: -0.12, ry: 0.9, rz: -0.25 },
    ];
    for (const p of plates) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d), plateMat);
        mesh.position.set(p.x, p.y, p.z);
        mesh.rotation.set(p.rx, p.ry, p.rz);
        group.add(mesh);
    }

    // Broken gear/ring shard
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 6, 12, Math.PI * 1.35), darkSteelMat);
    ring.rotation.x = Math.PI / 2 - 0.18;
    ring.position.set(-0.18, 0.03, 0.16);
    group.add(ring);

    // Faint cyan arcane core spark
    const sparkMat = new THREE.MeshStandardMaterial({
        color: 0x66e0ff,
        emissive: 0x22aaff,
        emissiveIntensity: 1.4,
        roughness: 0.2,
    });
    const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), sparkMat);
    spark.position.set(0.04, 0.12, 0.02);
    group.add(spark);

    return group;
}

function _buildGiantAccents(THREE) {
    const group = new THREE.Group();

    const heavyBoneMat = new THREE.MeshStandardMaterial({
        color: 0xd6cab0,
        roughness: 0.72,
    });
    const hornMat = new THREE.MeshStandardMaterial({
        color: 0x5c4c3b,
        roughness: 0.65,
    });

    // Oversized heavy femur shafts sticking out from the pile
    const shafts = [
        { x: 0.28, y: 0.09, z: 0.12, rx: 1.25, ry: 0.4, rz: 0.7 },
        { x: -0.26, y: 0.08, z: -0.18, rx: 1.35, ry: -0.6, rz: -0.8 },
    ];
    for (const s of shafts) {
        const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.40, 8), heavyBoneMat);
        bone.position.set(s.x, s.y, s.z);
        bone.rotation.set(s.rx, s.ry, s.rz);
        group.add(bone);
    }

    // Large beast horn resting on the edge
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.34, 8), hornMat);
    horn.position.set(-0.20, 0.10, 0.24);
    horn.rotation.set(1.2, 0.3, 0.9);
    group.add(horn);

    return group;
}

function _buildAquaticAccents(THREE) {
    const group = new THREE.Group();

    // Wet dark water puddle under the bones
    const waterMat = new THREE.MeshStandardMaterial({
        color: 0x1e4d4f,
        roughness: 0.12,
        metalness: 0.25,
        transparent: true,
        opacity: 0.68,
    });
    const puddle = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.01, 16), waterMat);
    puddle.position.y = 0.008;
    group.add(puddle);

    // Scattered iridescent teal/emerald reptile scales
    const scaleMat = new THREE.MeshStandardMaterial({
        color: 0x2a7a5c,
        emissive: 0x0b2e22,
        emissiveIntensity: 0.25,
        roughness: 0.25,
        metalness: 0.35,
        side: THREE.DoubleSide,
    });
    const scales = [
        { x: 0.24, z: 0.16, r: 0.055, ry: 0.4 },
        { x: -0.22, z: 0.20, r: 0.05, ry: 1.5 },
        { x: 0.18, z: -0.24, r: 0.06, ry: 2.3 },
        { x: -0.28, z: -0.10, r: 0.048, ry: 3.1 },
        { x: 0.02, z: 0.30, r: 0.045, ry: 0.9 },
    ];
    for (const sc of scales) {
        const mesh = new THREE.Mesh(new THREE.CircleGeometry(sc.r, 6), scaleMat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.rotation.z = sc.ry;
        mesh.position.set(sc.x, 0.016, sc.z);
        group.add(mesh);
    }

    return group;
}

function _buildAncientAccents(THREE) {
    const group = new THREE.Group();

    const barkMat = new THREE.MeshStandardMaterial({
        color: 0x4d3722,
        roughness: 0.95,
    });
    const mossMat = new THREE.MeshStandardMaterial({
        color: 0x3b6e2c,
        roughness: 0.9,
        side: THREE.DoubleSide,
    });

    // Splintered logs / twisted roots
    const logs = [
        { x: 0.18, y: 0.05, z: 0.10, r1: 0.036, r2: 0.048, len: 0.44, rx: 1.48, ry: 0.3, rz: 0.5 },
        { x: -0.16, y: 0.055, z: -0.08, r1: 0.032, r2: 0.044, len: 0.40, rx: 1.42, ry: -0.4, rz: -0.9 },
        { x: 0.04, y: 0.075, z: -0.16, r1: 0.022, r2: 0.032, len: 0.34, rx: 1.25, ry: 0.8, rz: 0.2 },
        { x: -0.08, y: 0.04, z: 0.20, r1: 0.024, r2: 0.030, len: 0.30, rx: 1.52, ry: -0.2, rz: 1.2 },
    ];
    for (const l of logs) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(l.r1, l.r2, l.len, 7), barkMat);
        log.position.set(l.x, l.y, l.z);
        log.rotation.set(l.rx, l.ry, l.rz);
        group.add(log);
    }

    // Scattered forest leaves / moss tufts
    const leaves = [
        { x: 0.28, z: -0.14, s: 0.07, rz: 0.4 },
        { x: -0.26, z: 0.16, s: 0.08, rz: 1.9 },
        { x: 0.10, z: 0.28, s: 0.065, rz: 2.8 },
        { x: -0.18, z: -0.26, s: 0.075, rz: 0.9 },
    ];
    for (const lf of leaves) {
        const leaf = new THREE.Mesh(new THREE.CircleGeometry(lf.s, 5), mossMat);
        leaf.rotation.x = -Math.PI / 2;
        leaf.rotation.z = lf.rz;
        leaf.position.set(lf.x, 0.014, lf.z);
        group.add(leaf);
    }

    return group;
}

function _buildFungalAccents(THREE, icy = false) {
    const group = new THREE.Group();

    const sporeRingMat = new THREE.MeshStandardMaterial({
        color: icy ? 0x7fd8f5 : 0x5c8a47,
        emissive: icy ? 0x1e6b8a : 0x1e4a18,
        emissiveIntensity: 0.35,
        roughness: 0.9,
        transparent: true,
        opacity: 0.55,
    });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.44, 0.01, 14), sporeRingMat);
    ring.position.y = 0.008;
    group.add(ring);

    const orbMat = new THREE.MeshStandardMaterial({
        color: icy ? 0xaaf0ff : 0x9cf060,
        emissive: icy ? 0x44c2ff : 0x55cc22,
        emissiveIntensity: 1.1,
        roughness: 0.3,
    });
    const orbs = [
        { x: 0.24, y: 0.04, z: 0.16, r: 0.032 },
        { x: -0.22, y: 0.035, z: 0.18, r: 0.026 },
        { x: 0.16, y: 0.03, z: -0.24, r: 0.028 },
        { x: -0.24, y: 0.04, z: -0.14, r: 0.03 },
    ];
    for (const o of orbs) {
        const orb = new THREE.Mesh(new THREE.SphereGeometry(o.r, 8, 6), orbMat);
        orb.position.set(o.x, o.y, o.z);
        group.add(orb);
    }

    return group;
}

function _buildAvianAccents(THREE) {
    const group = new THREE.Group();

    // Glossy iridescent dark crow feathers fanned across the floor
    const featherMat = new THREE.MeshStandardMaterial({
        color: 0x181620,
        emissive: 0x140d26,
        emissiveIntensity: 0.3,
        roughness: 0.32,
        metalness: 0.25,
        side: THREE.DoubleSide,
    });
    const feathers = [
        { x: 0.26, y: 0.016, z: 0.12, ry: 0.4, rx: -Math.PI / 2 + 0.08, len: 0.22 },
        { x: -0.24, y: 0.018, z: 0.18, ry: 2.1, rx: -Math.PI / 2 - 0.06, len: 0.20 },
        { x: 0.16, y: 0.015, z: -0.24, ry: -0.9, rx: -Math.PI / 2 + 0.05, len: 0.24 },
        { x: -0.22, y: 0.017, z: -0.18, ry: 3.5, rx: -Math.PI / 2 + 0.07, len: 0.19 },
        { x: 0.04, y: 0.09, z: 0.10, ry: 1.2, rx: -0.75, len: 0.18 },
        { x: -0.08, y: 0.08, z: -0.06, ry: -1.6, rx: -0.65, len: 0.17 },
    ];
    for (const f of feathers) {
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.055, f.len), featherMat);
        mesh.position.set(f.x, f.y, f.z);
        mesh.rotation.set(f.rx, f.ry, 0);
        group.add(mesh);
    }

    return group;
}

// ── Corpse Type Definitions ──────────────────────────────────────────────────

export const CORPSE_TYPES = {
    bone: {
        id: 'bone',
        label: 'Bone Pile',
        modelPath: BONE_PILE_GLB,
        scale: 0.40,
        offsetY: 0.05,
        sound: 'bone',
        accentBuilder: null,
    },
    greenskin: {
        id: 'greenskin',
        label: 'Greenskin Remains',
        modelPath: BONE_PILE_GLB,
        scale: 0.36,
        offsetY: 0.05,
        tint: 0xaec78a,
        sound: 'greenskin',
        accentBuilder: _buildGreenskinAccents,
    },
    slime: {
        id: 'slime',
        label: 'Ooze Puddle',
        modelPath: '/items/props/slime-blob-popped.glb',
        scale: 0.48,
        offsetY: 0.27,
        emissive: 0x1b4d12,
        emissiveIntensity: 0.25,
        roughness: 0.2,
        sound: 'slime',
        accentBuilder: _buildSlimeAccents,
    },
    demon: {
        id: 'demon',
        label: 'Demon Ashes & Horns',
        modelPath: BONE_PILE_GLB,
        scale: 0.44,
        offsetY: 0.05,
        tint: 0x3a2428,
        emissive: 0x6b1200,
        emissiveIntensity: 0.45,
        sound: 'demon',
        accentBuilder: _buildDemonAccents,
    },
    ice: {
        id: 'ice',
        label: 'Shattered Ice Shards',
        modelPath: '/items/props/ice-crystal-smashed.glb',
        scale: 0.52,
        offsetY: 0.12,
        tint: 0xc8f0ff,
        emissive: 0x1b5c80,
        emissiveIntensity: 0.35,
        roughness: 0.15,
        sound: 'ice',
        accentBuilder: _buildIceAccents,
    },
    fire: {
        id: 'fire',
        label: 'Smoldering Embers',
        modelPath: BONE_PILE_GLB,
        scale: 0.38,
        offsetY: 0.04,
        tint: 0x2b1d1a,
        emissive: 0xc43c00,
        emissiveIntensity: 0.65,
        sound: 'fire',
        accentBuilder: _buildFireAccents,
    },
    iron: {
        id: 'iron',
        label: 'Iron Scrap',
        modelPath: BONE_PILE_GLB,
        scale: 0.36,
        offsetY: 0.04,
        tint: 0x555e69,
        metalness: 0.85,
        roughness: 0.35,
        sound: 'iron',
        accentBuilder: _buildIronAccents,
    },
    giant: {
        id: 'giant',
        label: 'Giant Bones',
        modelPath: BONE_PILE_GLB,
        scale: 0.56,
        offsetY: 0.07,
        tint: 0xd8ccb4,
        sound: 'giant',
        accentBuilder: _buildGiantAccents,
    },
    aquatic: {
        id: 'aquatic',
        label: 'Scaled Remains',
        modelPath: BONE_PILE_GLB,
        scale: 0.42,
        offsetY: 0.05,
        tint: 0x8fb09c,
        roughness: 0.28,
        sound: 'aquatic',
        accentBuilder: _buildAquaticAccents,
    },
    ancient: {
        id: 'ancient',
        label: 'Splintered Wood & Roots',
        modelPath: BONE_PILE_GLB,
        scale: 0.34,
        offsetY: 0.04,
        tint: 0x6b533b,
        roughness: 0.9,
        sound: 'ancient',
        accentBuilder: _buildAncientAccents,
    },
    fungal: {
        id: 'fungal',
        label: 'Collapsed Spores',
        modelPath: '/items/props/fungus-pod-smashed.glb',
        scale: 0.48,
        offsetY: 0.27,
        emissive: 0x224a2a,
        emissiveIntensity: 0.25,
        sound: 'fungal',
        accentBuilder: (THREE) => _buildFungalAccents(THREE, false),
    },
    ice_fungal: {
        id: 'ice_fungal',
        label: 'Frozen Spores',
        modelPath: '/items/props/fungus-pod-smashed.glb',
        scale: 0.48,
        offsetY: 0.27,
        tint: 0x8be4ff,
        emissive: 0x1c6b8c,
        emissiveIntensity: 0.4,
        sound: 'ice',
        accentBuilder: (THREE) => _buildFungalAccents(THREE, true),
    },
    avian: {
        id: 'avian',
        label: 'Feathered Remains',
        modelPath: BONE_PILE_GLB,
        scale: 0.33,
        offsetY: 0.04,
        tint: 0xcdc8be,
        sound: 'avian',
        accentBuilder: _buildAvianAccents,
    },
};

// Monster-name overrides for monsters that differ from their family default
// (e.g. ice vs fire vs iron elementals, swamp slime vs scaled aquatic).
const NAME_CORPSE_OVERRIDES = {
    'swamp monster': 'slime',
    'iceman': 'ice',
    'flame spawn': 'fire',
    'inferno warlord': 'fire',
    'iron warden': 'iron',
    'ice mushroom': 'ice_fungal',
};

// Default corpse type per monster family
const FAMILY_CORPSE_MAP = {
    undead: 'bone',
    goblinoid: 'greenskin',
    demon: 'demon',
    elemental: 'fire',
    aquatic: 'aquatic',
    ancient: 'ancient',
    ogre: 'giant',
    giant: 'giant',
    fungal: 'fungal',
    avian: 'avian',
};

/**
 * Resolves a monster object (or definition) to a corpse type id in CORPSE_TYPES.
 */
export function resolveCorpseType(monster) {
    if (!monster) return 'bone';
    if (typeof monster === 'string') {
        if (CORPSE_TYPES[monster]) return monster;
        const lower = monster.toLowerCase();
        if (NAME_CORPSE_OVERRIDES[lower]) return NAME_CORPSE_OVERRIDES[lower];
        if (FAMILY_CORPSE_MAP[lower]) return FAMILY_CORPSE_MAP[lower];
        return 'bone';
    }
    if (monster.corpseType && CORPSE_TYPES[monster.corpseType]) {
        return monster.corpseType;
    }
    if (typeof monster.name === 'string') {
        const override = NAME_CORPSE_OVERRIDES[monster.name.toLowerCase()];
        if (override && CORPSE_TYPES[override]) return override;
    }
    if (typeof monster.family === 'string') {
        const famType = FAMILY_CORPSE_MAP[monster.family.toLowerCase()];
        if (famType && CORPSE_TYPES[famType]) return famType;
    }
    return 'bone';
}

/**
 * Returns the corpse configuration object for a given corpseType id (defaults to 'bone').
 */
export function getCorpseConfig(corpseType) {
    return CORPSE_TYPES[corpseType] || CORPSE_TYPES.bone;
}

/**
 * Clones materials on a loaded corpse GLB and applies tint / emissive /
 * roughness / metalness overrides plus high-quality texture filtering.
 */
export function applyCorpseMaterialStyle(model, config, THREE) {
    const needsClone = config.tint != null || config.emissive != null ||
        config.roughness != null || config.metalness != null;

    model.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const applyToMat = (orig) => {
            const mat = needsClone && typeof orig.clone === 'function' ? orig.clone() : orig;
            if (config.tint != null && mat.color) {
                mat.color.setHex(config.tint);
            }
            if (config.emissive != null && mat.emissive) {
                mat.emissive.setHex(config.emissive);
                if (config.emissiveIntensity != null) {
                    mat.emissiveIntensity = config.emissiveIntensity;
                }
            }
            if (config.roughness != null && 'roughness' in mat) {
                mat.roughness = config.roughness;
            }
            if (config.metalness != null && 'metalness' in mat) {
                mat.metalness = config.metalness;
            }
            ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach((mapName) => {
                if (mat[mapName]) {
                    mat[mapName].magFilter = THREE.LinearFilter;
                    mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                    mat[mapName].anisotropy = 16;
                }
            });
            return mat;
        };

        child.material = Array.isArray(child.material)
            ? child.material.map(applyToMat)
            : applyToMat(child.material);
    });
}

/**
 * Builds procedural 3D accent meshes for a corpse type, or returns null.
 */
export function buildCorpseAccents(corpseType, THREE) {
    const cfg = getCorpseConfig(corpseType);
    if (typeof cfg.accentBuilder !== 'function') return null;
    return cfg.accentBuilder(THREE);
}

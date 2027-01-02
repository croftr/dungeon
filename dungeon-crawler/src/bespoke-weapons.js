// ─────────────────────────────────────────────────────────────────────────────
//  BESPOKE 3D FIRST-PERSON WEAPON MODELS & SWING ANIMATIONS
//
//  Opt-in registry for individual weapons that deserve their own procedural 3D
//  mesh and/or custom swing choreography instead of their base weaponType mesh.
//
//  How a weapon opts in:
//    Add `"swingVariant": "<id>"` to the item entry in `src/data/items/*.json`.
//    `weaponType` and `attackType` remain unchanged so combat rules, weapon
//    skills, proficiencies, and audio stay consistent.
//
//  Entry contract:
//    {
//      baseArchetype: 'sword'|'dagger'|'axe'|'mace'|'staff'|'trident',
//      buildMesh(mats, tag) -> THREE.Group,   // handle at -Y..0.20, head at +Y (0.30..0.66)
//      config?: Partial<ArchetypeConfig>,     // optional duration / smear / keys overrides
//      mirrorLeftHand?: boolean,              // mirror X scale when swung in left hand
//      applyTint?: (group, mats, colorHex, isWeaponSkill) => void,
//    }
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from 'three';

/**
 * Helper: place a sharp 4-sided iron spike/nail pointing outward from (x, y, z)
 * along the given direction vector (dx, dy, dz).
 */
function _addSpike(group, mat, tag, { x, y, z, dx, dy, dz, radius = 0.012, length = 0.068 }) {
  const geo = new THREE.ConeGeometry(radius, length, 4);
  const spike = tag(new THREE.Mesh(geo, mat));
  const dir = new THREE.Vector3(dx, dy, dz).normalize();
  // Shift outward by half the spike length so the base embeds cleanly into the wood
  spike.position.set(
    x + dir.x * (length * 0.42),
    y + dir.y * (length * 0.42),
    z + dir.z * (length * 0.42),
  );
  spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  group.add(spike);
  return spike;
}

/**
 * Gnarled wooden war club with leather-wrapped grip, two riveted iron bands,
 * and jagged iron spikes driven into the bulbous wooden head.
 */
function _buildGoblinClubMesh(mats, tag) {
  const g = new THREE.Group();

  // ── Pommel & leather-wrapped handle (anchored off-screen at the bottom) ──
  const pommel = tag(new THREE.Mesh(new THREE.DodecahedronGeometry(0.022, 0), mats.woodMat));
  pommel.scale.set(1.0, 0.78, 1.0);
  pommel.position.set(0, -0.085, 0);
  g.add(pommel);

  const grip = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.016, 0.28, 7), mats.woodMat));
  grip.position.set(0, 0.06, 0);
  g.add(grip);

  // Criss-crossed dark leather grip bands
  for (let i = 0; i < 5; i++) {
    const wrap = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.0215 + i * 0.0007, 0.0205 + i * 0.0007, 0.026, 7), mats.leatherMat));
    wrap.position.set(0, -0.03 + i * 0.036, 0);
    wrap.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.08;
    g.add(wrap);
  }

  // ── Gnarled flaring wooden club body ──
  // Lower neck flaring out from the grip
  const neck = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.021, 0.16, 7), mats.woodMat));
  neck.position.set(0, 0.275, 0);
  g.add(neck);

  // Heavy bulbous club belly
  const belly = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.039, 0.20, 8), mats.woodMat));
  belly.position.set(0, 0.45, 0);
  belly.rotation.y = 0.2;
  g.add(belly);

  // Rounded gnarled wooden crown
  const crown = tag(new THREE.Mesh(new THREE.DodecahedronGeometry(0.068, 1), mats.woodMat));
  crown.scale.set(0.98, 0.88, 0.96);
  crown.position.set(0, 0.565, 0);
  g.add(crown);

  // Organic wooden knots/burls so the silhouette feels rough-hewn rather than lathed
  const knots = [
    [ 0.032, 0.31,  0.016, 0.016],
    [-0.034, 0.33, -0.018, 0.015],
    [ 0.044, 0.46, -0.032, 0.022],
    [-0.048, 0.52,  0.026, 0.020],
  ];
  for (const [kx, ky, kz, kr] of knots) {
    const knot = tag(new THREE.Mesh(new THREE.DodecahedronGeometry(kr, 0), mats.woodMat));
    knot.position.set(kx, ky, kz);
    g.add(knot);
  }

  // ── Two crude hammered-iron reinforcement bands with rivets ──
  const lowerBand = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.042, 0.034, 8), mats.ironMat));
  lowerBand.position.set(0, 0.375, 0);
  lowerBand.rotation.z = 0.05;
  g.add(lowerBand);

  const upperBand = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.071, 0.066, 0.044, 8), mats.ironMat));
  upperBand.position.set(0, 0.505, 0);
  upperBand.rotation.z = -0.07; // slightly crooked goblin craftsmanship
  g.add(upperBand);

  // Iron rivets around both bands
  const rivetGeo = new THREE.SphereGeometry(0.007, 5, 4);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const r = tag(new THREE.Mesh(rivetGeo, mats.steelMat));
    r.position.set(Math.cos(a) * 0.046, 0.375, Math.sin(a) * 0.046);
    g.add(r);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const r = tag(new THREE.Mesh(rivetGeo, mats.steelMat));
    r.position.set(Math.cos(a) * 0.071, 0.505, Math.sin(a) * 0.071);
    g.add(r);
  }

  // ── Jagged iron spikes & nails driven into the wooden head ──
  // Upper ring of 7 prominent outward/upward spikes
  const upperSpikeCount = 7;
  for (let i = 0; i < upperSpikeCount; i++) {
    const a = (i / upperSpikeCount) * Math.PI * 2 + (i % 2) * 0.14;
    const yOff = (i % 3 - 1) * 0.014;
    const len = i % 2 === 0 ? 0.074 : 0.058;
    _addSpike(g, mats.steelMat, tag, {
      x: Math.cos(a) * 0.062,
      y: 0.56 + yOff,
      z: Math.sin(a) * 0.062,
      dx: Math.cos(a),
      dy: 0.32 + (i % 2) * 0.18,
      dz: Math.sin(a),
      radius: 0.0125,
      length: len,
    });
  }

  // Mid-belly staggered iron nails/spikes between the two bands
  const midSpikeCount = 5;
  for (let i = 0; i < midSpikeCount; i++) {
    const a = (i / midSpikeCount) * Math.PI * 2 + 0.45;
    _addSpike(g, mats.steelMat, tag, {
      x: Math.cos(a) * 0.049,
      y: 0.435 + (i % 2) * 0.018,
      z: Math.sin(a) * 0.049,
      dx: Math.cos(a),
      dy: 0.12,
      dz: Math.sin(a),
      radius: 0.010,
      length: 0.052,
    });
  }

  // Fierce jagged spikes bursting out of the top crown
  const crownSpikes = [
    { x:  0.000, y: 0.618, z:  0.000, dx:  0.08, dy: 1.0, dz: -0.06, radius: 0.013, length: 0.074 },
    { x:  0.032, y: 0.605, z:  0.020, dx:  0.55, dy: 0.85, dz:  0.32, radius: 0.011, length: 0.060 },
    { x: -0.030, y: 0.602, z: -0.024, dx: -0.52, dy: 0.82, dz: -0.38, radius: 0.011, length: 0.058 },
  ];
  for (const sp of crownSpikes) {
    _addSpike(g, mats.steelMat, tag, sp);
  }

  return g;
}

/**
 * Massive two-handed carved stone war hammer: gnarled wood haft with iron
 * collars and leather grip, topped by a heavy banded granite block with
 * chiseled striking faces, moss seams, iron straps, and carved center relief.
 */
function _buildStoneWarHammerMesh(mats, tag) {
  const g = new THREE.Group();

  // Custom matte weathered granite & moss materials (auto-tracked for opacity fade)
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x8e918a,
    metalness: 0.04,
    roughness: 0.92,
    envMapIntensity: 1.6,
    emissive: new THREE.Color(0x1c1e1b),
    emissiveIntensity: 0.42,
    transparent: true,
    opacity: 1,
  });

  const stoneLightMat = new THREE.MeshStandardMaterial({
    color: 0xa6a9a0,
    metalness: 0.05,
    roughness: 0.88,
    envMapIntensity: 1.8,
    emissive: new THREE.Color(0x222420),
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 1,
  });

  const mossMat = new THREE.MeshStandardMaterial({
    color: 0x486232,
    metalness: 0.02,
    roughness: 0.96,
    envMapIntensity: 1.0,
    emissive: new THREE.Color(0x10180a),
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 1,
  });

  // ── Gnarled dark hardwood haft (handle anchored off-screen at bottom) ──
  const haft = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.017, 0.62, 8), mats.darkWoodMat));
  haft.position.set(0, 0.21, 0);
  g.add(haft);

  // Leather grip wraps on lower handle
  for (let i = 0; i < 4; i++) {
    const wrap = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.0205, 0.020, 0.028, 8), mats.leatherMat));
    wrap.position.set(0, -0.02 + i * 0.036, 0);
    g.add(wrap);
  }

  // Heavy iron socket collar below the stone head + protruding wooden/iron top tenon
  const socketCollar = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.024, 0.068, 8), mats.ironMat));
  socketCollar.position.set(0, 0.425, 0);
  g.add(socketCollar);

  const topTenon = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.032, 8), mats.ironMat));
  topTenon.position.set(0, 0.598, 0);
  g.add(topTenon);

  // ── Massive carved stone hammer head (centered at y = 0.52) ──
  const headY = 0.52;

  // Main central carved granite block
  const coreBlock = tag(new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.132, 0.128), stoneMat));
  coreBlock.position.set(0, headY, 0);
  g.add(coreBlock);

  // Stepped chiseled stone striking faces on both ends (-X and +X)
  for (const s of [-1, 1]) {
    // Slightly inset bevel shoulder
    const shoulder = tag(new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.144, 0.138), stoneLightMat));
    shoulder.position.set(s * 0.088, headY, 0);
    g.add(shoulder);

    // Outer hammered stone impact face (faceted chamfer look)
    const face = tag(new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.124, 0.118), stoneMat));
    face.position.set(s * 0.112, headY, 0);
    g.add(face);

    // Riveted dark iron binding strap cinching the stone block
    const strap = tag(new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.148, 0.142), mats.ironMat));
    strap.position.set(s * 0.064, headY, 0);
    g.add(strap);

    // Iron rivets on front, back, and top of each strap
    const rivetGeo = new THREE.SphereGeometry(0.007, 5, 4);
    for (const ry of [-0.044, 0, 0.044]) {
      for (const rz of [-0.072, 0.072]) {
        const rivet = tag(new THREE.Mesh(rivetGeo, mats.steelMat));
        rivet.position.set(s * 0.064, headY + ry, rz);
        g.add(rivet);
      }
    }
    for (const rz of [-0.042, 0.042]) {
      const topRivet = tag(new THREE.Mesh(rivetGeo, mats.steelMat));
      topRivet.position.set(s * 0.064, headY + 0.075, rz);
      g.add(topRivet);
    }

    // Weathered moss patches nestled along the stone/iron seams
    const mossTop = tag(new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.012, 0.095), mossMat));
    mossTop.position.set(s * 0.044, headY + 0.066, s * 0.008);
    g.add(mossTop);

    const mossFront = tag(new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.055, 0.010), mossMat));
    mossFront.position.set(s * 0.044, headY + 0.022, 0.064);
    g.add(mossFront);
  }

  // Raised carved stone emblem medallions on front (+Z) and back (-Z) faces
  for (const sz of [-1, 1]) {
    const plaque = tag(new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.068, 0.012), stoneLightMat));
    plaque.position.set(0, headY, sz * 0.066);
    g.add(plaque);

    // Chiseled fist/emblem centerpiece relief
    const relief = tag(new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), stoneMat));
    relief.scale.set(0.95, 1.15, 0.45);
    relief.position.set(0, headY, sz * 0.073);
    g.add(relief);
  }

  return g;
}

export const BESPOKE_WEAPONS = {
  goblin_club: {
    baseArchetype: 'mace',
    mirrorLeftHand: false,
    buildMesh: _buildGoblinClubMesh,
    // Rowdy, heavy overhead-to-diagonal bludgeon wallop with a crunching impact recoil
    config: {
      duration: 390,
      twoHandDuration: 430,
      twoHandScale: 1.12,
      smearBaseY: 0.34,
      smearTipY: 0.66,
      smearWindow: 0.25,
      smearFadeIn: [0.22, 0.34],
      smearFadeOut: [0.58, 0.85],
      defaultSmearColor: 0xe8c48a,
      keys: [
        // t,    px,    py,    pz,     rx,    ry,    rz
        [0.00,  0.40, -0.36, -0.44, -0.18,  0.16,  0.14], // hoist club high to side
        [0.26,  0.32, -0.28, -0.42, -0.14,  0.18,  0.06], // cock back overhead (spiked head clearly framed)
        [0.52,  0.02, -0.38, -0.48, -0.94, -0.06,  0.36], // savage heavy smash down across center!
        [0.72, -0.06, -0.43, -0.45, -0.82, -0.10,  0.48], // meaty impact recoil
        [1.00, -0.10, -0.62, -0.42, -0.58, -0.14,  0.56], // drop out low
      ],
    },
  },

  stone_warhammer: {
    baseArchetype: 'mace',
    mirrorLeftHand: false,
    buildMesh: _buildStoneWarHammerMesh,
    // Heavy two-handed overhead stone-crushing slam
    config: {
      duration: 420,
      twoHandDuration: 450,
      twoHandScale: 1.12,
      smearBaseY: 0.40,
      smearTipY: 0.62,
      smearWindow: 0.24,
      smearFadeIn: [0.26, 0.36],
      smearFadeOut: [0.58, 0.85],
      defaultSmearColor: 0xd8d2c4,
      keys: [
        // t,    px,    py,    pz,     rx,    ry,    rz
        [0.00,  0.28, -0.38, -0.46, -0.16,  0.08,  0.12], // heave heavy stone head up
        [0.28,  0.20, -0.30, -0.44, -0.12,  0.06,  0.08], // high overhead apex (full stone block framed)
        [0.54,  0.04, -0.38, -0.48, -0.96, -0.02,  0.14], // earth-shattering vertical smash!
        [0.74,  0.03, -0.43, -0.45, -0.84, -0.04,  0.20], // heavy weight recoil
        [1.00,  0.08, -0.64, -0.42, -0.60, -0.06,  0.28], // lower out of view
      ],
    },
  },
};

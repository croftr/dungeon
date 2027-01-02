// ─────────────────────────────────────────────────────────────────────────────
//  3D FIRST-PERSON MELEE WEAPON SWINGS + BLADE-ATTACHED MOTION SMEAR
//
//  Supports distinct procedural 3D models & swing choreography per melee weapon
//  archetype:
//    - sword   (1H broadsword / 2H greatsword) — crisp diagonal cleave
//    - dagger  (stiletto / dirk)               — fast forward stab & flick
//    - axe     (1H bearded axe / 2H greataxe)  — heavy high-to-low chop
//    - mace    (1H flanged mace / 2H warhammer)— overhead vertical smash
//    - staff   (quarterstaff + crystal tip)    — sweeping diagonal whack
//    - punch   (unarmed)                       — snappy forward impact jab
//
//  Parented to the camera inside the near/wall clearance band (z ≈ -0.40..-0.86)
//  with handles anchored off-screen so only the weapon head/blade sweeps across
//  the viewport. Pooled so dual-wield and multi-member swings overlap cleanly.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from 'three';
import { Tween, Easing } from '@tweenjs/tween.js';
import { tweenGroup } from './player.js';
import { BESPOKE_WEAPONS } from './bespoke-weapons.js';

const POOL_SIZE = 3;
const TRAIL_SAMPLES = 16;

const _pool = [];
let _smearTex = null;

/**
 * Resolve a weapon definition + attackType to a visual melee archetype.
 * @param {object|null} weaponDef
 * @param {string} attackType
 * @returns {{ archetype: 'sword'|'dagger'|'axe'|'mace'|'staff'|'punch', twoHanded: boolean }}
 */
export function resolveMeleeArchetype(weaponDef = null, attackType = 'swipe') {
  if (attackType === 'punch' || !weaponDef) {
    return { archetype: 'punch', twoHanded: false };
  }
  const wt = weaponDef.weaponType;
  const name = (weaponDef.name || '').toLowerCase();
  const twoHanded = wt === 'twoHanded' || weaponDef.slot === 'bothHands';

  if (wt === 'dagger') return { archetype: 'dagger', twoHanded: false };
  if (wt === 'sword') return { archetype: 'sword', twoHanded: false };
  if (wt === 'axe') return { archetype: 'axe', twoHanded: false };
  if (wt === 'mace') return { archetype: 'mace', twoHanded: false };
  if (wt === 'staff') return { archetype: 'staff', twoHanded: false };

  if (twoHanded) {
    if (name.includes('trident') || name.includes('tridant')) return { archetype: 'trident', twoHanded: true };
    if (name.includes('axe')) return { archetype: 'axe', twoHanded: true };
    if (
      name.includes('hammer') ||
      name.includes('club') ||
      name.includes('maul') ||
      name.includes('mace') ||
      attackType === 'bash'
    ) {
      return { archetype: 'mace', twoHanded: true };
    }
    return { archetype: 'sword', twoHanded: true };
  }

  if (name.includes('trident') || name.includes('tridant')) return { archetype: 'trident', twoHanded: false };
  if (attackType === 'bash') return { archetype: 'mace', twoHanded: false };
  return { archetype: 'sword', twoHanded: false };
}

/**
 * Resolve a weapon definition to a bespoke swing variant ID if registered in
 * `BESPOKE_WEAPONS` (via `"swingVariant"` on the weapon item JSON), else `null`.
 * @param {object|null} weaponDef
 * @returns {string|null}
 */
export function resolveSwingVariant(weaponDef = null) {
  const id = weaponDef?.swingVariant;
  return (id && Object.prototype.hasOwnProperty.call(BESPOKE_WEAPONS, id)) ? id : null;
}

/**
 * Resolve a shield definition to its 3D mesh shape ('round' | 'kite').
 * Defaults to 'kite' when unspecified.
 * @param {object|null} shieldDef
 * @returns {'round'|'kite'}
 */
export function resolveShieldShape(shieldDef = null) {
  return shieldDef?.shieldShape === 'round' ? 'round' : 'kite';
}

/**
 * Alpha-gradient smear texture for the weapon-attached motion ribbon:
 *   u = 0 (oldest tail) → 0 opacity
 *   u = 1 (leading edge) → bright crisp steel/elemental sheen
 *   v = 0 (inner/base) → softer, v = 1 (outer/tip) → brightest leading edge
 */
function _getSmearTexture() {
  if (_smearTex) return _smearTex;
  const w = 64;
  const h = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(w, h);
    const data = img.data;
    for (let y = 0; y < h; y++) {
      const vNorm = 1 - y / (h - 1);
      const tipWeight = 0.25 + 0.75 * Math.pow(vNorm, 0.7);
      const tipEdge = vNorm > 0.92 ? (1 - vNorm) / 0.08 : 1;
      for (let x = 0; x < w; x++) {
        const uNorm = x / (w - 1);
        const trailFade = Math.pow(uNorm, 1.85);
        const leadFlash = uNorm > 0.85 ? ((uNorm - 0.85) / 0.15) * 0.45 : 0;
        const alpha = Math.min(1, (trailFade * 0.85 + leadFlash) * tipWeight * tipEdge);
        const idx = (y * w + x) * 4;
        data[idx]     = 255;
        data[idx + 1] = 255;
        data[idx + 2] = 255;
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  _smearTex = new THREE.CanvasTexture(canvas);
  return _smearTex;
}

function _makeMaterials() {
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xdde6f0,
    metalness: 0.72,
    roughness: 0.22,
    envMapIntensity: 6.5,
    emissive: new THREE.Color(0x263240),
    emissiveIntensity: 0.75,
    transparent: true,
    opacity: 1,
  });

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0xc29e58,
    metalness: 0.75,
    roughness: 0.32,
    envMapIntensity: 5.0,
    emissive: new THREE.Color(0x2a1f0e),
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 1,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x623d20,
    metalness: 0.08,
    roughness: 0.82,
    envMapIntensity: 2.2,
    emissive: new THREE.Color(0x1b1008),
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 1,
  });

  // Very dark espresso-brown hardwood haft for axes, maces, and warhammers
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x241309,
    metalness: 0.06,
    roughness: 0.88,
    envMapIntensity: 1.4,
    emissive: new THREE.Color(0x0b0502),
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 1,
  });

  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xfff0cc,
    metalness: 0.15,
    roughness: 0.15,
    envMapIntensity: 4.0,
    emissive: new THREE.Color(0xffb84d),
    emissiveIntensity: 1.15,
    transparent: true,
    opacity: 1,
  });

  // Rough dark hammered iron for bands, crude weapons, and fittings
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x5c626a,
    metalness: 0.68,
    roughness: 0.56,
    envMapIntensity: 3.4,
    emissive: new THREE.Color(0x16191e),
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 1,
  });

  // Worn dark leather wrap for handles and grips
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x3a2315,
    metalness: 0.04,
    roughness: 0.90,
    envMapIntensity: 1.2,
    emissive: new THREE.Color(0x120a05),
    emissiveIntensity: 0.30,
    transparent: true,
    opacity: 1,
  });

  return { steelMat, bronzeMat, woodMat, darkWoodMat, crystalMat, ironMat, leatherMat };
}

function _tag(mesh) {
  mesh.userData.noAO = true;
  mesh.renderOrder = 996;
  return mesh;
}

/** Faceted diamond-cross-section blade geometry along +Y. */
function _createDiamondBladeGeo(y0, w0, t0, y1, w1, t1, yTip) {
  const ring0 = [[w0, y0, 0], [0, y0, t0], [-w0, y0, 0], [0, y0, -t0]];
  const ring1 = [[w1, y1, 0], [0, y1, t1], [-w1, y1, 0], [0, y1, -t1]];
  const tip = [0, yTip, 0];

  const verts = [];
  const pushTri = (a, b, c) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    pushTri(ring0[i], ring1[i], ring1[next]);
    pushTri(ring0[i], ring1[next], ring0[next]);
    pushTri(ring1[i], tip, ring1[next]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Faceted bearded axe blade wedge extending toward -X (leading cut edge). */
function _createAxeHeadGeo(dirSign = -1) {
  // Inner socket edge at x = dirSign * 0.016, wide flared cutting edge at x = dirSign * 0.205
  const xIn = dirSign * 0.016;
  const xMid = dirSign * 0.132;
  const xEdge = dirSign * 0.205;
  const tIn = 0.018;
  const tMid = 0.010;

  // Profile stations from bottom beard to top horn (bigger, bolder axe blade)
  const yBotIn = 0.41, yTopIn = 0.555;
  const yBotEdge = 0.31, yMidEdge = 0.48, yTopEdge = 0.63;

  const verts = [];
  const pushTri = (a, b, c) => {
    if (dirSign < 0) verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    else verts.push(a[0], a[1], a[2], c[0], c[1], c[2], b[0], b[1], b[2]);
  };

  for (const zSign of [1, -1]) {
    const zIn = zSign * tIn;
    const zMid = zSign * tMid;
    const pInBot = [xIn, yBotIn, zIn];
    const pInTop = [xIn, yTopIn, zIn];
    const pMidBot = [xMid, yBotEdge + 0.025, zMid];
    const pMidTop = [xMid, yTopEdge - 0.02, zMid];
    const pEdgeBot = [xEdge * 0.92, yBotEdge, 0];
    const pEdgeMid = [xEdge, yMidEdge, 0];
    const pEdgeTop = [xEdge * 0.94, yTopEdge, 0];

    // Inner cheek
    if (zSign > 0) {
      pushTri(pInBot, pMidBot, pMidTop);
      pushTri(pInBot, pMidTop, pInTop);
      // Bevelled cutting edge
      pushTri(pMidBot, pEdgeBot, pEdgeMid);
      pushTri(pMidBot, pEdgeMid, pMidTop);
      pushTri(pMidTop, pEdgeMid, pEdgeTop);
    } else {
      pushTri(pInBot, pMidTop, pMidBot);
      pushTri(pInBot, pInTop, pMidTop);
      pushTri(pMidBot, pEdgeMid, pEdgeBot);
      pushTri(pMidBot, pMidTop, pEdgeMid);
      pushTri(pMidTop, pEdgeTop, pEdgeMid);
    }
  }

  // Top & bottom thickness caps
  pushTri([xIn, yTopIn, tIn], [xMid, yTopEdge - 0.02, tMid], [xMid, yTopEdge - 0.02, -tMid]);
  pushTri([xIn, yTopIn, tIn], [xMid, yTopEdge - 0.02, -tMid], [xIn, yTopIn, -tIn]);
  pushTri([xIn, yBotIn, -tIn], [xMid, yBotEdge + 0.025, -tMid], [xMid, yBotEdge + 0.025, tMid]);
  pushTri([xIn, yBotIn, -tIn], [xMid, yBotEdge + 0.025, tMid], [xIn, yBotIn, tIn]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

function _buildSwordMesh(mats) {
  const g = new THREE.Group();
  g.add(_tag(new THREE.Mesh(_createDiamondBladeGeo(0.052, 0.028, 0.010, 0.485, 0.019, 0.0068, 0.62), mats.steelMat)));

  const collar = _tag(new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.022, 0.026), mats.bronzeMat));
  collar.position.set(0, 0.045, 0);
  g.add(collar);

  for (const s of [-1, 1]) {
    const q = _tag(new THREE.Mesh(new THREE.BoxGeometry(0.070, 0.015, 0.018), mats.bronzeMat));
    q.position.set(s * 0.054, 0.052, 0);
    q.rotation.z = s * 0.22;
    g.add(q);
    const k = _tag(new THREE.Mesh(new THREE.OctahedronGeometry(0.011, 0), mats.bronzeMat));
    k.position.set(s * 0.088, 0.061, 0);
    g.add(k);
  }

  const grip = _tag(new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.011, 0.125, 8), mats.woodMat));
  grip.position.set(0, -0.028, 0);
  g.add(grip);

  return g;
}

function _buildDaggerMesh(mats) {
  const g = new THREE.Group();
  // Shorter, sleek stiletto blade
  g.add(_tag(new THREE.Mesh(_createDiamondBladeGeo(0.042, 0.021, 0.008, 0.31, 0.013, 0.005, 0.44), mats.steelMat)));

  const guard = _tag(new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.013, 0.018), mats.bronzeMat));
  guard.position.set(0, 0.036, 0);
  g.add(guard);

  const grip = _tag(new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0095, 0.10, 8), mats.woodMat));
  grip.position.set(0, -0.022, 0);
  g.add(grip);

  return g;
}

function _buildAxeMesh(mats, doubleBit = false) {
  const g = new THREE.Group();
  // Very dark hardwood haft
  const haft = _tag(new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.015, 0.68, 8), mats.darkWoodMat));
  haft.position.set(0, 0.24, 0);
  g.add(haft);

  // Heavy iron socket collar
  const socket = _tag(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.145, 8), mats.bronzeMat));
  socket.position.set(0, 0.485, 0);
  g.add(socket);

  // Wide bearded cutting blade facing -X (leading edge of right-to-left chop)
  g.add(_tag(new THREE.Mesh(_createAxeHeadGeo(-1), mats.steelMat)));

  if (doubleBit) {
    // Second opposing blade for 2H Greataxe
    g.add(_tag(new THREE.Mesh(_createAxeHeadGeo(1), mats.steelMat)));
  } else {
    // Beefier armor-piercing back spike for 1H battleaxe
    const spikeGeo = new THREE.ConeGeometry(0.020, 0.092, 4);
    spikeGeo.rotateZ(-Math.PI / 2);
    const spike = _tag(new THREE.Mesh(spikeGeo, mats.steelMat));
    spike.position.set(0.062, 0.485, 0);
    g.add(spike);
  }

  // Top finial cap
  const finial = _tag(new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.068, 6), mats.steelMat));
  finial.position.set(0, 0.605, 0);
  g.add(finial);

  return g;
}

function _buildMaceMesh(mats, isWarhammer = false) {
  const g = new THREE.Group();
  // Very dark hardwood haft
  const haft = _tag(new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.015, 0.58, 8), mats.darkWoodMat));
  haft.position.set(0, 0.20, 0);
  g.add(haft);

  const collar = _tag(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.065, 8), mats.bronzeMat));
  collar.position.set(0, 0.425, 0);
  g.add(collar);

  if (isWarhammer) {
    // Massive 2H warhammer head (chunky beveled steel block + heavy back beak)
    const head = _tag(new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.12, 0.115), mats.steelMat));
    head.position.set(-0.025, 0.52, 0);
    g.add(head);

    const band = _tag(new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.13, 0.125), mats.bronzeMat));
    band.position.set(0, 0.52, 0);
    g.add(band);

    const beakGeo = new THREE.ConeGeometry(0.032, 0.125, 4);
    beakGeo.rotateZ(-Math.PI / 2);
    const beak = _tag(new THREE.Mesh(beakGeo, mats.steelMat));
    beak.position.set(0.12, 0.52, 0);
    g.add(beak);
  } else {
    // Bigger, beefier flanged medieval steel mace head (core + 6 wide flanges + top spike)
    const core = _tag(new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 1), mats.steelMat));
    core.scale.set(0.95, 1.2, 0.95);
    core.position.set(0, 0.52, 0);
    g.add(core);

    for (let f = 0; f < 6; f++) {
      const flange = _tag(new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.145, 0.015), mats.steelMat));
      flange.position.set(0, 0.52, 0);
      flange.rotation.y = (f / 6) * Math.PI;
      g.add(flange);
    }

    const topSpike = _tag(new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.075, 4), mats.steelMat));
    topSpike.position.set(0, 0.625, 0);
    g.add(topSpike);
  }

  return g;
}

function _buildStaffMesh(mats) {
  const g = new THREE.Group();
  // Long wooden quarterstaff
  const shaft = _tag(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.013, 0.68, 8), mats.woodMat));
  shaft.position.set(0, 0.26, 0);
  g.add(shaft);

  // Bronze bands near the head
  for (const by of [0.46, 0.56]) {
    const band = _tag(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 8), mats.bronzeMat));
    band.position.set(0, by, 0);
    g.add(band);
  }

  // Faceted glowing arcane crystal head cradled in 4 bronze prongs
  const crystal = _tag(new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), mats.crystalMat));
  crystal.scale.set(0.85, 1.2, 0.85);
  crystal.position.set(0, 0.645, 0);
  g.add(crystal);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const prong = _tag(new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.08, 0.008), mats.bronzeMat));
    prong.position.set(Math.cos(a) * 0.028, 0.62, Math.sin(a) * 0.028);
    prong.rotation.z = -Math.cos(a) * 0.25;
    prong.rotation.x = Math.sin(a) * 0.25;
    g.add(prong);
  }

  return g;
}

function _buildTridentMesh(mats) {
  const g = new THREE.Group();
  // Long dark hardwood spear shaft
  const shaft = _tag(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.013, 0.62, 8), mats.darkWoodMat));
  shaft.position.set(0, 0.16, 0);
  g.add(shaft);

  // Ornate bronze trident neck & curved crossbar
  const neck = _tag(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.06, 8), mats.bronzeMat));
  neck.position.set(0, 0.44, 0);
  g.add(neck);

  const crossbar = _tag(new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.022, 0.022), mats.bronzeMat));
  crossbar.position.set(0, 0.47, 0);
  g.add(crossbar);

  // Tall central barbed spear tine
  g.add(_tag(new THREE.Mesh(_createDiamondBladeGeo(0.47, 0.022, 0.009, 0.60, 0.014, 0.006, 0.69), mats.steelMat)));

  // Flanking outer trident prongs (swept slightly outward then straight up to sharp tips)
  for (const s of [-1, 1]) {
    const stem = _tag(new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.012, 0.075, 6), mats.steelMat));
    stem.position.set(s * 0.088, 0.505, 0);
    stem.rotation.z = -s * 0.16;
    g.add(stem);

    const tine = _tag(new THREE.Mesh(_createDiamondBladeGeo(0.0, 0.016, 0.007, 0.075, 0.010, 0.005, 0.135), mats.steelMat));
    tine.position.set(s * 0.094, 0.525, 0);
    tine.rotation.z = -s * 0.06;
    g.add(tine);
  }

  return g;
}

/** Faceted medieval heater/kite knight shield (centered on shield body, facing -Z). */
function _buildShieldMesh(mats) {
  const g = new THREE.Group();

  // Heater shield shape extruded cleanly (flat top, curved tapering bottom point)
  const shape = new THREE.Shape();
  shape.moveTo(-0.14,  0.15);
  shape.lineTo( 0.14,  0.15);
  shape.lineTo( 0.14,  0.01);
  shape.quadraticCurveTo(0.125, -0.10, 0, -0.17);
  shape.quadraticCurveTo(-0.125, -0.10, -0.14, 0.01);
  shape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 2,
  });
  bodyGeo.translate(0, 0, -0.011);
  const body = _tag(new THREE.Mesh(bodyGeo, mats.darkWoodMat));
  g.add(body);

  // Outer burnished bronze/steel rim (slightly larger silhouette behind/around edge)
  const rimGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.014,
    bevelSegments: 1,
  });
  rimGeo.translate(0, 0, -0.008);
  const rim = _tag(new THREE.Mesh(rimGeo, mats.bronzeMat));
  rim.scale.set(1.03, 1.03, 0.85);
  g.add(rim);

  // Steel reinforcement cross-bands and raised boss on the FRONT (-Z) face only,
  // leaving the inside (+Z) face that the player sees clean and plain.
  const zFront = -0.018;
  const vBand = _tag(new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.28, 0.008), mats.steelMat));
  vBand.position.set(0, -0.005, zFront);
  g.add(vBand);

  const hBand = _tag(new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.026, 0.008), mats.steelMat));
  hBand.position.set(0, 0.03, zFront);
  g.add(hBand);

  const boss = _tag(new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 1), mats.steelMat));
  boss.scale.set(1.0, 1.0, 0.55);
  boss.position.set(0, 0.03, zFront - 0.008);
  g.add(boss);

  return g;
}

/** Circular wooden/iron-rimmed round shield / buckler (centered on shield body, facing -Z). */
function _buildRoundShieldMesh(mats) {
  const g = new THREE.Group();

  // Circular plank disc facing -Z / +Z
  const discGeo = new THREE.CylinderGeometry(0.152, 0.152, 0.022, 24);
  discGeo.rotateX(Math.PI / 2);
  const disc = _tag(new THREE.Mesh(discGeo, mats.woodMat));
  g.add(disc);

  // Outer burnished bronze/iron rim encircling the circumference (visible from both sides)
  const rim = _tag(new THREE.Mesh(new THREE.TorusGeometry(0.154, 0.013, 10, 28), mats.bronzeMat));
  g.add(rim);

  // Steel reinforcement cross-straps, domed boss, and rim studs on the FRONT (-Z) face
  const zFront = -0.014;
  const vBand = _tag(new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.285, 0.008), mats.steelMat));
  vBand.position.set(0, 0, zFront);
  g.add(vBand);

  const hBand = _tag(new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.024, 0.008), mats.steelMat));
  hBand.position.set(0, 0, zFront);
  g.add(hBand);

  const boss = _tag(new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 10), mats.steelMat));
  boss.scale.set(1.0, 1.0, 0.45);
  boss.position.set(0, 0, zFront - 0.004);
  g.add(boss);

  const collar = _tag(new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.005, 8, 20), mats.bronzeMat));
  collar.position.set(0, 0, zFront - 0.003);
  g.add(collar);

  const studGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.006, 8);
  studGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const stud = _tag(new THREE.Mesh(studGeo, mats.steelMat));
    stud.position.set(Math.cos(angle) * 0.132, Math.sin(angle) * 0.132, zFront - 0.002);
    g.add(stud);
  }

  return g;
}

/** Build the weapon-attached motion smear ribbon geometry (camera-local space). */
function _createSmearRibbon() {
  const verts = TRAIL_SAMPLES * 2;
  const positions = new Float32Array(verts * 3);
  const uvs = new Float32Array(verts * 2);
  const indices = [];

  for (let i = 0; i < TRAIL_SAMPLES; i++) {
    const u = i / (TRAIL_SAMPLES - 1);
    uvs[i * 4]     = u; uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = u; uvs[i * 4 + 3] = 1;
    if (i < TRAIL_SAMPLES - 1) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mat = new THREE.MeshBasicMaterial({
    map: _getSmearTexture(),
    color: 0xeef6ff,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.userData.noAO = true;
  mesh.renderOrder = 997;
  return mesh;
}

function _createSlot(camera) {
  const mats = _makeMaterials();
  const root = new THREE.Group();
  root.visible = false;
  root.frustumCulled = false;

  const models = {
    sword:       _buildSwordMesh(mats),
    dagger:      _buildDaggerMesh(mats),
    axe:         _buildAxeMesh(mats, false),
    greataxe:    _buildAxeMesh(mats, true),
    mace:        _buildMaceMesh(mats, false),
    warhammer:   _buildMaceMesh(mats, true),
    staff:       _buildStaffMesh(mats),
    trident:     _buildTridentMesh(mats),
    shield:      _buildShieldMesh(mats),
    roundShield: _buildRoundShieldMesh(mats),
  };

  for (const [id, def] of Object.entries(BESPOKE_WEAPONS)) {
    models[`bespoke:${id}`] = def.buildMesh(mats, _tag);
  }

  // Collect every unique material (shared + any custom bespoke materials) so
  // fade-in/fade-out opacity works automatically for every weapon.
  const materialSet = new Set([
    mats.steelMat,
    mats.bronzeMat,
    mats.woodMat,
    mats.darkWoodMat,
    mats.crystalMat,
    mats.ironMat,
    mats.leatherMat,
  ]);
  for (const m of Object.values(models)) {
    m.visible = false;
    m.traverse((child) => {
      if (child.isMesh && child.material) {
        const list = Array.isArray(child.material) ? child.material : [child.material];
        for (const mat of list) {
          mat.transparent = true;
          materialSet.add(mat);
        }
      }
    });
    root.add(m);
  }

  camera.add(root);
  const smear = _createSmearRibbon();
  camera.add(smear);

  return {
    root,
    models,
    mats,
    allMaterials: [...materialSet],
    smear,
    animating: false,
    tween: null,
  };
}

/**
 * Initialise the pooled 3D melee weapon rigs on the camera.
 * @param {THREE.Camera} camera
 */
export function initSwordSwing(camera) {
  _pool.length = 0;
  for (let i = 0; i < POOL_SIZE; i++) {
    _pool.push(_createSlot(camera));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  PER-ARCHETYPE SWING CHOREOGRAPHY (defined for right-hand side = +1;
//  mirrored across X / rotY / rotZ when side = -1 for left-hand swings).
//  Hilt/haft stays anchored off the bottom/side edge of the viewport!
// ─────────────────────────────────────────────────────────────────────────────
const ARCHETYPE_CONFIGS = {
  sword: {
    duration: 340,
    twoHandDuration: 400,
    twoHandScale: 1.15,
    smearBaseY: 0.14,
    smearTipY: 0.62,
    smearWindow: 0.22,
    smearFadeIn: [0.16, 0.28],
    smearFadeOut: [0.56, 0.84],
    defaultSmearColor: 0xeef6ff,
    keys: [
      // t,    px,    py,    pz,     rx,    ry,    rz
      [0.00,  0.56, -0.36, -0.46, -0.32,  0.18,  0.28],
      [0.20,  0.50, -0.30, -0.44, -0.48,  0.28,  0.18],
      [0.44,  0.14, -0.35, -0.50, -0.62, -0.10,  0.72],
      [0.70, -0.26, -0.44, -0.48, -0.62, -0.36,  1.48],
      [1.00, -0.46, -0.56, -0.44, -0.45, -0.45,  1.85],
    ],
  },

  // Fast forward stab-and-flick: lunges deep toward the enemy, then flicks across!
  dagger: {
    duration: 225,
    twoHandDuration: 225,
    twoHandScale: 1.0,
    smearBaseY: 0.14,
    smearTipY: 0.44,
    smearWindow: 0.24,
    smearFadeIn: [0.14, 0.24],
    smearFadeOut: [0.58, 0.85],
    defaultSmearColor: 0xf4f9ff,
    keys: [
      // t,    px,    py,    pz,     rx,    ry,    rz
      [0.00,  0.44, -0.36, -0.38, -0.62,  0.14,  0.22], // low coiled on side (hilt off-screen)
      [0.18,  0.34, -0.32, -0.36, -0.78,  0.16,  0.28], // align point forward
      [0.42,  0.10, -0.34, -0.52, -0.88,  0.04,  0.52], // explosive forward lunge
      [0.68, -0.24, -0.38, -0.46, -0.82, -0.32,  1.32], // wicked horizontal flick
      [1.00, -0.42, -0.48, -0.38, -0.55, -0.45,  1.65], // snappy retract
    ],
  },

  // Heavy high-to-low diagonal chop with meaty wind-up and biting follow-through
  axe: {
    duration: 380,
    twoHandDuration: 430,
    twoHandScale: 1.12,
    smearBaseY: 0.34,
    smearTipY: 0.59,
    smearWindow: 0.24,
    smearFadeIn: [0.22, 0.34],
    smearFadeOut: [0.60, 0.86],
    defaultSmearColor: 0xffe8cc,
    keys: [
      // t,    px,    py,    pz,     rx,    ry,    rz
      [0.00,  0.54, -0.34, -0.44, -0.22,  0.24,  0.14], // hoist high on side (haft off-screen)
      [0.26,  0.48, -0.28, -0.42, -0.30,  0.32,  0.06], // heavy high cock-back (full axe head visible)
      [0.50,  0.12, -0.36, -0.50, -0.76, -0.06,  0.66], // steep downward chop
      [0.74, -0.22, -0.48, -0.48, -0.86, -0.28,  1.32], // heavy follow-through
      [1.00, -0.40, -0.60, -0.44, -0.62, -0.38,  1.62], // drop out low
    ],
  },

  // Overhead vertical smash straight down onto the enemy with a brief crunch
  mace: {
    duration: 380,
    twoHandDuration: 430,
    twoHandScale: 1.12,
    smearBaseY: 0.38,
    smearTipY: 0.58,
    smearWindow: 0.24,
    smearFadeIn: [0.24, 0.34],
    smearFadeOut: [0.58, 0.84],
    defaultSmearColor: 0xffd288,
    keys: [
      // t,    px,    py,    pz,     rx,    ry,    rz
      [0.00,  0.30, -0.36, -0.44, -0.18,  0.08,  0.16], // raise up near center-side (haft off-screen)
      [0.26,  0.22, -0.30, -0.42, -0.16,  0.06,  0.10], // overhead cock-back (mace head clearly framed)
      [0.52,  0.05, -0.38, -0.46, -0.92, -0.02,  0.16], // heavy vertical smash down!
      [0.72,  0.03, -0.42, -0.44, -0.80, -0.04,  0.24], // slight impact recoil
      [1.00,  0.10, -0.62, -0.42, -0.58, -0.06,  0.32], // lower out of view
    ],
  },

  // Sweeping diagonal arcane staff whack across center screen
  staff: {
    duration: 340,
    twoHandDuration: 340,
    twoHandScale: 1.0,
    smearBaseY: 0.44,
    smearTipY: 0.67,
    smearWindow: 0.24,
    smearFadeIn: [0.16, 0.28],
    smearFadeOut: [0.58, 0.84],
    defaultSmearColor: 0xffe0a0,
    keys: [
      // t,    px,    py,    pz,     rx,    ry,    rz
      [0.00,  0.54, -0.42, -0.46, -0.35,  0.16,  0.32],
      [0.20,  0.48, -0.36, -0.44, -0.52,  0.24,  0.22],
      [0.46,  0.10, -0.38, -0.52, -0.72, -0.12,  0.76],
      [0.72, -0.28, -0.44, -0.48, -0.64, -0.38,  1.42],
      [1.00, -0.46, -0.58, -0.44, -0.45, -0.45,  1.72],
    ],
  },

  // Powerful 2H forward spear-thrust / impale with all 3 prongs aimed dead-center
  trident: {
    duration: 320,
    twoHandDuration: 330,
    twoHandScale: 1.05,
    smearBaseY: 0.44,
    smearTipY: 0.69,
    smearWindow: 0.26,
    smearFadeIn: [0.18, 0.30],
    smearFadeOut: [0.56, 0.82],
    defaultSmearColor: 0xd8f0ff,
    keys: [
      // t,    px,    py,    pz,     rx,    ry,    rz
      [0.00,  0.44, -0.40, -0.30, -0.82,  0.14,  0.20], // coiled low-right
      [0.22,  0.34, -0.36, -0.26, -1.04,  0.12,  0.16], // level all 3 prongs at target
      [0.46,  0.05, -0.32, -0.36, -1.10,  0.02,  0.12], // explosive forward impale!
      [0.64,  0.04, -0.34, -0.34, -1.06,  0.02,  0.14], // brief impale hold
      [1.00,  0.38, -0.50, -0.28, -0.70,  0.16,  0.26], // withdraw back out of frame
    ],
  },

  // Heavy knight heater shield ramming upward and forward into the enemy
  shield: {
    duration: 320,
    twoHandDuration: 320,
    twoHandScale: 1.0,
    smearBaseY: -0.02,
    smearTipY: 0.16,
    smearWindow: 0.28,
    smearFadeIn: [0.16, 0.28],
    smearFadeOut: [0.54, 0.82],
    defaultSmearColor: 0xffe49a,
    keys: [
      // t,    px,    py,    pz,     rx,    ry,    rz
      [0.00,  0.34, -0.44, -0.48,  0.22, -0.35,  0.12], // rise from lower-side
      [0.22,  0.28, -0.36, -0.44,  0.28, -0.28,  0.08], // coil back slightly
      [0.50,  0.02, -0.10, -0.58, -0.14,  0.08, -0.05], // heavy forward shield ram!
      [0.68,  0.00, -0.12, -0.54, -0.10,  0.06, -0.04], // brief impact crunch
      [1.00,  0.24, -0.48, -0.44,  0.20, -0.25,  0.10], // drop cleanly below frame
    ],
  },

  // Unarmed punch — no 3D weapon mesh, just a crisp horizontal-forward jab streak
  punch: {
    duration: 200,
    twoHandDuration: 200,
    twoHandScale: 1.0,
    noMesh: true,
    smearBaseY: 0.0,
    smearTipY: 0.055,
    smearWindow: 0.35,
    smearFadeIn: [0.05, 0.18],
    smearFadeOut: [0.55, 0.95],
    defaultSmearColor: 0xffe4a8,
    keys: [
      [0.00,  0.22, -0.08, -0.46, 0, 0, 0],
      [0.22,  0.14, -0.04, -0.42, 0, 0, 0],
      [0.48, -0.04,  0.01, -0.38, 0, 0, 0],
      [0.76, -0.14,  0.03, -0.42, 0, 0, 0],
      [1.00, -0.18,  0.02, -0.46, 0, 0, 0],
    ],
  },
};

function _smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Evaluate interpolated weapon position & Euler rotation at progress t ∈ [0, 1]. */
function _samplePose(keys, t, side, outPos, outRot) {
  let seg = 0;
  while (seg < keys.length - 2 && t > keys[seg + 1][0]) {
    seg++;
  }
  const k0 = keys[seg];
  const k1 = keys[seg + 1];
  const localT = Math.max(0, Math.min(1, (t - k0[0]) / Math.max(1e-5, k1[0] - k0[0])));
  // Snappy explosive ease during the main strike segment (seg === 1)
  const u = seg === 1
    ? (localT < 0.5 ? 2 * localT * localT : 1 - Math.pow(-2 * localT + 2, 2) / 2)
    : _smoothstep(0, 1, localT);

  const lerp = (a, b) => a + (b - a) * u;
  outPos.set(
    lerp(k0[1], k1[1]) * side,
    lerp(k0[2], k1[2]),
    lerp(k0[3], k1[3]),
  );
  outRot.set(
    lerp(k0[4], k1[4]),
    lerp(k0[5], k1[5]) * side,
    lerp(k0[6], k1[6]) * side,
    'YXZ',
  );
}

/**
 * Play the 3D shield bash slam animation using the equipped shield's shape ('kite' or 'round').
 * @param {'left'|'right'} hand
 * @param {number} memberIndex
 * @param {object|null} [opts] — optional weapon-skill empowerment options
 * @param {object|null} [weaponDef] — shield item definition (used for `shieldShape`)
 */
export function playShieldBash(hand = 'left', memberIndex = 0, opts = null, weaponDef = null) {
  const colorHex = opts?.accentColorHex ?? null;
  const def = weaponDef ?? { name: 'Shield', weaponType: 'shield', shieldShape: 'kite' };
  playSwordSwing(hand, memberIndex, colorHex, 'shield', def, opts);
}

/**
 * Play a 3D first-person melee swing tailored to the equipped weapon archetype.
 * @param {'left'|'right'} hand
 * @param {number} memberIndex
 * @param {number|null} colorHex — optional element tint (e.g. 0xe84a1f for fire)
 * @param {string} attackType — 'swipe' | 'bash' | 'punch' | 'shield'
 * @param {object|null} weaponDef — item definition from weapons.json
 * @param {object|null} [opts] — optional `{ isWeaponSkill, hitIndex, totalHits, accentColorHex }`
 */
export function playSwordSwing(
  hand = 'left',
  memberIndex = 0,
  colorHex = null,
  attackType = 'swipe',
  weaponDef = null,
  opts = null,
) {
  if (!_pool.length) return;
  const slot = _pool.find((s) => !s.animating) ?? _pool[0];
  if (slot.tween) {
    slot.tween.stop();
    slot.tween = null;
  }
  slot.animating = true;

  const isWeaponSkill = !!opts?.isWeaponSkill;
  const hitIndex = opts?.hitIndex ?? 0;
  const effectiveColorHex = colorHex ?? (isWeaponSkill ? (opts?.accentColorHex ?? 0xffd24a) : null);

  const { archetype, twoHanded } = attackType === 'shield'
    ? { archetype: 'shield', twoHanded: false }
    : resolveMeleeArchetype(weaponDef, attackType);
  const bespokeId = attackType === 'shield' ? null : resolveSwingVariant(weaponDef);
  const bespoke = bespokeId ? BESPOKE_WEAPONS[bespokeId] : null;
  const baseCfg = ARCHETYPE_CONFIGS[bespoke?.baseArchetype ?? archetype] ?? ARCHETYPE_CONFIGS.sword;
  const cfg = bespoke?.config ? { ...baseCfg, ...bespoke.config } : baseCfg;

  // Left hand always swings from the left (-1 → right); right hand always
  // swings from the right (+1 → left). Skill-slot swings fall back to column.
  // Multi-hit weapon skills alternate swing direction on odd hits for a crisp X cross-slash!
  const baseSide = hand === 'right'
    ? 1
    : hand === 'left'
      ? -1
      : (memberIndex % 2 === 1 ? 1 : -1);
  const side = (isWeaponSkill && (hitIndex % 2 === 1)) ? -baseSide : baseSide;

  const { root, models, mats, allMaterials, smear } = slot;
  const wsScaleBoost = isWeaponSkill ? 1.09 : 1.0;

  // Show only the matching 3D weapon model (none for unarmed punch)
  for (const m of Object.values(models)) m.visible = false;
  let activeModelKey = null;
  if (!cfg.noMesh) {
    if (bespokeId) activeModelKey = `bespoke:${bespokeId}`;
    else if (archetype === 'axe' && twoHanded) activeModelKey = 'greataxe';
    else if (archetype === 'mace' && twoHanded) activeModelKey = 'warhammer';
    else if (archetype === 'shield') {
      activeModelKey = resolveShieldShape(weaponDef) === 'round' ? 'roundShield' : 'shield';
    } else activeModelKey = archetype;
    if (models[activeModelKey]) {
      models[activeModelKey].visible = true;
      // Mirror single-bit axe head (or asymmetric bespoke weapons) when swung from the left!
      const shouldMirror = bespoke
        ? !!(bespoke.mirrorLeftHand && side < 0)
        : (archetype === 'axe' && !twoHanded && side < 0);
      const xScale = shouldMirror ? -1 : 1;
      const s = (twoHanded ? cfg.twoHandScale : 1.0) * wsScaleBoost;
      models[activeModelKey].scale.set(xScale * s, s, s);
    }
  }

  // Element / weapon-skill tinting on steel sheen, bronze trim, staff crystal, and motion smear
  if (isWeaponSkill && effectiveColorHex != null) {
    mats.steelMat.emissive.setHex(effectiveColorHex);
    mats.steelMat.emissiveIntensity = 1.35;
    mats.bronzeMat.emissive.setHex(effectiveColorHex);
    mats.bronzeMat.emissiveIntensity = 0.72;
    mats.crystalMat.emissive.setHex(effectiveColorHex);
    mats.crystalMat.emissiveIntensity = 2.0;
    smear.material.color.setHex(effectiveColorHex);
  } else if (effectiveColorHex != null) {
    mats.steelMat.emissive.setHex(effectiveColorHex);
    mats.steelMat.emissiveIntensity = 0.55;
    mats.bronzeMat.emissive.setHex(0x2a1f0e);
    mats.bronzeMat.emissiveIntensity = 0.55;
    mats.crystalMat.emissive.setHex(effectiveColorHex);
    mats.crystalMat.emissiveIntensity = 1.4;
    smear.material.color.setHex(effectiveColorHex);
  } else {
    mats.steelMat.emissive.setHex(0x263240);
    mats.steelMat.emissiveIntensity = 0.75;
    mats.bronzeMat.emissive.setHex(0x2a1f0e);
    mats.bronzeMat.emissiveIntensity = 0.55;
    mats.crystalMat.emissive.setHex(0xffb84d);
    mats.crystalMat.emissiveIntensity = 1.15;
    smear.material.color.setHex(cfg.defaultSmearColor);
  }
  if (bespoke?.applyTint && activeModelKey && models[activeModelKey]) {
    bespoke.applyTint(models[activeModelKey], mats, effectiveColorHex, isWeaponSkill);
  }

  root.visible = !cfg.noMesh;
  smear.visible = true;

  const scaleFactor = (twoHanded ? cfg.twoHandScale : 1.0) * wsScaleBoost;
  const smearBaseY = isWeaponSkill ? cfg.smearBaseY - 0.065 : cfg.smearBaseY;
  const smearTipY = isWeaponSkill ? cfg.smearTipY + 0.075 : cfg.smearTipY;
  const smearWindow = isWeaponSkill ? cfg.smearWindow + 0.10 : cfg.smearWindow;
  const baseLocal = new THREE.Vector3(0, smearBaseY * scaleFactor, 0);
  const tipLocal = new THREE.Vector3(0, smearTipY * scaleFactor, 0);
  const posAttr = smear.geometry.getAttribute('position');
  const tmpPos = new THREE.Vector3();
  const tmpRot = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();
  const sampleBase = new THREE.Vector3();
  const sampleTip = new THREE.Vector3();

  const baseDuration = twoHanded ? cfg.twoHandDuration : cfg.duration;
  const duration = isWeaponSkill
    ? Math.round(baseDuration * ((opts?.totalHits ?? 1) > 1 ? 0.96 : 1.12))
    : baseDuration;
  const state = { t: 0 };

  slot.tween = new Tween(state, tweenGroup)
    .to({ t: 1 }, duration)
    .easing(Easing.Linear.None)
    .onUpdate(() => {
      const progress = state.t;

      if (!cfg.noMesh) {
        _samplePose(cfg.keys, progress, side, root.position, root.rotation);
        const fadeIn = _smoothstep(0.0, 0.10, progress);
        const fadeOut = 1 - _smoothstep(0.78, 1.0, progress);
        const alpha = fadeIn * fadeOut;
        for (const m of allMaterials) m.opacity = alpha;
      }

      const smearStrength =
        _smoothstep(cfg.smearFadeIn[0], cfg.smearFadeIn[1], progress) *
        (1 - _smoothstep(cfg.smearFadeOut[0], cfg.smearFadeOut[1], progress));

      if (smearStrength <= 0.005) {
        smear.visible = false;
      } else {
        smear.visible = true;
        const peakOpacity = isWeaponSkill ? 1.0 : (effectiveColorHex != null ? 0.85 : 0.68);
        smear.material.opacity = peakOpacity * smearStrength;

        const tStart = Math.max(cfg.smearFadeIn[0] * 0.9, progress - smearWindow);
        const tEnd = Math.min(cfg.smearFadeOut[1], progress);
        for (let i = 0; i < TRAIL_SAMPLES; i++) {
          const frac = i / (TRAIL_SAMPLES - 1);
          const sampleT = tStart + (tEnd - tStart) * frac;
          _samplePose(cfg.keys, sampleT, side, tmpPos, tmpRot);
          tmpQuat.setFromEuler(tmpRot);

          sampleBase.copy(baseLocal).applyQuaternion(tmpQuat).add(tmpPos);
          sampleTip.copy(tipLocal).applyQuaternion(tmpQuat).add(tmpPos);

          const i2 = i * 2;
          posAttr.setXYZ(i2,     sampleBase.x, sampleBase.y, sampleBase.z);
          posAttr.setXYZ(i2 + 1, sampleTip.x,  sampleTip.y,  sampleTip.z);
        }
        posAttr.needsUpdate = true;
      }
    })
    .onComplete(() => {
      root.visible = false;
      smear.visible = false;
      for (const m of Object.values(models)) m.visible = false;
      for (const m of allMaterials) m.opacity = 1;
      slot.animating = false;
      slot.tween = null;
    })
    .start();
}

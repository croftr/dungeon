import * as THREE from 'three';
import { asset } from './assets.js';
import ELEMENT_FLOORS from './data/element-floors.json';
import { createVirtualPointLight } from './light-pool.js';

// ─────────────────────────────────────────────────────────────────────────────
//  ELEMENTAL FLOORS — Seamless lit/emissive floor patches, per-element FX &
//  subtle cluster underglow lights.
//
//  - Neighbor-aware organic edge masking: adjacent tiles of the same element
//    merge seamlessly (no square/circular seams) while exposed outer edges
//    blend into a darkened/elemental rim via world-space noise.
//  - World-space UV sampling + per-element animated shaders (flowing lava,
//    rippling water, crackling lightning, glinting ice, glowing holy, creeping
//    dark) on a lit MeshStandardMaterial so dungeon lighting & emissive veins
//    coexist naturally.
//  - Per-element 3D/sprite surface FX (lava bubbles & spitting sparks, frost
//    mist & motes, water ripples & steam, lightning floor arcs, holy motes,
//    dark shadow wisps) + subtle flickering underglow point lights per cluster.
// ─────────────────────────────────────────────────────────────────────────────

const CELL = 2;
const MAX_UNDERGLOW_LIGHTS = 12;

const ELEM_MODE = {
  fire: 0,
  ice: 1,
  water: 2,
  lightning: 3,
  holy: 4,
  dark: 5,
};

const ELEM_VISUAL = {
  fire: {
    mode: ELEM_MODE.fire,
    roughness: 0.78,
    metalness: 0.08,
    rimColor: new THREE.Color(0x0d0604),
    glowColor: new THREE.Color(0xff5208),
    emissiveStrength: 1.55,
    lightColor: 0xff5a14,
    lightIntensity: 1.15,
    lightDistance: 4.2,
  },
  ice: {
    mode: ELEM_MODE.ice,
    roughness: 0.22,
    metalness: 0.12,
    rimColor: new THREE.Color(0x1b2b36),
    glowColor: new THREE.Color(0x6ad6ff),
    emissiveStrength: 0.55,
    lightColor: 0x62d0ff,
    lightIntensity: 0.75,
    lightDistance: 3.6,
  },
  water: {
    mode: ELEM_MODE.water,
    roughness: 0.14,
    metalness: 0.18,
    rimColor: new THREE.Color(0x061218),
    glowColor: new THREE.Color(0x28d6dc),
    emissiveStrength: 0.75,
    lightColor: 0x28ccd8,
    lightIntensity: 0.78,
    lightDistance: 3.6,
  },
  lightning: {
    mode: ELEM_MODE.lightning,
    roughness: 0.62,
    metalness: 0.12,
    rimColor: new THREE.Color(0x070a14),
    glowColor: new THREE.Color(0x52a8ff),
    emissiveStrength: 1.65,
    lightColor: 0x58a4ff,
    lightIntensity: 0.95,
    lightDistance: 4.0,
  },
  holy: {
    mode: ELEM_MODE.holy,
    roughness: 0.58,
    metalness: 0.16,
    rimColor: new THREE.Color(0x1d1609),
    glowColor: new THREE.Color(0xffd75e),
    emissiveStrength: 1.25,
    lightColor: 0xffd25a,
    lightIntensity: 0.95,
    lightDistance: 3.9,
  },
  dark: {
    mode: ELEM_MODE.dark,
    roughness: 0.84,
    metalness: 0.06,
    rimColor: new THREE.Color(0x050208),
    glowColor: new THREE.Color(0x9a32f0),
    emissiveStrength: 1.25,
    lightColor: 0x8e30e8,
    lightIntensity: 0.9,
    lightDistance: 3.8,
  },
};

// Shared time uniform driven every frame by updateElementalFloors()
const _sharedTime = { value: 0 };

// Registry keyed by numeric cell ID
const _defByCell = {};
const _matByCell = {};
const _textureLoader = new THREE.TextureLoader();

function _buildElementalMaterial(def) {
  const vis = ELEM_VISUAL[def.element] ?? ELEM_VISUAL.fire;
  const tex = _textureLoader.load(asset(def.texture));
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: vis.roughness,
    metalness: vis.metalness,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  mat.customProgramCacheKey = () => `elemental-floor-${def.element}-v1`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = _sharedTime;
    shader.uniforms.uElemMode = { value: vis.mode };
    shader.uniforms.uRimColor = { value: vis.rimColor };
    shader.uniforms.uGlowColor = { value: vis.glowColor };
    shader.uniforms.uEmissiveStrength = { value: vis.emissiveStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'attribute vec4 aNeighbors;',
          'attribute vec4 aDiagNeighbors;',
          'varying vec3 vEfWorldPos;',
          'varying vec2 vEfTileUv;',
          'varying vec4 vEfNeighbors;',
          'varying vec4 vEfDiagNeighbors;',
        ].join('\n')
      )
      .replace(
        '#include <worldpos_vertex>',
        [
          '#include <worldpos_vertex>',
          'vec4 efWp = modelMatrix * vec4(transformed, 1.0);',
          'vEfWorldPos = efWp.xyz;',
          'vEfTileUv = uv;',
          'vEfNeighbors = aNeighbors;',
          'vEfDiagNeighbors = aDiagNeighbors;',
        ].join('\n')
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'uniform float uTime;',
          'uniform float uElemMode;',
          'uniform vec3 uRimColor;',
          'uniform vec3 uGlowColor;',
          'uniform float uEmissiveStrength;',
          'varying vec3 vEfWorldPos;',
          'varying vec2 vEfTileUv;',
          'varying vec4 vEfNeighbors;',
          'varying vec4 vEfDiagNeighbors;',
          'float efHash(vec2 p) {',
          '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);',
          '}',
          'float efNoise(vec2 p) {',
          '  vec2 i = floor(p);',
          '  vec2 f = fract(p);',
          '  vec2 u = f * f * (3.0 - 2.0 * f);',
          '  return mix(',
          '    mix(efHash(i + vec2(0.0, 0.0)), efHash(i + vec2(1.0, 0.0)), u.x),',
          '    mix(efHash(i + vec2(0.0, 1.0)), efHash(i + vec2(1.0, 1.0)), u.x),',
          '    u.y',
          '  );',
          '}',
          'float efFbm(vec2 p) {',
          '  float v = 0.0;',
          '  v += 0.55 * efNoise(p);',
          '  v += 0.30 * efNoise(p * 2.13 + vec2(5.2, 1.3));',
          '  v += 0.15 * efNoise(p * 4.27 + vec2(1.7, 9.2));',
          '  return v;',
          '}',
          'vec3 efEmissiveOut;',
        ].join('\n')
      )
      .replace(
        '#include <map_fragment>',
        [
          // 1. Neighbor-aware seamless distance to any exposed outer boundary
          'vec2 efP = vEfTileUv - vec2(0.5);',
          'float efN = vEfNeighbors.x;',
          'float efE = vEfNeighbors.y;',
          'float efS = vEfNeighbors.z;',
          'float efW = vEfNeighbors.w;',
          'float efDx = (efP.x > 0.0) ? (efP.x * (1.0 - efE)) : (-efP.x * (1.0 - efW));',
          'float efDy = (efP.y > 0.0) ? (efP.y * (1.0 - efN)) : (-efP.y * (1.0 - efS));',
          'vec2 efEdgeVec = vec2(efDx, efDy);',
          'float efEdgeDist = mix(length(efEdgeVec), max(efDx, efDy), 0.34);',
          // Inner corners: where two adjacent cardinal neighbors exist but the diagonal does not
          'float efCorner = 0.0;',
          'if (efN > 0.5 && efE > 0.5 && vEfDiagNeighbors.x < 0.5) {',
          '  efCorner = max(efCorner, 0.5 - length(vec2(0.5, 0.5) - efP));',
          '}',
          'if (efS > 0.5 && efE > 0.5 && vEfDiagNeighbors.y < 0.5) {',
          '  efCorner = max(efCorner, 0.5 - length(vec2(0.5, -0.5) - efP));',
          '}',
          'if (efS > 0.5 && efW > 0.5 && vEfDiagNeighbors.z < 0.5) {',
          '  efCorner = max(efCorner, 0.5 - length(vec2(-0.5, -0.5) - efP));',
          '}',
          'if (efN > 0.5 && efW > 0.5 && vEfDiagNeighbors.w < 0.5) {',
          '  efCorner = max(efCorner, 0.5 - length(vec2(-0.5, 0.5) - efP));',
          '}',
          'efEdgeDist = max(efEdgeDist, max(0.0, efCorner));',
          // World-space organic edge noise so contours are irregular & seamless across tiles
          'float efEdgeNoise = efFbm(vEfWorldPos.xz * 2.35 + vec2(3.1, 7.4));',
          'float efWarpedDist = efEdgeDist + (efEdgeNoise - 0.5) * 0.16;',
          'float efRimAlpha = 1.0 - smoothstep(0.34, 0.415, efWarpedDist);',
          'float efCoreMask = 1.0 - smoothstep(0.24, 0.345, efWarpedDist);',
          'if (efRimAlpha < 0.005) discard;',
          // 2. World-space animated UV sampling per element
          'vec2 efWuv = vEfWorldPos.xz / 2.25;',
          'vec2 efSampleUv = efWuv;',
          'vec4 sampledDiffuseColor = vec4(1.0);',
          'float efGlowMask = 0.0;',
          'float efPulse = 1.0;',
          'if (uElemMode < 0.5) {',
          '  // LAVA: slow viscous warp + breathing molten veins',
          '  float n1 = efNoise(efWuv * 2.4 + vec2(uTime * 0.08, -uTime * 0.06));',
          '  vec2 warp = vec2(sin(n1 * 6.2831 + uTime * 0.45), cos(n1 * 6.2831 - uTime * 0.38)) * 0.026;',
          '  sampledDiffuseColor = texture2D(map, efWuv + warp + vec2(uTime * 0.012, uTime * 0.008));',
          '  float heat = smoothstep(0.24, 0.72, sampledDiffuseColor.r * 0.8 + sampledDiffuseColor.g * 0.35 - sampledDiffuseColor.b * 0.35);',
          '  efPulse = 0.78 + 0.22 * sin(uTime * 2.2 + efEdgeNoise * 6.28 + efWuv.x * 2.5);',
          '  efGlowMask = heat;',
          '} else if (uElemMode < 1.5) {',
          '  // ICE: crisp crystalline surface + subtle shifting glint',
          '  sampledDiffuseColor = texture2D(map, efWuv);',
          '  float luma = dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));',
          '  float glint = pow(smoothstep(0.46, 0.90, luma), 1.8);',
          '  efPulse = 0.65 + 0.35 * sin(uTime * 1.7 + vEfWorldPos.x * 2.8 + vEfWorldPos.z * 2.3);',
          '  efGlowMask = glint;',
          '} else if (uElemMode < 2.5) {',
          '  // WATER: dual-layer scrolling ripple blend',
          '  vec2 w1 = efWuv + vec2(uTime * 0.032, uTime * 0.018);',
          '  vec2 w2 = efWuv * 1.12 + vec2(-uTime * 0.024, uTime * 0.028);',
          '  vec4 t1 = texture2D(map, w1);',
          '  vec4 t2 = texture2D(map, w2);',
          '  sampledDiffuseColor = mix(t1, t2, 0.42);',
          '  float foam = smoothstep(0.32, 0.76, sampledDiffuseColor.g * 0.55 + sampledDiffuseColor.b * 0.55 - sampledDiffuseColor.r * 0.25);',
          '  efPulse = 0.80 + 0.20 * sin(uTime * 2.4 + efEdgeNoise * 5.0);',
          '  efGlowMask = foam;',
          '} else if (uElemMode < 3.5) {',
          '  // LIGHTNING: crackling high-frequency electric veins',
          '  float jit = (efNoise(efWuv * 6.0 + vec2(floor(uTime * 12.0) * 1.7)) - 0.5) * 0.012;',
          '  sampledDiffuseColor = texture2D(map, efWuv + vec2(jit, -jit));',
          '  float luma = dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));',
          '  float bolt = smoothstep(0.34, 0.78, sampledDiffuseColor.b * 0.65 + luma * 0.45);',
          '  float snap = step(0.86, efHash(vec2(floor(uTime * 13.0), floor(vEfWorldPos.x * 0.7) + floor(vEfWorldPos.z * 0.7) * 7.0)));',
          '  efPulse = 0.60 + 0.35 * sin(uTime * 11.0 + efEdgeNoise * 14.0) + snap * 0.65;',
          '  efGlowMask = bolt;',
          '} else if (uElemMode < 4.5) {',
          '  // HOLY: gentle radiant swirl + breathing golden veins',
          '  vec2 hOff = vec2(sin(uTime * 0.35 + efWuv.y * 2.0), cos(uTime * 0.30 + efWuv.x * 2.0)) * 0.012;',
          '  sampledDiffuseColor = texture2D(map, efWuv + hOff);',
          '  float gold = smoothstep(0.36, 0.78, sampledDiffuseColor.r * 0.55 + sampledDiffuseColor.g * 0.45 - sampledDiffuseColor.b * 0.15);',
          '  efPulse = 0.75 + 0.25 * sin(uTime * 1.65 + efEdgeNoise * 5.0);',
          '  efGlowMask = gold;',
          '} else {',
          '  // DARK: creeping shadow distortion + pulsing violet runes',
          '  float dn = efNoise(efWuv * 2.8 - vec2(uTime * 0.07, uTime * 0.09));',
          '  vec2 dWarp = vec2(cos(dn * 6.2831 + uTime * 0.5), sin(dn * 6.2831 - uTime * 0.4)) * 0.022;',
          '  sampledDiffuseColor = texture2D(map, efWuv + dWarp);',
          '  float rift = smoothstep(0.18, 0.62, sampledDiffuseColor.b * 0.65 + sampledDiffuseColor.r * 0.45 - sampledDiffuseColor.g * 0.45);',
          '  efPulse = 0.72 + 0.28 * sin(uTime * 1.9 + efEdgeNoise * 6.28);',
          '  efGlowMask = rift;',
          '}',
          // 3. Blend elemental core into darkened/elemental rim for grounded transition
          'vec3 efBaseRgb = mix(uRimColor, sampledDiffuseColor.rgb, efCoreMask);',
          // Slight recessed shadow dip right around the core/rim boundary
          'float efLipShadow = 1.0 - 0.35 * efCoreMask * (1.0 - efCoreMask) * 4.0;',
          'diffuseColor.rgb *= efBaseRgb * efLipShadow;',
          'diffuseColor.a *= efRimAlpha;',
          'efEmissiveOut = uGlowColor * (efGlowMask * efCoreMask * efPulse * uEmissiveStrength);',
        ].join('\n')
      )
      .replace(
        '#include <emissivemap_fragment>',
        [
          '#include <emissivemap_fragment>',
          'totalEmissiveRadiance += efEmissiveOut;',
        ].join('\n')
      );
  };

  return mat;
}

for (const [, def] of Object.entries(ELEMENT_FLOORS)) {
  _defByCell[def.cell] = def;
  _matByCell[def.cell] = _buildElementalMaterial(def);
}

export function isElementFloorCell(cellId) {
  return _defByCell[cellId] !== undefined;
}

export function getElementFloorDef(cellId) {
  return _defByCell[cellId] ?? null;
}

export function elementFloorCellId(elementName) {
  for (const [, def] of Object.entries(ELEMENT_FLOORS)) {
    if (def.element === elementName) return def.cell;
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
//  LEVEL STATE (tiles, neighbor attributes, FX emitters, underglow lights)
// ─────────────────────────────────────────────────────────────────────────────

const _tileByKey = new Map(); // "r,c" -> { mesh, geo, row, col, cellId }
const _fxGroups = [];
const _disposableMats = [];
const _emitters = [];
const _underglowLights = [];

// Shared lazy GPU assets for FX
let _softPuffTex = null;
let _softMoteTex = null;
let _bubbleGeo = null;
let _ringGeo = null;
let _sparkGeo = null;

function _makeRadialCanvasTex(stops) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [offset, color] of stops) grad.addColorStop(offset, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function _ensureFxAssets() {
  if (!_softPuffTex) {
    _softPuffTex = _makeRadialCanvasTex([
      [0.0, 'rgba(255,255,255,0.65)'],
      [0.45, 'rgba(255,255,255,0.22)'],
      [1.0, 'rgba(255,255,255,0.0)'],
    ]);
  }
  if (!_softMoteTex) {
    _softMoteTex = _makeRadialCanvasTex([
      [0.0, 'rgba(255,255,255,1.0)'],
      [0.35, 'rgba(255,255,255,0.68)'],
      [1.0, 'rgba(255,255,255,0.0)'],
    ]);
  }
  if (!_bubbleGeo) {
    _bubbleGeo = new THREE.SphereGeometry(0.055, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.65);
  }
  if (!_ringGeo) {
    _ringGeo = new THREE.RingGeometry(0.06, 0.11, 16);
    _ringGeo.rotateX(-Math.PI / 2);
  }
  if (!_sparkGeo) {
    _sparkGeo = new THREE.SphereGeometry(0.018, 5, 4);
  }
}

function _mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function _makeSprite(tex, color, opacity, additive = false) {
  const mat = new THREE.SpriteMaterial({
    map: tex,
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  _disposableMats.push(mat);
  const sp = new THREE.Sprite(mat);
  sp.userData.noAO = true;
  return sp;
}

function _computeNeighborVecs(dungeonMap, rows, cols, r, c, cellId) {
  const same = (rr, cc) =>
    rr >= 0 && rr < rows && cc >= 0 && cc < cols && dungeonMap[rr][cc] === cellId ? 1 : 0;
  return {
    cardinal: [same(r - 1, c), same(r, c + 1), same(r + 1, c), same(r, c - 1)], // N, E, S, W
    diag: [same(r - 1, c + 1), same(r + 1, c + 1), same(r + 1, c - 1), same(r - 1, c - 1)], // NE, SE, SW, NW
  };
}

function _writeNeighborAttrs(geo, cardinal, diag) {
  const nAttr = geo.getAttribute('aNeighbors');
  const dAttr = geo.getAttribute('aDiagNeighbors');
  const count = geo.getAttribute('position').count;
  for (let i = 0; i < count; i++) {
    nAttr.setXYZW(i, cardinal[0], cardinal[1], cardinal[2], cardinal[3]);
    dAttr.setXYZW(i, diag[0], diag[1], diag[2], diag[3]);
  }
  nAttr.needsUpdate = true;
  dAttr.needsUpdate = true;
}

function _createElementalTileMesh(dungeonMap, rows, cols, r, c, cellId) {
  const mat = _matByCell[cellId];
  if (!mat) return null;

  const geo = new THREE.PlaneGeometry(CELL, CELL);
  const vCount = geo.getAttribute('position').count;
  geo.setAttribute('aNeighbors', new THREE.BufferAttribute(new Float32Array(vCount * 4), 4));
  geo.setAttribute('aDiagNeighbors', new THREE.BufferAttribute(new Float32Array(vCount * 4), 4));

  const { cardinal, diag } = _computeNeighborVecs(dungeonMap, rows, cols, r, c, cellId);
  _writeNeighborAttrs(geo, cardinal, diag);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.set(-Math.PI / 2, 0, 0);
  mesh.position.set(c * CELL, 0.01, r * CELL);
  mesh.receiveShadow = true;
  mesh.userData._ownedGeometry = true;
  mesh.userData.noAO = true;

  _tileByKey.set(`${r},${c}`, { mesh, geo, row: r, col: c, cellId });
  return mesh;
}

function _refreshTileAndNeighbors(dungeonMap, rows, cols, r, c) {
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const nr = r + dr;
      const nc = c + dc;
      const entry = _tileByKey.get(`${nr},${nc}`);
      if (!entry) continue;
      const { cardinal, diag } = _computeNeighborVecs(dungeonMap, rows, cols, nr, nc, entry.cellId);
      _writeNeighborAttrs(entry.geo, cardinal, diag);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  PER-ELEMENT FX EMITTERS
// ─────────────────────────────────────────────────────────────────────────────

function _spawnTileFx(scene, r, c, element) {
  _ensureFxAssets();
  const rng = _mulberry32((r * 73856093) ^ (c * 19349663) ^ 0xef100);
  const group = new THREE.Group();
  const wx = c * CELL;
  const wz = r * CELL;
  group.position.set(wx, 0, wz);
  scene.add(group);
  _fxGroups.push(group);

  if (element === 'fire') {
    // 1. Swelling/popping lava bubble + molten ring
    const bubbleMat = new THREE.MeshBasicMaterial({
      color: 0xff8c24,
      transparent: true,
      opacity: 0.92,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff6214,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    _disposableMats.push(bubbleMat, ringMat);

    const bubble = new THREE.Mesh(_bubbleGeo, bubbleMat);
    bubble.position.set((rng() - 0.5) * 0.85, 0.014, (rng() - 0.5) * 0.85);
    bubble.visible = false;
    bubble.userData.noAO = true;
    group.add(bubble);

    const ring = new THREE.Mesh(_ringGeo, ringMat);
    ring.position.set(bubble.position.x, 0.018, bubble.position.z);
    ring.visible = false;
    ring.userData.noAO = true;
    group.add(ring);

    // 2. Spitting lava sparks triggered when bubble pops
    const spitMat = new THREE.MeshBasicMaterial({
      color: 0xffb838,
      transparent: true,
      opacity: 0.95,
    });
    _disposableMats.push(spitMat);
    const spits = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(_sparkGeo, spitMat);
      m.visible = false;
      m.userData.noAO = true;
      group.add(m);
      spits.push({ mesh: m, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, active: false });
    }

    // 3. Rising embers + subtle heat-steam puffs
    const embers = [];
    for (let i = 0; i < 3; i++) {
      const sp = _makeSprite(_softMoteTex, i === 0 ? 0xffbb33 : 0xff6618, 0, true);
      sp.scale.setScalar(0.032 + rng() * 0.025);
      const bx = (rng() - 0.5) * 1.1;
      const bz = (rng() - 0.5) * 1.1;
      sp.position.set(bx, rng() * 1.1, bz);
      group.add(sp);
      embers.push({
        sp,
        bx,
        bz,
        phase: rng() * Math.PI * 2,
        riseSpeed: 0.24 + rng() * 0.22,
        maxH: 1.0 + rng() * 0.55,
        maxOp: 0.65 + rng() * 0.25,
      });
    }

    const steam = [];
    for (let i = 0; i < 2; i++) {
      const sp = _makeSprite(_softPuffTex, 0xffaa77, 0, false);
      const bx = (rng() - 0.5) * 0.8;
      const bz = (rng() - 0.5) * 0.8;
      group.add(sp);
      steam.push({
        sp,
        bx,
        bz,
        age: rng() * 2.6,
        life: 2.4 + rng() * 1.2,
        maxOp: 0.14 + rng() * 0.06,
      });
    }

    _emitters.push({
      type: 'fire',
      wx,
      wz,
      t: rng() * 10,
      bubble,
      ring,
      ringMat,
      spits,
      phase: 'wait',
      timer: rng() * 1.8,
      waitDur: 1.4 + rng() * 2.2,
      embers,
      steam,
      rng,
    });
    return;
  }

  if (element === 'ice') {
    const mist = [];
    for (let i = 0; i < 2; i++) {
      const sp = _makeSprite(_softPuffTex, 0xc8f0ff, 0.12, false);
      sp.scale.set(0.95 + rng() * 0.4, 0.38 + rng() * 0.18, 1);
      const bx = (rng() - 0.5) * 0.65;
      const bz = (rng() - 0.5) * 0.65;
      sp.position.set(bx, 0.14 + i * 0.08, bz);
      group.add(sp);
      mist.push({ sp, bx, bz, phase: rng() * Math.PI * 2, baseOp: 0.13 + rng() * 0.05 });
    }
    const motes = [];
    for (let i = 0; i < 4; i++) {
      const sp = _makeSprite(_softMoteTex, 0xcceeff, 0, true);
      sp.scale.setScalar(0.028 + rng() * 0.022);
      const bx = (rng() - 0.5) * 1.15;
      const bz = (rng() - 0.5) * 1.15;
      sp.position.set(bx, 0.08 + rng() * 0.85, bz);
      group.add(sp);
      motes.push({
        sp,
        bx,
        bz,
        phase: rng() * Math.PI * 2,
        speed: 0.10 + rng() * 0.10,
        maxH: 0.95,
        maxOp: 0.55 + rng() * 0.3,
      });
    }
    _emitters.push({ type: 'ice', wx, wz, t: rng() * 10, mist, motes });
    return;
  }

  if (element === 'water') {
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x7ef2ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    _disposableMats.push(ringMat);
    const ring = new THREE.Mesh(_ringGeo, ringMat);
    ring.position.set((rng() - 0.5) * 0.7, 0.018, (rng() - 0.5) * 0.7);
    ring.userData.noAO = true;
    group.add(ring);

    const mist = [];
    for (let i = 0; i < 2; i++) {
      const sp = _makeSprite(_softPuffTex, 0x9decf4, 0, false);
      const bx = (rng() - 0.5) * 0.75;
      const bz = (rng() - 0.5) * 0.75;
      group.add(sp);
      mist.push({
        sp,
        bx,
        bz,
        age: rng() * 3.0,
        life: 2.8 + rng() * 1.2,
        maxOp: 0.13 + rng() * 0.05,
      });
    }

    _emitters.push({
      type: 'water',
      wx,
      wz,
      t: rng() * 10,
      ring,
      ringMat,
      ringAge: rng() * 1.8,
      ringLife: 1.5 + rng() * 0.9,
      mist,
      rng,
    });
    return;
  }

  if (element === 'lightning') {
    // 2 jagged floor arc lines that snap briefly above the tile
    const arcs = [];
    for (let i = 0; i < 2; i++) {
      const pts = new Float32Array(5 * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      const mat = new THREE.LineBasicMaterial({
        color: i === 0 ? 0xaaddff : 0x55a8ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      _disposableMats.push(mat);
      const line = new THREE.Line(geo, mat);
      line.userData.noAO = true;
      group.add(line);
      arcs.push({
        line,
        geo,
        mat,
        cooldown: rng() * 1.2,
        flashLeft: 0,
      });
    }

    const sparks = [];
    for (let i = 0; i < 3; i++) {
      const sp = _makeSprite(_softMoteTex, 0x99d6ff, 0, true);
      sp.scale.setScalar(0.03 + rng() * 0.02);
      const bx = (rng() - 0.5) * 1.1;
      const bz = (rng() - 0.5) * 1.1;
      sp.position.set(bx, 0.06 + rng() * 0.5, bz);
      group.add(sp);
      sparks.push({ sp, bx, bz, phase: rng() * Math.PI * 2, speed: 3.5 + rng() * 3.0 });
    }

    _emitters.push({ type: 'lightning', wx, wz, t: rng() * 10, arcs, sparks, rng });
    return;
  }

  if (element === 'holy') {
    const aura = _makeSprite(_softPuffTex, 0xffe484, 0.14, true);
    aura.scale.set(1.15, 0.55, 1);
    aura.position.set(0, 0.18, 0);
    group.add(aura);

    const motes = [];
    for (let i = 0; i < 4; i++) {
      const sp = _makeSprite(_softMoteTex, i % 2 === 0 ? 0xfff0a8 : 0xffcc44, 0, true);
      sp.scale.setScalar(0.03 + rng() * 0.022);
      const bx = (rng() - 0.5) * 1.05;
      const bz = (rng() - 0.5) * 1.05;
      sp.position.set(bx, rng() * 1.1, bz);
      group.add(sp);
      motes.push({
        sp,
        bx,
        bz,
        phase: rng() * Math.PI * 2,
        riseSpeed: 0.18 + rng() * 0.14,
        maxH: 1.05 + rng() * 0.35,
        maxOp: 0.65 + rng() * 0.25,
      });
    }
    _emitters.push({ type: 'holy', wx, wz, t: rng() * 10, aura, motes });
    return;
  }

  if (element === 'dark') {
    const wisps = [];
    for (let i = 0; i < 3; i++) {
      const sp = _makeSprite(_softPuffTex, i === 0 ? 0x5c1899 : 0x220838, 0, false);
      const bx = (rng() - 0.5) * 0.85;
      const bz = (rng() - 0.5) * 0.85;
      group.add(sp);
      wisps.push({
        sp,
        bx,
        bz,
        age: rng() * 3.0,
        life: 2.6 + rng() * 1.4,
        phase: rng() * Math.PI * 2,
        maxOp: 0.26 + rng() * 0.10,
      });
    }
    const motes = [];
    for (let i = 0; i < 3; i++) {
      const sp = _makeSprite(_softMoteTex, 0xb855ff, 0, true);
      sp.scale.setScalar(0.028 + rng() * 0.02);
      const bx = (rng() - 0.5) * 1.05;
      const bz = (rng() - 0.5) * 1.05;
      sp.position.set(bx, rng() * 0.9, bz);
      group.add(sp);
      motes.push({
        sp,
        bx,
        bz,
        phase: rng() * Math.PI * 2,
        riseSpeed: 0.14 + rng() * 0.12,
        maxH: 0.95 + rng() * 0.3,
        maxOp: 0.55 + rng() * 0.25,
      });
    }
    _emitters.push({ type: 'dark', wx, wz, t: rng() * 10, wisps, motes });
  }
}

function _addClusterUnderglowLight(scene, wx, wz, element, phaseSeed) {
  if (_underglowLights.length >= MAX_UNDERGLOW_LIGHTS) return;
  const vis = ELEM_VISUAL[element] ?? ELEM_VISUAL.fire;
  const light = createVirtualPointLight(vis.lightColor, vis.lightIntensity, vis.lightDistance, 1.8);
  light.position.set(wx, 0.24, wz);
  scene.add(light);
  _underglowLights.push({
    light,
    element,
    baseIntensity: vis.lightIntensity,
    phase: phaseSeed,
    wx,
    wz,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
//  PUBLIC LIFECYCLE API
// ─────────────────────────────────────────────────────────────────────────────

export function clearElementalFloors(scene) {
  _tileByKey.clear();
  for (const g of _fxGroups) {
    scene.remove(g);
    g.traverse((obj) => {
      if (obj.isLine && obj.geometry) obj.geometry.dispose();
    });
  }
  _fxGroups.length = 0;

  for (const m of _disposableMats) m.dispose();
  _disposableMats.length = 0;

  for (const entry of _underglowLights) {
    entry.light.dispose();
  }
  _underglowLights.length = 0;
  _emitters.length = 0;
}

/**
 * Build all static elemental floor meshes, cluster underglow lights, and
 * per-element surface/particle FX for the current dungeonMap.
 * Returns the created tile meshes so buildLevel can register them in currentMapMeshes.
 */
export function buildElementalFloors(scene, dungeonMap, rows, cols) {
  clearElementalFloors(scene);
  const createdMeshes = [];
  const cellsById = new Map();

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = dungeonMap[r][c];
      if (!_defByCell[cell]) continue;
      const mesh = _createElementalTileMesh(dungeonMap, rows, cols, r, c, cell);
      if (mesh) {
        scene.add(mesh);
        createdMeshes.push(mesh);
      }
      if (!cellsById.has(cell)) cellsById.set(cell, []);
      cellsById.get(cell).push([r, c]);
    }
  }

  // Group into connected clusters per element for underglow lights & thinned FX
  for (const [cellId, cells] of cellsById.entries()) {
    const def = _defByCell[cellId];
    const visited = new Set();
    const cellSet = new Set(cells.map(([r, c]) => `${r},${c}`));

    for (const [sr, sc] of cells) {
      const startKey = `${sr},${sc}`;
      if (visited.has(startKey)) continue;

      // BFS for connected cluster
      const cluster = [];
      const queue = [[sr, sc]];
      visited.add(startKey);
      while (queue.length > 0) {
        const [r, c] = queue.shift();
        cluster.push([r, c]);
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        for (const [dr, dc] of dirs) {
          const nk = `${r + dr},${c + dc}`;
          if (cellSet.has(nk) && !visited.has(nk)) {
            visited.add(nk);
            queue.push([r + dr, c + dc]);
          }
        }
      }

      // Centroid underglow light for this cluster
      let sumX = 0;
      let sumZ = 0;
      for (const [r, c] of cluster) {
        sumX += c * CELL;
        sumZ += r * CELL;
      }
      const cx = sumX / cluster.length;
      const cz = sumZ / cluster.length;
      _addClusterUnderglowLight(scene, cx, cz, def.element, (sr * 1.7 + sc * 2.3) % 6.28);

      // Spawn FX on every tile for small patches (<= 4 tiles), and thin out for huge pools
      const stride = cluster.length <= 4 ? 1 : cluster.length <= 12 ? 2 : 3;
      for (let i = 0; i < cluster.length; i += stride) {
        const [r, c] = cluster[i];
        _spawnTileFx(scene, r, c, def.element);
      }
    }
  }

  return createdMeshes;
}

/**
 * Add a single elemental floor tile at runtime (e.g. Crow Wizard's Flaming Floor),
 * seamlessly merging its edges with any adjacent tiles of the same element.
 */
export function addRuntimeElementalFloorTile(scene, dungeonMap, rows, cols, r, c, cellId) {
  const def = _defByCell[cellId];
  if (!def) return null;

  const mesh = _createElementalTileMesh(dungeonMap, rows, cols, r, c, cellId);
  if (!mesh) return null;
  scene.add(mesh);

  // Refresh neighbor masks on surrounding tiles so patches merge smoothly
  _refreshTileAndNeighbors(dungeonMap, rows, cols, r, c);

  // Spawn FX on the new tile
  _spawnTileFx(scene, r, c, def.element);

  // Add an underglow light if no existing light of the same element is nearby
  const wx = c * CELL;
  const wz = r * CELL;
  const hasNearbyLight = _underglowLights.some(
    (l) => l.element === def.element && Math.hypot(l.wx - wx, l.wz - wz) < CELL * 2.5
  );
  if (!hasNearbyLight) {
    _addClusterUnderglowLight(scene, wx, wz, def.element, (r * 1.3 + c * 2.1) % 6.28);
  }

  return mesh;
}

// ─────────────────────────────────────────────────────────────────────────────
//  PER-FRAME UPDATE
// ─────────────────────────────────────────────────────────────────────────────

function _regenArcPoints(arc, rng) {
  const pos = arc.geo.getAttribute('position');
  const sx = (rng() - 0.5) * 0.9;
  const sz = (rng() - 0.5) * 0.9;
  const ex = sx + (rng() - 0.5) * 0.8;
  const ez = sz + (rng() - 0.5) * 0.8;
  const peakH = 0.14 + rng() * 0.24;
  for (let i = 0; i < 5; i++) {
    const f = i / 4;
    const arch = Math.sin(f * Math.PI);
    const jx = (i === 0 || i === 4) ? 0 : (rng() - 0.5) * 0.14;
    const jz = (i === 0 || i === 4) ? 0 : (rng() - 0.5) * 0.14;
    const jy = (i === 0 || i === 4) ? 0.02 : arch * peakH + (rng() - 0.5) * 0.05;
    pos.setXYZ(i, sx + (ex - sx) * f + jx, Math.max(0.02, jy), sz + (ez - sz) * f + jz);
  }
  pos.needsUpdate = true;
}

export function updateElementalFloors(dt, camera = null) {
  const step = Math.min(dt, 0.1);
  _sharedTime.value += step;
  const t = _sharedTime.value;

  // 1. Animate underglow point lights
  for (let i = 0; i < _underglowLights.length; i++) {
    const l = _underglowLights[i];
    if (l.element === 'fire') {
      l.light.intensity = l.baseIntensity * (0.86 + 0.14 * Math.sin(t * 5.2 + l.phase) + 0.08 * Math.sin(t * 11.7 + l.phase));
    } else if (l.element === 'lightning') {
      const crackle = Math.sin(t * 18.0 + l.phase) > 0.88 ? 0.55 : 0.0;
      l.light.intensity = l.baseIntensity * (0.72 + 0.18 * Math.sin(t * 4.5 + l.phase) + crackle);
    } else if (l.element === 'water') {
      l.light.intensity = l.baseIntensity * (0.88 + 0.12 * Math.sin(t * 2.6 + l.phase));
    } else if (l.element === 'holy') {
      l.light.intensity = l.baseIntensity * (0.85 + 0.15 * Math.sin(t * 1.8 + l.phase));
    } else if (l.element === 'dark') {
      l.light.intensity = l.baseIntensity * (0.80 + 0.20 * Math.sin(t * 2.2 + l.phase));
    } else {
      l.light.intensity = l.baseIntensity * (0.92 + 0.08 * Math.sin(t * 1.5 + l.phase));
    }
  }

  // 2. Animate per-tile FX emitters (skip distant ones > 18 units from camera)
  const camX = camera ? camera.position.x : null;
  const camZ = camera ? camera.position.z : null;

  for (let i = 0; i < _emitters.length; i++) {
    const e = _emitters[i];
    if (camX !== null) {
      const dx = camX - e.wx;
      const dz = camZ - e.wz;
      if (dx * dx + dz * dz > 18 * 18) continue;
    }

    e.t += step;

    if (e.type === 'fire') {
      // Bubble swell & pop + spitting lava sparks
      e.timer += step;
      if (e.phase === 'wait') {
        e.bubble.visible = false;
        e.ring.visible = false;
        if (e.timer >= e.waitDur) {
          e.phase = 'swell';
          e.timer = 0;
          e.bubble.position.set((e.rng() - 0.5) * 0.85, 0.014, (e.rng() - 0.5) * 0.85);
          e.ring.position.set(e.bubble.position.x, 0.018, e.bubble.position.z);
        }
      } else if (e.phase === 'swell') {
        const u = Math.min(1, e.timer / 0.85);
        e.bubble.visible = true;
        const wobble = 1 + 0.08 * Math.sin(e.t * 16.0);
        e.bubble.scale.set((0.3 + u * 0.95) * wobble, 0.25 + u * 0.85, (0.3 + u * 0.95) * wobble);
        if (u >= 1) {
          e.bubble.visible = false;
          e.ring.visible = true;
          e.phase = 'pop';
          e.timer = 0;
          // Launch 2-3 spitting sparks from the popped bubble
          for (const sp of e.spits) {
            sp.active = true;
            sp.mesh.visible = true;
            sp.x = e.bubble.position.x;
            sp.y = 0.05;
            sp.z = e.bubble.position.z;
            const ang = e.rng() * Math.PI * 2;
            const spd = 0.25 + e.rng() * 0.45;
            sp.vx = Math.cos(ang) * spd;
            sp.vy = 0.95 + e.rng() * 0.75;
            sp.vz = Math.sin(ang) * spd;
          }
        }
      } else {
        const u = Math.min(1, e.timer / 0.42);
        e.ring.scale.setScalar(0.35 + u * 1.45);
        e.ringMat.opacity = 0.65 * (1 - u);
        if (u >= 1) {
          e.ring.visible = false;
          e.phase = 'wait';
          e.timer = 0;
          e.waitDur = 1.2 + e.rng() * 2.2;
        }
      }

      // Tick spitting lava droplets
      for (const sp of e.spits) {
        if (!sp.active) continue;
        sp.vy -= 4.2 * step;
        sp.x += sp.vx * step;
        sp.y += sp.vy * step;
        sp.z += sp.vz * step;
        if (sp.y <= 0.015) {
          sp.active = false;
          sp.mesh.visible = false;
        } else {
          sp.mesh.position.set(sp.x, sp.y, sp.z);
        }
      }

      // Rising embers
      for (const em of e.embers) {
        em.sp.position.y += em.riseSpeed * step;
        if (em.sp.position.y > em.maxH) em.sp.position.y = 0.04;
        const norm = em.sp.position.y / em.maxH;
        em.sp.position.x = em.bx + Math.sin(e.t * 1.6 + em.phase) * 0.14;
        em.sp.position.z = em.bz + Math.cos(e.t * 1.4 + em.phase) * 0.14;
        em.sp.material.opacity = em.maxOp * Math.sin(norm * Math.PI);
      }

      // Heat steam wisps
      for (const st of e.steam) {
        st.age += step;
        if (st.age >= st.life) st.age -= st.life;
        const u = st.age / st.life;
        st.sp.position.set(
          st.bx + Math.sin(e.t * 0.8 + st.age) * 0.12,
          0.08 + u * 0.72,
          st.bz + Math.cos(e.t * 0.7 + st.age) * 0.12
        );
        st.sp.scale.setScalar(0.28 + u * 0.45);
        st.sp.material.opacity = st.maxOp * Math.sin(u * Math.PI);
      }
    } else if (e.type === 'ice') {
      for (const m of e.mist) {
        m.sp.position.x = m.bx + Math.sin(e.t * 0.45 + m.phase) * 0.18;
        m.sp.position.z = m.bz + Math.cos(e.t * 0.38 + m.phase) * 0.18;
        m.sp.material.opacity = m.baseOp * (0.75 + 0.25 * Math.sin(e.t * 0.8 + m.phase));
      }
      for (const mo of e.motes) {
        mo.sp.position.y -= mo.speed * step;
        if (mo.sp.position.y < 0.05) mo.sp.position.y = mo.maxH;
        const norm = mo.sp.position.y / mo.maxH;
        mo.sp.position.x = mo.bx + Math.sin(e.t * 1.0 + mo.phase) * 0.12;
        mo.sp.position.z = mo.bz + Math.cos(e.t * 0.9 + mo.phase) * 0.12;
        mo.sp.material.opacity = mo.maxOp * Math.sin(norm * Math.PI);
      }
    } else if (e.type === 'water') {
      e.ringAge += step;
      if (e.ringAge >= e.ringLife) {
        e.ringAge -= e.ringLife;
        e.ring.position.set((e.rng() - 0.5) * 0.75, 0.018, (e.rng() - 0.5) * 0.75);
      }
      const ru = e.ringAge / e.ringLife;
      e.ring.scale.setScalar(0.35 + ru * 2.4);
      e.ringMat.opacity = 0.42 * (1 - ru) * Math.min(1, ru * 4);

      for (const st of e.mist) {
        st.age += step;
        if (st.age >= st.life) st.age -= st.life;
        const u = st.age / st.life;
        st.sp.position.set(
          st.bx + Math.sin(e.t * 0.65 + st.age) * 0.14,
          0.06 + u * 0.55,
          st.bz + Math.cos(e.t * 0.55 + st.age) * 0.14
        );
        st.sp.scale.setScalar(0.30 + u * 0.42);
        st.sp.material.opacity = st.maxOp * Math.sin(u * Math.PI);
      }
    } else if (e.type === 'lightning') {
      for (const arc of e.arcs) {
        if (arc.flashLeft > 0) {
          arc.flashLeft -= step;
          arc.mat.opacity = Math.max(0, (arc.flashLeft / 0.12) * 0.95);
        } else {
          arc.cooldown -= step;
          if (arc.cooldown <= 0) {
            _regenArcPoints(arc, e.rng);
            arc.flashLeft = 0.09 + e.rng() * 0.07;
            arc.cooldown = 0.45 + e.rng() * 1.15;
          }
        }
      }
      for (const sp of e.sparks) {
        const pulse = Math.sin(e.t * sp.speed + sp.phase);
        sp.sp.material.opacity = pulse > 0.65 ? (pulse - 0.65) * 2.6 : 0;
        sp.sp.position.x = sp.bx + Math.sin(e.t * 3.1 + sp.phase) * 0.18;
        sp.sp.position.y = 0.08 + Math.abs(Math.sin(e.t * 2.2 + sp.phase)) * 0.45;
        sp.sp.position.z = sp.bz + Math.cos(e.t * 2.7 + sp.phase) * 0.18;
      }
    } else if (e.type === 'holy') {
      e.aura.material.opacity = 0.11 + 0.05 * Math.sin(e.t * 1.8);
      for (const mo of e.motes) {
        mo.sp.position.y += mo.riseSpeed * step;
        if (mo.sp.position.y > mo.maxH) mo.sp.position.y = 0.05;
        const norm = mo.sp.position.y / mo.maxH;
        mo.sp.position.x = mo.bx + Math.sin(e.t * 1.1 + mo.phase) * 0.10;
        mo.sp.position.z = mo.bz + Math.cos(e.t * 1.0 + mo.phase) * 0.10;
        mo.sp.material.opacity = mo.maxOp * Math.sin(norm * Math.PI);
      }
    } else if (e.type === 'dark') {
      for (const w of e.wisps) {
        w.age += step;
        if (w.age >= w.life) w.age -= w.life;
        const u = w.age / w.life;
        w.sp.position.set(
          w.bx + Math.sin(e.t * 0.9 + w.phase + u * 2.5) * 0.18,
          0.07 + u * 0.68,
          w.bz + Math.cos(e.t * 0.8 + w.phase + u * 2.5) * 0.18
        );
        w.sp.scale.setScalar(0.26 + u * 0.42);
        w.sp.material.opacity = w.maxOp * Math.sin(u * Math.PI);
      }
      for (const mo of e.motes) {
        mo.sp.position.y += mo.riseSpeed * step;
        if (mo.sp.position.y > mo.maxH) mo.sp.position.y = 0.05;
        const norm = mo.sp.position.y / mo.maxH;
        mo.sp.position.x = mo.bx + Math.cos(e.t * 1.3 + mo.phase) * 0.14;
        mo.sp.position.z = mo.bz + Math.sin(e.t * 1.1 + mo.phase) * 0.14;
        mo.sp.material.opacity = mo.maxOp * Math.sin(norm * Math.PI);
      }
    }
  }
}

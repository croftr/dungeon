import * as THREE from 'three';
import { asset } from './assets.js';
import { playWaterDripSound } from './audio.js';
import {
  clearAmbientFx,
  addShaftLightBeams,
  addGrateMist,
  addWallVentMist,
  addWallDrainTrickles,
  addCrackedWallPebbles,
  addIceZoneAtmosphere,
  addFlameZoneAtmosphere,
  addSwampZoneAtmosphere,
  addFungalZoneAtmosphere,
  addChasmBridgeAtmosphere,
  addDemonZoneAtmosphere,
  updateAmbientFx,
} from './ambient-fx.js';
import ELEMENT_FLOORS from './data/element-floors.json';

// ─────────────────────────────────────────────
//  MAP DATA  (0=floor, 1=wall, 2=start, 3=exit)
// ─────────────────────────────────────────────
// Cell type constants
export const CELL_FLOOR = 0;
export const CELL_WALL = 1;
export const CELL_START = 2;
export const CELL_EXIT = 3;
export const CELL_PORTCULLIS = 4;
export const CELL_HOLE = 5;
export const CELL_STAIRS_UP = 6;
export const CELL_BLACK_WALL = 7;
export const CELL_LAVA = 8;
export const CELL_ICE = 9;
export const CELL_HOLY = 10;
export const CELL_DARK = 11;
export const CELL_LIGHTNING = 12;
export const CELL_WATER = 13;
// Open-air chasm void: passable but lethal (the party falls to its death — see
// the moved() handler in main.js). Renders nothing — no floor, ceiling, wall or
// boundary wall — so it reads as pure black.
export const CELL_CHASM = 14;
// Open-air walkway across a chasm: renders a floor (overlaid with a custom
// bridge texture) but NO ceiling. Passable and safe.
export const CELL_BRIDGE = 15;

import { level0Map } from './levels/level0/map.js';
import { level1Map } from './levels/level1/map.js';
import { level2Map } from './levels/level2/map.js';
import { level3Map } from './levels/level3/map.js';
import { level4Map } from './levels/level4/map.js';
import { level5Map } from './levels/level5/map.js';
export { level0Map, level1Map, level2Map, level3Map, level4Map, level5Map };

export let dungeonMap = level0Map;
export let ROWS = dungeonMap.length;
export let COLS = dungeonMap[0].length;

export function changeMapArray(newMapArray) {
  dungeonMap = newMapArray;
  ROWS = dungeonMap.length;
  COLS = dungeonMap[0].length;
}

// World-space constants
export const CELL = 2;    // units per grid cell
export const WALL_H = 2;    // wall height

// Out-of-band level numbers for self-contained, load-on-demand areas (mirrors
// the Schematic Trials at 50). The Crow Realm is reached only via the mist
// portal on level 2 and is fully torn down again on return.
export const CROW_REALM_LEVEL = 60;

// Flame Zone — a self-contained test area reached via the swirl portal in the
// Level 3 flame alcove (25,20). Built on entry, torn down on return, so Level 3
// never carries its geometry/objects.
export const FLAME_ZONE_LEVEL = 70;

// Ice Zone — sibling of the Flame Zone, reached via the swirl portal in the
// Level 3 ice alcove (19,19). Same on-demand build/teardown pattern.
export const ICE_ZONE_LEVEL = 71;

/** Seeded pseudo-random — same seed → same map every time. */
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ─────────────────────────────────────────────
//  TEXTURES
// ─────────────────────────────────────────────
const textureLoader = new THREE.TextureLoader();
textureLoader.setCrossOrigin('anonymous');


const stoneWallTex = textureLoader.load(asset('/textures/wall.webp'));
stoneWallTex.wrapS = stoneWallTex.wrapT = THREE.RepeatWrapping;
stoneWallTex.anisotropy = 16;

// Matching seamless wall variants (blended across world space in wallMat's shader)
const wallCrackedTex = textureLoader.load(asset('/textures/wall-cracked.webp'));
wallCrackedTex.wrapS = wallCrackedTex.wrapT = THREE.RepeatWrapping;
wallCrackedTex.anisotropy = 16;
const wallCrackedNormalTex = textureLoader.load(asset('/textures/pbr/wall-cracked-normal.webp'));
wallCrackedNormalTex.wrapS = wallCrackedNormalTex.wrapT = THREE.RepeatWrapping;
wallCrackedNormalTex.anisotropy = 16;
const wallCrackedRoughTex = textureLoader.load(asset('/textures/pbr/wall-cracked-roughness.webp'));
wallCrackedRoughTex.wrapS = wallCrackedRoughTex.wrapT = THREE.RepeatWrapping;
wallCrackedRoughTex.anisotropy = 16;
const wallCrackedAoTex = textureLoader.load(asset('/textures/pbr/wall-cracked-ao.webp'));
wallCrackedAoTex.wrapS = wallCrackedAoTex.wrapT = THREE.RepeatWrapping;
wallCrackedAoTex.anisotropy = 16;

const wallMossyTex = textureLoader.load(asset('/textures/wall-mossy.webp'));
wallMossyTex.wrapS = wallMossyTex.wrapT = THREE.RepeatWrapping;
wallMossyTex.anisotropy = 16;
const wallMossyNormalTex = textureLoader.load(asset('/textures/pbr/wall-mossy-normal.webp'));
wallMossyNormalTex.wrapS = wallMossyNormalTex.wrapT = THREE.RepeatWrapping;
wallMossyNormalTex.anisotropy = 16;
const wallMossyRoughTex = textureLoader.load(asset('/textures/pbr/wall-mossy-roughness.webp'));
wallMossyRoughTex.wrapS = wallMossyRoughTex.wrapT = THREE.RepeatWrapping;
wallMossyRoughTex.anisotropy = 16;
const wallMossyAoTex = textureLoader.load(asset('/textures/pbr/wall-mossy-ao.webp'));
wallMossyAoTex.wrapS = wallMossyAoTex.wrapT = THREE.RepeatWrapping;
wallMossyAoTex.anisotropy = 16;

const floorPatternTex = textureLoader.load(asset('/textures/floor1.webp'));
floorPatternTex.wrapS = floorPatternTex.wrapT = THREE.RepeatWrapping;
floorPatternTex.anisotropy = 16;

// Matching flagstone-aligned cracked & mossy floor variants (blended across world space in floorMat)
const floorCrackedTex = textureLoader.load(asset('/textures/floor1-cracked.webp'));
floorCrackedTex.wrapS = floorCrackedTex.wrapT = THREE.RepeatWrapping;
floorCrackedTex.anisotropy = 16;
const floorCrackedNormalTex = textureLoader.load(asset('/textures/pbr/floor1-cracked-normal.webp'));
floorCrackedNormalTex.wrapS = floorCrackedNormalTex.wrapT = THREE.RepeatWrapping;
floorCrackedNormalTex.anisotropy = 16;
const floorCrackedRoughTex = textureLoader.load(asset('/textures/pbr/floor1-cracked-roughness.webp'));
floorCrackedRoughTex.wrapS = floorCrackedRoughTex.wrapT = THREE.RepeatWrapping;
floorCrackedRoughTex.anisotropy = 16;
const floorCrackedAoTex = textureLoader.load(asset('/textures/pbr/floor1-cracked-ao.webp'));
floorCrackedAoTex.wrapS = floorCrackedAoTex.wrapT = THREE.RepeatWrapping;
floorCrackedAoTex.anisotropy = 16;

const floorMossyTex = textureLoader.load(asset('/textures/floor1-mossy.webp'));
floorMossyTex.wrapS = floorMossyTex.wrapT = THREE.RepeatWrapping;
floorMossyTex.anisotropy = 16;
const floorMossyNormalTex = textureLoader.load(asset('/textures/pbr/floor1-mossy-normal.webp'));
floorMossyNormalTex.wrapS = floorMossyNormalTex.wrapT = THREE.RepeatWrapping;
floorMossyNormalTex.anisotropy = 16;
const floorMossyRoughTex = textureLoader.load(asset('/textures/pbr/floor1-mossy-roughness.webp'));
floorMossyRoughTex.wrapS = floorMossyRoughTex.wrapT = THREE.RepeatWrapping;
floorMossyRoughTex.anisotropy = 16;
const floorMossyAoTex = textureLoader.load(asset('/textures/pbr/floor1-mossy-ao.webp'));
floorMossyAoTex.wrapS = floorMossyAoTex.wrapT = THREE.RepeatWrapping;
floorMossyAoTex.anisotropy = 16;

const ceilPatternTex = textureLoader.load(asset('/textures/ceiling.webp'));
ceilPatternTex.wrapS = ceilPatternTex.wrapT = THREE.RepeatWrapping;
ceilPatternTex.anisotropy = 16;

// Matching coffer-aligned weathered & rotted ceiling variants (blended across world space in ceilMat)
const ceilWeatheredTex = textureLoader.load(asset('/textures/ceiling-weathered.webp'));
ceilWeatheredTex.wrapS = ceilWeatheredTex.wrapT = THREE.RepeatWrapping;
ceilWeatheredTex.anisotropy = 16;
const ceilWeatheredNormalTex = textureLoader.load(asset('/textures/pbr/ceiling-weathered-normal.webp'));
ceilWeatheredNormalTex.wrapS = ceilWeatheredNormalTex.wrapT = THREE.RepeatWrapping;
ceilWeatheredNormalTex.anisotropy = 16;
const ceilWeatheredRoughTex = textureLoader.load(asset('/textures/pbr/ceiling-weathered-roughness.webp'));
ceilWeatheredRoughTex.wrapS = ceilWeatheredRoughTex.wrapT = THREE.RepeatWrapping;
ceilWeatheredRoughTex.anisotropy = 16;
const ceilWeatheredAoTex = textureLoader.load(asset('/textures/pbr/ceiling-weathered-ao.webp'));
ceilWeatheredAoTex.wrapS = ceilWeatheredAoTex.wrapT = THREE.RepeatWrapping;
ceilWeatheredAoTex.anisotropy = 16;

const ceilRottedTex = textureLoader.load(asset('/textures/ceiling-rotted.webp'));
ceilRottedTex.wrapS = ceilRottedTex.wrapT = THREE.RepeatWrapping;
ceilRottedTex.anisotropy = 16;
const ceilRottedNormalTex = textureLoader.load(asset('/textures/pbr/ceiling-rotted-normal.webp'));
ceilRottedNormalTex.wrapS = ceilRottedNormalTex.wrapT = THREE.RepeatWrapping;
ceilRottedNormalTex.anisotropy = 16;
const ceilRottedRoughTex = textureLoader.load(asset('/textures/pbr/ceiling-rotted-roughness.webp'));
ceilRottedRoughTex.wrapS = ceilRottedRoughTex.wrapT = THREE.RepeatWrapping;
ceilRottedRoughTex.anisotropy = 16;
const ceilRottedAoTex = textureLoader.load(asset('/textures/pbr/ceiling-rotted-ao.webp'));
ceilRottedAoTex.wrapS = ceilRottedAoTex.wrapT = THREE.RepeatWrapping;
ceilRottedAoTex.anisotropy = 16;

export function invalidateWallTextures() {
  stoneWallTex.needsUpdate = true;
  wallCrackedTex.needsUpdate = true;
  wallCrackedNormalTex.needsUpdate = true;
  wallCrackedRoughTex.needsUpdate = true;
  wallCrackedAoTex.needsUpdate = true;
  wallMossyTex.needsUpdate = true;
  wallMossyNormalTex.needsUpdate = true;
  wallMossyRoughTex.needsUpdate = true;
  wallMossyAoTex.needsUpdate = true;
  floorPatternTex.needsUpdate = true;
  floorCrackedTex.needsUpdate = true;
  floorCrackedNormalTex.needsUpdate = true;
  floorCrackedRoughTex.needsUpdate = true;
  floorCrackedAoTex.needsUpdate = true;
  floorMossyTex.needsUpdate = true;
  floorMossyNormalTex.needsUpdate = true;
  floorMossyRoughTex.needsUpdate = true;
  floorMossyAoTex.needsUpdate = true;
  ceilPatternTex.needsUpdate = true;
  ceilWeatheredTex.needsUpdate = true;
  ceilWeatheredNormalTex.needsUpdate = true;
  ceilWeatheredRoughTex.needsUpdate = true;
  ceilWeatheredAoTex.needsUpdate = true;
  ceilRottedTex.needsUpdate = true;
  ceilRottedNormalTex.needsUpdate = true;
  ceilRottedRoughTex.needsUpdate = true;
  ceilRottedAoTex.needsUpdate = true;
}

// ─────────────────────────────────────────────
//  MATERIALS
// ─────────────────────────────────────────────
const VAR_NOISE_GLSL = [
  'float varHash3(vec3 p) {',
  '  p = fract(p * 0.1031);',
  '  p += dot(p, p.yzx + 33.33);',
  '  return fract((p.x + p.y) * p.z);',
  '}',
  'float varNoise3(vec3 p) {',
  '  vec3 i = floor(p);',
  '  vec3 f = fract(p);',
  '  f = f * f * (3.0 - 2.0 * f);',
  '  float n000 = varHash3(i + vec3(0.0, 0.0, 0.0));',
  '  float n100 = varHash3(i + vec3(1.0, 0.0, 0.0));',
  '  float n010 = varHash3(i + vec3(0.0, 1.0, 0.0));',
  '  float n110 = varHash3(i + vec3(1.0, 1.0, 0.0));',
  '  float n001 = varHash3(i + vec3(0.0, 0.0, 1.0));',
  '  float n101 = varHash3(i + vec3(1.0, 0.0, 1.0));',
  '  float n011 = varHash3(i + vec3(0.0, 1.0, 1.0));',
  '  float n111 = varHash3(i + vec3(1.0, 1.0, 1.0));',
  '  float nx00 = mix(n000, n100, f.x);',
  '  float nx10 = mix(n010, n110, f.x);',
  '  float nx01 = mix(n001, n101, f.x);',
  '  float nx11 = mix(n011, n111, f.x);',
  '  float nxy0 = mix(nx00, nx10, f.y);',
  '  float nxy1 = mix(nx01, nx11, f.y);',
  '  return mix(nxy0, nxy1, f.z);',
  '}',
  'float varFbm3(vec3 p) {',
  '  float v = 0.65 * varNoise3(p);',
  '  v += 0.35 * varNoise3(p * 2.13 + vec3(17.1, 31.7, 11.3));',
  '  return v;',
  '}',
].join('\n');

function injectVariationShader(material, { isWall = false, isCeiling = false, wallVariants = null, surfaceVariant = null } = {}) {
  const hasVariants = Boolean(wallVariants);
  const hasSurfaceVariant = Boolean(!hasVariants && surfaceVariant);
  material.customProgramCacheKey = () =>
    hasVariants
      ? (isWall ? 'dungeon-var-wall-pbr-v2' : isCeiling ? 'dungeon-var-ceil-3way-pbr-v1' : 'dungeon-var-floor-3way-pbr-v2')
      : hasSurfaceVariant
        ? 'dungeon-var-ceil-pbr-v1'
        : isWall
          ? 'dungeon-var-wall-v1'
          : 'dungeon-var-surface-v1';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWallHeight = { value: WALL_H };
    if (hasVariants) {
      shader.uniforms.uWallCrackedMap = { value: wallVariants.cracked.map };
      shader.uniforms.uWallCrackedNormalMap = { value: wallVariants.cracked.normalMap };
      shader.uniforms.uWallCrackedRoughMap = { value: wallVariants.cracked.roughnessMap };
      shader.uniforms.uWallCrackedAoMap = { value: wallVariants.cracked.aoMap };
      shader.uniforms.uWallMossyMap = { value: wallVariants.mossy.map };
      shader.uniforms.uWallMossyNormalMap = { value: wallVariants.mossy.normalMap };
      shader.uniforms.uWallMossyRoughMap = { value: wallVariants.mossy.roughnessMap };
      shader.uniforms.uWallMossyAoMap = { value: wallVariants.mossy.aoMap };
    } else if (hasSurfaceVariant) {
      shader.uniforms.uSurfAltMap = { value: surfaceVariant.map };
      shader.uniforms.uSurfAltNormalMap = { value: surfaceVariant.normalMap };
      shader.uniforms.uSurfAltRoughMap = { value: surfaceVariant.roughnessMap };
      shader.uniforms.uSurfAltAoMap = { value: surfaceVariant.aoMap };
    }

    shader.vertexShader = shader.vertexShader.replace(
      'void main() {',
      [
        'attribute vec3 aUvVariation;',
        'attribute float aShade;',
        'varying vec3 vUvVariation;',
        'varying float vShade;',
        'varying vec3 vVarWorldPos;',
        'void main() {',
        '  vUvVariation = aUvVariation;',
        '  vShade = aShade;',
      ].join('\n')
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      [
        '#include <begin_vertex>',
        'vec4 varWPos = vec4( transformed, 1.0 );',
        '#ifdef USE_INSTANCING',
        '  varWPos = instanceMatrix * varWPos;',
        '#endif',
        'vVarWorldPos = ( modelMatrix * varWPos ).xyz;',
      ].join('\n')
    );

    const variantUniformDecls = hasVariants
      ? [
          'uniform sampler2D uWallCrackedMap;',
          'uniform sampler2D uWallCrackedNormalMap;',
          'uniform sampler2D uWallCrackedRoughMap;',
          'uniform sampler2D uWallCrackedAoMap;',
          'uniform sampler2D uWallMossyMap;',
          'uniform sampler2D uWallMossyNormalMap;',
          'uniform sampler2D uWallMossyRoughMap;',
          'uniform sampler2D uWallMossyAoMap;',
          'vec3 varWallBlendWeights(vec3 wp, float wallH) {',
          isWall
            ? [
                '  float hNorm = clamp(wp.y / max(wallH, 0.001), 0.0, 1.0);',
                '  float crackN = varFbm3(wp * 0.28 + vec3(11.4, 2.1, 7.8));',
                '  float mossN  = varFbm3(wp * 0.30 + vec3(37.2, 5.9, 19.6));',
                '  float wCracked = smoothstep(0.45, 0.62, crackN);',
                '  float wMossy   = smoothstep(0.48, 0.65, mossN + 0.10 * (1.0 - hNorm));',
              ].join('\n')
            : isCeiling
              ? [
                  '  // Occasional weathered & rotted-wood ceiling patches (calibrated to varFbm3 range)',
                  '  float weatherN = varFbm3(wp * 0.26 + vec3(15.3, 6.1, 22.8));',
                  '  float rotN     = varFbm3(wp * 0.34 + vec3(53.7, 9.4, 31.2));',
                  '  float wCracked = smoothstep(0.48, 0.62, weatherN);',
                  '  float wMossy   = smoothstep(0.52, 0.64, rotN);',
                ].join('\n')
              : [
                  '  // Two-tier floor moss: wide flanking ring of light moss around rare lush overgrown cores',
                  '  float crackN = varFbm3(wp * 0.28 + vec3(21.7, 4.3, 13.9));',
                  '  float mossN  = varFbm3(wp * 0.26 + vec3(47.1, 8.2, 27.4));',
                  '  float wCracked  = smoothstep(0.49, 0.63, crackN);',
                  '  float lightMoss = smoothstep(0.50, 0.60, mossN) * 0.38;',
                  '  float heavyMoss = smoothstep(0.64, 0.73, mossN) * 0.62;',
                  '  float wMossy    = lightMoss + heavyMoss;',
                ].join('\n'),
          '  float total = wCracked + wMossy;',
          '  if (total > 1.0) { wCracked /= total; wMossy /= total; }',
          '  float wBase = max(0.0, 1.0 - wCracked - wMossy);',
          '  return vec3(wBase, wCracked, wMossy);',
          '}',
        ].join('\n')
      : hasSurfaceVariant
        ? [
            'uniform sampler2D uSurfAltMap;',
            'uniform sampler2D uSurfAltNormalMap;',
            'uniform sampler2D uSurfAltRoughMap;',
            'uniform sampler2D uSurfAltAoMap;',
          ].join('\n')
        : '';

    shader.fragmentShader = [
      'uniform float uWallHeight;',
      'varying vec3 vUvVariation;',
      'varying float vShade;',
      'varying vec3 vVarWorldPos;',
      VAR_NOISE_GLSL,
      variantUniformDecls,
    ].join('\n') + '\n' + shader.fragmentShader;

    const wallFragmentWeathering = isWall
      ? [
          '    float hNorm = clamp(vVarWorldPos.y / max(uWallHeight, 0.001), 0.0, 1.0);',
          '    // Gentle world-space macro variation spanning multiple tiles (reuses varMacroN)',
          '    vec3 stoneTint = mix(vec3(0.97, 0.98, 1.02), vec3(1.03, 1.00, 0.96), varMacroN);',
          '    diffuseColor.rgb *= stoneTint * mix(0.93, 1.06, varMacroN);',
          '    // Faint vertical seepage streaks',
          '    float dripN = varFbm3(vec3(vVarWorldPos.x * 1.35, vVarWorldPos.y * 0.28, vVarWorldPos.z * 1.35) + vec3(8.3, 1.2, 4.7));',
          '    float dripMask = smoothstep(0.62, 0.86, dripN) * smoothstep(0.10, 0.60, 1.0 - hNorm * 0.5) * smoothstep(0.42, 0.80, varMacroN);',
          '    diffuseColor.rgb *= mix(1.0, 0.88, dripMask);',
          '    // Light rising damp at the floor edge (noisy height)',
          '    float baseHeight = 0.16 + 0.12 * varMacroN;',
          '    float baseDamp = 1.0 - smoothstep(0.0, baseHeight, hNorm);',
          '    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.80, 0.82, 0.78), baseDamp);',
          '    // Light ceiling contact shadow',
          '    float topSoot = smoothstep(0.84 - 0.06 * varMacroN, 1.0, hNorm);',
          '    diffuseColor.rgb *= mix(1.0, 0.88, topSoot);',
        ].join('\n')
      : [
          '    // Subtle world-space macro variation on floors & ceilings (reuses varMacroN)',
          '    diffuseColor.rgb *= mix(0.94, 1.05, varMacroN);',
        ].join('\n');

    const precomputeVars = [
      isWall
        ? 'float varMacroN = varFbm3(vVarWorldPos * 0.22 + vec3(3.1, 0.7, 5.4));'
        : 'float varMacroN = varFbm3(vVarWorldPos * 0.24 + vec3(5.2, 1.7, 9.1));',
      hasVariants ? 'vec3 varWallW = varWallBlendWeights(vVarWorldPos, uWallHeight);' : '',
      hasSurfaceVariant ? 'float varSurfW = smoothstep(0.44, 0.74, varFbm3(vVarWorldPos * 0.30 + vec3(21.7, 4.3, 13.9)));' : '',
    ].join('\n');

    const mapVariantBlend = hasVariants
      ? [
          '    vec4 sampledCracked = texture2D(uWallCrackedMap, uv);',
          '    vec4 sampledMossy = texture2D(uWallMossyMap, uv);',
          '    sampledDiffuseColor = sampledDiffuseColor * varWallW.x + sampledCracked * varWallW.y + sampledMossy * varWallW.z;',
        ].join('\n')
      : hasSurfaceVariant
        ? [
            '    vec4 sampledSurfAlt = texture2D(uSurfAltMap, uv);',
            '    sampledDiffuseColor = mix(sampledDiffuseColor, sampledSurfAlt, varSurfW);',
          ].join('\n')
        : '';

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      [
        precomputeVars,
        '#ifdef USE_MAP',
        '  {',
        '    vec2 uv = fract(vMapUv + vUvVariation.xy);',
        '    vec4 sampledDiffuseColor = texture2D(map, uv);',
        mapVariantBlend,
        '    #ifdef DECODE_VIDEO_TEXTURE',
        '      sampledDiffuseColor = sRGBTransferEOTF(sampledDiffuseColor);',
        '    #endif',
        '    diffuseColor *= sampledDiffuseColor;',
        '    diffuseColor.rgb *= vShade;',
        wallFragmentWeathering,
        '  }',
        '#endif',
      ].join('\n')
    );

    // Blend variant Normal maps across world space so cracks and moss have matching 3D relief
    if (hasVariants) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        [
          '#if defined( USE_NORMALMAP_TANGENTSPACE )',
          '  {',
          '    vec3 mapN0 = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
          '    vec3 mapN1 = texture2D( uWallCrackedNormalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
          '    vec3 mapN2 = texture2D( uWallMossyNormalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
          '    vec3 mapN = normalize( mapN0 * varWallW.x + mapN1 * varWallW.y + mapN2 * varWallW.z );',
          '    mapN.xy *= normalScale;',
          '    normal = normalize( tbn * mapN );',
          '  }',
          '#else',
          '  #include <normal_fragment_maps>',
          '#endif',
        ].join('\n')
      );

      // Blend variant AO maps across world space so deep fractures and mossy mortar darken naturally
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <aomap_fragment>',
        [
          '#ifdef USE_AOMAP',
          '  {',
          '    float ao0 = texture2D( aoMap, vAoMapUv ).r;',
          '    float ao1 = texture2D( uWallCrackedAoMap, vAoMapUv ).r;',
          '    float ao2 = texture2D( uWallMossyAoMap, vAoMapUv ).r;',
          '    float aoBlended = ao0 * varWallW.x + ao1 * varWallW.y + ao2 * varWallW.z;',
          '    float ambientOcclusion = ( aoBlended - 1.0 ) * aoMapIntensity + 1.0;',
          '    reflectedLight.indirectDiffuse *= ambientOcclusion;',
          '    #if defined( USE_CLEARCOAT )',
          '      clearcoatSpecularIndirect *= ambientOcclusion;',
          '    #endif',
          '    #if defined( USE_SHEEN )',
          '      sheenSpecularIndirect *= ambientOcclusion;',
          '    #endif',
          '    #if defined( USE_ENVMAP ) && defined( STANDARD )',
          '      float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );',
          '      reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );',
          '    #endif',
          '  }',
          '#endif',
        ].join('\n')
      );
    } else if (hasSurfaceVariant) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        [
          '#if defined( USE_NORMALMAP_TANGENTSPACE )',
          '  {',
          '    vec3 mapN0 = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
          '    vec3 mapN1 = texture2D( uSurfAltNormalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
          '    vec3 mapN = normalize( mix( mapN0, mapN1, varSurfW ) );',
          '    mapN.xy *= normalScale;',
          '    normal = normalize( tbn * mapN );',
          '  }',
          '#else',
          '  #include <normal_fragment_maps>',
          '#endif',
        ].join('\n')
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <aomap_fragment>',
        [
          '#ifdef USE_AOMAP',
          '  {',
          '    float ao0 = texture2D( aoMap, vAoMapUv ).r;',
          '    float ao1 = texture2D( uSurfAltAoMap, vAoMapUv ).r;',
          '    float aoBlended = mix( ao0, ao1, varSurfW );',
          '    float ambientOcclusion = ( aoBlended - 1.0 ) * aoMapIntensity + 1.0;',
          '    reflectedLight.indirectDiffuse *= ambientOcclusion;',
          '    #if defined( USE_CLEARCOAT )',
          '      clearcoatSpecularIndirect *= ambientOcclusion;',
          '    #endif',
          '    #if defined( USE_SHEEN )',
          '      sheenSpecularIndirect *= ambientOcclusion;',
          '    #endif',
          '    #if defined( USE_ENVMAP ) && defined( STANDARD )',
          '      float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );',
          '      reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );',
          '    #endif',
          '  }',
          '#endif',
        ].join('\n')
      );
    }

    // Blend variant Roughness maps + subtle dampness roughness variation (reuses varWallW/varSurfW & varMacroN)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      [
        hasVariants
          ? [
              'float roughnessFactor = roughness;',
              '#ifdef USE_ROUGHNESSMAP',
              '  {',
              '    float r0 = texture2D( roughnessMap, vRoughnessMapUv ).g;',
              '    float r1 = texture2D( uWallCrackedRoughMap, vRoughnessMapUv ).g;',
              '    float r2 = texture2D( uWallMossyRoughMap, vRoughnessMapUv ).g;',
              '    roughnessFactor *= ( r0 * varWallW.x + r1 * varWallW.y + r2 * varWallW.z );',
              '  }',
              '#endif',
            ].join('\n')
          : hasSurfaceVariant
            ? [
                'float roughnessFactor = roughness;',
                '#ifdef USE_ROUGHNESSMAP',
                '  {',
                '    float r0 = texture2D( roughnessMap, vRoughnessMapUv ).g;',
                '    float r1 = texture2D( uSurfAltRoughMap, vRoughnessMapUv ).g;',
                '    roughnessFactor *= mix( r0, r1, varSurfW );',
                '  }',
                '#endif',
              ].join('\n')
            : '#include <roughnessmap_fragment>',
        '{',
        isWall
          ? [
              '  float rHNorm = clamp(vVarWorldPos.y / max(uWallHeight, 0.001), 0.0, 1.0);',
              '  float rBaseDamp = 1.0 - smoothstep(0.0, 0.16 + 0.12 * varMacroN, rHNorm);',
              '  float rWet = clamp(rBaseDamp * 0.65 + smoothstep(0.64, 0.88, varMacroN) * 0.35, 0.0, 1.0);',
              '  roughnessFactor = clamp(roughnessFactor - rWet * 0.14, 0.35, 1.0);',
            ].join('\n')
          : '  roughnessFactor = clamp(roughnessFactor - smoothstep(0.62, 0.88, varMacroN) * 0.08, 0.38, 1.0);',
        '}',
      ].join('\n')
    );

    // Keep Normal, Roughness & AO UVs pixel-aligned with per-instance aUvVariation shift
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      [
        '#include <uv_vertex>',
        '#ifdef USE_NORMALMAP',
        '  vNormalMapUv += aUvVariation.xy;',
        '#endif',
        '#ifdef USE_ROUGHNESSMAP',
        '  vRoughnessMapUv += aUvVariation.xy;',
        '#endif',
        '#ifdef USE_AOMAP',
        '  vAoMapUv += aUvVariation.xy;',
        '#endif',
      ].join('\n')
    );
  };
}

function loadTilingTexture(url) {
  const tex = textureLoader.load(url);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  return tex;
}

const _pbrMatCache = new Map();

/**
 * Create (or reuse) a Three.js PBR MeshStandardMaterial for any `/textures/<name>.webp`
 * surface texture across all levels and themed zones, automatically wiring its
 * pixel-aligned Normal, Roughness, and Ambient Occlusion maps from `/textures/pbr/`.
 */
export function createPbrSurfaceMaterial(texPath, extraOpts = {}, { cache = true, existingMap = null } = {}) {
  const cacheKey = cache ? `${texPath}|${JSON.stringify(extraOpts)}` : null;
  if (cacheKey && _pbrMatCache.has(cacheKey)) return _pbrMatCache.get(cacheKey);

  const map = existingMap ?? loadTilingTexture(texPath);
  const match = texPath.match(/\/([^/]+)\.webp$/i);
  const baseName = match ? match[1] : null;

  const matOpts = {
    map,
    roughness: 0.88,
    metalness: 0.05,
    ...extraOpts,
  };

  if (baseName && !baseName.startsWith('detail-atlas')) {
    matOpts.normalMap = loadTilingTexture(asset(`/textures/pbr/${baseName}-normal.webp`));
    matOpts.normalScale = new THREE.Vector2(1.42, 1.42);
    matOpts.roughnessMap = loadTilingTexture(asset(`/textures/pbr/${baseName}-roughness.webp`));
    matOpts.aoMap = loadTilingTexture(asset(`/textures/pbr/${baseName}-ao.webp`));
    matOpts.aoMapIntensity = 0.55;
  }

  const mat = new THREE.MeshStandardMaterial(matOpts);
  if (cacheKey) _pbrMatCache.set(cacheKey, mat);
  return mat;
}

const wallMat = createPbrSurfaceMaterial(asset('/textures/wall.webp'), { roughness: 0.90, metalness: 0.04 }, { cache: false, existingMap: stoneWallTex });
injectVariationShader(wallMat, {
  isWall: true,
  wallVariants: {
    cracked: {
      map: wallCrackedTex,
      normalMap: wallCrackedNormalTex,
      roughnessMap: wallCrackedRoughTex,
      aoMap: wallCrackedAoTex,
    },
    mossy: {
      map: wallMossyTex,
      normalMap: wallMossyNormalTex,
      roughnessMap: wallMossyRoughTex,
      aoMap: wallMossyAoTex,
    },
  },
});
const floorMat = createPbrSurfaceMaterial(asset('/textures/floor1.webp'), { roughness: 0.88, metalness: 0.04 }, { cache: false, existingMap: floorPatternTex });
injectVariationShader(floorMat, {
  isWall: false,
  wallVariants: {
    cracked: {
      map: floorCrackedTex,
      normalMap: floorCrackedNormalTex,
      roughnessMap: floorCrackedRoughTex,
      aoMap: floorCrackedAoTex,
    },
    mossy: {
      map: floorMossyTex,
      normalMap: floorMossyNormalTex,
      roughnessMap: floorMossyRoughTex,
      aoMap: floorMossyAoTex,
    },
  },
});
const ceilMat = createPbrSurfaceMaterial(asset('/textures/ceiling.webp'), { roughness: 0.90, metalness: 0.10 }, { cache: false, existingMap: ceilPatternTex });
injectVariationShader(ceilMat, {
  isWall: false,
  isCeiling: true,
  wallVariants: {
    cracked: {
      map: ceilWeatheredTex,
      normalMap: ceilWeatheredNormalTex,
      roughnessMap: ceilWeatheredRoughTex,
      aoMap: ceilWeatheredAoTex,
    },
    mossy: {
      map: ceilRottedTex,
      normalMap: ceilRottedNormalTex,
      roughnessMap: ceilRottedRoughTex,
      aoMap: ceilRottedAoTex,
    },
  },
});
const exitMat = new THREE.MeshStandardMaterial({ color: 0x226622, emissive: 0x113311, roughness: 0.7 });
const blackWallMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
const pitShaftMat = createPbrSurfaceMaterial(
  asset('/textures/wall.webp'),
  { roughness: 0.94, metalness: 0.03, vertexColors: true },
  { cache: false, existingMap: stoneWallTex }
);
const pitRubbleMat = createPbrSurfaceMaterial(
  asset('/textures/floor1.webp'),
  { roughness: 0.92, metalness: 0.04 },
  { cache: false, existingMap: floorPatternTex }
);

/**
 * Build a 3D recessed floor pit for a CELL_HOLE tile:
 *  - Seamless floor surround (using floorMat) with an irregular jagged opening
 *    and soft rim AO darkening via per-vertex aShade.
 *  - Multi-ring descending stone shaft with fractured slab undercut and
 *    vertex-color depth fade into pure black at the bottom.
 *  - Scattered low 3D broken flagstone & rubble chunks around the rim.
 */
function createFloorHoleGroup(row, col) {
  const group = new THREE.Group();
  const half = CELL / 2;
  const seed = ((row * 73856093) ^ (col * 19349663) ^ 0x5f3759df) >>> 0;
  const rng = mulberry32(seed);

  // 1. Irregular jagged opening contour (CCW in 2D shape XY space)
  const segments = 28;
  const baseR = 0.64;
  const p1 = rng() * Math.PI * 2;
  const p2 = rng() * Math.PI * 2;
  const p3 = rng() * Math.PI * 2;
  const contour = [];
  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const rawR = baseR
      + 0.065 * Math.sin(theta * 2 + p1)
      + 0.045 * Math.cos(theta * 3 + p2)
      + 0.032 * Math.sin(theta * 5 + p3)
      + (rng() - 0.5) * 0.065;
    const rad = Math.max(0.50, Math.min(0.80, rawR));
    contour.push({
      x: Math.cos(theta) * rad,
      y: Math.sin(theta) * rad,
      rad,
      theta,
    });
  }

  // 2. Seamless floor surround with jagged cutout (matches adjacent floorIM tiles)
  const shape = new THREE.Shape();
  shape.moveTo(-half, -half);
  shape.lineTo(half, -half);
  shape.lineTo(half, half);
  shape.lineTo(-half, half);
  shape.closePath();

  const holePath = new THREE.Path();
  // Reverse order (CW) for hole path inside CCW outer square
  for (let i = segments - 1; i >= 0; i--) {
    const pt = contour[i];
    if (i === segments - 1) holePath.moveTo(pt.x, pt.y);
    else holePath.lineTo(pt.x, pt.y);
  }
  holePath.closePath();
  shape.holes.push(holePath);

  const surroundGeo = new THREE.ShapeGeometry(shape);
  const sPos = surroundGeo.attributes.position;
  const sUv = surroundGeo.attributes.uv;
  const vertCount = sPos.count;
  const uvVar = new Float32Array(vertCount * 3); // zeros so texture aligns with adjacent tiles
  const shade = new Float32Array(vertCount);
  for (let i = 0; i < vertCount; i++) {
    const vx = sPos.getX(i);
    const vy = sPos.getY(i);
    sUv.setXY(i, (vx + half) / CELL, (vy + half) / CELL);
    const onOuterEdge = Math.abs(vx) >= half - 1e-3 || Math.abs(vy) >= half - 1e-3;
    // Soft crumbled-edge AO darkening along the jagged inner rim
    shade[i] = onOuterEdge ? 1.0 : (0.56 + rng() * 0.08);
  }
  sUv.needsUpdate = true;
  surroundGeo.setAttribute('uv1', sUv.clone());
  surroundGeo.setAttribute('aUvVariation', new THREE.BufferAttribute(uvVar, 3));
  surroundGeo.setAttribute('aShade', new THREE.BufferAttribute(shade, 1));

  const surroundMesh = new THREE.Mesh(surroundGeo, floorMat);
  surroundMesh.rotation.set(-Math.PI / 2, 0, 0);
  surroundMesh.receiveShadow = true;
  group.add(surroundMesh);

  // 3. Multi-ring descending stone shaft (inward-facing, fading to pitch black)
  // Shape (x, y) rotated -PI/2 around X maps to local world (x, 0, -y).
  const rings = [
    { y: 0.002,  scale: 1.00, shade: 0.64, jitter: 0.00 },
    { y: -0.15,  scale: 0.97, shade: 0.48, jitter: 0.025 }, // fractured slab lip
    { y: -0.42,  scale: 1.04, shade: 0.34, jitter: 0.035 }, // undercut beneath slab
    { y: -1.05,  scale: 1.06, shade: 0.19, jitter: 0.040 },
    { y: -1.85,  scale: 1.08, shade: 0.085, jitter: 0.040 },
    { y: -2.75,  scale: 1.10, shade: 0.025, jitter: 0.030 },
    { y: -3.80,  scale: 1.12, shade: 0.00, jitter: 0.00 },
  ];

  // Precompute cumulative perimeter for clean horizontal UV tiling
  const perim = new Float32Array(segments + 1);
  for (let i = 0; i < segments; i++) {
    const a = contour[i];
    const b = contour[(i + 1) % segments];
    perim[i + 1] = perim[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const totalPerim = perim[segments];

  const cols = segments + 1;
  const rowsCount = rings.length;
  const shaftPositions = new Float32Array(rowsCount * cols * 3);
  const shaftUvs = new Float32Array(rowsCount * cols * 2);
  const shaftColors = new Float32Array(rowsCount * cols * 3);

  // Per-ring, per-segment rock jitter (same at seam i=0 and i=segments)
  const ringJitter = rings.map((ring) => {
    const arr = new Float32Array(segments);
    for (let i = 0; i < segments; i++) {
      arr[i] = ring.jitter ? (rng() - 0.5) * 2 * ring.jitter : 0;
    }
    return arr;
  });

  for (let ri = 0; ri < rowsCount; ri++) {
    const ring = rings[ri];
    for (let ci = 0; ci < cols; ci++) {
      const idx = ri * cols + ci;
      const segIdx = ci % segments;
      const pt = contour[segIdx];
      const sc = ring.scale + ringJitter[ri][segIdx];
      const lx = pt.x * sc;
      const lz = -pt.y * sc;

      shaftPositions[idx * 3]     = lx;
      shaftPositions[idx * 3 + 1] = ring.y;
      shaftPositions[idx * 3 + 2] = lz;

      shaftUvs[idx * 2]     = (perim[ci] / totalPerim) * 2.0;
      shaftUvs[idx * 2 + 1] = -ring.y / WALL_H;

      const s = ring.shade * (0.92 + (segIdx % 3) * 0.04);
      shaftColors[idx * 3]     = s;
      shaftColors[idx * 3 + 1] = s * 0.98;
      shaftColors[idx * 3 + 2] = s * 0.95;
    }
  }

  const shaftIndices = [];
  for (let ri = 0; ri < rowsCount - 1; ri++) {
    for (let ci = 0; ci < segments; ci++) {
      const v0 = ri * cols + ci;
      const v1 = ri * cols + ci + 1;
      const v2 = (ri + 1) * cols + ci + 1;
      const v3 = (ri + 1) * cols + ci;
      // Inward-facing winding
      shaftIndices.push(v0, v1, v2, v0, v2, v3);
    }
  }

  const shaftGeo = new THREE.BufferGeometry();
  shaftGeo.setAttribute('position', new THREE.BufferAttribute(shaftPositions, 3));
  shaftGeo.setAttribute('uv', new THREE.BufferAttribute(shaftUvs, 2));
  shaftGeo.setAttribute('uv1', new THREE.BufferAttribute(shaftUvs.slice(), 2));
  shaftGeo.setAttribute('color', new THREE.BufferAttribute(shaftColors, 3));
  shaftGeo.setIndex(shaftIndices);
  shaftGeo.computeVertexNormals();

  const shaftMesh = new THREE.Mesh(shaftGeo, pitShaftMat);
  shaftMesh.receiveShadow = true;
  group.add(shaftMesh);

  // Pitch-black floor cap at bottom of shaft so no background ever shows through
  const bottomCapGeo = new THREE.CircleGeometry(1.05, 16);
  const bottomCap = new THREE.Mesh(bottomCapGeo, blackWallMat);
  bottomCap.rotation.set(-Math.PI / 2, 0, 0);
  bottomCap.position.y = -3.78;
  group.add(bottomCap);

  // 4. Scattered 3D broken flagstones & rubble chunks around the rim
  const chunkGeo = new THREE.DodecahedronGeometry(1, 0);
  chunkGeo.setAttribute('uv1', chunkGeo.attributes.uv);

  const rubbleCount = 13;
  for (let i = 0; i < rubbleCount; i++) {
    const segIdx = Math.floor((i / rubbleCount) * segments + rng() * 1.5) % segments;
    const pt = contour[segIdx];
    const isSlab = i % 3 !== 2; // mix of flat broken flagstones and chunky pebbles
    const radialOffset = isSlab ? (0.04 + rng() * 0.11) : (0.10 + rng() * 0.16);
    const dist = pt.rad + radialOffset;
    const rx = Math.max(-0.88, Math.min(0.88, Math.cos(pt.theta) * dist));
    const rz = Math.max(-0.88, Math.min(0.88, -Math.sin(pt.theta) * dist));

    const sx = isSlab ? (0.09 + rng() * 0.08) : (0.045 + rng() * 0.045);
    const sz = isSlab ? (0.07 + rng() * 0.07) : (0.04 + rng() * 0.04);
    const sy = isSlab ? (0.018 + rng() * 0.018) : (0.025 + rng() * 0.032);

    const chunk = new THREE.Mesh(chunkGeo, pitRubbleMat);
    chunk.scale.set(sx, sy, sz);
    chunk.position.set(rx, sy * 0.45, rz);

    // Orient along the rim and tilt slightly inward toward the pit
    const angleToCenter = Math.atan2(-rz, -rx);
    chunk.rotation.order = 'YXZ';
    chunk.rotation.y = angleToCenter + (rng() - 0.5) * 0.8;
    chunk.rotation.z = isSlab ? -(0.08 + rng() * 0.16) : (rng() - 0.5) * 0.4;
    chunk.rotation.x = (rng() - 0.5) * 0.25;
    chunk.receiveShadow = true;
    chunk.castShadow = true;
    group.add(chunk);
  }

  return group;
}

/**
 * Builds a jagged ceiling opening with an ascending stone shaft above a pit
 * ladder, mirroring createFloorHoleGroup so the ladder visibly leads up into
 * a shaft back to the floor above.
 */
function createCeilingHoleGroup(row, col, { offsetX = 0, offsetZ = 0 } = {}) {
  const group = new THREE.Group();
  const rng = mulberry32((row * 73856093) ^ (col * 19349663) ^ 0x51a7ce11);
  const half = CELL / 2;

  // Clamp the hole center so the jagged opening stays cleanly inside the tile
  // while still sitting directly over a wall-mounted ladder (e.g. offsetZ = -0.8).
  const baseRad = 0.50;
  const maxRad = 0.55;
  const maxCenterOffset = half - maxRad - 0.05; // 0.40
  const holeCx = Math.max(-maxCenterOffset, Math.min(maxCenterOffset, offsetX));
  const holeCz = Math.max(-maxCenterOffset, Math.min(maxCenterOffset, offsetZ));

  // 1. Organic jagged rim contour in shape space (x, y) — rotated +PI/2 around X
  // maps (x, y, 0) -> (x, 0, +y) with normal pointing straight down (-Y).
  const segments = 24;
  const contour = [];
  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const rawR = baseRad
      + Math.sin(theta * 3 + 0.9) * 0.032
      + Math.cos(theta * 5 - 0.5) * 0.024
      + (rng() - 0.5) * 0.04;
    const rad = Math.max(0.44, Math.min(maxRad, rawR));
    contour.push({
      x: holeCx + Math.cos(theta) * rad,
      y: holeCz + Math.sin(theta) * rad,
      dx: Math.cos(theta) * rad,
      dy: Math.sin(theta) * rad,
    });
  }

  // 2. Seamless ceiling surround with jagged cutout (matches adjacent ceilIM tiles)
  const shape = new THREE.Shape();
  shape.moveTo(-half, -half);
  shape.lineTo(half, -half);
  shape.lineTo(half, half);
  shape.lineTo(-half, half);
  shape.closePath();

  const holePath = new THREE.Path();
  for (let i = segments - 1; i >= 0; i--) {
    const pt = contour[i];
    if (i === segments - 1) holePath.moveTo(pt.x, pt.y);
    else holePath.lineTo(pt.x, pt.y);
  }
  holePath.closePath();
  shape.holes.push(holePath);

  const surroundGeo = new THREE.ShapeGeometry(shape);
  const sPos = surroundGeo.attributes.position;
  const sUv = surroundGeo.attributes.uv;
  const vertCount = sPos.count;
  const uvVar = new Float32Array(vertCount * 3);
  const shade = new Float32Array(vertCount);
  for (let i = 0; i < vertCount; i++) {
    const vx = sPos.getX(i);
    const vy = sPos.getY(i);
    sUv.setXY(i, (vx + half) / CELL, (vy + half) / CELL);
    const onOuterEdge = Math.abs(vx) >= half - 1e-3 || Math.abs(vy) >= half - 1e-3;
    // Soft crumbled-edge AO darkening around the jagged rim
    shade[i] = onOuterEdge ? 1.0 : (0.58 + rng() * 0.08);
  }
  sUv.needsUpdate = true;
  surroundGeo.setAttribute('uv1', sUv.clone());
  surroundGeo.setAttribute('aUvVariation', new THREE.BufferAttribute(uvVar, 3));
  surroundGeo.setAttribute('aShade', new THREE.BufferAttribute(shade, 1));

  const surroundMesh = new THREE.Mesh(surroundGeo, ceilMat);
  surroundMesh.rotation.set(Math.PI / 2, 0, 0);
  surroundMesh.receiveShadow = true;
  group.add(surroundMesh);

  // 3. Multi-ring ascending stone shaft (inward-facing, rising above the ceiling)
  const rings = [
    { y: -0.002, scale: 1.00, shade: 0.62, jitter: 0.00 },
    { y:  0.14,  scale: 0.97, shade: 0.46, jitter: 0.022 }, // fractured ceiling lip
    { y:  0.42,  scale: 1.03, shade: 0.34, jitter: 0.032 },
    { y:  1.00,  scale: 1.05, shade: 0.22, jitter: 0.035 },
    { y:  1.80,  scale: 1.06, shade: 0.14, jitter: 0.030 },
    { y:  2.70,  scale: 1.08, shade: 0.08, jitter: 0.00 },
  ];

  const perim = new Float32Array(segments + 1);
  for (let i = 0; i < segments; i++) {
    const a = contour[i];
    const b = contour[(i + 1) % segments];
    perim[i + 1] = perim[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const totalPerim = perim[segments];

  const cols = segments + 1;
  const rowsCount = rings.length;
  const shaftPositions = new Float32Array(rowsCount * cols * 3);
  const shaftUvs = new Float32Array(rowsCount * cols * 2);
  const shaftColors = new Float32Array(rowsCount * cols * 3);

  const ringJitter = rings.map((ring) => {
    const arr = new Float32Array(segments);
    for (let i = 0; i < segments; i++) {
      arr[i] = ring.jitter ? (rng() - 0.5) * 2 * ring.jitter : 0;
    }
    return arr;
  });

  for (let ri = 0; ri < rowsCount; ri++) {
    const ring = rings[ri];
    for (let ci = 0; ci < cols; ci++) {
      const idx = ri * cols + ci;
      const segIdx = ci % segments;
      const pt = contour[segIdx];
      const sc = ring.scale + ringJitter[ri][segIdx];
      const lx = holeCx + pt.dx * sc;
      const lz = holeCz + pt.dy * sc;

      shaftPositions[idx * 3]     = lx;
      shaftPositions[idx * 3 + 1] = ring.y;
      shaftPositions[idx * 3 + 2] = lz;

      shaftUvs[idx * 2]     = (perim[ci] / totalPerim) * 2.0;
      shaftUvs[idx * 2 + 1] = ring.y / WALL_H;

      const s = ring.shade * (0.92 + (segIdx % 3) * 0.04);
      shaftColors[idx * 3]     = s;
      shaftColors[idx * 3 + 1] = s * 0.96;
      shaftColors[idx * 3 + 2] = s * 0.90;
    }
  }

  const shaftIndices = [];
  for (let ri = 0; ri < rowsCount - 1; ri++) {
    for (let ci = 0; ci < segments; ci++) {
      const v0 = ri * cols + ci;
      const v1 = ri * cols + ci + 1;
      const v2 = (ri + 1) * cols + ci + 1;
      const v3 = (ri + 1) * cols + ci;
      // Inward-facing winding for ascending shaft viewed from below
      shaftIndices.push(v0, v1, v2, v0, v2, v3);
    }
  }

  const shaftGeo = new THREE.BufferGeometry();
  shaftGeo.setAttribute('position', new THREE.BufferAttribute(shaftPositions, 3));
  shaftGeo.setAttribute('uv', new THREE.BufferAttribute(shaftUvs, 2));
  shaftGeo.setAttribute('uv1', new THREE.BufferAttribute(shaftUvs.slice(), 2));
  shaftGeo.setAttribute('color', new THREE.BufferAttribute(shaftColors, 3));
  shaftGeo.setIndex(shaftIndices);
  shaftGeo.computeVertexNormals();

  const shaftMesh = new THREE.Mesh(shaftGeo, pitShaftMat);
  shaftMesh.receiveShadow = true;
  group.add(shaftMesh);

  // Dark cap at the top of the shaft so no empty sky/background shows through
  const topCapGeo = new THREE.CircleGeometry(0.75, 16);
  const topCap = new THREE.Mesh(topCapGeo, blackWallMat);
  topCap.rotation.set(Math.PI / 2, 0, 0);
  topCap.position.set(holeCx, 2.68, holeCz);
  group.add(topCap);

  return group;
}

/**
 * Punches a ceiling hole in the cell at (row, col), hiding its flat ceiling
 * instance in buildLevel's ceilIM and mounting a jagged ceiling opening +
 * ascending stone shaft into `scene`.
 */
export function addCeilingHole(scene, row, col, { offsetX = 0, offsetZ = 0 } = {}) {
  const key = `${row},${col}`;
  _overriddenCeilCells.add(key);

  if (_currentCeilIM && _ceilInstanceIndex.has(key)) {
    const idx = _ceilInstanceIndex.get(key);
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    _currentCeilIM.setMatrixAt(idx, zeroMat);
    _currentCeilIM.instanceMatrix.needsUpdate = true;
  }

  const holeGroup = createCeilingHoleGroup(row, col, { offsetX, offsetZ });
  holeGroup.position.set(col * CELL, WALL_H, row * CELL);
  holeGroup.userData.isCeilingHole = true;
  scene.add(holeGroup);
  return holeGroup;
}

// ── Element floor registry ────────────────────────────────────────────────
// Each entry in element-floors.json maps a cell id to a tinted overlay tile
// that ticks elemental damage. To add a new one (e.g. acid, holy) just add a
// JSON entry — the material is built here and the damage tick in main.js
// loops over the same registry.
const _elementFloorMatByCell = {};
for (const [, def] of Object.entries(ELEMENT_FLOORS)) {
  const tex = textureLoader.load(asset(def.texture));
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  // Soft radial alpha fade so the tile blends into surrounding floor instead
  // of forming a hard square. Distance is measured from tile centre in UV space.
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      [
        '#include <map_fragment>',
        'float efR = length(vMapUv - vec2(0.5));',
        'float efMask = 1.0 - smoothstep(0.28, 0.5, efR);',
        'diffuseColor.a *= efMask;',
      ].join('\n')
    );
  };
  _elementFloorMatByCell[def.cell] = mat;
}

const wallGeo = new THREE.BoxGeometry(CELL, WALL_H, CELL);
wallGeo.setAttribute('uv1', wallGeo.attributes.uv);
const tileGeo = new THREE.PlaneGeometry(CELL, CELL);
tileGeo.setAttribute('uv1', tileGeo.attributes.uv);

// ─────────────────────────────────────────────
//  LEVEL BUILDER
// ─────────────────────────────────────────────
export function findCell(type) {
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (dungeonMap[row][col] === type) return { row, col };
    }
  }
  return { row: 1, col: 1 };
}

export function isPassable(row, col) {
  if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return false;
  const cell = dungeonMap[row][col];
  if (cell === CELL_FLOOR || cell === CELL_START || cell === CELL_EXIT || cell === CELL_HOLE || cell === CELL_STAIRS_UP) return true;
  // Bridge is walkable; chasm is walkable too so the party can step off and fall.
  if (cell === CELL_BRIDGE || cell === CELL_CHASM) return true;
  return _elementFloorMatByCell[cell] !== undefined;
}

export function cellToWorld(row, col) {
  return { x: col * CELL, y: WALL_H * 0.4, z: row * CELL };
}

let currentMapMeshes = [];

/**
 * Look up the cell id for an element-floor entry by its `element` field
 * (e.g. "fire" → the lava entry's cell id). Returns null if no entry matches.
 * Lets gameplay code reference floors by element name rather than the
 * registry's internal key.
 */
export function elementFloorCellId(elementName) {
  for (const [, def] of Object.entries(ELEMENT_FLOORS)) {
    if (def.element === elementName) return def.cell;
  }
  return null;
}

/**
 * Spawn an element-floor tile at runtime (e.g. a Crow Wizard's Flaming Floor).
 *
 * Mutates `dungeonMap[row][col]` to the given cell id and adds the visual
 * overlay tile to the scene. The mesh is tracked in `currentMapMeshes` so it
 * gets cleaned up the next time `buildLevel` runs.
 *
 * Idempotent: if the target cell is already this element floor, the function
 * is a no-op (used by save-restore paths where dungeonMap may still hold the
 * mutation in-session). Refuses to overwrite walls or non-floor structural
 * cells — only `CELL_FLOOR` and existing element floors are valid targets.
 *
 * Returns true if a tile was spawned (or was already present), false if the
 * target cell was not a valid floor to convert.
 */
export function spawnElementFloorAt(scene, row, col, cellId) {
  if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return false;
  const existing = dungeonMap[row][col];
  if (existing === cellId) return true; // already mutated this session
  // Only convert ordinary floor tiles (avoid stomping start/exit/holes/walls)
  if (existing !== CELL_FLOOR) return false;
  const mat = _elementFloorMatByCell[cellId];
  if (!mat) return false;
  dungeonMap[row][col] = cellId;
  const tile = new THREE.Mesh(tileGeo, mat);
  tile.rotation.set(-Math.PI / 2, 0, 0);
  tile.position.set(col * CELL, 0.012, row * CELL);
  scene.add(tile);
  currentMapMeshes.push(tile);
  return true;
}

// ─────────────────────────────────────────────
//  FLOOR ZONE REGISTRY
// ─────────────────────────────────────────────
const _floorZoneMap = {};

export function registerFloorZoneCells(cells, zoneType) {
  for (const [r, c] of cells) _floorZoneMap[`${r},${c}`] = zoneType;
}

export function getFloorZoneAtCell(r, c) {
  return _floorZoneMap[`${r},${c}`] ?? null;
}

export function buildLevel(scene) {
  currentMapMeshes.forEach((mesh) => {
    scene.remove(mesh);
    // Only dispose per-level cloned InstancedMesh geometries explicitly owned by buildLevel;
    // never dispose shared base geometries (wallGeo/tileGeo) or cached PBR materials.
    if (mesh.userData?._ownedGeometry && mesh.geometry) {
      mesh.geometry.dispose();
    }
  });
  currentMapMeshes = [];
  // Clear floor zone registry and themed-zone override trackers for the new level
  for (const k of Object.keys(_floorZoneMap)) delete _floorZoneMap[k];
  _overriddenFloorCells.clear();
  _overriddenCeilCells.clear();
  _overriddenWallBoxes.clear();
  _overriddenWallFaces.clear();
  _ceilInstanceIndex.clear();
  _currentCeilIM = null;
  for (const d of _ceilingSlimeDrips) {
    if (d.splashMat) d.splashMat.dispose();
  }
  _ceilingSlimeDrips.length = 0;
  clearAmbientFx(scene);

  let wallCount = 0, blackWallCount = 0, floorCount = 0, ceilCount = 0;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const cell = dungeonMap[row][col];
      if (cell === CELL_WALL) wallCount++;
      else if (cell === CELL_BLACK_WALL) blackWallCount++;
      else if (cell === CELL_CHASM) { /* void — no floor, ceiling or wall */ }
      else if (cell === CELL_BRIDGE) floorCount++;     // open-air walkway: floor, no ceiling
      else if (cell === CELL_HOLE) ceilCount++;        // hole: ceiling, no floor
      else { floorCount++; ceilCount++; }
    }
  }
  // Count extra boundary walls needed — one for each direction a floor/non-wall
  // cell touches the map edge, so the player never sees through to a black void.
  let boundaryWallCount = 0;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const cell = dungeonMap[row][col];
      // Chasm void gets no boundary wall — its edge should read as open black.
      if (cell === CELL_WALL || cell === CELL_BLACK_WALL || cell === CELL_CHASM) continue;
      if (col === 0) boundaryWallCount++;
      if (col === COLS - 1) boundaryWallCount++;
      if (row === 0) boundaryWallCount++;
      if (row === ROWS - 1) boundaryWallCount++;
    }
  }
  wallCount += boundaryWallCount;

  const rng = mulberry32(0xa117e45);

  const createIMAttributes = (count, { shadeMin = 0.85, shadeRange = 0.3 } = {}) => {
    const uvVar = new Float32Array(count * 3);
    const shade = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      uvVar[i * 3] = rng(); uvVar[i * 3 + 1] = rng();
      shade[i] = shadeMin + rng() * shadeRange;
    }
    return { uvVar, shade };
  };

  const applyAttrs = (geo, attrs) => {
    geo.setAttribute('aUvVariation', new THREE.InstancedBufferAttribute(attrs.uvVar, 3));
    geo.setAttribute('aShade', new THREE.InstancedBufferAttribute(attrs.shade, 1));
  };

  // Walls — no random UV offset so seamless texture tiles correctly across adjacent blocks,
  // and tight per-instance shade so world-space shader weathering drives variation without tile seams.
  const wGeo = wallGeo.clone();
  const wAttrs = createIMAttributes(wallCount, { shadeMin: 0.95, shadeRange: 0.10 });
  wAttrs.uvVar.fill(0);
  applyAttrs(wGeo, wAttrs);
  const wallIM = new THREE.InstancedMesh(wGeo, wallMat, wallCount);
  wallIM.userData._ownedGeometry = true;
  wallIM.castShadow = true; wallIM.receiveShadow = true;

  const blackWallIM = new THREE.InstancedMesh(wallGeo, blackWallMat, blackWallCount);

  // Floors
  const fGeo = tileGeo.clone();
  applyAttrs(fGeo, createIMAttributes(floorCount));
  const floorIM = new THREE.InstancedMesh(fGeo, floorMat, floorCount);
  floorIM.userData._ownedGeometry = true;
  floorIM.receiveShadow = true;

  // Ceilings — no random UV offset so seamless texture tiles correctly across adjacent tiles
  const cGeo = tileGeo.clone();
  const cAttrs = createIMAttributes(ceilCount);
  cAttrs.uvVar.fill(0);
  applyAttrs(cGeo, cAttrs);
  const ceilIM = new THREE.InstancedMesh(cGeo, ceilMat, ceilCount);
  ceilIM.userData._ownedGeometry = true;
  ceilIM.receiveShadow = true;

  const dummy = new THREE.Object3D();
  let wI = 0, bwI = 0, fI = 0, cI = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = dungeonMap[r][c];
      const wx = c * CELL, wz = r * CELL;
      if (cell === CELL_WALL) {
        dummy.position.set(wx, WALL_H / 2, wz); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        wallIM.setMatrixAt(wI++, dummy.matrix);
      } else if (cell === CELL_BLACK_WALL) {
        dummy.position.set(wx, WALL_H / 2, wz); dummy.updateMatrix();
        blackWallIM.setMatrixAt(bwI++, dummy.matrix);
      } else if (cell === CELL_CHASM) {
        // Open void — render nothing so the surroundings read as black.
      } else {
        // Ceiling for everything except the open-air bridge.
        if (cell !== CELL_BRIDGE) {
          dummy.position.set(wx, WALL_H, wz); dummy.rotation.set(Math.PI / 2, 0, 0); dummy.updateMatrix();
          _ceilInstanceIndex.set(`${r},${c}`, cI);
          ceilIM.setMatrixAt(cI++, dummy.matrix);
        }
        if (cell !== CELL_HOLE) {
          dummy.position.set(wx, 0, wz); dummy.rotation.set(-Math.PI / 2, 0, 0); dummy.updateMatrix();
          floorIM.setMatrixAt(fI++, dummy.matrix);
        } else {
          const holeGroup = createFloorHoleGroup(r, c);
          holeGroup.position.set(wx, 0, wz);
          scene.add(holeGroup); currentMapMeshes.push(holeGroup);
        }
        const elemMat = _elementFloorMatByCell[cell];
        if (elemMat) {
          const tile = new THREE.Mesh(tileGeo, elemMat);
          tile.rotation.set(-Math.PI / 2, 0, 0);
          tile.position.set(wx, 0.012, wz);
          scene.add(tile); currentMapMeshes.push(tile);
        }
      }
    }
  }

  // Place boundary walls just outside the map edge for any floor cell that
  // touches the border, giving them the same stone texture as interior walls.
  dummy.rotation.set(0, 0, 0);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = dungeonMap[r][c];
      if (cell === CELL_WALL || cell === CELL_BLACK_WALL || cell === CELL_CHASM) continue;
      if (c === 0) {
        dummy.position.set(-CELL, WALL_H / 2, r * CELL); dummy.updateMatrix();
        wallIM.setMatrixAt(wI++, dummy.matrix);
      }
      if (c === COLS - 1) {
        dummy.position.set(COLS * CELL, WALL_H / 2, r * CELL); dummy.updateMatrix();
        wallIM.setMatrixAt(wI++, dummy.matrix);
      }
      if (r === 0) {
        dummy.position.set(c * CELL, WALL_H / 2, -CELL); dummy.updateMatrix();
        wallIM.setMatrixAt(wI++, dummy.matrix);
      }
      if (r === ROWS - 1) {
        dummy.position.set(c * CELL, WALL_H / 2, ROWS * CELL); dummy.updateMatrix();
        wallIM.setMatrixAt(wI++, dummy.matrix);
      }
    }
  }

  wallIM.instanceMatrix.needsUpdate = true;
  blackWallIM.instanceMatrix.needsUpdate = true;
  floorIM.instanceMatrix.needsUpdate = true;
  ceilIM.instanceMatrix.needsUpdate = true;

  scene.add(wallIM); currentMapMeshes.push(wallIM);
  scene.add(blackWallIM); currentMapMeshes.push(blackWallIM);
  scene.add(floorIM); currentMapMeshes.push(floorIM);
  scene.add(ceilIM); currentMapMeshes.push(ceilIM);
  _currentCeilIM = ceilIM;

  // Sparse zone atmosphere for native map cells (lava embers & chasm bridge abyssal wisps)
  const lavaCells = [];
  const bridgeCells = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const cell = dungeonMap[row][col];
      if (cell === CELL_LAVA) lavaCells.push([row, col]);
      else if (cell === CELL_BRIDGE) bridgeCells.push([row, col]);
    }
  }
  if (lavaCells.length > 0) addFlameZoneAtmosphere(scene, lavaCells);
  if (bridgeCells.length > 0) addChasmBridgeAtmosphere(scene, bridgeCells);
}

let _currentCeilIM = null;
const _ceilInstanceIndex = new Map();
const _overriddenFloorCells = new Set();
const _overriddenCeilCells = new Set();
const _overriddenWallBoxes = new Set();
const _overriddenWallFaces = new Set();

export function buildTextureZone(scene, wallCells, floorCells, wallTexPath, floorTexPath) {
  const wM = createPbrSurfaceMaterial(wallTexPath, {
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  let fM = null;
  if (floorCells && floorCells.length > 0 && floorTexPath) {
    fM = createPbrSurfaceMaterial(floorTexPath);
  }

  for (const [r, c] of wallCells) {
    _overriddenWallBoxes.add(`${r},${c}`);
    const m = new THREE.Mesh(wallGeo, wM);
    m.castShadow = true;
    m.receiveShadow = true;
    m.position.set(c * CELL, WALL_H / 2, r * CELL);
    scene.add(m); currentMapMeshes.push(m);
  }
  if (fM) for (const [r, c] of floorCells) {
    _overriddenFloorCells.add(`${r},${c}`);
    const m = new THREE.Mesh(tileGeo, fM);
    m.receiveShadow = true;
    m.rotation.set(-Math.PI / 2, 0, 0);
    m.position.set(c * CELL, 0.002, r * CELL);
    scene.add(m); currentMapMeshes.push(m);
  }
}

const _blendedZoneMatCache = new Map();

/**
 * Create (or reuse) a PBR zone material that organically feathers its alpha along
 * specified UV edges (fadeX0, fadeX1, fadeY0, fadeY1) using world-space noise so
 * themed zones (like Level 1's fungal area) blend smoothly into normal dungeon stone
 * instead of ending in a razor-sharp straight line.
 */
function createEdgeBlendedZoneMaterial(texPath, extraOpts, fadeX0, fadeX1, fadeY0, fadeY1) {
  const maskKey = `${fadeX0 ? 1 : 0}${fadeX1 ? 1 : 0}${fadeY0 ? 1 : 0}${fadeY1 ? 1 : 0}`;
  if (maskKey === '0000') return createPbrSurfaceMaterial(texPath, extraOpts);

  const cacheKey = `${texPath}|${maskKey}|${JSON.stringify(extraOpts)}`;
  if (_blendedZoneMatCache.has(cacheKey)) return _blendedZoneMatCache.get(cacheKey);

  const mat = createPbrSurfaceMaterial(
    texPath,
    {
      ...extraOpts,
      transparent: true,
      depthWrite: false,
    },
    { cache: false }
  );

  mat.customProgramCacheKey = () => `zone-edge-blend-v1-${maskKey}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uEdgeFade = {
      value: new THREE.Vector4(fadeX0 ? 1 : 0, fadeX1 ? 1 : 0, fadeY0 ? 1 : 0, fadeY1 ? 1 : 0),
    };

    shader.vertexShader = shader.vertexShader.replace(
      'void main() {',
      [
        'varying vec3 vZoneWPos;',
        'varying vec2 vZoneUv;',
        'void main() {',
        '  vZoneUv = uv;',
      ].join('\n')
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      [
        '#include <begin_vertex>',
        'vZoneWPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;',
      ].join('\n')
    );

    shader.fragmentShader = [
      'uniform vec4 uEdgeFade;',
      'varying vec3 vZoneWPos;',
      'varying vec2 vZoneUv;',
      VAR_NOISE_GLSL,
    ].join('\n') + '\n' + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      [
        '#include <map_fragment>',
        '{',
        '  float zN = varFbm3(vZoneWPos * 1.45 + vec3(9.1, 3.7, 15.3));',
        '  float edgeJitter = (zN - 0.5) * 0.34;',
        '  float alphaMask = 1.0;',
        '  if (uEdgeFade.x > 0.5) alphaMask *= smoothstep(0.02, 0.56, vZoneUv.x + edgeJitter);',
        '  if (uEdgeFade.y > 0.5) alphaMask *= smoothstep(0.02, 0.56, (1.0 - vZoneUv.x) + edgeJitter);',
        '  if (uEdgeFade.z > 0.5) alphaMask *= smoothstep(0.02, 0.56, vZoneUv.y + edgeJitter);',
        '  if (uEdgeFade.w > 0.5) alphaMask *= smoothstep(0.02, 0.56, (1.0 - vZoneUv.y) + edgeJitter);',
        '  diffuseColor.a *= alphaMask;',
        '  if (diffuseColor.a < 0.01) discard;',
        '}',
      ].join('\n')
    );
  };

  _blendedZoneMatCache.set(cacheKey, mat);
  return mat;
}

export function buildFloorZone(scene, floorCells, texPath, zoneType = null, { blendEdges = false } = {}) {
  const cellSet = blendEdges ? new Set(floorCells.map(([r, c]) => `${r},${c}`)) : null;
  const isOpenNonZone = (r, c) => {
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
    if (cellSet.has(`${r},${c}`)) return false;
    const v = dungeonMap[r][c];
    return v !== CELL_WALL && v !== CELL_BLACK_WALL && v !== CELL_CHASM;
  };

  const baseMat = blendEdges ? null : createPbrSurfaceMaterial(texPath);

  for (const [r, c] of floorCells) {
    _overriddenFloorCells.add(`${r},${c}`);
    let mat = baseMat;
    if (blendEdges) {
      // PlaneGeometry rotated -PI/2 around X: uv.x=0 is West, uv.x=1 is East, uv.y=0 is South, uv.y=1 is North
      const fadeW = isOpenNonZone(r, c - 1);
      const fadeE = isOpenNonZone(r, c + 1);
      const fadeS = isOpenNonZone(r + 1, c);
      const fadeN = isOpenNonZone(r - 1, c);
      mat = createEdgeBlendedZoneMaterial(texPath, {}, fadeW, fadeE, fadeS, fadeN);
    }
    const tile = new THREE.Mesh(tileGeo, mat);
    tile.receiveShadow = true;
    tile.rotation.set(-Math.PI / 2, 0, 0);
    tile.position.set(c * CELL, 0.005, r * CELL);
    scene.add(tile); currentMapMeshes.push(tile);
  }
  if (zoneType) registerFloorZoneCells(floorCells, zoneType);
  if (texPath) {
    const lower = texPath.toLowerCase();
    if (lower.includes('swamp-floor')) addSwampZoneAtmosphere(scene, floorCells);
    else if (lower.includes('fungal-floor')) addFungalZoneAtmosphere(scene, floorCells);
  }
}

export function buildCeilingZone(scene, floorCells, texPath, { blendEdges = false } = {}) {
  const baseOpts = { metalness: 0.08 };
  const cellSet = blendEdges ? new Set(floorCells.map(([r, c]) => `${r},${c}`)) : null;
  const isOpenNonZone = (r, c) => {
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
    if (cellSet.has(`${r},${c}`)) return false;
    const v = dungeonMap[r][c];
    return v !== CELL_WALL && v !== CELL_BLACK_WALL && v !== CELL_CHASM && v !== CELL_BRIDGE;
  };

  const baseMat = blendEdges ? null : createPbrSurfaceMaterial(texPath, baseOpts);

  for (const [r, c] of floorCells) {
    _overriddenCeilCells.add(`${r},${c}`);
    let mat = baseMat;
    if (blendEdges) {
      // PlaneGeometry rotated +PI/2 around X: uv.x=0 is West, uv.x=1 is East, uv.y=0 is North, uv.y=1 is South
      const fadeW = isOpenNonZone(r, c - 1);
      const fadeE = isOpenNonZone(r, c + 1);
      const fadeN = isOpenNonZone(r - 1, c);
      const fadeS = isOpenNonZone(r + 1, c);
      mat = createEdgeBlendedZoneMaterial(texPath, baseOpts, fadeW, fadeE, fadeN, fadeS);
    }
    const tile = new THREE.Mesh(tileGeo, mat);
    tile.receiveShadow = true;
    tile.rotation.set(Math.PI / 2, 0, 0);
    tile.position.set(c * CELL, WALL_H - 0.005, r * CELL);
    scene.add(tile); currentMapMeshes.push(tile);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  3D HANGING TENDRILS & ANIMATED FALLING DROPLETS FOR CEILING HOLES (SLIME & WATER)
// ─────────────────────────────────────────────────────────────────────────────
const _ceilingSlimeDrips = [];

let _slimeTendrilGeo = null;
let _slimeDropGeo = null;
let _slimeSplashGeo = null;
let _slimeDripMat = null;
let _waterDripMat = null;

function _ensureSlimeDripAssets() {
  if (_slimeTendrilGeo) return;
  // Tapered cone pointing straight down from y = 0 to y = -1
  _slimeTendrilGeo = new THREE.ConeGeometry(0.032, 1, 6);
  _slimeTendrilGeo.rotateX(Math.PI);
  _slimeTendrilGeo.translate(0, -0.5, 0);

  _slimeDropGeo = new THREE.SphereGeometry(0.026, 7, 6);

  _slimeSplashGeo = new THREE.CircleGeometry(0.075, 10);
  _slimeSplashGeo.rotateX(-Math.PI / 2);

  _slimeDripMat = new THREE.MeshStandardMaterial({
    color: 0x4ea836,
    emissive: 0x163d12,
    emissiveIntensity: 0.48,
    roughness: 0.14,
    metalness: 0.05,
    transparent: true,
    opacity: 0.84,
  });

  _waterDripMat = new THREE.MeshStandardMaterial({
    color: 0x1a2c3b,
    emissive: 0x0a1520,
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.18,
    transparent: true,
    opacity: 0.80,
  });
}

function _addCeilingDrips(scene, holeCells, style = 'slime') {
  if (!holeCells || holeCells.length === 0) return;
  _ensureSlimeDripAssets();

  const isWater = style === 'water';
  const baseMat = isWater ? _waterDripMat : _slimeDripMat;

  for (const [r, c] of holeCells) {
    const group = new THREE.Group();
    const wx = c * CELL;
    const wz = r * CELL;
    group.position.set(wx, WALL_H - 0.008, wz);

    // Deterministic per-cell PRNG so tendrils & timing vary organically across holes
    let s = ((r * 73856093) ^ (c * 19349663) ^ (isWater ? 0x77a7e2 : 0x511a3)) >>> 0;
    const nextRand = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };

    const tendrilTips = [];
    const tendrilCount = isWater ? 3 : 5;
    for (let i = 0; i < tendrilCount; i++) {
      const angle = (i / tendrilCount) * Math.PI * 2 + (nextRand() - 0.5) * 0.55;
      const rad = isWater ? (0.14 + nextRand() * 0.12) : (0.24 + nextRand() * 0.14);
      const tx = Math.cos(angle) * rad;
      const tz = Math.sin(angle) * rad;
      const len = isWater ? (0.06 + nextRand() * 0.09) : (0.14 + nextRand() * 0.22);
      const widthScale = isWater ? (0.42 + nextRand() * 0.30) : (0.75 + nextRand() * 0.65);

      const tendril = new THREE.Mesh(_slimeTendrilGeo, baseMat);
      tendril.position.set(tx, 0, tz);
      tendril.scale.set(widthScale, len, widthScale);
      tendril.userData.noAO = true;
      group.add(tendril);
      tendrilTips.push({ x: tx, z: tz, len });
    }

    // Animated falling droplets (2 per slime hole, 1-2 per dark water leak)
    const dropCount = isWater ? (nextRand() < 0.45 ? 2 : 1) : 2;
    for (let d = 0; d < dropCount; d++) {
      const tip = tendrilTips[(d * 2) % tendrilTips.length];
      const drop = new THREE.Mesh(_slimeDropGeo, baseMat);
      drop.userData.noAO = true;
      drop.position.set(tip.x, -tip.len, tip.z);
      group.add(drop);

      const splashMat = baseMat.clone();
      splashMat.opacity = 0;
      splashMat.depthWrite = false;
      const splash = new THREE.Mesh(_slimeSplashGeo, splashMat);
      splash.userData.noAO = true;
      splash.position.set(tip.x, -(WALL_H - 0.022), tip.z);
      splash.visible = false;
      group.add(splash);

      const swellDuration = isWater ? (2.0 + nextRand() * 2.2) : (1.4 + nextRand() * 1.4);
      _ceilingSlimeDrips.push({
        style,
        wx: wx + tip.x,
        wz: wz + tip.z,
        drop,
        splash,
        splashMat,
        tipY: -tip.len,
        floorY: -(WALL_H - 0.022),
        phase: 'swell',
        timer: nextRand() * swellDuration,
        swellDuration,
        vy: 0,
      });
    }

    scene.add(group);
    currentMapMeshes.push(group);
  }
}

export function addCeilingSlimeDrips(scene, holeCells) {
  _addCeilingDrips(scene, holeCells, 'slime');
}

export function addCeilingWaterDrips(scene, holeCells) {
  _addCeilingDrips(scene, holeCells, 'water');
}

const WATER_DRIP_SOUND_MAX_DIST = CELL * 3.5;

export function updateMapEffects(dt, camera = null) {
  updateAmbientFx(dt, camera);
  if (_ceilingSlimeDrips.length === 0) return;
  const step = Math.min(dt, 0.1);

  for (let i = 0; i < _ceilingSlimeDrips.length; i++) {
    const d = _ceilingSlimeDrips[i];
    const isWater = d.style === 'water';
    if (d.phase === 'swell') {
      d.timer += step;
      const t = Math.min(1, d.timer / d.swellDuration);
      const baseScale = isWater ? 0.78 : 1.0;
      const s = (0.25 + 0.75 * t) * baseScale;
      d.drop.visible = true;
      d.drop.position.y = d.tipY - 0.02 * t;
      d.drop.scale.set(s, s * (1.0 + 0.55 * t), s);
      if (d.timer >= d.swellDuration) {
        d.phase = 'fall';
        d.vy = isWater ? 0.40 : 0.25;
      }
    } else if (d.phase === 'fall') {
      d.vy += (isWater ? 5.6 : 4.2) * step;
      d.drop.position.y -= d.vy * step;
      // Slight vertical stretch while falling
      const w = isWater ? 0.65 : 0.85;
      d.drop.scale.set(w, isWater ? 1.55 : 1.75, w);
      if (d.drop.position.y <= d.floorY) {
        d.drop.visible = false;
        d.phase = 'splash';
        d.timer = 0;
        d.splash.visible = true;
        d.splash.scale.setScalar(0.35);
        d.splashMat.opacity = isWater ? 0.48 : 0.55;

        // Play proximity water-drip sound when the party is close to a dark water leak
        if (isWater && camera?.position) {
          const dist = Math.hypot(camera.position.x - d.wx, camera.position.z - d.wz);
          if (dist < WATER_DRIP_SOUND_MAX_DIST) {
            const atten = Math.pow(1 - dist / WATER_DRIP_SOUND_MAX_DIST, 1.5);
            playWaterDripSound(0.28 * atten);
          }
        }
      }
    } else {
      d.timer += step;
      const dur = isWater ? 0.42 : 0.35;
      const t = Math.min(1, d.timer / dur);
      d.splash.scale.setScalar(0.35 + (isWater ? 1.45 : 1.15) * t);
      d.splashMat.opacity = (isWater ? 0.48 : 0.55) * (1 - t);
      if (t >= 1) {
        d.splash.visible = false;
        d.phase = 'swell';
        d.timer = 0;
        d.drop.position.y = d.tipY;
      }
    }
  }
}


export function buildInnerTextureZone(scene, floorCells, wallTexPath, { skipPortcullis = false, blendEdges = false } = {}) {
  const baseOpts = {
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  };
  const baseMat = blendEdges ? null : createPbrSurfaceMaterial(wallTexPath, baseOpts);
  const cellSet = blendEdges ? new Set(floorCells.map(([r, c]) => `${r},${c}`)) : null;

  const planeGeo = new THREE.PlaneGeometry(CELL, WALL_H);
  planeGeo.setAttribute('uv1', planeGeo.attributes.uv);

  const isWall = (r, c) => {
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return true;
    const cell = dungeonMap[r][c];
    if (skipPortcullis && cell === CELL_PORTCULLIS) return false;
    return cell === CELL_WALL || cell === CELL_BLACK_WALL || cell === CELL_PORTCULLIS;
  };

  // True when the neighboring cell along a wall continues outside the themed zone
  const isZoneBoundary = (nr, nc) => !cellSet.has(`${nr},${nc}`) && !isWall(nr, nc);

  for (const [r, c] of floorCells) {
    // North Wall (rotY=0: uv.x=0 is West, uv.x=1 is East)
    if (isWall(r - 1, c)) {
      _overriddenWallFaces.add(`${r},${c},N`);
      const mat = blendEdges
        ? createEdgeBlendedZoneMaterial(wallTexPath, baseOpts, isZoneBoundary(r, c - 1), isZoneBoundary(r, c + 1), false, false)
        : baseMat;
      const m = new THREE.Mesh(planeGeo, mat);
      m.receiveShadow = true;
      m.position.set(c * CELL, WALL_H / 2, (r - 0.5) * CELL + 0.01);
      m.rotation.set(0, 0, 0);
      scene.add(m); currentMapMeshes.push(m);
    }
    // South Wall (rotY=PI: uv.x=0 is East, uv.x=1 is West)
    if (isWall(r + 1, c)) {
      _overriddenWallFaces.add(`${r},${c},S`);
      const mat = blendEdges
        ? createEdgeBlendedZoneMaterial(wallTexPath, baseOpts, isZoneBoundary(r, c + 1), isZoneBoundary(r, c - 1), false, false)
        : baseMat;
      const m = new THREE.Mesh(planeGeo, mat);
      m.receiveShadow = true;
      m.position.set(c * CELL, WALL_H / 2, (r + 0.5) * CELL - 0.01);
      m.rotation.set(0, Math.PI, 0);
      scene.add(m); currentMapMeshes.push(m);
    }
    // West Wall (rotY=PI/2: uv.x=0 is South, uv.x=1 is North)
    if (isWall(r, c - 1)) {
      _overriddenWallFaces.add(`${r},${c},W`);
      const mat = blendEdges
        ? createEdgeBlendedZoneMaterial(wallTexPath, baseOpts, isZoneBoundary(r + 1, c), isZoneBoundary(r - 1, c), false, false)
        : baseMat;
      const m = new THREE.Mesh(planeGeo, mat);
      m.receiveShadow = true;
      m.position.set((c - 0.5) * CELL + 0.01, WALL_H / 2, r * CELL);
      m.rotation.set(0, Math.PI / 2, 0);
      scene.add(m); currentMapMeshes.push(m);
    }
    // East Wall (rotY=-PI/2: uv.x=0 is North, uv.x=1 is South)
    if (isWall(r, c + 1)) {
      _overriddenWallFaces.add(`${r},${c},E`);
      const mat = blendEdges
        ? createEdgeBlendedZoneMaterial(wallTexPath, baseOpts, isZoneBoundary(r - 1, c), isZoneBoundary(r + 1, c), false, false)
        : baseMat;
      const m = new THREE.Mesh(planeGeo, mat);
      m.receiveShadow = true;
      m.position.set((c + 0.5) * CELL - 0.01, WALL_H / 2, r * CELL);
      m.rotation.set(0, -Math.PI / 2, 0);
      scene.add(m); currentMapMeshes.push(m);
    }
  }

  // Sparse zone-specific atmosphere tied to themed inner walls
  if (wallTexPath) {
    const lower = wallTexPath.toLowerCase();
    if (lower.includes('ice-wall')) addIceZoneAtmosphere(scene, floorCells);
    else if (lower.includes('flame-wall')) addFlameZoneAtmosphere(scene, floorCells);
    else if (lower.includes('fungus-wall')) addFungalZoneAtmosphere(scene, floorCells);
    else if (lower.includes('demon-wall')) addDemonZoneAtmosphere(scene, floorCells);
  }
}

const rareWallPlaneGeo = new THREE.PlaneGeometry(CELL, WALL_H);
rareWallPlaneGeo.setAttribute('uv1', rareWallPlaneGeo.attributes.uv);

/**
 * Sparsely scatter discrete rare visual-only floor, wall, and ceiling tiles across
 * any normal dungeon cells that still use the base stone textures (automatically
 * skipping all themed zones, holes, bridges, chasms, stairs, portals, and special cells).
 * Uses one InstancedMesh per rare texture for minimal draw calls and deterministic
 * placement per levelNum.
 */
export function buildRareDungeonTiles(scene, levelNum, {
  floorTextures = [],
  wallTextures = [],
  ceilTextures = [],
  waterDripCeilTexture = null,
  floorChance = 0.055,
  wallChance = 0.038,
  ceilChance = 0.055,
  waterDripChance = 0.05,
  waterDripMinSpacing = 8,
  minSpacing = 4,
} = {}) {
  const rng = mulberry32((((levelNum + 1) * 0x9e3779b1) ^ 0x51a7c3) >>> 0);
  const isTooClose = (chosen, r, c, dist) => {
    for (let i = 0; i < chosen.length; i++) {
      if (Math.max(Math.abs(chosen[i][0] - r), Math.abs(chosen[i][1] - c)) < dist) return true;
    }
    return false;
  };

  const dummy = new THREE.Object3D();

  // ── 1. Rare Floor Tiles ───────────────────────────────────────────────────
  if (floorTextures.length > 0) {
    const chosen = [];
    const buckets = floorTextures.map(() => []);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (dungeonMap[r][c] !== CELL_FLOOR) continue;
        if (_overriddenFloorCells.has(`${r},${c}`)) continue;
        if (rng() >= floorChance) continue;
        if (isTooClose(chosen, r, c, minSpacing)) continue;
        chosen.push([r, c]);
        const idx = Math.floor(rng() * floorTextures.length);
        buckets[idx].push([r, c]);
      }
    }
    buckets.forEach((cells, idx) => {
      if (cells.length === 0) return;
      const mat = createPbrSurfaceMaterial(floorTextures[idx], { roughness: 0.88, metalness: 0.04 });
      const im = new THREE.InstancedMesh(tileGeo, mat, cells.length);
      im.receiveShadow = true;
      for (let i = 0; i < cells.length; i++) {
        const [r, c] = cells[i];
        dummy.position.set(c * CELL, 0.004, r * CELL);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      scene.add(im); currentMapMeshes.push(im);
      const texLower = floorTextures[idx].toLowerCase();
      if (texLower.includes('floor1-grate')) addGrateMist(scene, cells);
    });
  }

  // ── 2. Rare Ceiling Tiles ─────────────────────────────────────────────────
  if (ceilTextures.length > 0) {
    const chosen = [];
    const buckets = ceilTextures.map(() => []);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (dungeonMap[r][c] !== CELL_FLOOR) continue;
        if (_overriddenCeilCells.has(`${r},${c}`)) continue;
        if (rng() >= ceilChance) continue;
        if (isTooClose(chosen, r, c, minSpacing)) continue;
        chosen.push([r, c]);
        const idx = Math.floor(rng() * ceilTextures.length);
        buckets[idx].push([r, c]);
      }
    }
    buckets.forEach((cells, idx) => {
      if (cells.length === 0) return;
      const mat = createPbrSurfaceMaterial(ceilTextures[idx], { roughness: 0.90, metalness: 0.10 });
      const im = new THREE.InstancedMesh(tileGeo, mat, cells.length);
      im.receiveShadow = true;
      for (let i = 0; i < cells.length; i++) {
        const [r, c] = cells[i];
        dummy.position.set(c * CELL, WALL_H - 0.004, r * CELL);
        dummy.rotation.set(Math.PI / 2, 0, 0);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      scene.add(im); currentMapMeshes.push(im);
      const texLower = ceilTextures[idx].toLowerCase();
      if (texLower.includes('ceiling-shaft') || texLower.includes('ceiling-root-hole')) {
        addShaftLightBeams(scene, cells);
      }
    });
    for (const [r, c] of chosen) _overriddenCeilCells.add(`${r},${c}`);
  }

  // ── 2b. Extra-Rare Dripping Dark-Water Ceiling Tiles ──────────────────────
  // Restrict to the middle of straight 1-wide corridors (at least 2 straight
  // corridor tiles on each side) so leaks never land in corners, doorways, or
  // next to portals.
  if (waterDripCeilTexture) {
    const isWallCell = (r, c) =>
      r < 0 || r >= ROWS || c < 0 || c >= COLS || dungeonMap[r][c] === CELL_WALL;
    const isFloorCell = (r, c) =>
      r >= 0 && r < ROWS && c >= 0 && c < COLS && dungeonMap[r][c] === CELL_FLOOR;
    const isStraightCorridorMid = (r, c) => {
      if (!isFloorCell(r, c)) return false;
      const ew = [-2, -1, 0, 1, 2].every(
        (d) => isFloorCell(r, c + d) && isWallCell(r - 1, c + d) && isWallCell(r + 1, c + d)
      );
      const ns = [-2, -1, 0, 1, 2].every(
        (d) => isFloorCell(r + d, c) && isWallCell(r + d, c - 1) && isWallCell(r + d, c + 1)
      );
      return ew || ns;
    };

    const waterRng = mulberry32((((levelNum + 1) * 0x85ebca6b) ^ 0x2d4f8a) >>> 0);
    const waterCells = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!isStraightCorridorMid(r, c)) continue;
        if (_overriddenCeilCells.has(`${r},${c}`)) continue;
        if (waterRng() >= waterDripChance) continue;
        if (isTooClose(waterCells, r, c, waterDripMinSpacing)) continue;
        waterCells.push([r, c]);
        _overriddenCeilCells.add(`${r},${c}`);
      }
    }
    if (waterCells.length > 0) {
      const mat = createPbrSurfaceMaterial(waterDripCeilTexture, { roughness: 0.78, metalness: 0.12 });
      const im = new THREE.InstancedMesh(tileGeo, mat, waterCells.length);
      im.receiveShadow = true;
      for (let i = 0; i < waterCells.length; i++) {
        const [r, c] = waterCells[i];
        dummy.position.set(c * CELL, WALL_H - 0.004, r * CELL);
        dummy.rotation.set(Math.PI / 2, 0, 0);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      scene.add(im); currentMapMeshes.push(im);
      addCeilingWaterDrips(scene, waterCells);
    }
  }

  // ── 3. Rare Wall Faces ────────────────────────────────────────────────────
  if (wallTextures.length > 0) {
    const chosen = [];
    const buckets = wallTextures.map(() => []);
    const dirs = [
      { key: 'N', dr: -1, dc: 0, rotY: 0,            ox: 0,                  oz: -0.5 * CELL + 0.008 },
      { key: 'S', dr:  1, dc: 0, rotY: Math.PI,      ox: 0,                  oz:  0.5 * CELL - 0.008 },
      { key: 'W', dr:  0, dc: -1, rotY: Math.PI / 2, ox: -0.5 * CELL + 0.008, oz: 0 },
      { key: 'E', dr:  0, dc:  1, rotY: -Math.PI / 2, ox:  0.5 * CELL - 0.008, oz: 0 },
    ];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (dungeonMap[r][c] !== CELL_FLOOR) continue;
        for (const d of dirs) {
          const wr = r + d.dr, wc = c + d.dc;
          if (wr < 0 || wr >= ROWS || wc < 0 || wc >= COLS) continue;
          if (dungeonMap[wr][wc] !== CELL_WALL) continue;
          if (_overriddenWallFaces.has(`${r},${c},${d.key}`)) continue;
          if (_overriddenWallBoxes.has(`${wr},${wc}`)) continue;
          if (rng() >= wallChance) continue;
          if (isTooClose(chosen, r, c, minSpacing)) continue;
          chosen.push([r, c]);
          const idx = Math.floor(rng() * wallTextures.length);
          buckets[idx].push({ r, c, d });
        }
      }
    }
    buckets.forEach((faces, idx) => {
      if (faces.length === 0) return;
      const mat = createPbrSurfaceMaterial(wallTextures[idx], {
        roughness: 0.90,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const im = new THREE.InstancedMesh(rareWallPlaneGeo, mat, faces.length);
      im.receiveShadow = true;
      for (let i = 0; i < faces.length; i++) {
        const { r, c, d } = faces[i];
        dummy.position.set(c * CELL + d.ox, WALL_H / 2, r * CELL + d.oz);
        dummy.rotation.set(0, d.rotY, 0);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      scene.add(im); currentMapMeshes.push(im);
      const texLower = wallTextures[idx].toLowerCase();
      if (texLower.includes('wall-vent')) addWallVentMist(scene, faces);
      else if (texLower.includes('wall-drain')) addWallDrainTrickles(scene, faces);
      else if (texLower.includes('wall-cracked')) addCrackedWallPebbles(scene, faces);
    });
  }
}

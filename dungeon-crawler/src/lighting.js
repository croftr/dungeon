import * as THREE from 'three';
import { WALL_H } from './map.js';
import { party } from './party.js';
import { skillsState } from './skills-state.js';

// ─────────────────────────────────────────────
//  LIGHTING SETUP
// ─────────────────────────────────────────────
export function initLighting(scene) {
  // Dim ambient so the torch feels meaningful
  const ambient = new THREE.AmbientLight(0x111122, 0.58);
  scene.add(ambient);

  // Primary torch — follows the camera each frame
  const torch = new THREE.PointLight(0xffcc99, 2.5, 8, 1.45);
  torch.castShadow = true;
  torch.shadow.mapSize.set(1024, 1024);
  torch.shadow.bias = -0.0018;
  torch.shadow.radius = 2.0;
  scene.add(torch);

  // Subtle cool fill to stop pitch-black areas being unreadable
  const fill = new THREE.PointLight(0x334455, 1.15, 12, 2);
  scene.add(fill);

  // Balanced hemisphere bounce for PBR surfaces across all levels
  const bounce = new THREE.HemisphereLight(0x4a5568, 0x3b2f24, 0.72);
  scene.add(bounce);

  return { ambient, torch, fill, bounce };
}

// Per-level palette. Keep shifts subtle — the torch is the dominant light.
// fog.near/far affect visibility distance; default is 2/12.
const DEFAULT_THEME = {
  ambient: 0x111122, ambientIntensity: 0.4,
  fog: 0x050505, fogNear: 2, fogFar: 12,
  fill: 0x334455,
};
const LEVEL_THEMES = {
  0: { ambient: 0x1a1612, ambientIntensity: 0.45, fog: 0x0a0805, fogNear: 2, fogFar: 13, fill: 0x4a3a2a }, // Starter — warm neutral
  1: DEFAULT_THEME,                                                                                         // Western Dungeon — default
  2: { ambient: 0x0a1428, ambientIntensity: 0.45, fog: 0x040810, fogNear: 2, fogFar: 13, fill: 0x2a4868 }, // Deep Passage / ice — cold blue
  3: { ambient: 0x0a1810, ambientIntensity: 0.4,  fog: 0x040804, fogNear: 2, fogFar: 11, fill: 0x2a4830 }, // Abyssal Crypts — sickly green
  4: { ambient: 0x1c0a08, ambientIntensity: 0.5,  fog: 0x0a0402, fogNear: 2, fogFar: 11, fill: 0x5a2818 }, // Forgotten Vault — warm red-orange
  5: { ambient: 0x1a1408, ambientIntensity: 0.5,  fog: 0x0a0804, fogNear: 2, fogFar: 14, fill: 0x584020 }, // Hall of Heroes — soft gold
  6: DEFAULT_THEME,                                                                                         // Goblin Gate — default
};

export function applyLevelTheme(scene, lights, levelNum) {
  const t = LEVEL_THEMES[levelNum] ?? DEFAULT_THEME;
  if (lights.ambient) {
    lights.ambient.color.setHex(t.ambient);
    lights.ambient.intensity = t.ambientIntensity * 1.45;
  }
  if (lights.fill) lights.fill.color.setHex(t.fill);
  if (scene.fog) {
    scene.fog.color.setHex(t.fog);
    scene.fog.near = t.fogNear;
    scene.fog.far = t.fogFar;
  }
  if (scene.background && scene.background.isColor) {
    scene.background.setHex(t.fog);
  }
}

// ─────────────────────────────────────────────
//  PER-FRAME UPDATE  (call from render loop)
// ─────────────────────────────────────────────
let flickerTime = 0;
const _rightVec = new THREE.Vector3();
const _fwdVec = new THREE.Vector3();

export function updateLighting({ torch, fill }, camera, dt) {
  flickerTime += dt * 3.5;

  // Physical torch equipped by any party member, OR Arcane Lantern skill active
  let hasTorch = skillsState.arcaneLight.active &&
    performance.now() < skillsState.arcaneLight.expiresAt;

  if (!hasTorch) {
    for (let i = 0; i < party.length; i++) {
      const m = party[i];
      if (!m.isEmpty && m.equipment) {
        if (m.equipment.leftHand?.name === 'Torch' || m.equipment.rightHand?.name === 'Torch'
          || m.equipment.relic?.name === 'Testament of Faith') {
          hasTorch = true;
          break;
        }
      }
    }
  }

  const targetIntensity = hasTorch ? 6.5 : 2.4;
  const targetDistance  = hasTorch ? 22 : 11;

  // Sine-wave flicker on the torch intensity
  const flicker = 1 + 0.08 * Math.sin(flickerTime) + 0.04 * Math.sin(flickerTime * 2.3);
  torch.intensity = targetIntensity * flicker;
  torch.distance = targetDistance;

  // Subtle off-axis handheld offset (+0.18m right, -0.08m down) so brick & stone
  // normal maps catch directional relief without darkening opposite corridor walls
  _rightVec.set(1, 0, 0).applyQuaternion(camera.quaternion);
  _fwdVec.set(0, 0, -1).applyQuaternion(camera.quaternion);
  torch.position.copy(camera.position)
    .addScaledVector(_rightVec, 0.18)
    .addScaledVector(_fwdVec, 0.16);
  torch.position.y -= 0.08;

  fill.position.set(camera.position.x, camera.position.y - 0.25, camera.position.z);
}

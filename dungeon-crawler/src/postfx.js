// ─────────────────────────────────────────────────────────────────────────────
//  THREE.JS POST-PROCESSING PIPELINE
//
//  EffectComposer stack applied across the entire game:
//    1. RenderPass        — Scene render with Neutral tone mapping & soft shadows
//    2. SafeGTAOPass      — Subtle contact ambient occlusion in corners, furniture
//                           & monster feet (excluding invisible hitboxes & sprites)
//    3. UnrealBloomPass   — Gentle glow on bright light sources, magic & portals
//    4. OutputPass        — Tone mapping & sRGB output
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

class SafeGTAOPass extends GTAOPass {
  _overrideVisibility() {
    super._overrideVisibility();
    const cache = this._visibilityCache;
    this.scene.traverse((obj) => {
      if (!obj.visible) return;
      if (obj.userData?.noAO) {
        obj.visible = false;
        cache.push(obj);
        return;
      }
      if (obj.isMesh || obj.isSkinnedMesh || obj.isInstancedMesh) {
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (!mat || mat.visible === false || mat.transparent === true || mat.depthWrite === false) {
          obj.visible = false;
          cache.push(obj);
        }
      }
    });
  }
}

let _composer = null;
let _gtaoPass = null;
let _bloomPass = null;

export function initPostFX(renderer, scene, camera) {
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const size = renderer.getSize(new THREE.Vector2());
  const pixelRatio = renderer.getPixelRatio();
  const w = Math.max(1, Math.floor(size.x));
  const h = Math.max(1, Math.floor(size.y));

  const rt = new THREE.WebGLRenderTarget(w * pixelRatio, h * pixelRatio, {
    type: THREE.HalfFloatType,
    samples: 4,
  });

  _composer = new EffectComposer(renderer, rt);
  _composer.setPixelRatio(pixelRatio);
  _composer.setSize(w, h);

  const renderPass = new RenderPass(scene, camera);
  _composer.addPass(renderPass);

  _gtaoPass = new SafeGTAOPass(scene, camera, w, h);
  _gtaoPass.output = GTAOPass.OUTPUT.Default;
  _gtaoPass.blendIntensity = 0.48;
  _gtaoPass.updateGtaoMaterial({
    radius: 0.32,
    distanceExponent: 1.6,
    thickness: 0.65,
    scale: 1.0,
    samples: 12,
    distanceFallOff: 1.0,
    screenSpaceRadius: false,
  });
  _gtaoPass.updatePdMaterial({
    lumaPhi: 10,
    depthPhi: 2,
    normalPhi: 3,
    radius: 4,
    radiusExponent: 1.5,
    rings: 2,
    samples: 10,
  });
  _composer.addPass(_gtaoPass);

  _bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.18, 0.45, 0.88);
  _composer.addPass(_bloomPass);

  const outputPass = new OutputPass();
  _composer.addPass(outputPass);
}

export function resizePostFX(width, height, pixelRatio) {
  if (!_composer) return;
  _composer.setPixelRatio(pixelRatio);
  _composer.setSize(width, height);
  if (_gtaoPass) _gtaoPass.setSize(width, height);
  if (_bloomPass) _bloomPass.setSize(width, height);
}

export function renderScene(renderer, scene, camera) {
  if (!_composer) {
    renderer.render(scene, camera);
    return;
  }
  _composer.render();
}

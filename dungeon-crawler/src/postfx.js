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
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

const VignetteDitherShader = {
  uniforms: {
    tDiffuse: { value: null },
    vignetteStrength: { value: 0.24 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float vignetteStrength;
    varying vec2 vUv;
    float ign(vec2 p) {
      return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
    }
    void main() {
      vec4 col = texture2D(tDiffuse, vUv);
      vec2 centered = vUv * 2.0 - 1.0;
      float r2 = dot(centered, centered);
      float vig = 1.0 - smoothstep(0.55, 1.85, r2) * vignetteStrength;
      col.rgb *= vig;
      col.rgb += (ign(gl_FragCoord.xy) - 0.5) / 255.0;
      gl_FragColor = col;
    }
  `,
};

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
  const pw = Math.max(1, Math.floor(w * pixelRatio));
  const ph = Math.max(1, Math.floor(h * pixelRatio));
  const halfW = Math.max(1, Math.floor(pw / 2));
  const halfH = Math.max(1, Math.floor(ph / 2));

  const rt = new THREE.WebGLRenderTarget(pw, ph, {
    type: THREE.HalfFloatType,
    samples: 4,
  });

  _composer = new EffectComposer(renderer, rt);
  _composer.setPixelRatio(pixelRatio);
  _composer.setSize(w, h);

  const renderPass = new RenderPass(scene, camera);
  _composer.addPass(renderPass);

  // Run GTAO at half physical resolution with lighter sampling (~4x faster, soft AO looks identical)
  _gtaoPass = new SafeGTAOPass(scene, camera, halfW, halfH);
  _gtaoPass.output = GTAOPass.OUTPUT.Default;
  _gtaoPass.blendIntensity = 0.58;
  _gtaoPass.updateGtaoMaterial({
    radius: 0.36,
    distanceExponent: 1.65,
    thickness: 0.65,
    scale: 1.0,
    samples: 8,
    distanceFallOff: 1.0,
    screenSpaceRadius: false,
  });
  _gtaoPass.updatePdMaterial({
    lumaPhi: 10,
    depthPhi: 2,
    normalPhi: 3,
    radius: 4,
    radiusExponent: 1.5,
    rings: 1,
    samples: 6,
  });
  _composer.addPass(_gtaoPass);

  _bloomPass = new UnrealBloomPass(new THREE.Vector2(halfW, halfH), 0.22, 0.48, 0.84);
  _composer.addPass(_bloomPass);

  const outputPass = new OutputPass();
  _composer.addPass(outputPass);

  const vignettePass = new ShaderPass(VignetteDitherShader);
  _composer.addPass(vignettePass);
}

export function resizePostFX(width, height, pixelRatio) {
  if (!_composer) return;
  _composer.setPixelRatio(pixelRatio);
  _composer.setSize(width, height);
  const halfW = Math.max(1, Math.floor((width * pixelRatio) / 2));
  const halfH = Math.max(1, Math.floor((height * pixelRatio) / 2));
  if (_gtaoPass) _gtaoPass.setSize(halfW, halfH);
  if (_bloomPass) _bloomPass.setSize(halfW, halfH);
}

export function renderScene(renderer, scene, camera) {
  if (!_composer) {
    renderer.render(scene, camera);
    return;
  }
  _composer.render();
}

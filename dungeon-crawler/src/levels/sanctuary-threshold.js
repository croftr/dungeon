import * as THREE from 'three';
import { CELL, WALL_H } from '../map.js';
import { asset } from '../assets.js';
import { createVirtualPointLight } from '../light-pool.js';

// ─────────────────────────────────────────────────────────────────────────────
//  SANCTUARY THRESHOLD  — raised open portcullis, faint warm sanctuary mist,
//  and flanking wall-mounted torches.
//
//  Frames the dungeon-to-base return doorway so it reads as an open passage
//  back to the safe base area rather than a flat black wall:
//    - Raised iron portcullis teeth visible beneath the ceiling lintel
//    - Three layered, faint translucent golden mist veils drifting across the
//      darkness (edges fade completely to zero so it never reads as a square)
//    - Twin wall-mounted torches in iron sconces with animated flickering
//      flames and warm firelight on either side of the corridor
//
//  Animation runs from onBeforeRender (matching swirl-portal.js), so no global
//  update-loop wiring or manual teardown is needed when levels unload.
// ─────────────────────────────────────────────────────────────────────────────

const MIST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MIST_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uLayer;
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

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    float t = uTime * (0.16 + uLayer * 0.05);

    // Domain-warped wispy tendrils drifting gently upward & across
    vec2 q = vec2(
      fbm(uv * vec2(2.4, 3.0) + vec2(t * 0.35, -t * 0.50) + uLayer * 4.3),
      fbm(uv * vec2(2.8, 2.2) + vec2(-t * 0.28, -t * 0.65) + 7.1)
    );
    float n = fbm(uv * vec2(2.8, 3.2) + q * 1.65 + vec2(uLayer * 2.1, -t * 0.42));

    // Carve out dark gaps between wisps so the darkness behind shows through
    float wisps = smoothstep(0.40, 0.82, n);

    // Strong feathered vignette so mist NEVER forms a hard rectangle at the walls
    float edgeX = smoothstep(0.02, 0.26, uv.x) * smoothstep(0.98, 0.74, uv.x);
    float edgeY = smoothstep(0.00, 0.24, uv.y) * smoothstep(0.96, 0.66, uv.y);
    float radial = 1.0 - smoothstep(0.12, 0.62, length((uv - vec2(0.5, 0.44)) * vec2(1.05, 0.95)));
    float mask = edgeX * edgeY * (0.35 + 0.65 * radial);

    // Delicate rising warm motes
    vec2 moteUv = uv * vec2(9.0, 7.0) + vec2(sin(uv.y * 4.5 + t * 1.2 + uLayer) * 0.3, -t * 1.35);
    float moteCell = hash(floor(moteUv) + uLayer * 19.0);
    vec2 moteLocal = fract(moteUv) - 0.5;
    float mote = step(0.91, moteCell) * smoothstep(0.16, 0.02, length(moteLocal));
    mote *= (0.4 + 0.6 * sin(uTime * 2.2 + moteCell * 37.0)) * edgeX * edgeY;

    // Faint warm golden-amber mist tones
    vec3 warmAmber = vec3(0.86, 0.52, 0.18);
    vec3 paleGold  = vec3(1.00, 0.84, 0.54);
    vec3 col = mix(warmAmber, paleGold, smoothstep(0.25, 0.85, wisps));
    col += paleGold * mote * 0.9;

    // Subtle soft sanctuary haze in the deepest layer only
    float baseHaze = (uLayer < 0.5) ? radial * 0.11 : 0.0;
    float layerWeight = (uLayer < 0.5) ? 0.22 : (uLayer < 1.5 ? 0.18 : 0.14);
    float alpha = clamp((wisps * layerWeight + baseHaze) * mask + mote * 0.32, 0.0, 0.42);

    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

const FLAME_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FLAME_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv - vec2(0.5, 0.18);
    float sway = sin(uTime * 7.5 + uSeed + vUv.y * 5.0) * 0.09 * vUv.y
               + sin(uTime * 13.0 + uSeed * 2.0) * 0.04 * vUv.y;
    p.x += sway;

    // Teardrop flame silhouette: wider near bottom, tapering to a flickering tip
    float height = clamp(vUv.y, 0.0, 1.0);
    float width = mix(0.32, 0.03, pow(height, 0.85));
    float dx = abs(p.x) / max(width, 0.001);
    float dy = (height - 0.12) / 0.82;
    float shape = 1.0 - smoothstep(0.55, 1.05, length(vec2(dx, max(0.0, dy - 0.35) * 1.4)));
    shape *= smoothstep(0.0, 0.16, height) * smoothstep(1.0, 0.72, height);

    float core = 1.0 - smoothstep(0.0, 0.55, length(vec2(dx * 1.3, (height - 0.25) * 2.0)));
    vec3 outerCol = vec3(1.0, 0.38, 0.04);
    vec3 midCol   = vec3(1.0, 0.72, 0.18);
    vec3 coreCol  = vec3(1.0, 0.96, 0.78);

    vec3 col = mix(outerCol, midCol, smoothstep(0.15, 0.65, shape));
    col = mix(col, coreCol, core * 0.85);

    float flicker = 0.88 + 0.12 * sin(uTime * 11.0 + uSeed);
    float alpha = clamp(shape * flicker, 0.0, 1.0);
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

function _buildWallTorch(loader, sideSign, wallX, wallZ, corridorAxis, seed) {
    // sideSign: -1 or +1 indicating which side wall we're mounted on
    const torchGroup = new THREE.Group();
    torchGroup.position.set(wallX, 1.24, wallZ);

    // Direction pointing inward from the side wall into the corridor
    const inDir = -sideSign;

    // Orient group so local +Z points inward from the wall into the corridor
    if (corridorAxis === 'x') {
        // Corridor runs E-W, so side walls are North (-Z) and South (+Z)
        torchGroup.rotation.y = inDir > 0 ? 0 : Math.PI;
    } else {
        // Corridor runs N-S, so side walls are West (-X) and East (+X)
        torchGroup.rotation.y = inDir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }

    // Wrought-iron wall sconce backplate + bracket arm + ring collar
    const ironMat = new THREE.MeshStandardMaterial({
        color: 0x262220,
        roughness: 0.55,
        metalness: 0.75,
    });
    const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.025), ironMat);
    backplate.position.set(0, -0.02, 0.012);
    torchGroup.add(backplate);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 8), ironMat);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, -0.04, 0.09);
    torchGroup.add(arm);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 8, 16), ironMat);
    ring.rotation.x = Math.PI / 2 - 0.38;
    ring.position.set(0, -0.02, 0.16);
    torchGroup.add(ring);

    // Torch holder tilted out from the wall at ~24°
    const holder = new THREE.Group();
    holder.position.set(0, -0.02, 0.16);
    holder.rotation.x = 0.42;
    torchGroup.add(holder);

    loader.load(asset('/items/torch.glb'), (gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const scale = 0.46 / maxDim;
        model.scale.setScalar(scale);

        const sBox = new THREE.Box3().setFromObject(model);
        const center = new THREE.Vector3();
        sBox.getCenter(center);
        model.position.set(-center.x, -center.y + 0.06, -center.z);
        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = false;
                child.receiveShadow = true;
            }
        });
        holder.add(model);
    });

    // Crossed animated flame billboards at the torch tip
    const flameUniforms = {
        uTime: { value: 0 },
        uSeed: { value: seed },
    };
    const flameMat = new THREE.ShaderMaterial({
        uniforms: flameUniforms,
        vertexShader: FLAME_VERT,
        fragmentShader: FLAME_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
    });
    const flameGeo = new THREE.PlaneGeometry(0.18, 0.28);
    const flameA = new THREE.Mesh(flameGeo, flameMat);
    const flameB = new THREE.Mesh(flameGeo, flameMat);
    flameB.rotation.y = Math.PI / 2;

    const flamePivot = new THREE.Group();
    // Position at tip of tilted torch (kept upright so flames rise vertically)
    flamePivot.position.set(0, 0.26, 0.29);
    flamePivot.add(flameA, flameB);
    torchGroup.add(flamePivot);

    // Warm flickering torch PointLight (virtual — served by light pool)
    const light = createVirtualPointLight(0xff9a38, 1.35, 5.2, 1.8);
    light.position.set(0, 0.30, 0.34);
    torchGroup.add(light);

    flameA.onBeforeRender = () => {
        const t = performance.now() * 0.001;
        flameUniforms.uTime.value = t;
        light.intensity = 1.25
            + Math.sin(t * 7.3 + seed) * 0.14
            + Math.sin(t * 15.7 + seed * 1.7) * 0.07;
    };

    return torchGroup;
}

/**
 * Mount a single flickering wrought-iron wall torch flush on a wall face
 * bordering floor cell (row, col). Reuses the exact sanctuary threshold
 * sconce, torch GLB, and animated flame shader.
 */
export function addWallTorch(parentGroup, loader, row, col, face, { seed = 0, withLight = true } = {}) {
    let wallX = col * CELL;
    let wallZ = row * CELL;
    let corridorAxis = 'x';
    let sideSign = -1;

    if (face === 'north') {
        wallZ = (row - 0.5) * CELL;
        corridorAxis = 'x';
        sideSign = -1;
    } else if (face === 'south') {
        wallZ = (row + 0.5) * CELL;
        corridorAxis = 'x';
        sideSign = 1;
    } else if (face === 'west') {
        wallX = (col - 0.5) * CELL;
        corridorAxis = 'z';
        sideSign = -1;
    } else if (face === 'east') {
        wallX = (col + 0.5) * CELL;
        corridorAxis = 'z';
        sideSign = 1;
    } else {
        return null;
    }

    const torchGroup = _buildWallTorch(loader, sideSign, wallX, wallZ, corridorAxis, seed);
    torchGroup.traverse((c) => {
        if (c.isMesh) c.userData.noAO = true;
    });
    if (!withLight) {
        torchGroup.children
            .filter((c) => c.isPointLight)
            .forEach((l) => torchGroup.remove(l));
        // Soft warm additive wall-glow halo so unlit torches still cast warm visual ambiance
        const glowMat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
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
                    float g = pow(max(0.0, 1.0 - d), 2.4) * 0.34;
                    gl_FragColor = vec4(vec3(1.0, 0.56, 0.16) * g, g);
                }
            `,
        });
        const glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), glowMat);
        glowMesh.position.set(0, 0.20, 0.03);
        glowMesh.userData.noAO = true;
        torchGroup.add(glowMesh);
    }
    parentGroup.add(torchGroup);
    return torchGroup;
}

/**
 * Adds a raised open iron portcullis, faint warm golden sanctuary mist, and
 * flanking wall-mounted torches across the face of a CELL_BLACK_WALL cell.
 *
 * @param {THREE.Object3D} scene     Level object group
 * @param {object}         loader    GLTFLoader instance
 * @param {number}         blackCol  Grid column of the CELL_BLACK_WALL cell
 * @param {number}         blackRow  Grid row of the CELL_BLACK_WALL cell
 * @param {'west'|'east'|'north'|'south'} facing  Direction the doorway faces
 * @param {object}         [opts]
 * @param {boolean}        [opts.includePortcullis=true]  Spawn decorative raised portcullis
 */
export function addSanctuaryThreshold(scene, loader, blackCol, blackRow, facing = 'west', opts = {}) {
    const includePortcullis = opts.includePortcullis !== false;
    const group = new THREE.Group();
    const cx = blackCol * CELL;
    const cz = blackRow * CELL;

    // Direction vector pointing outward from the black wall into the corridor
    let nx = 0, nz = 0, rotY = 0;
    if (facing === 'west') {
        nx = -1; nz = 0; rotY = -Math.PI / 2;
    } else if (facing === 'east') {
        nx = 1; nz = 0; rotY = Math.PI / 2;
    } else if (facing === 'north') {
        nx = 0; nz = -1; rotY = Math.PI;
    } else {
        nx = 0; nz = 1; rotY = 0;
    }

    const halfCell = CELL * 0.5;
    const faceX = cx + nx * (halfCell + 0.03);
    const faceZ = cz + nz * (halfCell + 0.03);

    // Three spaced, faint translucent mist veils so darkness shows through and
    // edges feather cleanly into the stone corridor with no hard square border
    const layerConfigs = [
        { offsetOut: 0.02, layer: 0.0 },
        { offsetOut: 0.18, layer: 1.0 },
        { offsetOut: 0.36, layer: 2.0 },
    ];
    for (const cfg of layerConfigs) {
        const uniforms = {
            uTime: { value: 0 },
            uLayer: { value: cfg.layer },
        };
        const mat = new THREE.ShaderMaterial({
            uniforms,
            vertexShader: MIST_VERT,
            fragmentShader: MIST_FRAG,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.FrontSide,
        });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(CELL, WALL_H), mat);
        mesh.position.set(faceX + nx * cfg.offsetOut, WALL_H * 0.5, faceZ + nz * cfg.offsetOut);
        mesh.rotation.y = rotY;
        mesh.onBeforeRender = () => {
            uniforms.uTime.value = performance.now() * 0.001;
        };
        group.add(mesh);
    }

    // Raised open iron portcullis framing the threshold (bottom spikes visible
    // just beneath the y = 2.0 ceiling lintel, matching the Level 0 starter gate)
    const corridorAxis = (facing === 'west' || facing === 'east') ? 'x' : 'z';
    if (includePortcullis) {
        const gateRotY = corridorAxis === 'x' ? Math.PI / 2 : 0;
        loader.load(asset('/items/Meshy_AI_Iron_Portcullis_0221184348_texture.glb'), (gltf) => {
            const model = gltf.scene;
            model.scale.set(1.15, 0.9, 1.15);
            model.position.set(faceX + nx * 0.16, 2.68, faceZ + nz * 0.16);
            model.rotation.y = gateRotY;
            group.add(model);
        });
    }

    // Twin wall-mounted torches flanking the doorway on both corridor walls
    const torchForward = 0.62;
    const wallInset = halfCell - 0.01;
    if (corridorAxis === 'x') {
        const tx = faceX + nx * torchForward;
        group.add(_buildWallTorch(loader, -1, tx, cz - wallInset, 'x', 1.1));
        group.add(_buildWallTorch(loader, +1, tx, cz + wallInset, 'x', 4.7));
    } else {
        const tz = faceZ + nz * torchForward;
        group.add(_buildWallTorch(loader, -1, cx - wallInset, tz, 'z', 1.1));
        group.add(_buildWallTorch(loader, +1, cx + wallInset, tz, 'z', 4.7));
    }

    scene.add(group);
    return group;
}

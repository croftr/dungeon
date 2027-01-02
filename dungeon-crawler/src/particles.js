import * as THREE from 'three';
import Proton from 'three.proton.js';

let proton;
let _spriteRender = null;
let sceneRef;
let cameraRef;
let textureLoader = new THREE.TextureLoader();
textureLoader.setCrossOrigin('anonymous');


// A simple circular gradient texture for sparks
let sparkTexture;
let _dustPoints = null;
let _dustTexture = null;
let _dustVelocities = null;
const _DUST_COUNT = 45;
const _DUST_HALF_XZ = 3.2;
const _DUST_MIN_Y = 0.12;
const _DUST_MAX_Y = 1.88;

function _createDustTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255, 232, 185, 0.85)');
    g.addColorStop(0.45, 'rgba(255, 208, 140, 0.35)');
    g.addColorStop(1, 'rgba(255, 180, 100, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(canvas);
}

function _initAmbientDust(scene) {
    _dustTexture = _createDustTexture();
    const positions = new Float32Array(_DUST_COUNT * 3);
    _dustVelocities = new Float32Array(_DUST_COUNT * 3);
    for (let i = 0; i < _DUST_COUNT; i++) {
        positions[i * 3]     = (Math.random() * 2 - 1) * _DUST_HALF_XZ;
        positions[i * 3 + 1] = _DUST_MIN_Y + Math.random() * (_DUST_MAX_Y - _DUST_MIN_Y);
        positions[i * 3 + 2] = (Math.random() * 2 - 1) * _DUST_HALF_XZ;
        _dustVelocities[i * 3]     = (Math.random() - 0.5) * 0.14;
        _dustVelocities[i * 3 + 1] = 0.03 + Math.random() * 0.06;
        _dustVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
        map: _dustTexture,
        size: 0.022,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
    });
    _dustPoints = new THREE.Points(geo, mat);
    _dustPoints.frustumCulled = false;
    _dustPoints.userData.noAO = true;
    scene.add(_dustPoints);
}

function createSparkTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');

    // Create soft gradient
    const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.2, 'rgba(255, 200, 50, 0.8)');
    gradient.addColorStop(1, 'rgba(255, 100, 0, 0)');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);

    return new THREE.CanvasTexture(canvas);
}

// Blood splatter: irregular slash + drip blobs, drawn once and reused
let bloodSplatterTexture;

function createBloodSplatterTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    // Diagonal slash wound — elongated ellipse at ~40° angle
    ctx.save();
    ctx.translate(64, 60);
    ctx.rotate(-0.65);
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 26, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(165, 5, 5, 1.0)';
    ctx.fill();
    ctx.restore();

    // Second shallower slash offset slightly
    ctx.save();
    ctx.translate(72, 54);
    ctx.rotate(-0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, 4, 16, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(130, 0, 0, 0.85)';
    ctx.fill();
    ctx.restore();

    // Drip blobs radiating from the wound
    const drops = [
        { x: 48, y: 76, rx: 9,  ry: 7,  rot:  0.3 },
        { x: 80, y: 52, rx: 8,  ry: 6,  rot: -0.5 },
        { x: 42, y: 58, rx: 5,  ry: 4,  rot:  0.9 },
        { x: 84, y: 70, rx: 6,  ry: 5,  rot: -0.2 },
        { x: 58, y: 90, rx: 4,  ry: 6,  rot:  0.1 },
        { x: 35, y: 68, rx: 3,  ry: 4,  rot: -0.7 },
        { x: 90, y: 62, rx: 4,  ry: 3,  rot:  0.6 },
        { x: 62, y: 98, rx: 3,  ry: 5,  rot:  0.0 },
    ];

    drops.forEach((d, i) => {
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, d.rx, d.ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(120, 0, 0, ${0.85 - i * 0.08})`;
        ctx.fill();
        ctx.restore();
    });

    return new THREE.CanvasTexture(canvas);
}

// Green blood splatter — same shape as red but with green tones (for mushroom)
let greenBloodSplatterTexture;

function createGreenBloodSplatterTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    // Diagonal slash wound — elongated ellipse at ~40° angle
    ctx.save();
    ctx.translate(64, 60);
    ctx.rotate(-0.65);
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 26, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(5, 130, 20, 1.0)';
    ctx.fill();
    ctx.restore();

    // Second shallower slash offset slightly
    ctx.save();
    ctx.translate(72, 54);
    ctx.rotate(-0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, 4, 16, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 100, 10, 0.85)';
    ctx.fill();
    ctx.restore();

    // Drip blobs radiating from the wound
    const drops = [
        { x: 48, y: 76, rx: 9,  ry: 7,  rot:  0.3 },
        { x: 80, y: 52, rx: 8,  ry: 6,  rot: -0.5 },
        { x: 42, y: 58, rx: 5,  ry: 4,  rot:  0.9 },
        { x: 84, y: 70, rx: 6,  ry: 5,  rot: -0.2 },
        { x: 58, y: 90, rx: 4,  ry: 6,  rot:  0.1 },
        { x: 35, y: 68, rx: 3,  ry: 4,  rot: -0.7 },
        { x: 90, y: 62, rx: 4,  ry: 3,  rot:  0.6 },
        { x: 62, y: 98, rx: 3,  ry: 5,  rot:  0.0 },
    ];

    drops.forEach((d, i) => {
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, d.rx, d.ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(0, 120, 15, ${0.85 - i * 0.08})`;
        ctx.fill();
        ctx.restore();
    });

    return new THREE.CanvasTexture(canvas);
}

// Pure white-to-transparent glow — no warm tones, so Color behaviours tint cleanly
let waterDropTexture;
let waterFoamTexture;

function createWaterDropTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0,   'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.25,'rgba(200, 240, 255, 0.85)');
    g.addColorStop(0.6, 'rgba(100, 180, 255, 0.4)');
    g.addColorStop(1,   'rgba(0,   80, 200, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
}

function createWaterFoamTexture() {
    // Slightly irregular blob — suggests frothy foam rather than a clean glow
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0,   'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.45,'rgba(220, 245, 255, 0.7)');
    g.addColorStop(0.8, 'rgba(160, 220, 255, 0.2)');
    g.addColorStop(1,   'rgba(100, 180, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(canvas);
}

export function initParticles(scene, camera) {
    proton = new Proton();
    sceneRef = scene;
    cameraRef = camera;

    // Use SpriteRender which is best for simple glowing particles
    _spriteRender = new Proton.SpriteRender(scene);
    proton.addRender(_spriteRender);

    sparkTexture = createSparkTexture();
    bloodSplatterTexture = createBloodSplatterTexture();
    greenBloodSplatterTexture = createGreenBloodSplatterTexture();
    waterDropTexture = createWaterDropTexture();
    waterFoamTexture = createWaterFoamTexture();
    _initAmbientDust(scene);
}

export function invalidateParticleTextures() {
    if (sparkTexture) sparkTexture.needsUpdate = true;
    if (_dustTexture) _dustTexture.needsUpdate = true;
    if (bloodSplatterTexture) bloodSplatterTexture.needsUpdate = true;
    if (greenBloodSplatterTexture) greenBloodSplatterTexture.needsUpdate = true;
    if (waterDropTexture) waterDropTexture.needsUpdate = true;
    if (waterFoamTexture) waterFoamTexture.needsUpdate = true;
}

export function updateParticles(dt) {
    if (proton) {
        proton.update(); // three.proton handles internal dt or we could pass it if required by specific version.
        // Wait, three.proton's update might take dt or might not depending on version. We'll just call update().
    }
    if (_activeBeams.length > 0 && dt > 0) {
        const clampedDt = Math.min(dt, 0.1);
        for (let i = _activeBeams.length - 1; i >= 0; i--) {
            const b = _activeBeams[i];
            b.elapsed += clampedDt;
            const t = b.elapsed / b.duration;
            if (t >= 1) {
                if (sceneRef) sceneRef.remove(b.group);
                b.geoms.forEach(g => g.dispose());
                b.mats.forEach(m => m.dispose());
                _activeBeams.splice(i, 1);
            } else {
                const ramp = Math.min(1, t / 0.12);
                const fade = t < 0.45 ? 1 : Math.max(0, 1 - (t - 0.45) / 0.55);
                const flicker = 0.85 + 0.15 * Math.sin(b.elapsed * 95);
                const alpha = ramp * fade * flicker;
                b.coreMat.opacity = alpha;
                b.auraMat.opacity = alpha * 0.55;
                b.muzzleMat.opacity = alpha * 0.95;
                const widthScale = 0.5 + 0.8 * ramp * (0.4 + 0.6 * fade);
                b.coreMesh.scale.set(widthScale, 1, widthScale);
                b.auraMesh.scale.set(widthScale * 1.15, 1, widthScale * 1.15);
                const muzzleS = (0.35 + 0.45 * ramp * fade) * flicker;
                b.muzzleSprite.scale.set(muzzleS, muzzleS, 1);
            }
        }
    }
    if (_dustPoints && cameraRef && dt > 0) {
        const clampedDt = Math.min(dt, 0.1);
        const pos = _dustPoints.geometry.attributes.position.array;
        const cx = cameraRef.position.x;
        const cz = cameraRef.position.z;
        const span = _DUST_HALF_XZ * 2;
        const minCamDistSq = 1.0 * 1.0; // never allow motes near the camera lens (avoids giant blobs)
        for (let i = 0; i < _DUST_COUNT; i++) {
            const ix = i * 3;
            pos[ix]     += _dustVelocities[ix] * clampedDt;
            pos[ix + 1] += _dustVelocities[ix + 1] * clampedDt;
            pos[ix + 2] += _dustVelocities[ix + 2] * clampedDt;
            // Modulo-wrap around camera in XZ and floor-to-ceiling in Y
            let dx = ((pos[ix] - cx + _DUST_HALF_XZ) % span + span) % span - _DUST_HALF_XZ;
            let dz = ((pos[ix + 2] - cz + _DUST_HALF_XZ) % span + span) % span - _DUST_HALF_XZ;
            if (dx * dx + dz * dz < minCamDistSq) {
                const angle = Math.random() * Math.PI * 2;
                const r = 1.6 + Math.random() * (_DUST_HALF_XZ - 1.6);
                dx = Math.cos(angle) * r;
                dz = Math.sin(angle) * r;
            }
            pos[ix] = cx + dx;
            pos[ix + 2] = cz + dz;
            if (pos[ix + 1] > _DUST_MAX_Y) pos[ix + 1] = _DUST_MIN_Y;
            else if (pos[ix + 1] < _DUST_MIN_Y) pos[ix + 1] = _DUST_MAX_Y;
        }
        _dustPoints.geometry.attributes.position.needsUpdate = true;
    }
}

function _cleanupEmitter(emitter) {
    if (!emitter) return;
    if (emitter.particles) {
        for (const p of emitter.particles) {
            if (_spriteRender && p.target) {
                _spriteRender.onParticleDead(p);
            } else if (p.target && p.target.parent) {
                p.target.parent.remove(p.target);
                p.target = null;
            }
        }
    }
    if (typeof emitter.removeAllParticles === 'function') {
        emitter.removeAllParticles();
    }
    if (proton) proton.removeEmitter(emitter);
}

export function createHitSpark(position) {
    if (!proton) return;

    const emitter = new Proton.Emitter();

    // Emit 15-25 particles in one quick burst
    emitter.rate = new Proton.Rate(new Proton.Span(15, 25), new Proton.Span(0.01));

    // Initialization
    emitter.addInitialize(new Proton.Mass(1));
    emitter.addInitialize(new Proton.Radius(0.5, 1.5)); // three.js units
    emitter.addInitialize(new Proton.Life(0.2, 0.4)); // Very fast death

    // Animate outward from center, 360 degrees
    emitter.addInitialize(new Proton.V(5, new Proton.Vector3D(0, 1, 0), 180));

    // Set material
    const material = new THREE.SpriteMaterial({
        map: sparkTexture,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false
    });
    emitter.addInitialize(new Proton.Body(new THREE.Sprite(material)));

    // Position
    if (position) {
        // Spark near the center of the mesh
        emitter.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + 0.5, position.z)));
    } else if (cameraRef) {
        // Fallback: spawn 2 units in front of camera
        const dir = new THREE.Vector3();
        cameraRef.getWorldDirection(dir);
        const pos = new THREE.Vector3().copy(cameraRef.position).add(dir.multiplyScalar(2));
        emitter.addInitialize(new Proton.Position(new Proton.PointZone(pos.x, pos.y, pos.z)));
    }

    // Behaviours during particle life
    emitter.addBehaviour(new Proton.Alpha(1, 0)); // Fade out
    emitter.addBehaviour(new Proton.Scale(1, 0.1)); // Shrink
    emitter.addBehaviour(new Proton.Color('#ffffff', '#ff6600')); // Turn orange
    emitter.addBehaviour(new Proton.RandomDrift(2, 2, 2, 0.05));

    // Emit for just a split second
    emitter.emit();
    proton.addEmitter(emitter);

    // Stop emitting after 100ms
    setTimeout(() => {
        emitter.stopEmit();
        // Give particles time to die, then remove the emitter from the engine
        setTimeout(() => {
            _cleanupEmitter(emitter);
        }, 500);
    }, 100);
}

/**
 * Subtle elemental impact burst — drop-in cousin of createHitSpark, sized for
 * a per-rider hit confirmation rather than a spell explosion. Tints the
 * sprites by the supplied hex color (string like "#e84a1f"). Designed to
 * overlay the existing blood splatter without competing with it.
 */
export function createElementalBurst(position, colorHex) {
  if (!proton || !position || !colorHex) return;

  const emitter = new Proton.Emitter();
  // Smaller burst than a hit-spark; this fires alongside the splatter so it
  // shouldn't dominate. Quick fade so multiple riders don't pile up visually.
  emitter.rate = new Proton.Rate(new Proton.Span(8, 14), new Proton.Span(0.01));
  emitter.addInitialize(new Proton.Mass(1));
  emitter.addInitialize(new Proton.Radius(0.4, 1.0));
  emitter.addInitialize(new Proton.Life(0.18, 0.32));
  emitter.addInitialize(new Proton.V(4, new Proton.Vector3D(0, 1, 0), 180));

  const material = new THREE.SpriteMaterial({
    map: sparkTexture,
    color: 0xffffff,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  emitter.addInitialize(new Proton.Body(new THREE.Sprite(material)));
  emitter.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + 0.5, position.z)));

  emitter.addBehaviour(new Proton.Alpha(1, 0));
  emitter.addBehaviour(new Proton.Scale(1, 0.1));
  // Bright core fading out to the element's authored colour — the hot-to-cool
  // gradient makes the burst read as "elemental energy" regardless of hue.
  emitter.addBehaviour(new Proton.Color('#ffffff', colorHex));
  emitter.addBehaviour(new Proton.RandomDrift(1.5, 1.5, 1.5, 0.05));

  emitter.emit();
  proton.addEmitter(emitter);

  setTimeout(() => {
    emitter.stopEmit();
    setTimeout(() => { _cleanupEmitter(emitter); }, 400);
  }, 80);
}

let _critGlintTexture = null;

function _getCritGlintTexture() {
    if (_critGlintTexture) return _critGlintTexture;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const cx = 64;
    const cy = 64;

    // Soft radial core bloom
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, 34);
    core.addColorStop(0, 'rgba(255, 255, 255, 1)');
    core.addColorStop(0.28, 'rgba(255, 236, 170, 0.72)');
    core.addColorStop(1, 'rgba(255, 180, 60, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, 128, 128);

    // Razor-thin horizontal + vertical + diagonal lens flare rays
    const drawRay = (angle, len, width, alpha) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        const grad = ctx.createLinearGradient(-len, 0, len, 0);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        grad.addColorStop(0.45, `rgba(255, 248, 220, ${alpha})`);
        grad.addColorStop(0.5, `rgba(255, 255, 255, ${alpha})`);
        grad.addColorStop(0.55, `rgba(255, 248, 220, ${alpha})`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.quadraticCurveTo(0, -width, len, 0);
        ctx.quadraticCurveTo(0, width, -len, 0);
        ctx.fill();
        ctx.restore();
    };

    drawRay(0, 62, 3.2, 0.95);
    drawRay(Math.PI / 2, 46, 2.4, 0.85);
    drawRay(-Math.PI / 4, 52, 2.0, 0.65);

    _critGlintTexture = new THREE.CanvasTexture(canvas);
    return _critGlintTexture;
}

export function createCritSpark(position, opts = {}) {
    const { color = null, isKill = false, yOffset = 0.72 } = opts;
    const accentColor = color ? new THREE.Color(color) : new THREE.Color(0xffbe3b);
    const accentHexStr = '#' + accentColor.getHexString();

    // 1. Dynamic point-light flash on surrounding dungeon stone & monster
    if (sceneRef && position) {
        const impactPos = new THREE.Vector3(position.x, position.y + yOffset, position.z);
        const peakIntensity = isKill ? 5.5 : 3.8;
        const light = new THREE.PointLight(accentColor.getHex(), peakIntensity, isKill ? 7.5 : 6.0, 2);
        light.position.copy(impactPos);
        sceneRef.add(light);

        const lightDuration = isKill ? 230 : 185;
        const lightStart = performance.now();
        function tickLight() {
            const t = Math.min((performance.now() - lightStart) / lightDuration, 1);
            const falloff = (1 - t) * (1 - t);
            light.intensity = peakIntensity * falloff;
            if (t < 1) {
                requestAnimationFrame(tickLight);
            } else {
                sceneRef.remove(light);
                if (typeof light.dispose === 'function') light.dispose();
            }
        }
        requestAnimationFrame(tickLight);

        // 2. Fast-expanding 3D additive shockwave ring facing the camera
        const ringGeo = new THREE.RingGeometry(0.84, 1.0, 32);
        const ringMat = new THREE.MeshBasicMaterial({
            color: accentColor,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.copy(impactPos);
        ring.scale.setScalar(0.08);
        if (cameraRef) ring.lookAt(cameraRef.position);
        sceneRef.add(ring);

        const ringDuration = isKill ? 240 : 200;
        const ringMaxScale = isKill ? 1.15 : 0.82;
        const ringStart = performance.now();
        function tickRing() {
            const t = Math.min((performance.now() - ringStart) / ringDuration, 1);
            const ease = 1 - Math.pow(1 - t, 3);
            ring.scale.setScalar(0.08 + (ringMaxScale - 0.08) * ease);
            ringMat.opacity = 0.9 * (1 - t) * (1 - t);
            if (cameraRef) ring.lookAt(cameraRef.position);
            if (t < 1) {
                requestAnimationFrame(tickRing);
            } else {
                sceneRef.remove(ring);
                ringGeo.dispose();
                ringMat.dispose();
            }
        }
        requestAnimationFrame(tickRing);

        // 3. Brief razor lens-glint sprite at the impact point
        const glintMat = new THREE.SpriteMaterial({
            map: _getCritGlintTexture(),
            color: new THREE.Color('#ffffff').lerp(accentColor, 0.35),
            blending: THREE.AdditiveBlending,
            transparent: true,
            depthWrite: false,
            opacity: 0.95,
        });
        const glint = new THREE.Sprite(glintMat);
        glint.position.copy(impactPos);
        glint.scale.set(0.28, 0.28, 1);
        sceneRef.add(glint);

        const glintDuration = isKill ? 190 : 155;
        const glintMax = isKill ? 1.55 : 1.15;
        const glintStart = performance.now();
        function tickGlint() {
            const t = Math.min((performance.now() - glintStart) / glintDuration, 1);
            const ease = 1 - Math.pow(1 - t, 2);
            const s = 0.28 + (glintMax - 0.28) * ease;
            glint.scale.set(s, s, 1);
            glintMat.opacity = 0.95 * (1 - t);
            if (t < 1) {
                requestAnimationFrame(tickGlint);
            } else {
                sceneRef.remove(glint);
                glintMat.dispose();
            }
        }
        requestAnimationFrame(tickGlint);
    }

    // 4. Gravity-driven molten ember burst
    if (!proton) return;

    const emitter = new Proton.Emitter();
    emitter.rate = new Proton.Rate(
        new Proton.Span(isKill ? 24 : 16, isKill ? 34 : 24),
        new Proton.Span(0.01)
    );

    emitter.addInitialize(new Proton.Mass(1));
    emitter.addInitialize(new Proton.Radius(0.22, 0.58));
    emitter.addInitialize(new Proton.Life(0.24, 0.48));
    emitter.addInitialize(new Proton.V(isKill ? 6.2 : 5.2, new Proton.Vector3D(0, 1, 0), 180));

    const material = new THREE.SpriteMaterial({
        map: sparkTexture,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
    });
    emitter.addInitialize(new Proton.Body(new THREE.Sprite(material)));

    if (position) {
        emitter.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + yOffset, position.z)));
    }

    emitter.addBehaviour(new Proton.Gravity(2.4));
    emitter.addBehaviour(new Proton.Alpha(0.9, 0));
    emitter.addBehaviour(new Proton.Scale(0.75, 0.06));
    emitter.addBehaviour(new Proton.Color('#ffffff', accentHexStr));
    emitter.addBehaviour(new Proton.RandomDrift(1.2, 0.9, 1.2, 0.05));

    emitter.emit();
    proton.addEmitter(emitter);

    setTimeout(() => {
        emitter.stopEmit();
        setTimeout(() => { _cleanupEmitter(emitter); }, 550);
    }, 85);
}

// Single billboard sprite — a slash wound + drip blobs that fades out.
// No particles: the sprite sits directly on the monster's surface and fades in ~700 ms.
export function createBloodSplatter(position, yOffset = 0.45, scale = 0.45) {
    if (!sceneRef || !bloodSplatterTexture) return;

    const material = new THREE.SpriteMaterial({
        map: bloodSplatterTexture,
        blending: THREE.NormalBlending,
        transparent: true,
        depthWrite: false,
        opacity: 0.6,
    });

    const sprite = new THREE.Sprite(material);
    sprite.scale.set(scale, scale, 1);
    sprite.position.set(position.x, position.y + yOffset, position.z - 0.05);
    sceneRef.add(sprite);

    // Fade out over 700 ms then remove
    const start = performance.now();
    const duration = 700;
    function tick() {
        const t = Math.min((performance.now() - start) / duration, 1);
        material.opacity = 0.6 * (1 - t);
        if (t < 1) {
            requestAnimationFrame(tick);
        } else {
            sceneRef.remove(sprite);
            material.dispose();
        }
    }
    requestAnimationFrame(tick);
}

export function createGreenBloodSplatter(position, yOffset = 0.45, scale = 0.45) {
    if (!sceneRef || !greenBloodSplatterTexture) return;

    const material = new THREE.SpriteMaterial({
        map: greenBloodSplatterTexture,
        blending: THREE.NormalBlending,
        transparent: true,
        depthWrite: false,
        opacity: 0.6,
    });

    const sprite = new THREE.Sprite(material);
    sprite.scale.set(scale, scale, 1);
    sprite.position.set(position.x, position.y + yOffset, position.z - 0.05);
    sceneRef.add(sprite);

    // Fade out over 700 ms then remove
    const start = performance.now();
    const duration = 700;
    function tick() {
        const t = Math.min((performance.now() - start) / duration, 1);
        material.opacity = 0.6 * (1 - t);
        if (t < 1) {
            requestAnimationFrame(tick);
        } else {
            sceneRef.remove(sprite);
            material.dispose();
        }
    }
    requestAnimationFrame(tick);
}

export function createIceBurst(position) {
    if (!proton) return;

    const emitter = new Proton.Emitter();

    // Emit fewer particles spread out over a longer timeframe
    emitter.rate = new Proton.Rate(new Proton.Span(8, 15), new Proton.Span(0.05));

    emitter.addInitialize(new Proton.Mass(1));
    emitter.addInitialize(new Proton.Radius(0.3, 0.8)); // Smaller, delicate dust/crystals
    emitter.addInitialize(new Proton.Life(1.0, 2.0)); // Last longer, drifting slowly

    // Slow outward and upward movement
    emitter.addInitialize(new Proton.V(0.8, new Proton.Vector3D(0, 1, 0), 180));

    const material = new THREE.SpriteMaterial({
        map: sparkTexture,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
    });
    emitter.addInitialize(new Proton.Body(new THREE.Sprite(material)));

    if (position) {
        emitter.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + 0.8, position.z)));
    }

    // Not intensely bright, fading gently
    emitter.addBehaviour(new Proton.Alpha(0.6, 0.0));
    emitter.addBehaviour(new Proton.Scale(1.0, 0.2));
    emitter.addBehaviour(new Proton.Color('#e0f7ff', '#44aaff'));

    // Subtle swirling effect
    emitter.addBehaviour(new Proton.RandomDrift(1.5, 1.5, 1.5, 0.05));

    emitter.emit();
    proton.addEmitter(emitter);

    // Keep emitting the chilled air for half a second
    setTimeout(() => {
        emitter.stopEmit();
        setTimeout(() => { _cleanupEmitter(emitter); }, 2500);
    }, 500);
}

export function createNatureBurst(position) {
    if (!proton) return;

    const emitter = new Proton.Emitter();

    // Subtle, wispy spores
    emitter.rate = new Proton.Rate(new Proton.Span(10, 20), new Proton.Span(0.05));

    emitter.addInitialize(new Proton.Mass(1));
    emitter.addInitialize(new Proton.Radius(0.2, 0.6));
    emitter.addInitialize(new Proton.Life(1.5, 2.5));

    // Slow outward drift
    emitter.addInitialize(new Proton.V(0.5, new Proton.Vector3D(0, 1, 0), 180));

    const material = new THREE.SpriteMaterial({
        map: sparkTexture,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
    });
    emitter.addInitialize(new Proton.Body(new THREE.Sprite(material)));

    if (position) {
        // Emit from roughly chest height
        emitter.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + 0.8, position.z)));
    }

    // Green to yellow-green fade
    emitter.addBehaviour(new Proton.Alpha(0.5, 0.0));
    emitter.addBehaviour(new Proton.Scale(1.0, 0.5));
    // Color fade from a strong green to a very light green/yellow
    emitter.addBehaviour(new Proton.Color('#55ff55', '#bbffbb'));
    emitter.addBehaviour(new Proton.RandomDrift(1.0, 1.0, 1.0, 0.05));

    emitter.emit();
    proton.addEmitter(emitter);

    // Fade out generation over half a second
    setTimeout(() => {
        emitter.stopEmit();
        setTimeout(() => { _cleanupEmitter(emitter); }, 3000);
    }, 500);
}

export function createOgreSlam(position) {
    if (!proton) return;

    const emitter = new Proton.Emitter();

    // Short, punchy burst — ground-slam dust/debris
    emitter.rate = new Proton.Rate(new Proton.Span(12, 18), new Proton.Span(0.03));

    emitter.addInitialize(new Proton.Mass(1));
    emitter.addInitialize(new Proton.Radius(0.3, 0.7));
    emitter.addInitialize(new Proton.Life(0.6, 1.2));

    // Fast outward + slightly upward — like a shockwave
    emitter.addInitialize(new Proton.V(3, new Proton.Vector3D(0, 0.5, 0), 160));

    const material = new THREE.SpriteMaterial({
        map: sparkTexture,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
    });
    emitter.addInitialize(new Proton.Body(new THREE.Sprite(material)));

    if (position) {
        emitter.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + 0.3, position.z)));
    }

    emitter.addBehaviour(new Proton.Alpha(0.7, 0.0));
    emitter.addBehaviour(new Proton.Scale(1.2, 0.2));
    // Orange-brown dust cloud
    emitter.addBehaviour(new Proton.Color('#ff8844', '#aa5522'));
    emitter.addBehaviour(new Proton.RandomDrift(1.5, 0.5, 1.5, 0.05));

    emitter.emit();
    proton.addEmitter(emitter);

    setTimeout(() => {
        emitter.stopEmit();
        setTimeout(() => { _cleanupEmitter(emitter); }, 1500);
    }, 200);
}

/**
 * Heavy stone dust + crimson ember cascade falling from a boss portcullis
 * archway as the gate grinds slowly open.
 */
export function createBossGateDust(position, durationMs = 3400) {
    if (!proton || !position) return;

    // 1. Falling stone dust cloud from archway lintel
    const dust = new Proton.Emitter();
    dust.rate = new Proton.Rate(new Proton.Span(6, 10), new Proton.Span(0.08, 0.14));
    dust.addInitialize(new Proton.Mass(1));
    dust.addInitialize(new Proton.Radius(0.35, 0.75));
    dust.addInitialize(new Proton.Life(1.1, 2.0));
    dust.addInitialize(new Proton.V(new Proton.Span(0.4, 1.1), new Proton.Vector3D(0, -1, 0), 38));

    const dustMat = new THREE.SpriteMaterial({
        map: sparkTexture,
        color: 0xffffff,
        blending: THREE.NormalBlending,
        transparent: true,
        depthWrite: false,
    });
    dust.addInitialize(new Proton.Body(new THREE.Sprite(dustMat)));
    dust.addInitialize(new Proton.Position(new Proton.BoxZone(position.x, position.y + 1.95, position.z, 1.6, 0.25, 0.45)));

    dust.addBehaviour(new Proton.Alpha(0.48, 0.0));
    dust.addBehaviour(new Proton.Scale(0.6, 1.6));
    dust.addBehaviour(new Proton.Color('#9a846c', '#3c2e24'));
    dust.addBehaviour(new Proton.RandomDrift(0.6, -0.3, 0.6, 0.08));

    dust.emit();
    proton.addEmitter(dust);

    // 2. Drifting crimson-orange embers wafting out of the lair
    const embers = new Proton.Emitter();
    embers.rate = new Proton.Rate(new Proton.Span(3, 5), new Proton.Span(0.1, 0.18));
    embers.addInitialize(new Proton.Mass(0.4));
    embers.addInitialize(new Proton.Radius(0.12, 0.26));
    embers.addInitialize(new Proton.Life(1.0, 1.9));
    embers.addInitialize(new Proton.V(new Proton.Span(0.6, 1.4), new Proton.Vector3D(0, 0.6, 0.8), 45));

    const emberMat = new THREE.SpriteMaterial({
        map: sparkTexture,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
    });
    embers.addInitialize(new Proton.Body(new THREE.Sprite(emberMat)));
    embers.addInitialize(new Proton.Position(new Proton.BoxZone(position.x, position.y + 0.7, position.z, 1.4, 1.2, 0.4)));

    embers.addBehaviour(new Proton.Alpha(0.9, 0.0));
    embers.addBehaviour(new Proton.Scale(0.35, 0.08));
    embers.addBehaviour(new Proton.Color('#ff6622', '#bb1810'));
    embers.addBehaviour(new Proton.RandomDrift(0.8, 0.5, 0.8, 0.08));

    embers.emit();
    proton.addEmitter(embers);

    setTimeout(() => {
        dust.stopEmit();
        embers.stopEmit();
        setTimeout(() => {
            _cleanupEmitter(dust);
            _cleanupEmitter(embers);
        }, 2300);
    }, durationMs);
}

/**
 * Ground-level shockwave of dust and sparks when a boss portcullis slams shut.
 */
export function createBossGateSlamDust(position) {
    if (!proton || !position) return;

    const emitter = new Proton.Emitter();
    emitter.rate = new Proton.Rate(new Proton.Span(16, 22), new Proton.Span(0.03));
    emitter.addInitialize(new Proton.Mass(1));
    emitter.addInitialize(new Proton.Radius(0.28, 0.65));
    emitter.addInitialize(new Proton.Life(0.55, 1.15));
    emitter.addInitialize(new Proton.V(new Proton.Span(1.4, 2.8), new Proton.Vector3D(0, 0.35, 0), 140));

    const mat = new THREE.SpriteMaterial({
        map: sparkTexture,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
    });
    emitter.addInitialize(new Proton.Body(new THREE.Sprite(mat)));
    emitter.addInitialize(new Proton.Position(new Proton.BoxZone(position.x, position.y + 0.15, position.z, 1.5, 0.15, 0.35)));

    emitter.addBehaviour(new Proton.Alpha(0.75, 0.0));
    emitter.addBehaviour(new Proton.Scale(0.8, 1.5));
    emitter.addBehaviour(new Proton.Color('#d87848', '#523828'));
    emitter.addBehaviour(new Proton.RandomDrift(1.2, 0.3, 1.2, 0.05));

    emitter.emit();
    proton.addEmitter(emitter);

    setTimeout(() => {
        emitter.stopEmit();
        setTimeout(() => { _cleanupEmitter(emitter); }, 1400);
    }, 180);
}

export function createTreemanAwakening(position) {
    if (!proton) return;

    const emitter = new Proton.Emitter();

    // Gentle magical green swirl
    emitter.rate = new Proton.Rate(new Proton.Span(8, 14), new Proton.Span(0.04));

    emitter.addInitialize(new Proton.Mass(1));
    emitter.addInitialize(new Proton.Radius(0.3, 0.7));
    emitter.addInitialize(new Proton.Life(1.2, 2.0));

    // Upward spiralling drift
    emitter.addInitialize(new Proton.V(1.0, new Proton.Vector3D(0, 1, 0), 150));

    const material = new THREE.SpriteMaterial({
        map: sparkTexture,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
    });
    emitter.addInitialize(new Proton.Body(new THREE.Sprite(material)));

    if (position) {
        emitter.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + 0.5, position.z)));
    }

    emitter.addBehaviour(new Proton.Alpha(0.6, 0.0));
    emitter.addBehaviour(new Proton.Scale(1.0, 0.3));
    // Deep green → bright emerald
    emitter.addBehaviour(new Proton.Color('#22cc44', '#88ffaa'));
    emitter.addBehaviour(new Proton.RandomDrift(1.2, 0.8, 1.2, 0.04));

    emitter.emit();
    proton.addEmitter(emitter);

    setTimeout(() => {
        emitter.stopEmit();
        setTimeout(() => { _cleanupEmitter(emitter); }, 2500);
    }, 2000);
}

export function createMinotaurRage(position) {
    if (!proton) return;

    const emitter = new Proton.Emitter();

    // Subtle, menacing red aura — not over-the-top
    emitter.rate = new Proton.Rate(new Proton.Span(6, 10), new Proton.Span(0.05));

    emitter.addInitialize(new Proton.Mass(1));
    emitter.addInitialize(new Proton.Radius(0.2, 0.5));
    emitter.addInitialize(new Proton.Life(0.8, 1.5));

    // Slow upward drift — ominous rising energy
    emitter.addInitialize(new Proton.V(1.2, new Proton.Vector3D(0, 1, 0), 140));

    const material = new THREE.SpriteMaterial({
        map: sparkTexture,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
    });
    emitter.addInitialize(new Proton.Body(new THREE.Sprite(material)));

    if (position) {
        emitter.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + 0.5, position.z)));
    }

    emitter.addBehaviour(new Proton.Alpha(0.5, 0.0));
    emitter.addBehaviour(new Proton.Scale(0.8, 0.1));
    // Dark red → crimson
    emitter.addBehaviour(new Proton.Color('#ff2222', '#aa0000'));
    emitter.addBehaviour(new Proton.RandomDrift(0.8, 0.3, 0.8, 0.05));

    emitter.emit();
    proton.addEmitter(emitter);

    setTimeout(() => {
        emitter.stopEmit();
        setTimeout(() => { _cleanupEmitter(emitter); }, 2000);
    }, 1500);
}

export function createDemonCleave(position) {
    if (!proton) return;

    const emitter = new Proton.Emitter();

    // Sudden, explosive red burst
    emitter.rate = new Proton.Rate(new Proton.Span(15, 25), new Proton.Span(0.02));

    emitter.addInitialize(new Proton.Mass(1));
    emitter.addInitialize(new Proton.Radius(0.5, 1.2));
    emitter.addInitialize(new Proton.Life(0.5, 1.0));

    // Fast outward motion
    emitter.addInitialize(new Proton.V(2.5, new Proton.Vector3D(0, 0.5, 0), 180));

    const material = new THREE.SpriteMaterial({
        map: sparkTexture,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
    });
    emitter.addInitialize(new Proton.Body(new THREE.Sprite(material)));

    if (position) {
        emitter.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + 0.6, position.z)));
    }

    emitter.addBehaviour(new Proton.Alpha(0.8, 0.0));
    emitter.addBehaviour(new Proton.Scale(1.5, 0.2));
    // Bright red to dark red fade
    emitter.addBehaviour(new Proton.Color('#ff0000', '#660000'));
    emitter.addBehaviour(new Proton.RandomDrift(1.5, 1.0, 1.5, 0.05));

    emitter.emit();
    proton.addEmitter(emitter);

    setTimeout(() => {
        emitter.stopEmit();
        setTimeout(() => { _cleanupEmitter(emitter); }, 1500);
    }, 300);
}

export function createTidalWave(position) {
    if (!proton) return;

    const px = position ? position.x : 0;
    const py = position ? position.y : 0;
    const pz = position ? position.z : 0;

    // ── Layer 1: Deep surge — heavy dark-blue water bursting outward at low height ──
    const surgeEmitter = new Proton.Emitter();
    surgeEmitter.rate = new Proton.Rate(new Proton.Span(14, 22), new Proton.Span(0.025));
    surgeEmitter.addInitialize(new Proton.Mass(1));
    surgeEmitter.addInitialize(new Proton.Radius(0.6, 1.2));
    // Wide life variance → particles die at very different distances, no hard circular edge
    surgeEmitter.addInitialize(new Proton.Life(0.3, 1.4));
    // Lower speed so particles don't reliably reach the corridor walls
    surgeEmitter.addInitialize(new Proton.V(2.2, new Proton.Vector3D(0, 0.25, 1), 180));
    surgeEmitter.addInitialize(new Proton.Body(new THREE.Sprite(
        new THREE.SpriteMaterial({ map: waterDropTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
    )));
    surgeEmitter.addInitialize(new Proton.Position(new Proton.PointZone(px, py + 0.2, pz)));
    surgeEmitter.addBehaviour(new Proton.Alpha(0.85, 0.0));
    surgeEmitter.addBehaviour(new Proton.Scale(2.4, 0.4));
    surgeEmitter.addBehaviour(new Proton.Color('#0055bb', '#003399'));
    // Strong drift makes paths curve and wander — prevents straight lines to walls
    surgeEmitter.addBehaviour(new Proton.RandomDrift(1.2, 0.6, 1.2, 0.05));

    // ── Layer 2: Wave crest — bright cyan/white mid-height burst ──────────────────
    const crestEmitter = new Proton.Emitter();
    crestEmitter.rate = new Proton.Rate(new Proton.Span(16, 26), new Proton.Span(0.02));
    crestEmitter.addInitialize(new Proton.Mass(1));
    crestEmitter.addInitialize(new Proton.Radius(0.3, 0.75));
    crestEmitter.addInitialize(new Proton.Life(0.25, 1.1));
    crestEmitter.addInitialize(new Proton.V(2.0, new Proton.Vector3D(0, 0.7, 1), 180));
    crestEmitter.addInitialize(new Proton.Body(new THREE.Sprite(
        new THREE.SpriteMaterial({ map: waterDropTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
    )));
    crestEmitter.addInitialize(new Proton.Position(new Proton.PointZone(px, py + 0.6, pz)));
    crestEmitter.addBehaviour(new Proton.Alpha(1.0, 0.0));
    crestEmitter.addBehaviour(new Proton.Scale(1.4, 0.1));
    crestEmitter.addBehaviour(new Proton.Color('#88ddff', '#0077cc'));
    crestEmitter.addBehaviour(new Proton.RandomDrift(1.3, 0.8, 1.3, 0.055));

    // ── Layer 3: Foam & mist — small white particles that scatter and linger ──────
    const foamEmitter = new Proton.Emitter();
    foamEmitter.rate = new Proton.Rate(new Proton.Span(10, 16), new Proton.Span(0.03));
    foamEmitter.addInitialize(new Proton.Mass(1));
    foamEmitter.addInitialize(new Proton.Radius(0.1, 0.3));
    foamEmitter.addInitialize(new Proton.Life(0.4, 1.5));
    foamEmitter.addInitialize(new Proton.V(1.6, new Proton.Vector3D(0, 1, 0.4), 130));
    foamEmitter.addInitialize(new Proton.Body(new THREE.Sprite(
        new THREE.SpriteMaterial({ map: waterFoamTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
    )));
    foamEmitter.addInitialize(new Proton.Position(new Proton.PointZone(px, py + 1.0, pz)));
    foamEmitter.addBehaviour(new Proton.Alpha(0.9, 0.0));
    foamEmitter.addBehaviour(new Proton.Scale(0.8, 0.05));
    foamEmitter.addBehaviour(new Proton.Color('#ddf6ff', '#aaddff'));
    // High drift makes foam feel chaotic — also breaks uniform radial boundary
    foamEmitter.addBehaviour(new Proton.RandomDrift(1.8, 1.1, 1.8, 0.08));

    // Kick off all three layers
    surgeEmitter.emit();  proton.addEmitter(surgeEmitter);
    crestEmitter.emit();  proton.addEmitter(crestEmitter);
    foamEmitter.emit();   proton.addEmitter(foamEmitter);

    // Surge fades first, then crest, foam lingers longest
    setTimeout(() => { surgeEmitter.stopEmit(); }, 350);
    setTimeout(() => { crestEmitter.stopEmit(); }, 500);
    setTimeout(() => {
        foamEmitter.stopEmit();
        setTimeout(() => {
            _cleanupEmitter(surgeEmitter);
            _cleanupEmitter(crestEmitter);
            _cleanupEmitter(foamEmitter);
        }, 2500);
    }, 650);
}

export function createPoisonCloud(position) {
    if (!proton) return;

    const emitter = new Proton.Emitter();

    // Slow billowing toxic cloud — contained around the monster
    emitter.rate = new Proton.Rate(new Proton.Span(10, 15), new Proton.Span(0.04));

    emitter.addInitialize(new Proton.Mass(1));
    emitter.addInitialize(new Proton.Radius(0.3, 0.7));
    emitter.addInitialize(new Proton.Life(1.2, 2.0));

    // Slow outward drift upward — cloud rising
    emitter.addInitialize(new Proton.V(0.3, new Proton.Vector3D(0, 1, 0), 180));

    const material = new THREE.SpriteMaterial({
        map: sparkTexture,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
    });
    emitter.addInitialize(new Proton.Body(new THREE.Sprite(material)));

    if (position) {
        emitter.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + 0.5, position.z)));
    }

    // Dark toxic green — starts murky, fades out
    emitter.addBehaviour(new Proton.Alpha(0.7, 0.0));
    emitter.addBehaviour(new Proton.Scale(0.8, 0.2));
    emitter.addBehaviour(new Proton.Color('#22cc44', '#005500'));
    emitter.addBehaviour(new Proton.RandomDrift(0.5, 0.3, 0.5, 0.05));

    emitter.emit();
    proton.addEmitter(emitter);

    // Keep emitting for longer to sell the "cloud" feel
    setTimeout(() => {
        emitter.stopEmit();
        setTimeout(() => { _cleanupEmitter(emitter); }, 3500);
    }, 800);
}

export function createIceCloud(position) {
    if (!proton) return;

    const emitter = new Proton.Emitter();

    // Slow billowing ice cloud — contained around the monster
    emitter.rate = new Proton.Rate(new Proton.Span(10, 15), new Proton.Span(0.04));

    emitter.addInitialize(new Proton.Mass(1));
    emitter.addInitialize(new Proton.Radius(0.3, 0.7));
    emitter.addInitialize(new Proton.Life(1.2, 2.0));

    // Slow outward drift upward — cloud rising
    emitter.addInitialize(new Proton.V(0.3, new Proton.Vector3D(0, 1, 0), 180));

    const material = new THREE.SpriteMaterial({
        map: sparkTexture,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
    });
    emitter.addInitialize(new Proton.Body(new THREE.Sprite(material)));

    if (position) {
        emitter.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + 0.5, position.z)));
    }

    // Deep icy blue — starts vivid, fades out
    emitter.addBehaviour(new Proton.Alpha(0.9, 0.0));
    emitter.addBehaviour(new Proton.Scale(0.8, 0.2));
    emitter.addBehaviour(new Proton.Color('#0088ff', '#003399'));
    emitter.addBehaviour(new Proton.RandomDrift(0.5, 0.3, 0.5, 0.05));

    emitter.emit();
    proton.addEmitter(emitter);

    setTimeout(() => {
        emitter.stopEmit();
        setTimeout(() => { _cleanupEmitter(emitter); }, 3500);
    }, 800);
}

export function createCrocodileSparkle(position) {
    if (!proton) return;

    // Two-wave sparkle: a fast outward burst of bright gold stars, then
    // a slower lingering shimmer of white glints rising upward.

    // Wave 1 — explosive outward gold burst
    const emitter1 = new Proton.Emitter();
    emitter1.rate = new Proton.Rate(new Proton.Span(25, 35), new Proton.Span(0.01));
    emitter1.addInitialize(new Proton.Mass(1));
    emitter1.addInitialize(new Proton.Radius(0.3, 1.0));
    emitter1.addInitialize(new Proton.Life(0.4, 0.8));
    emitter1.addInitialize(new Proton.V(4.0, new Proton.Vector3D(0, 1, 0), 180));
    const mat1 = new THREE.SpriteMaterial({
        map: sparkTexture, color: 0xffffff,
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    });
    emitter1.addInitialize(new Proton.Body(new THREE.Sprite(mat1)));
    if (position) {
        emitter1.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + 0.8, position.z)));
    }
    emitter1.addBehaviour(new Proton.Alpha(1.0, 0.0));
    emitter1.addBehaviour(new Proton.Scale(1.4, 0.1));
    emitter1.addBehaviour(new Proton.Color('#ffffff', '#ffdd00')); // white → gold
    emitter1.addBehaviour(new Proton.RandomDrift(1.0, 0.8, 1.0, 0.04));
    emitter1.emit();
    proton.addEmitter(emitter1);
    setTimeout(() => {
        emitter1.stopEmit();
        setTimeout(() => { _cleanupEmitter(emitter1); }, 1000);
    }, 80);

    // Wave 2 — slow rising white glints
    const emitter2 = new Proton.Emitter();
    emitter2.rate = new Proton.Rate(new Proton.Span(10, 16), new Proton.Span(0.04));
    emitter2.addInitialize(new Proton.Mass(1));
    emitter2.addInitialize(new Proton.Radius(0.2, 0.5));
    emitter2.addInitialize(new Proton.Life(0.8, 1.5));
    emitter2.addInitialize(new Proton.V(0.8, new Proton.Vector3D(0, 1, 0), 160));
    const mat2 = new THREE.SpriteMaterial({
        map: sparkTexture, color: 0xffffff,
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    });
    emitter2.addInitialize(new Proton.Body(new THREE.Sprite(mat2)));
    if (position) {
        emitter2.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + 0.6, position.z)));
    }
    emitter2.addBehaviour(new Proton.Alpha(0.8, 0.0));
    emitter2.addBehaviour(new Proton.Scale(0.8, 0.05));
    emitter2.addBehaviour(new Proton.Color('#ffffcc', '#ffaa00')); // pale yellow → amber
    emitter2.addBehaviour(new Proton.RandomDrift(1.5, 1.2, 1.5, 0.05));
    emitter2.emit();
    proton.addEmitter(emitter2);
    setTimeout(() => {
        emitter2.stopEmit();
        setTimeout(() => { _cleanupEmitter(emitter2); }, 2000);
    }, 500);
}

export function createLizardVenomSpit(position) {
    if (!proton) return;

    const emitter = new Proton.Emitter();

    // Toxic venom spray — acid green burst with downward drip bias
    emitter.rate = new Proton.Rate(new Proton.Span(18, 28), new Proton.Span(0.02));

    emitter.addInitialize(new Proton.Mass(1));
    emitter.addInitialize(new Proton.Radius(0.3, 0.9));
    emitter.addInitialize(new Proton.Life(0.7, 1.4));

    // Wide outward spray with slight downward arc
    emitter.addInitialize(new Proton.V(2.0, new Proton.Vector3D(0, -0.3, 0), 180));

    const material = new THREE.SpriteMaterial({
        map: sparkTexture,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
    });
    emitter.addInitialize(new Proton.Body(new THREE.Sprite(material)));

    if (position) {
        emitter.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + 1.0, position.z)));
    }

    emitter.addBehaviour(new Proton.Alpha(0.85, 0.0));
    emitter.addBehaviour(new Proton.Scale(1.3, 0.15));
    // Bright acid green to dark bile green
    emitter.addBehaviour(new Proton.Color('#aaff22', '#335500'));
    emitter.addBehaviour(new Proton.RandomDrift(0.8, 0.5, 0.8, 0.04));

    emitter.emit();
    proton.addEmitter(emitter);

    setTimeout(() => {
        emitter.stopEmit();
        setTimeout(() => { _cleanupEmitter(emitter); }, 2000);
    }, 400);
}

export function createHellSpawn(position) {
    if (!proton) return;

    // A two-phase hellish eruption:
    // 1. A burst of deep red flames.
    // 2. A swirling vortex of dark purple rot-energy.

    // --- Phase 1: Red Flames ---
    const flames = new Proton.Emitter();
    flames.rate = new Proton.Rate(new Proton.Span(20, 30), new Proton.Span(0.015));
    flames.addInitialize(new Proton.Mass(1));
    flames.addInitialize(new Proton.Radius(0.5, 1.2));
    flames.addInitialize(new Proton.Life(0.8, 1.5));
    flames.addInitialize(new Proton.V(2.5, new Proton.Vector3D(0, 1, 0), 160));
    const matFlames = new THREE.SpriteMaterial({
        map: sparkTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false
    });
    flames.addInitialize(new Proton.Body(new THREE.Sprite(matFlames)));
    if (position) flames.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + 0.2, position.z)));
    flames.addBehaviour(new Proton.Alpha(1, 0));
    flames.addBehaviour(new Proton.Scale(2.5, 0.5));
    flames.addBehaviour(new Proton.Color('#ff0000', '#660000'));
    flames.addBehaviour(new Proton.RandomDrift(1.2, 0.8, 1.2, 0.05));

    // --- Phase 2: Purple Rot Swirl ---
    const rot = new Proton.Emitter();
    rot.rate = new Proton.Rate(new Proton.Span(15, 25), new Proton.Span(0.03));
    rot.addInitialize(new Proton.Mass(1));
    rot.addInitialize(new Proton.Radius(0.3, 0.8));
    rot.addInitialize(new Proton.Life(1.5, 2.5));
    rot.addInitialize(new Proton.V(1.2, new Proton.Vector3D(0, 1, 0), 180));
    const matRot = new THREE.SpriteMaterial({
        map: sparkTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false
    });
    rot.addInitialize(new Proton.Body(new THREE.Sprite(matRot)));
    if (position) rot.addInitialize(new Proton.Position(new Proton.PointZone(position.x, position.y + 0.8, position.z)));
    rot.addBehaviour(new Proton.Alpha(0.6, 0));
    rot.addBehaviour(new Proton.Scale(1.8, 0.2));
    rot.addBehaviour(new Proton.Color('#8800ff', '#440066')); // Deep purple/rot color
    rot.addBehaviour(new Proton.RandomDrift(2.0, 1.5, 2.0, 0.06));

    flames.emit(); proton.addEmitter(flames);
    rot.emit(); proton.addEmitter(rot);

    setTimeout(() => { flames.stopEmit(); }, 500);
    setTimeout(() => {
        rot.stopEmit();
        setTimeout(() => {
            _cleanupEmitter(flames);
            _cleanupEmitter(rot);
        }, 3000);
    }, 1200);
}

export function createCrowWizardFireAoe(position) {
    if (!proton) return;

    const px = position ? position.x : 0;
    const py = position ? position.y : 0;
    const pz = position ? position.z : 0;

    // Erupting fire column — intense orange/red core, contained around the monster
    const fireCore = new Proton.Emitter();
    fireCore.rate = new Proton.Rate(new Proton.Span(12, 18), new Proton.Span(0.02));
    fireCore.addInitialize(new Proton.Mass(1));
    fireCore.addInitialize(new Proton.Radius(0.2, 0.5));
    fireCore.addInitialize(new Proton.Life(0.5, 1.0));
    fireCore.addInitialize(new Proton.V(1.2, new Proton.Vector3D(0, 1, 0), 160));
    fireCore.addInitialize(new Proton.Body(new THREE.Sprite(
        new THREE.SpriteMaterial({ map: sparkTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
    )));
    fireCore.addInitialize(new Proton.Position(new Proton.PointZone(px, py + 0.2, pz)));
    fireCore.addBehaviour(new Proton.Alpha(1.0, 0.0));
    fireCore.addBehaviour(new Proton.Scale(1.0, 0.2));
    fireCore.addBehaviour(new Proton.Color('#ff6600', '#cc2200'));
    fireCore.addBehaviour(new Proton.RandomDrift(0.6, 0.4, 0.6, 0.05));

    // Ember scatter — small fast sparks bursting outward
    const embers = new Proton.Emitter();
    embers.rate = new Proton.Rate(new Proton.Span(10, 15), new Proton.Span(0.025));
    embers.addInitialize(new Proton.Mass(1));
    embers.addInitialize(new Proton.Radius(0.1, 0.25));
    embers.addInitialize(new Proton.Life(0.3, 0.7));
    embers.addInitialize(new Proton.V(1.5, new Proton.Vector3D(0, 0.3, 1), 180));
    embers.addInitialize(new Proton.Body(new THREE.Sprite(
        new THREE.SpriteMaterial({ map: sparkTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
    )));
    embers.addInitialize(new Proton.Position(new Proton.PointZone(px, py + 0.5, pz)));
    embers.addBehaviour(new Proton.Alpha(0.9, 0.0));
    embers.addBehaviour(new Proton.Scale(0.6, 0.05));
    embers.addBehaviour(new Proton.Color('#ffaa00', '#ff4400'));
    embers.addBehaviour(new Proton.RandomDrift(0.8, 0.3, 0.8, 0.06));

    fireCore.emit(); proton.addEmitter(fireCore);
    embers.emit();   proton.addEmitter(embers);

    setTimeout(() => { fireCore.stopEmit(); }, 500);
    setTimeout(() => {
        embers.stopEmit();
        setTimeout(() => {
            _cleanupEmitter(fireCore);
            _cleanupEmitter(embers);
        }, 2000);
    }, 700);
}

// Flame Spawn "Fireball" — a compact fire burst that flares up around the
// caster (NOT a screen-filling explosion). Two layers: a tight fireball core and
// a small ember scatter, both kept close to the monster with low velocity and
// drift. Sized similarly to the crow's contained fire column.
export function createFlameSpawnFireball(position) {
    if (!proton) return;

    const px = position ? position.x : 0;
    const py = position ? position.y : 0;
    const pz = position ? position.z : 0;

    // Tight fireball core — flares around the caster, fading white-hot to red.
    const ball = new Proton.Emitter();
    ball.rate = new Proton.Rate(new Proton.Span(14, 20), new Proton.Span(0.02));
    ball.addInitialize(new Proton.Mass(1));
    ball.addInitialize(new Proton.Radius(0.25, 0.6));
    ball.addInitialize(new Proton.Life(0.4, 0.8));
    ball.addInitialize(new Proton.V(1.0, new Proton.Vector3D(0, 1, 0), 150));
    ball.addInitialize(new Proton.Body(new THREE.Sprite(
        new THREE.SpriteMaterial({ map: sparkTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
    )));
    ball.addInitialize(new Proton.Position(new Proton.PointZone(px, py + 0.7, pz)));
    ball.addBehaviour(new Proton.Alpha(1.0, 0.0));
    ball.addBehaviour(new Proton.Scale(1.1, 0.2));
    ball.addBehaviour(new Proton.Color('#fff2b0', '#cc2200'));
    ball.addBehaviour(new Proton.RandomDrift(0.6, 0.5, 0.6, 0.05));

    // Small ember scatter — short-lived sparks kept close to the monster.
    const embers = new Proton.Emitter();
    embers.rate = new Proton.Rate(new Proton.Span(12, 18), new Proton.Span(0.025));
    embers.addInitialize(new Proton.Mass(1));
    embers.addInitialize(new Proton.Radius(0.1, 0.22));
    embers.addInitialize(new Proton.Life(0.3, 0.6));
    embers.addInitialize(new Proton.V(1.6, new Proton.Vector3D(0, 0.4, 1), 170));
    embers.addInitialize(new Proton.Body(new THREE.Sprite(
        new THREE.SpriteMaterial({ map: sparkTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
    )));
    embers.addInitialize(new Proton.Position(new Proton.PointZone(px, py + 0.6, pz)));
    embers.addBehaviour(new Proton.Alpha(0.9, 0.0));
    embers.addBehaviour(new Proton.Scale(0.5, 0.05));
    embers.addBehaviour(new Proton.Color('#ffd23a', '#ff3300'));
    embers.addBehaviour(new Proton.RandomDrift(0.9, 0.4, 0.9, 0.05));

    ball.emit();   proton.addEmitter(ball);
    embers.emit(); proton.addEmitter(embers);

    setTimeout(() => { ball.stopEmit(); }, 420);
    setTimeout(() => {
        embers.stopEmit();
        setTimeout(() => {
            _cleanupEmitter(ball);
            _cleanupEmitter(embers);
        }, 1600);
    }, 600);
}

export function createCrowWizardCure(position) {
    if (!proton) return;

    const px = position ? position.x : 0;
    const py = position ? position.y : 0;
    const pz = position ? position.z : 0;

    // Pure white healing aura rising upward — bright at the core, fading
    // into a soft cool-white as particles drift up.
    const aura = new Proton.Emitter();
    aura.rate = new Proton.Rate(new Proton.Span(18, 28), new Proton.Span(0.025));
    aura.addInitialize(new Proton.Mass(1));
    aura.addInitialize(new Proton.Radius(0.3, 0.8));
    aura.addInitialize(new Proton.Life(1.0, 2.2));
    aura.addInitialize(new Proton.V(1.5, new Proton.Vector3D(0, 1, 0), 130));
    aura.addInitialize(new Proton.Body(new THREE.Sprite(
        new THREE.SpriteMaterial({ map: sparkTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
    )));
    aura.addInitialize(new Proton.Position(new Proton.PointZone(px, py + 0.3, pz)));
    aura.addBehaviour(new Proton.Alpha(0.9, 0.0));
    aura.addBehaviour(new Proton.Scale(1.6, 0.2));
    aura.addBehaviour(new Proton.Color('#ffffff', '#e8f4ff'));
    aura.addBehaviour(new Proton.RandomDrift(1.0, 0.8, 1.0, 0.04));

    // Bright white sparkle motes drifting overhead
    const sparkles = new Proton.Emitter();
    sparkles.rate = new Proton.Rate(new Proton.Span(10, 16), new Proton.Span(0.04));
    sparkles.addInitialize(new Proton.Mass(1));
    sparkles.addInitialize(new Proton.Radius(0.1, 0.3));
    sparkles.addInitialize(new Proton.Life(1.5, 3.0));
    sparkles.addInitialize(new Proton.V(0.8, new Proton.Vector3D(0, 0.5, 1), 180));
    sparkles.addInitialize(new Proton.Body(new THREE.Sprite(
        new THREE.SpriteMaterial({ map: sparkTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
    )));
    sparkles.addInitialize(new Proton.Position(new Proton.PointZone(px, py + 1.0, pz)));
    sparkles.addBehaviour(new Proton.Alpha(1.0, 0.0));
    sparkles.addBehaviour(new Proton.Scale(0.6, 0.05));
    sparkles.addBehaviour(new Proton.Color('#ffffff', '#ffffff'));
    sparkles.addBehaviour(new Proton.RandomDrift(1.5, 1.0, 1.5, 0.05));

    aura.emit();     proton.addEmitter(aura);
    sparkles.emit(); proton.addEmitter(sparkles);

    setTimeout(() => { aura.stopEmit(); }, 900);
    setTimeout(() => {
        sparkles.stopEmit();
        setTimeout(() => {
            _cleanupEmitter(aura);
            _cleanupEmitter(sparkles);
        }, 3500);
    }, 1400);
}

export function createCrowWizardFear(position) {
    if (!proton) return;

    const px = position ? position.x : 0;
    const py = position ? position.y : 0;
    const pz = position ? position.z : 0;

    // Dark swirling shadow wisps — ominous purple/black tendrils
    const shadows = new Proton.Emitter();
    shadows.rate = new Proton.Rate(new Proton.Span(16, 24), new Proton.Span(0.03));
    shadows.addInitialize(new Proton.Mass(1));
    shadows.addInitialize(new Proton.Radius(0.4, 1.0));
    shadows.addInitialize(new Proton.Life(0.8, 1.8));
    shadows.addInitialize(new Proton.V(2.0, new Proton.Vector3D(0, 0.4, 1), 170));
    shadows.addInitialize(new Proton.Body(new THREE.Sprite(
        new THREE.SpriteMaterial({ map: sparkTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
    )));
    shadows.addInitialize(new Proton.Position(new Proton.PointZone(px, py + 0.4, pz)));
    shadows.addBehaviour(new Proton.Alpha(0.75, 0.0));
    shadows.addBehaviour(new Proton.Scale(1.8, 0.2));
    shadows.addBehaviour(new Proton.Color('#440066', '#220033'));
    shadows.addBehaviour(new Proton.RandomDrift(1.6, 0.9, 1.6, 0.055));

    // Dark energy crackle — quick white-purple flickers
    const crackle = new Proton.Emitter();
    crackle.rate = new Proton.Rate(new Proton.Span(10, 16), new Proton.Span(0.02));
    crackle.addInitialize(new Proton.Mass(1));
    crackle.addInitialize(new Proton.Radius(0.1, 0.35));
    crackle.addInitialize(new Proton.Life(0.2, 0.6));
    crackle.addInitialize(new Proton.V(3.5, new Proton.Vector3D(0, 0.2, 1), 180));
    crackle.addInitialize(new Proton.Body(new THREE.Sprite(
        new THREE.SpriteMaterial({ map: sparkTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
    )));
    crackle.addInitialize(new Proton.Position(new Proton.PointZone(px, py + 0.6, pz)));
    crackle.addBehaviour(new Proton.Alpha(1.0, 0.0));
    crackle.addBehaviour(new Proton.Scale(0.9, 0.05));
    crackle.addBehaviour(new Proton.Color('#cc88ff', '#6600aa'));
    crackle.addBehaviour(new Proton.RandomDrift(2.2, 0.7, 2.2, 0.04));

    shadows.emit(); proton.addEmitter(shadows);
    crackle.emit(); proton.addEmitter(crackle);

    setTimeout(() => { crackle.stopEmit(); }, 400);
    setTimeout(() => {
        shadows.stopEmit();
        setTimeout(() => {
            _cleanupEmitter(shadows);
            _cleanupEmitter(crackle);
        }, 2500);
    }, 700);
}

const _activeBeams = [];

/**
 * Fires a vivid 3D multi-layered arcane eye beam from `originPos` (an Eye-Tyrant
 * stalk tip) to `targetPos` (the party), with an additive core, outer glow
 * sheath, flaring muzzle orb, and Proton spark burst at the stalk origin.
 */
export function createBeholderBeam(originPos, targetPos, coreHex = '#ffffff', glowHex = '#8060ff') {
    if (!sceneRef || !originPos || !targetPos) return;

    const start = originPos.clone();
    const end = targetPos.clone();
    const delta = new THREE.Vector3().subVectors(end, start);
    const fullLen = delta.length();
    if (fullLen < 0.05) return;

    // Pull endpoint slightly short of the camera lens so it doesn't clip near plane
    const dir = delta.clone().divideScalar(fullLen);
    const beamLen = Math.max(0.2, fullLen - 0.35);
    const mid = start.clone().addScaledVector(dir, beamLen * 0.5);

    const group = new THREE.Group();

    const coreGeom = new THREE.CylinderGeometry(0.024, 0.038, beamLen, 8, 1, true);
    const coreMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(coreHex),
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 1.0,
        depthWrite: false,
        side: THREE.DoubleSide,
    });
    const coreMesh = new THREE.Mesh(coreGeom, coreMat);

    const auraGeom = new THREE.CylinderGeometry(0.075, 0.125, beamLen, 8, 1, true);
    const auraMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(glowHex),
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        side: THREE.DoubleSide,
    });
    const auraMesh = new THREE.Mesh(auraGeom, auraMat);

    const beamPivot = new THREE.Group();
    beamPivot.position.copy(mid);
    beamPivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    beamPivot.add(coreMesh, auraMesh);
    group.add(beamPivot);

    const muzzleMat = new THREE.SpriteMaterial({
        map: sparkTexture,
        color: new THREE.Color(glowHex),
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
    });
    const muzzleSprite = new THREE.Sprite(muzzleMat);
    muzzleSprite.position.copy(start);
    muzzleSprite.scale.set(0.55, 0.55, 1);
    group.add(muzzleSprite);

    sceneRef.add(group);
    _activeBeams.push({
        group,
        coreMesh,
        auraMesh,
        coreMat,
        auraMat,
        muzzleSprite,
        muzzleMat,
        geoms: [coreGeom, auraGeom],
        mats: [coreMat, auraMat, muzzleMat],
        elapsed: 0,
        duration: 0.46,
    });

    // Additive spark spray from the eye stalk tip along the beam
    if (proton && sparkTexture) {
        const sparks = new Proton.Emitter();
        sparks.rate = new Proton.Rate(new Proton.Span(10, 16), new Proton.Span(0.025));
        sparks.addInitialize(new Proton.Mass(1));
        sparks.addInitialize(new Proton.Radius(0.08, 0.22));
        sparks.addInitialize(new Proton.Life(0.22, 0.48));
        sparks.addInitialize(new Proton.V(2.4, new Proton.Vector3D(dir.x, dir.y, dir.z), 45));
        sparks.addInitialize(new Proton.Body(new THREE.Sprite(
            new THREE.SpriteMaterial({ map: sparkTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
        )));
        sparks.addInitialize(new Proton.Position(new Proton.PointZone(start.x, start.y, start.z)));
        sparks.addBehaviour(new Proton.Alpha(1.0, 0.0));
        sparks.addBehaviour(new Proton.Scale(0.65, 0.05));
        sparks.addBehaviour(new Proton.Color(coreHex, glowHex));
        sparks.addBehaviour(new Proton.RandomDrift(0.9, 0.9, 0.9, 0.04));

        sparks.emit();
        proton.addEmitter(sparks);
        setTimeout(() => {
            sparks.stopEmit();
            setTimeout(() => _cleanupEmitter(sparks), 1200);
        }, 280);
    }
}

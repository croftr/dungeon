import * as THREE from 'three';
import {
    BatchedParticleRenderer,
    ParticleSystem,
    ConeEmitter,
    SphereEmitter,
    CircleEmitter,
    ConstantValue,
    IntervalValue,
    ConstantColor,
    ColorRange,
    ColorOverLife,
    SizeOverLife,
    PiecewiseBezier,
    Bezier,
    RenderMode,
    Vector4,
} from 'three.quarks';

let batchRenderer = null;
let sceneRef = null;
let cameraRef = null;

// ─── Shared glow texture ───────────────────────────────────────────────────
function createGlowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.2, 'rgba(255,255,255,0.8)');
        g.addColorStop(0.6, 'rgba(255,255,255,0.3)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
    }
    return new THREE.CanvasTexture(canvas);
}

// ─── Helpers ───────────────────────────────────────────────────────────────
// Returns a position slightly in front of the camera — good for targeted skills
function _frontPos(distance = 1.5) {
    const dir = new THREE.Vector3();
    cameraRef.getWorldDirection(dir);
    return new THREE.Vector3().copy(cameraRef.position).addScaledVector(dir, distance);
}

// Spin up a system, add it to the scene, then auto-clean after maxLife seconds
function _spawn(system, pos, maxLife = 2.5) {
    batchRenderer.addSystem(system);
    sceneRef.add(system.emitter);
    system.emitter.position.copy(pos);
    setTimeout(() => {
        batchRenderer.deleteSystem(system);
        sceneRef.remove(system.emitter);
    }, maxLife * 1000);
}

function _mat(texture) {
    return new THREE.MeshBasicMaterial({
        map: texture,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
    });
}

// ─── Shared bezier curves ──────────────────────────────────────────────────
const FADE_OUT = new PiecewiseBezier([[new Bezier(1, 0.7, 0.3, 0), 0]]);
const GROW_FADE = new PiecewiseBezier([[new Bezier(0.2, 0.8, 0.6, 0), 0]]);

// ══════════════════════════════════════════════════════════════════════════
//  SANCTUARY — Alaric (Paladin)
//  Divine light bursting outward + rising holy motes  (silver-violet)
// ══════════════════════════════════════════════════════════════════════════
export function triggerSanctuaryEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const pos = cameraRef.position;

    // Expanding sphere shield
    const burst = new ParticleSystem({
        duration: 1.2, looping: false,
        startLife: new IntervalValue(0.5, 1.2),
        startSpeed: new IntervalValue(2.0, 6.0),
        startSize: new IntervalValue(0.06, 0.22),
        startColor: new ConstantColor(new Vector4(0.9, 0.85, 1.0, 1)),
        worldSpace: true, maxParticle: 160,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(120), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.3, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    burst.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1.0, 0.95, 1.0, 1), new Vector4(0.7, 0.6, 1.0, 0))));
    burst.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(burst, pos, 2.0);

    // Rising holy motes
    const motes = new ParticleSystem({
        duration: 2.0, looping: false,
        startLife: new IntervalValue(0.8, 2.0),
        startSpeed: new IntervalValue(0.3, 1.5),
        startSize: new IntervalValue(0.03, 0.12),
        startColor: new ConstantColor(new Vector4(1, 1, 1, 0.9)),
        worldSpace: true, maxParticle: 80,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(60), cycle: 1, interval: 0.05, probability: 1 }],
        shape: new ConeEmitter({ radius: 0.6, thickness: 1, arc: Math.PI * 2, angle: Math.PI / 5 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    motes.addBehavior(new ColorOverLife(new ColorRange(new Vector4(0.85, 0.8, 1.0, 1), new Vector4(0.6, 0.5, 1.0, 0))));
    motes.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(motes, pos, 3.0);
}

// ══════════════════════════════════════════════════════════════════════════
//  HOLY RADIANCE — Alaric (Paladin)
//  Warm golden light raining down from above  (healing / warm white-gold)
// ══════════════════════════════════════════════════════════════════════════
export function triggerHolyRadianceEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const above = new THREE.Vector3().copy(cameraRef.position).add(new THREE.Vector3(0, 1.5, 0));

    // Downward golden rain
    const rain = new ParticleSystem({
        duration: 1.5, looping: false,
        startLife: new IntervalValue(0.4, 1.0),
        startSpeed: new IntervalValue(1.5, 4.0),
        startSize: new IntervalValue(0.05, 0.18),
        startColor: new ConstantColor(new Vector4(1, 0.95, 0.5, 1)),
        worldSpace: true, maxParticle: 120,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(90), cycle: 1, interval: 0.01, probability: 1 }],
        // Wide downward cone — spawn above, fire downward
        shape: new ConeEmitter({ radius: 0.8, thickness: 1, arc: Math.PI * 2, angle: Math.PI / 2.2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    rain.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1, 1, 0.7, 1), new Vector4(1, 0.8, 0.2, 0))));
    rain.addBehavior(new SizeOverLife(FADE_OUT));
    // Flip cone downward
    rain.emitter.rotation.set(Math.PI, 0, 0);
    _spawn(rain, above, 2.0);

    // Floor bloom — burst at feet as light lands
    const bloom = new ParticleSystem({
        duration: 0.8, looping: false,
        startLife: new IntervalValue(0.3, 0.7),
        startSpeed: new IntervalValue(0.5, 2.5),
        startSize: new IntervalValue(0.08, 0.25),
        startColor: new ConstantColor(new Vector4(1, 0.9, 0.4, 1)),
        worldSpace: true, maxParticle: 60,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(45), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new CircleEmitter({ radius: 0.5, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    bloom.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1, 1, 0.8, 1), new Vector4(0.9, 0.6, 0.1, 0))));
    bloom.addBehavior(new SizeOverLife(GROW_FADE));
    const floor = new THREE.Vector3().copy(cameraRef.position).add(new THREE.Vector3(0, -0.5, 0));
    _spawn(bloom, floor, 1.5);
}

// ══════════════════════════════════════════════════════════════════════════
//  HUNTER'S EYE — Elrond (Ranger)
//  Sharp teal/cyan ring snap  (precision, targeting, cold focus)
// ══════════════════════════════════════════════════════════════════════════
export function triggerHuntersEyeEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();

    // Fast outward disc ring in front of camera
    const ring = new ParticleSystem({
        duration: 0.6, looping: false,
        startLife: new IntervalValue(0.2, 0.5),
        startSpeed: new IntervalValue(3.0, 8.0),
        startSize: new IntervalValue(0.03, 0.10),
        startColor: new ConstantColor(new Vector4(0.4, 1.0, 0.9, 1)),
        worldSpace: true, maxParticle: 100,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(80), cycle: 1, interval: 0.005, probability: 1 }],
        shape: new CircleEmitter({ radius: 0.15, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    ring.addBehavior(new ColorOverLife(new ColorRange(new Vector4(0.6, 1.0, 1.0, 1), new Vector4(0.1, 0.8, 0.8, 0))));
    ring.addBehavior(new SizeOverLife(FADE_OUT));
    // Orient disc to face camera forward
    const dir = new THREE.Vector3();
    cameraRef.getWorldDirection(dir);
    ring.emitter.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    _spawn(ring, _frontPos(1.2), 1.0);
}

// ══════════════════════════════════════════════════════════════════════════
//  ENTANGLE — Elrond (Ranger)
//  Green nature burst — roots and vines  (earthy greens, slow)
// ══════════════════════════════════════════════════════════════════════════
export function triggerEntangleEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();

    const roots = new ParticleSystem({
        duration: 1.8, looping: false,
        startLife: new IntervalValue(0.8, 2.0),
        startSpeed: new IntervalValue(0.5, 3.0),
        startSize: new IntervalValue(0.05, 0.20),
        startColor: new ConstantColor(new Vector4(0.2, 0.9, 0.3, 1)),
        worldSpace: true, maxParticle: 120,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(90), cycle: 1, interval: 0.02, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.2, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    roots.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(0.5, 1.0, 0.3, 1),
        new Vector4(0.1, 0.4, 0.05, 0),
    )));
    roots.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.6, 1.0, 0.8, 0), 0]])));
    _spawn(roots, _frontPos(1.5), 3.0);

    // Floor-level wisp
    const floor = new THREE.Vector3().copy(_frontPos(1.5)).add(new THREE.Vector3(0, -0.5, 0));
    const wisps = new ParticleSystem({
        duration: 1.0, looping: false,
        startLife: new IntervalValue(0.4, 1.2),
        startSpeed: new IntervalValue(0.2, 1.0),
        startSize: new IntervalValue(0.04, 0.14),
        startColor: new ConstantColor(new Vector4(0.1, 0.8, 0.1, 1)),
        worldSpace: true, maxParticle: 60,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(40), cycle: 1, interval: 0.02, probability: 1 }],
        shape: new CircleEmitter({ radius: 0.4, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    wisps.addBehavior(new ColorOverLife(new ColorRange(new Vector4(0.3, 1.0, 0.2, 1), new Vector4(0.0, 0.3, 0.0, 0))));
    wisps.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(wisps, floor, 2.0);
}

// ══════════════════════════════════════════════════════════════════════════
//  SUNDER ARMOR — Thorek (Warrior)
//  Orange/red impact shards, aggressive forward burst  (metal fragments)
// ══════════════════════════════════════════════════════════════════════════
export function triggerSunderArmorEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();

    const shards = new ParticleSystem({
        duration: 0.8, looping: false,
        startLife: new IntervalValue(0.3, 0.8),
        startSpeed: new IntervalValue(4.0, 10.0),
        startSize: new IntervalValue(0.04, 0.16),
        startColor: new ConstantColor(new Vector4(1, 0.6, 0.1, 1)),
        worldSpace: true, maxParticle: 140,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(100), cycle: 1, interval: 0.005, probability: 1 }],
        shape: new ConeEmitter({ radius: 0.1, thickness: 1, arc: Math.PI * 2, angle: Math.PI / 4 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    shards.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1.0, 1.0, 0.5, 1),
        new Vector4(0.8, 0.1, 0.0, 0),
    )));
    shards.addBehavior(new SizeOverLife(FADE_OUT));
    // Orient cone toward forward
    const dir = new THREE.Vector3();
    cameraRef.getWorldDirection(dir);
    shards.emitter.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    _spawn(shards, _frontPos(0.8), 1.5);

    // Secondary ember scatter
    const embers = new ParticleSystem({
        duration: 0.6, looping: false,
        startLife: new IntervalValue(0.2, 0.5),
        startSpeed: new IntervalValue(2.0, 5.0),
        startSize: new IntervalValue(0.02, 0.08),
        startColor: new ConstantColor(new Vector4(1, 0.4, 0.0, 1)),
        worldSpace: true, maxParticle: 60,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(40), cycle: 1, interval: 0.005, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.15, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    embers.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1, 0.5, 0.1, 1), new Vector4(0.5, 0.0, 0.0, 0))));
    embers.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(embers, _frontPos(0.8), 1.0);
}

// ══════════════════════════════════════════════════════════════════════════
//  BERSERK — Korg (Barbarian)
//  Explosive red/fire all-directional burst  (rage, fire, war cry)
// ══════════════════════════════════════════════════════════════════════════
export function triggerBerserkEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const pos = cameraRef.position;

    // Big explosive sphere — rage erupting from the barbarian
    const explosion = new ParticleSystem({
        duration: 1.0, looping: false,
        startLife: new IntervalValue(0.4, 1.2),
        startSpeed: new IntervalValue(3.0, 9.0),
        startSize: new IntervalValue(0.06, 0.28),
        startColor: new ConstantColor(new Vector4(1, 0.3, 0.0, 1)),
        worldSpace: true, maxParticle: 200,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(160), cycle: 1, interval: 0.005, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.2, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    explosion.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1.0, 0.9, 0.3, 1),
        new Vector4(0.9, 0.05, 0.0, 0),
    )));
    explosion.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(1, 1, 0.5, 0), 0]])));
    _spawn(explosion, pos, 2.0);

    // Lingering embers drifting upward
    const embers = new ParticleSystem({
        duration: 1.5, looping: false,
        startLife: new IntervalValue(0.6, 1.8),
        startSpeed: new IntervalValue(0.3, 1.5),
        startSize: new IntervalValue(0.03, 0.10),
        startColor: new ConstantColor(new Vector4(1, 0.4, 0.0, 1)),
        worldSpace: true, maxParticle: 80,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(60), cycle: 1, interval: 0.02, probability: 1 }],
        shape: new ConeEmitter({ radius: 0.4, thickness: 1, arc: Math.PI * 2, angle: Math.PI / 6 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    embers.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1, 0.6, 0.1, 1), new Vector4(0.6, 0.0, 0.0, 0))));
    embers.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(embers, pos, 3.0);
}

// ══════════════════════════════════════════════════════════════════════════
//  COMBUST — Korg (Barbarian)
//  Towering column of fire erupting upward with outward ember ring
// ══════════════════════════════════════════════════════════════════════════
export function triggerCombustEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const pos = cameraRef.position;

    // Dense upward fire column — hot white-yellow core fading to deep orange-red
    const column = new ParticleSystem({
        duration: 1.4, looping: false,
        startLife: new IntervalValue(0.6, 1.6),
        startSpeed: new IntervalValue(2.0, 6.5),
        startSize: new IntervalValue(0.10, 0.40),
        startColor: new ConstantColor(new Vector4(1, 0.5, 0.0, 1)),
        worldSpace: true, maxParticle: 220,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(180), cycle: 1, interval: 0.004, probability: 1 }],
        shape: new ConeEmitter({ radius: 0.25, thickness: 1, arc: Math.PI * 2, angle: Math.PI / 5 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    column.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1.0, 0.95, 0.3, 1),
        new Vector4(0.85, 0.05, 0.0, 0),
    )));
    column.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(column, pos, 2.8);

    // Outward ember ring at ground level
    const ring = new ParticleSystem({
        duration: 0.9, looping: false,
        startLife: new IntervalValue(0.4, 1.2),
        startSpeed: new IntervalValue(3.5, 8.0),
        startSize: new IntervalValue(0.05, 0.18),
        startColor: new ConstantColor(new Vector4(1, 0.4, 0.0, 1)),
        worldSpace: true, maxParticle: 120,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(90), cycle: 1, interval: 0.008, probability: 1 }],
        shape: new CircleEmitter({ radius: 0.2, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    ring.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1, 0.7, 0.1, 1), new Vector4(0.7, 0.0, 0.0, 0))));
    ring.addBehavior(new SizeOverLife(GROW_FADE));
    ring.emitter.rotation.set(-Math.PI / 2, 0, 0);
    _spawn(ring, new THREE.Vector3().copy(pos).add(new THREE.Vector3(0, -0.5, 0)), 2.0);

    // Lingering sparks drifting up and outward
    const sparks = new ParticleSystem({
        duration: 2.0, looping: false,
        startLife: new IntervalValue(1.0, 2.5),
        startSpeed: new IntervalValue(0.5, 2.5),
        startSize: new IntervalValue(0.03, 0.09),
        startColor: new ConstantColor(new Vector4(1, 0.6, 0.1, 1)),
        worldSpace: true, maxParticle: 80,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(60), cycle: 1, interval: 0.02, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.5, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    sparks.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1, 0.8, 0.2, 1), new Vector4(0.5, 0.0, 0.0, 0))));
    sparks.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(sparks, pos, 4.0);
}

// ══════════════════════════════════════════════════════════════════════════
//  WARCRY — Korg (Barbarian)
//  Powerful amber/golden outward shockwave  (party-wide inspiration)
// ══════════════════════════════════════════════════════════════════════════
export function triggerWarcryEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const pos = cameraRef.position;

    // Outer expanding ring / shockwave
    const ring = new ParticleSystem({
        duration: 0.8, looping: false,
        startLife: new IntervalValue(0.5, 1.0),
        startSpeed: new IntervalValue(4.0, 10.0),
        startSize: new IntervalValue(0.1, 0.3),
        startColor: new ConstantColor(new Vector4(1, 0.8, 0.2, 1)),
        worldSpace: true, maxParticle: 150,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(100), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new CircleEmitter({ radius: 0.3, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    ring.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1, 0.9, 0.5, 1), new Vector4(1, 0.4, 0.0, 0))));
    ring.addBehavior(new SizeOverLife(GROW_FADE));

    // Orient ring to floor (XZ plane)
    ring.emitter.rotation.set(-Math.PI / 2, 0, 0);
    _spawn(ring, new THREE.Vector3().copy(pos).add(new THREE.Vector3(0, -0.5, 0)), 1.5);

    // Central burst
    const burst = new ParticleSystem({
        duration: 1.0, looping: false,
        startLife: new IntervalValue(0.4, 0.8),
        startSpeed: new IntervalValue(2.0, 6.0),
        startSize: new IntervalValue(0.05, 0.2),
        startColor: new ConstantColor(new Vector4(1, 0.6, 0.1, 1)),
        worldSpace: true, maxParticle: 100,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(80), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.2, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    burst.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1, 1, 0.8, 1), new Vector4(0.8, 0.2, 0.0, 0))));
    burst.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(burst, pos, 2.0);
}

// ══════════════════════════════════════════════════════════════════════════
//  ARCANE LANTERN — Ashar (Wizard)
//  Soft blue/cyan sparkles blooming outward  (magical light conjuring)
// ══════════════════════════════════════════════════════════════════════════
export function triggerArcaneLanternEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const pos = cameraRef.position;

    const bloom = new ParticleSystem({
        duration: 2.0, looping: false,
        startLife: new IntervalValue(0.8, 2.0),
        startSpeed: new IntervalValue(0.5, 2.5),
        startSize: new IntervalValue(0.04, 0.18),
        startColor: new ConstantColor(new Vector4(0.5, 0.9, 1.0, 1)),
        worldSpace: true, maxParticle: 120,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(90), cycle: 1, interval: 0.02, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.15, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    bloom.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(0.8, 1.0, 1.0, 1),
        new Vector4(0.1, 0.5, 1.0, 0),
    )));
    bloom.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(bloom, pos, 3.0);

    // Tight upward wisp — the lantern forming above
    const lantern = new ParticleSystem({
        duration: 1.5, looping: false,
        startLife: new IntervalValue(0.5, 1.5),
        startSpeed: new IntervalValue(0.2, 1.0),
        startSize: new IntervalValue(0.06, 0.22),
        startColor: new ConstantColor(new Vector4(0.3, 0.8, 1.0, 1)),
        worldSpace: true, maxParticle: 60,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(45), cycle: 1, interval: 0.03, probability: 1 }],
        shape: new ConeEmitter({ radius: 0.05, thickness: 1, arc: Math.PI * 2, angle: Math.PI / 8 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    lantern.addBehavior(new ColorOverLife(new ColorRange(new Vector4(0.6, 0.95, 1.0, 1), new Vector4(0.0, 0.4, 0.9, 0))));
    lantern.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(lantern, pos, 2.5);
}

// ══════════════════════════════════════════════════════════════════════════
//  RUNIC SCHOLAR — Ashar (Wizard)
//  Tight purple/violet arcane charge  (power being concentrated, focused)
// ══════════════════════════════════════════════════════════════════════════
export function triggerRunicScholarEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const pos = cameraRef.position;

    // Tight inward-then-outward arcane pulse
    const charge = new ParticleSystem({
        duration: 1.0, looping: false,
        startLife: new IntervalValue(0.4, 1.0),
        startSpeed: new IntervalValue(1.5, 5.0),
        startSize: new IntervalValue(0.04, 0.16),
        startColor: new ConstantColor(new Vector4(0.8, 0.3, 1.0, 1)),
        worldSpace: true, maxParticle: 100,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(80), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.1, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    charge.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1.0, 0.7, 1.0, 1),
        new Vector4(0.4, 0.0, 0.8, 0),
    )));
    charge.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(charge, pos, 2.0);

    // Slow-rising runic wisps
    const wisps = new ParticleSystem({
        duration: 1.5, looping: false,
        startLife: new IntervalValue(0.6, 1.8),
        startSpeed: new IntervalValue(0.2, 0.8),
        startSize: new IntervalValue(0.05, 0.15),
        startColor: new ConstantColor(new Vector4(0.6, 0.1, 1.0, 1)),
        worldSpace: true, maxParticle: 50,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(35), cycle: 1, interval: 0.03, probability: 1 }],
        shape: new ConeEmitter({ radius: 0.25, thickness: 1, arc: Math.PI * 2, angle: Math.PI / 7 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    wisps.addBehavior(new ColorOverLife(new ColorRange(new Vector4(0.9, 0.5, 1.0, 1), new Vector4(0.2, 0.0, 0.6, 0))));
    wisps.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(wisps, pos, 3.0);
}

// ══════════════════════════════════════════════════════════════════════════
//  MANA TAP — Ashar (Wizard)
//  Bright blue/cyan energy surging upward  (drawing power from within)
// ══════════════════════════════════════════════════════════════════════════
export function triggerManaTapEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const pos = cameraRef.position;

    // Upward geyser of mana energy
    const surge = new ParticleSystem({
        duration: 1.5, looping: false,
        startLife: new IntervalValue(0.5, 1.5),
        startSpeed: new IntervalValue(1.0, 5.0),
        startSize: new IntervalValue(0.05, 0.20),
        startColor: new ConstantColor(new Vector4(0.2, 0.7, 1.0, 1)),
        worldSpace: true, maxParticle: 140,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(100), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new ConeEmitter({ radius: 0.15, thickness: 1, arc: Math.PI * 2, angle: Math.PI / 7 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    surge.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(0.5, 1.0, 1.0, 1),
        new Vector4(0.0, 0.3, 1.0, 0),
    )));
    surge.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(surge, pos, 2.5);

    // Wide ambient shimmer around body
    const shimmer = new ParticleSystem({
        duration: 1.0, looping: false,
        startLife: new IntervalValue(0.3, 0.9),
        startSpeed: new IntervalValue(0.5, 2.0),
        startSize: new IntervalValue(0.03, 0.12),
        startColor: new ConstantColor(new Vector4(0.0, 0.8, 1.0, 1)),
        worldSpace: true, maxParticle: 80,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(55), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.4, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    shimmer.addBehavior(new ColorOverLife(new ColorRange(new Vector4(0.3, 0.9, 1.0, 1), new Vector4(0.0, 0.2, 0.8, 0))));
    shimmer.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(shimmer, pos, 2.0);
}

// ══════════════════════════════════════════════════════════════════════════
//  3D MAGICAL BOLT PROJECTILE ENGINE
//  Shared elongated 3D energy bolt (faceted/tapered core + cruciform streak
//  fins + optional halo/lightning arc + corridor-illuminating PointLight +
//  distance-spaced particle wake + directional shockwave impact).
// ══════════════════════════════════════════════════════════════════════════
let _sharedGlowTex = null;
let _sharedBoltStreakTex = null;
let _sharedRingTex = null;
const _activeBolts = [];
const _activeArrows = [];
const _activeImpactFx = [];

function _getGlowTex() {
    if (!_sharedGlowTex) _sharedGlowTex = createGlowTexture();
    return _sharedGlowTex;
}

/**
 * Procedural directional bolt-streak texture (canvas top = leading spearhead,
 * canvas bottom = tapering energy wake). Painted in white/alpha so Three.js
 * material color tints cleanly for every element.
 */
function _getBoltStreakTex() {
    if (_sharedBoltStreakTex) return _sharedBoltStreakTex;
    const w = 64, h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const img = ctx.createImageData(w, h);
        const data = img.data;

        for (let y = 0; y < h; y++) {
            // vNorm: 1 at top (front tip), 0 at bottom (tail end)
            const vNorm = 1 - y / (h - 1);
            // Longitudinal profile: sharp nose at ~0.88, long plasma wake to 0
            let along;
            if (vNorm > 0.88) {
                along = Math.pow((1 - vNorm) / 0.12, 0.7);
            } else {
                along = Math.pow(vNorm / 0.88, 1.55);
            }
            // Width tapers toward both the very tip and the far tail
            const halfWidth = 0.12 + 0.34 * Math.sin(Math.pow(vNorm, 0.65) * Math.PI);

            for (let x = 0; x < w; x++) {
                const uCentered = Math.abs((x / (w - 1)) * 2 - 1); // 0 at center, 1 at edge
                const radial = Math.max(0, 1 - uCentered / Math.max(0.08, halfWidth));
                // Hot tight core + softer outer aura
                const core = Math.pow(radial, 3.2);
                const aura = Math.pow(radial, 1.35) * 0.65;
                // Subtle longitudinal energy ripple in the wake
                const ripple = 0.88 + 0.12 * Math.sin(vNorm * 22.0 + uCentered * 4.0);
                const intensity = Math.min(1, (core + aura) * along * ripple);

                const idx = (y * w + x) * 4;
                data[idx]     = 255;
                data[idx + 1] = 255;
                data[idx + 2] = 255;
                data[idx + 3] = Math.round(intensity * 255);
            }
        }
        ctx.putImageData(img, 0, 0);
    }
    _sharedBoltStreakTex = new THREE.CanvasTexture(canvas);
    return _sharedBoltStreakTex;
}

/** Crisp glowing halo ring texture for holy/banishment collars & impact shockwaves. */
function _getRingTex() {
    if (_sharedRingTex) return _sharedRingTex;
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const g = ctx.createRadialGradient(32, 32, 12, 32, 32, 32);
        g.addColorStop(0.0, 'rgba(255,255,255,0)');
        g.addColorStop(0.45, 'rgba(255,255,255,0)');
        g.addColorStop(0.68, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.82, 'rgba(255,255,255,0.5)');
        g.addColorStop(1.0, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
    }
    _sharedRingTex = new THREE.CanvasTexture(canvas);
    return _sharedRingTex;
}

const BOLT_STYLES = {
    fireball: {
        speed: 15,
        boltLength: 1.25,
        coreRadius: 0.055,
        sheathWidth: 0.42,
        radialSegments: 10,
        spinSpeed: 5.5,
        coreColor: 0xfff6cc,
        primaryColor: 0xff6a14,
        tipGlowColor: 0xffaa33,
        tipGlowScale: 0.40,
        lightColor: 0xff6a1a,
        lightIntensity: 3.4,
        trailSpacing: 0.36,
        trailStartColor: [1.0, 0.72, 0.15, 0.95],
        trailEndColor: [0.85, 0.08, 0.0, 0],
        trailSpeed: [0.25, 1.0],
        trailSize: [0.05, 0.15],
        impactStartColor: [1.0, 0.85, 0.3, 1],
        impactEndColor: [0.75, 0.05, 0.0, 0],
        impactRingColor: 0xff7722,
        impactRingMaxScale: 1.15,
    },
    frostbolt: {
        speed: 16,
        boltLength: 1.35,
        coreRadius: 0.05,
        sheathWidth: 0.36,
        radialSegments: 6, // faceted crystalline ice lance
        spinSpeed: 7.5,
        coreColor: 0xf2fdff,
        primaryColor: 0x38ccff,
        tipGlowColor: 0x88e8ff,
        tipGlowScale: 0.34,
        lightColor: 0x44ccff,
        lightIntensity: 3.2,
        trailSpacing: 0.36,
        trailStartColor: [0.85, 1.0, 1.0, 0.95],
        trailEndColor: [0.08, 0.45, 0.95, 0],
        trailSpeed: [0.15, 0.75],
        trailSize: [0.04, 0.13],
        impactStartColor: [1.0, 1.0, 1.0, 1],
        impactEndColor: [0.05, 0.35, 0.88, 0],
        impactRingColor: 0x66ddff,
        impactRingMaxScale: 1.05,
    },
    waterbolt: {
        speed: 15,
        boltLength: 1.25,
        coreRadius: 0.052,
        sheathWidth: 0.38,
        radialSegments: 10,
        spinSpeed: 6.0,
        coreColor: 0xdff8ff,
        primaryColor: 0x1ca8f5,
        tipGlowColor: 0x55ccff,
        tipGlowScale: 0.35,
        lightColor: 0x2299ee,
        lightIntensity: 3.0,
        trailSpacing: 0.36,
        trailStartColor: [0.5, 0.88, 1.0, 0.9],
        trailEndColor: [0.0, 0.28, 0.78, 0],
        trailSpeed: [0.2, 0.85],
        trailSize: [0.04, 0.14],
        impactStartColor: [0.82, 1.0, 1.0, 1],
        impactEndColor: [0.0, 0.22, 0.65, 0],
        impactRingColor: 0x33bbff,
        impactRingMaxScale: 1.1,
    },
    lightningbolt: {
        speed: 20,
        boltLength: 1.45,
        coreRadius: 0.04,
        sheathWidth: 0.34,
        radialSegments: 8,
        spinSpeed: 10.0,
        cracklingArc: true,
        coreColor: 0xffffff,
        primaryColor: 0xffe040,
        tipGlowColor: 0xfff088,
        tipGlowScale: 0.34,
        lightColor: 0xffe655,
        lightIntensity: 3.8,
        trailSpacing: 0.40,
        trailStartColor: [1.0, 1.0, 0.78, 1.0],
        trailEndColor: [0.85, 0.55, 0.0, 0],
        trailSpeed: [0.5, 1.5],
        trailSize: [0.03, 0.11],
        impactStartColor: [1.0, 1.0, 1.0, 1],
        impactEndColor: [0.75, 0.6, 0.0, 0],
        impactRingColor: 0xffee66,
        impactRingMaxScale: 1.1,
        secondarySparks: true,
    },
    holybolt: {
        speed: 16,
        boltLength: 1.35,
        coreRadius: 0.048,
        sheathWidth: 0.38,
        radialSegments: 10,
        spinSpeed: 4.5,
        haloRingColor: 0xffe27a,
        haloRingSize: 0.30,
        coreColor: 0xfffef0,
        primaryColor: 0xf5cf55,
        tipGlowColor: 0xffe888,
        tipGlowScale: 0.38,
        lightColor: 0xffd966,
        lightIntensity: 3.4,
        trailSpacing: 0.38,
        trailStartColor: [1.0, 1.0, 0.88, 0.95],
        trailEndColor: [0.92, 0.68, 0.1, 0],
        trailSpeed: [0.1, 0.55],
        trailSize: [0.04, 0.13],
        impactStartColor: [1.0, 1.0, 1.0, 1],
        impactEndColor: [0.92, 0.65, 0.0, 0],
        impactRingColor: 0xffe066,
        impactRingMaxScale: 1.15,
    },
    darkbolt: {
        speed: 14.5,
        boltLength: 1.3,
        coreRadius: 0.05,
        sheathWidth: 0.40,
        radialSegments: 8,
        spinSpeed: -5.0,
        darkCore: true,
        coreColor: 0x260842,
        primaryColor: 0xa655e8,
        tipGlowColor: 0xc080ff,
        tipGlowScale: 0.34,
        lightColor: 0x9944dd,
        lightIntensity: 3.0,
        trailSpacing: 0.38,
        trailStartColor: [0.72, 0.38, 1.0, 0.95],
        trailEndColor: [0.12, 0.0, 0.22, 0],
        trailSpeed: [0.1, 0.5],
        trailSize: [0.05, 0.16],
        impactStartColor: [0.85, 0.58, 1.0, 1],
        impactEndColor: [0.1, 0.0, 0.18, 0],
        impactRingColor: 0xaa55ff,
        impactRingMaxScale: 1.1,
    },
    banishment: {
        speed: 18,
        boltLength: 1.5,
        coreRadius: 0.045,
        sheathWidth: 0.40,
        radialSegments: 10,
        spinSpeed: 5.0,
        haloRingColor: 0xd8f0ff,
        haloRingSize: 0.34,
        coreColor: 0xffffff,
        primaryColor: 0xb8dcff,
        tipGlowColor: 0xfff8dd,
        tipGlowScale: 0.38,
        lightColor: 0xddeeff,
        lightIntensity: 3.8,
        trailSpacing: 0.38,
        trailStartColor: [1.0, 1.0, 1.0, 1.0],
        trailEndColor: [0.65, 0.85, 1.0, 0],
        trailSpeed: [0.25, 1.0],
        trailSize: [0.04, 0.13],
        impactStartColor: [1.0, 1.0, 1.0, 1],
        impactEndColor: [0.72, 0.88, 1.0, 0],
        impactRingColor: 0xe6f4ff,
        impactRingMaxScale: 1.25,
    },
};

function _disposeObjectTree(root) {
    if (!root) return;
    root.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material.dispose();
        }
    });
}

function _buildBoltGroup(style, effectiveLength) {
    const group = new THREE.Group();
    const spinGroup = new THREE.Group();
    group.add(spinGroup);

    const streakTex = _getBoltStreakTex();
    const glowTex = _getGlowTex();
    const tipLen = effectiveLength * 0.28;
    const tailLen = effectiveLength * 0.72;

    // 1. Tapered 3D core lance (pointed spearhead + long tapering tail)
    const coreMat = new THREE.MeshBasicMaterial({
        color: style.coreColor,
        blending: style.darkCore ? THREE.NormalBlending : THREE.AdditiveBlending,
        transparent: true,
        opacity: style.darkCore ? 0.92 : 0.95,
        depthWrite: false,
    });

    const tipGeo = new THREE.ConeGeometry(style.coreRadius, tipLen, style.radialSegments);
    tipGeo.rotateX(Math.PI / 2);
    tipGeo.translate(0, 0, tipLen * 0.5);
    const tipMesh = new THREE.Mesh(tipGeo, coreMat);
    tipMesh.userData.noAO = true;
    tipMesh.renderOrder = 3;
    spinGroup.add(tipMesh);

    const tailGeo = new THREE.ConeGeometry(style.coreRadius, tailLen, style.radialSegments);
    tailGeo.rotateX(-Math.PI / 2);
    tailGeo.translate(0, 0, -tailLen * 0.5);
    const tailMesh = new THREE.Mesh(tailGeo, coreMat);
    tailMesh.userData.noAO = true;
    tailMesh.renderOrder = 3;
    spinGroup.add(tailMesh);

    // 2. Cruciform longitudinal energy streak fins (glowing colored bolt wake)
    const finMat = new THREE.MeshBasicMaterial({
        map: streakTex,
        color: style.primaryColor,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
    });

    const finOffsetZ = tipLen - effectiveLength * 0.46;
    const finGeoA = new THREE.PlaneGeometry(style.sheathWidth, effectiveLength);
    finGeoA.rotateX(Math.PI / 2);
    finGeoA.translate(0, 0, finOffsetZ);
    const finA = new THREE.Mesh(finGeoA, finMat);
    finA.userData.noAO = true;
    finA.renderOrder = 2;
    spinGroup.add(finA);

    const finGeoB = new THREE.PlaneGeometry(style.sheathWidth, effectiveLength);
    finGeoB.rotateX(Math.PI / 2);
    finGeoB.rotateZ(Math.PI / 2);
    finGeoB.translate(0, 0, finOffsetZ);
    const finB = new THREE.Mesh(finGeoB, finMat);
    finB.userData.noAO = true;
    finB.renderOrder = 2;
    spinGroup.add(finB);

    // 3. Tight leading-tip flare sprite (not a big ball — just a crisp lance-tip glint)
    const tipGlowMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: style.tipGlowColor,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
    });
    const tipGlow = new THREE.Sprite(tipGlowMat);
    tipGlow.scale.setScalar(style.tipGlowScale);
    tipGlow.position.set(0, 0, tipLen * 0.35);
    tipGlow.userData.noAO = true;
    tipGlow.renderOrder = 4;
    group.add(tipGlow);

    // 4. Optional holy halo ring around the lance collar (Banishment, Holybolt)
    if (style.haloRingColor) {
        const ringGeo = new THREE.PlaneGeometry(style.haloRingSize, style.haloRingSize);
        const ringMat = new THREE.MeshBasicMaterial({
            map: _getRingTex(),
            color: style.haloRingColor,
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
            depthWrite: false,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.position.set(0, 0, 0.04);
        ringMesh.userData.noAO = true;
        ringMesh.renderOrder = 3;
        spinGroup.add(ringMesh);
    }

    // 5. Optional crackling 3D lightning zig-zag line along the bolt shaft
    let arcLine = null;
    if (style.cracklingArc) {
        const segs = 9;
        const pts = new Float32Array(segs * 3);
        const arcGeo = new THREE.BufferGeometry();
        arcGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
        const arcMat = new THREE.LineBasicMaterial({
            color: 0xffffcc,
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.95,
            depthWrite: false,
        });
        arcLine = new THREE.Line(arcGeo, arcMat);
        arcLine.userData.noAO = true;
        arcLine.renderOrder = 4;
        group.add(arcLine);
    }

    return { group, spinGroup, arcLine, tipLen, tailLen };
}

function _jitterBoltArc(arcLine, tipLen, tailLen) {
    if (!arcLine) return;
    const pos = arcLine.geometry.getAttribute('position');
    const count = pos.count;
    for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const z = -tailLen + t * (tipLen + tailLen);
        const amp = (i === 0 || i === count - 1) ? 0.01 : 0.095;
        pos.setXYZ(i, (Math.random() - 0.5) * 2 * amp, (Math.random() - 0.5) * 2 * amp, z);
    }
    pos.needsUpdate = true;
}

function _spawnBoltTrailPuff(pos, style) {
    if (!batchRenderer || !sceneRef) return;
    const tex = _getGlowTex();
    const [sr, sg, sb, sa] = style.trailStartColor;
    const [er, eg, eb, ea] = style.trailEndColor;
    const burst = new ParticleSystem({
        duration: 0.2, looping: false,
        startLife: new IntervalValue(0.12, 0.28),
        startSpeed: new IntervalValue(style.trailSpeed[0], style.trailSpeed[1]),
        startSize: new IntervalValue(style.trailSize[0], style.trailSize[1]),
        startColor: new ConstantColor(new Vector4(sr, sg, sb, sa)),
        worldSpace: true, maxParticle: 10,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(6), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.055, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    burst.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(sr, sg, sb, sa),
        new Vector4(er, eg, eb, ea),
    )));
    burst.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(1, 0.55, 0.15, 0), 0]])));
    _spawn(burst, pos, 0.5);
}

function _spawnBoltImpact(pos, flightDir, style, light) {
    if (!batchRenderer || !sceneRef) {
        if (light && light.parent) sceneRef?.remove(light);
        return;
    }
    const tex = _getGlowTex();
    const [sr, sg, sb, sa] = style.impactStartColor;
    const [er, eg, eb, ea] = style.impactEndColor;

    // 1. Radial elemental shatter / burst
    const burst = new ParticleSystem({
        duration: 0.45, looping: false,
        startLife: new IntervalValue(0.18, 0.62),
        startSpeed: new IntervalValue(2.2, 7.5),
        startSize: new IntervalValue(0.05, 0.24),
        startColor: new ConstantColor(new Vector4(sr, sg, sb, sa)),
        worldSpace: true, maxParticle: 110,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(85), cycle: 1, interval: 0.008, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.18, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    burst.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(sr, sg, sb, sa),
        new Vector4(er, eg, eb, ea),
    )));
    burst.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.25, 1.0, 0.7, 0), 0]])));
    _spawn(burst, pos, 1.3);

    // Optional secondary sparks (Lightningbolt)
    if (style.secondarySparks) {
        const sparks = new ParticleSystem({
            duration: 0.55, looping: false,
            startLife: new IntervalValue(0.18, 0.55),
            startSpeed: new IntervalValue(1.2, 4.2),
            startSize: new IntervalValue(0.02, 0.08),
            startColor: new ConstantColor(new Vector4(1.0, 0.92, 0.35, 1)),
            worldSpace: true, maxParticle: 50,
            emissionOverTime: new ConstantValue(0),
            emissionBursts: [{ time: 0.04, count: new ConstantValue(40), cycle: 1, interval: 0.01, probability: 1 }],
            shape: new SphereEmitter({ radius: 0.28, thickness: 1, arc: Math.PI * 2 }),
            material: _mat(tex),
            startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
            renderMode: RenderMode.BillBoard, renderOrder: 2,
        });
        sparks.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1, 0.95, 0.55, 1), new Vector4(0.4, 0.2, 0.0, 0))));
        sparks.addBehavior(new SizeOverLife(FADE_OUT));
        _spawn(sparks, pos, 1.2);
    }

    // 2. Expanding shockwave ring flush with the hit surface (wall or monster)
    const ringGeo = new THREE.PlaneGeometry(1, 1);
    const ringMat = new THREE.MeshBasicMaterial({
        map: _getRingTex(),
        color: style.impactRingColor,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.copy(pos);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), flightDir);
    ring.scale.setScalar(0.18);
    ring.userData.noAO = true;
    ring.renderOrder = 3;
    sceneRef.add(ring);

    // 3. Impact light flash + fade out
    if (light) {
        light.position.copy(pos);
        light.intensity = style.lightIntensity * 1.8;
        light.distance = 7.5;
    }
    _activeImpactFx.push({
        ring,
        ringMat,
        light,
        maxScale: style.impactRingMaxScale ?? 1.1,
        startIntensity: light ? light.intensity : 0,
        elapsed: 0,
        duration: 0.26,
    });
}

function _launchMagicalBolt(styleKey, travelCells = 2, options = {}) {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const style = BOLT_STYLES[styleKey] ?? BOLT_STYLES.frostbolt;
    const hitType = options.hitType ?? 'monster';

    const dir = new THREE.Vector3();
    cameraRef.getWorldDirection(dir);
    const up = new THREE.Vector3(0, 1, 0);

    const WORLD_PER_CELL = 2; // must match map.js CELL constant
    const rawDist = Math.max(0.5, travelCells) * WORLD_PER_CELL;
    const impactDist = hitType === 'wall'
        ? Math.max(0.72, rawDist - 0.14)
        : Math.max(1.0, rawDist - 0.35);

    // Slight downward launch offset converging onto the crosshair so the player
    // sees the bolt's 3D length and streak in perspective down the corridor.
    const startOffset = Math.min(0.55, impactDist * 0.4);
    const startPos = new THREE.Vector3()
        .copy(cameraRef.position)
        .addScaledVector(dir, startOffset)
        .addScaledVector(up, -0.14);
    const endPos = new THREE.Vector3()
        .copy(cameraRef.position)
        .addScaledVector(dir, impactDist)
        .addScaledVector(up, -0.04);

    const flightVec = endPos.clone().sub(startPos);
    const flightDist = Math.max(0.25, flightVec.length());
    const flightDir = flightVec.clone().divideScalar(flightDist);

    const effectiveLength = Math.min(style.boltLength, Math.max(0.42, flightDist * 0.85));
    const { group, spinGroup, arcLine, tipLen, tailLen } = _buildBoltGroup(style, effectiveLength);
    group.position.copy(startPos);
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), flightDir);
    if (arcLine) _jitterBoltArc(arcLine, tipLen, tailLen);
    sceneRef.add(group);

    // Corridor-illuminating dynamic light riding with the bolt
    const light = new THREE.PointLight(style.lightColor, style.lightIntensity, 6.0, 1.5);
    light.position.copy(startPos);
    sceneRef.add(light);

    _activeBolts.push({
        group,
        spinGroup,
        arcLine,
        tipLen,
        tailLen,
        light,
        style,
        startPos,
        endPos,
        flightDir,
        flightDist,
        traveled: 0,
        distSinceTrail: 0,
    });
}

function _updateMagicalBolts(dt) {
    if (!sceneRef) return;
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);

    for (let i = _activeBolts.length - 1; i >= 0; i--) {
        const b = _activeBolts[i];
        const step = b.style.speed * clampedDt;
        b.traveled += step;
        b.distSinceTrail += step;

        const t = Math.min(b.traveled / b.flightDist, 1);
        b.group.position.lerpVectors(b.startPos, b.endPos, t);
        b.light.position.copy(b.group.position);
        b.spinGroup.rotation.z += b.style.spinSpeed * clampedDt;
        if (b.arcLine) _jitterBoltArc(b.arcLine, b.tipLen, b.tailLen);

        if (b.distSinceTrail >= b.style.trailSpacing && t < 0.96) {
            b.distSinceTrail = 0;
            const tailPos = b.group.position.clone().addScaledVector(b.flightDir, -b.tailLen * 0.45);
            _spawnBoltTrailPuff(tailPos, b.style);
        }

        if (t >= 1) {
            if (b.group.parent) sceneRef.remove(b.group);
            _disposeObjectTree(b.group);
            _spawnBoltImpact(b.endPos.clone(), b.flightDir, b.style, b.light);
            _activeBolts.splice(i, 1);
        }
    }

    for (let i = _activeImpactFx.length - 1; i >= 0; i--) {
        const fx = _activeImpactFx[i];
        fx.elapsed += clampedDt;
        const p = Math.min(fx.elapsed / fx.duration, 1);
        const easeOut = 1 - Math.pow(1 - p, 2);
        fx.ring.scale.setScalar(0.18 + (fx.maxScale - 0.18) * easeOut);
        fx.ringMat.opacity = 0.95 * (1 - p);
        if (fx.light) fx.light.intensity = fx.startIntensity * (1 - p);

        if (p >= 1) {
            if (fx.ring.parent) sceneRef.remove(fx.ring);
            fx.ring.geometry.dispose();
            fx.ringMat.dispose();
            if (fx.light && fx.light.parent) sceneRef.remove(fx.light);
            _activeImpactFx.splice(i, 1);
        }
    }
}

function _clearActiveBolts() {
    for (const b of _activeBolts) {
        if (b.group.parent) b.group.parent.remove(b.group);
        _disposeObjectTree(b.group);
        if (b.light && b.light.parent) b.light.parent.remove(b.light);
    }
    _activeBolts.length = 0;
    for (const a of _activeArrows) {
        if (a.group.parent) a.group.parent.remove(a.group);
        _disposeObjectTree(a.group);
        if (a.light && a.light.parent) a.light.parent.remove(a.light);
    }
    _activeArrows.length = 0;
    for (const fx of _activeImpactFx) {
        if (fx.ring.parent) fx.ring.parent.remove(fx.ring);
        fx.ring.geometry.dispose();
        fx.ringMat.dispose();
        if (fx.light && fx.light.parent) fx.light.parent.remove(fx.light);
    }
    _activeImpactFx.length = 0;
}

// ══════════════════════════════════════════════════════════════════════════
//  3D PHYSICAL ARROW & CROSSBOW BOLT PROJECTILE ENGINE
//  Distinct from magical bolts: slender feathered wooden/steel arrow with
//  subtle parabolic arc, or shorter/heavier high-velocity crossbow quarrel,
//  plus elemental/poison tip glow, slipstream wake, and wall-stick quiver.
// ══════════════════════════════════════════════════════════════════════════
const ARROW_ELEMENT_PALETTE = {
    fire:      { hex: 0xff6a1a, vecStart: [1.0, 0.72, 0.18, 0.95], vecEnd: [0.85, 0.1, 0.0, 0] },
    ice:       { hex: 0x44ccff, vecStart: [0.85, 1.0, 1.0, 0.95],  vecEnd: [0.1, 0.45, 0.95, 0] },
    water:     { hex: 0x22aaff, vecStart: [0.55, 0.9, 1.0, 0.9],   vecEnd: [0.0, 0.3, 0.8, 0] },
    lightning: { hex: 0xffe040, vecStart: [1.0, 1.0, 0.75, 1.0],   vecEnd: [0.85, 0.55, 0.0, 0] },
    holy:      { hex: 0xf5d96a, vecStart: [1.0, 1.0, 0.88, 0.95],  vecEnd: [0.92, 0.68, 0.1, 0] },
    dark:      { hex: 0xa655e8, vecStart: [0.75, 0.4, 1.0, 0.95],  vecEnd: [0.12, 0.0, 0.22, 0] },
    poison:    { hex: 0x44dd44, vecStart: [0.55, 1.0, 0.35, 0.95], vecEnd: [0.08, 0.45, 0.05, 0] },
};

function _buildArrowMesh({ isCrossbow, ammoName, elemPalette }) {
    const group = new THREE.Group();
    const lowerName = (ammoName || '').toLowerCase();
    const isSilver = lowerName.includes('silver');
    const isSteel = lowerName.includes('steel');

    const shaftLen = isCrossbow ? 0.58 : 0.88;
    const shaftRad = isCrossbow ? 0.015 : 0.011;
    const headLen = isCrossbow ? 0.12 : 0.14;
    const headRad = isCrossbow ? 0.036 : 0.032;

    // 1. Shaft
    const shaftColor = isSilver
        ? 0xcad6e4
        : isSteel
            ? 0x7b8592
            : isCrossbow
                ? 0x5c3b20
                : 0x8d5e2f;
    const shaftGeo = new THREE.CylinderGeometry(shaftRad, shaftRad, shaftLen, 6);
    shaftGeo.rotateX(Math.PI / 2);
    const shaftMat = new THREE.MeshBasicMaterial({ color: shaftColor });
    const shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
    shaftMesh.userData.noAO = true;
    shaftMesh.renderOrder = 3;
    group.add(shaftMesh);

    // 2. Metallic / elemental arrowhead (4-sided broadhead or heavy bodkin quarrel)
    const headColor = elemPalette
        ? elemPalette.hex
        : isSilver
            ? 0xf4f9ff
            : isSteel
                ? 0xe4edf8
                : 0xcbd2dc;
    const headGeo = new THREE.ConeGeometry(headRad, headLen, 4);
    headGeo.rotateX(Math.PI / 2);
    headGeo.translate(0, 0, shaftLen * 0.5 + headLen * 0.42);
    const headMat = new THREE.MeshBasicMaterial({ color: headColor });
    const headMesh = new THREE.Mesh(headGeo, headMat);
    headMesh.userData.noAO = true;
    headMesh.renderOrder = 3;
    group.add(headMesh);

    // 3. Fletching vanes (3 angled feathers for arrows; compact 4-vane flights for bolts)
    const fletchColor = elemPalette
        ? elemPalette.hex
        : isSilver
            ? 0xd8e8ff
            : isSteel
                ? 0xc8d4c0
                : 0x9cd874;
    const fletchMat = new THREE.MeshBasicMaterial({
        color: fletchColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
    });
    const vaneLen = isCrossbow ? 0.13 : 0.19;
    const vaneWidth = isCrossbow ? 0.044 : 0.056;
    const vaneZ = -shaftLen * 0.5 + vaneLen * 0.58;
    const vaneCount = isCrossbow ? 4 : 3;
    for (let v = 0; v < vaneCount; v++) {
        const angle = (v / vaneCount) * Math.PI * 2;
        const vaneGeo = new THREE.PlaneGeometry(vaneWidth, vaneLen);
        vaneGeo.rotateX(Math.PI / 2);
        vaneGeo.translate(vaneWidth * 0.5 + shaftRad * 0.6, 0, vaneZ);
        vaneGeo.rotateZ(angle);
        const vane = new THREE.Mesh(vaneGeo, fletchMat);
        vane.userData.noAO = true;
        vane.renderOrder = 3;
        group.add(vane);
    }

    // 4. Subtle air-slice slipstream ribbon trailing behind the tip
    const slipGroup = new THREE.Group();
    const slipLen = isCrossbow ? 0.72 : 0.95;
    const slipWidth = elemPalette ? 0.15 : 0.095;
    const slipMat = new THREE.MeshBasicMaterial({
        map: _getBoltStreakTex(),
        color: elemPalette ? elemPalette.hex : 0xdde8f2,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: elemPalette ? 0.72 : 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
    });
    const slipOffsetZ = shaftLen * 0.5 - slipLen * 0.48;
    const slipGeoA = new THREE.PlaneGeometry(slipWidth, slipLen);
    slipGeoA.rotateX(Math.PI / 2);
    slipGeoA.translate(0, 0, slipOffsetZ);
    const slipA = new THREE.Mesh(slipGeoA, slipMat);
    slipA.userData.noAO = true;
    slipA.renderOrder = 2;
    slipGroup.add(slipA);

    const slipGeoB = new THREE.PlaneGeometry(slipWidth, slipLen);
    slipGeoB.rotateX(Math.PI / 2);
    slipGeoB.rotateZ(Math.PI / 2);
    slipGeoB.translate(0, 0, slipOffsetZ);
    const slipB = new THREE.Mesh(slipGeoB, slipMat);
    slipB.userData.noAO = true;
    slipB.renderOrder = 2;
    slipGroup.add(slipB);
    group.add(slipGroup);

    // 5. Crisp glowing tip flare for elemental, poison, or silver ammo
    let tipGlow = null;
    if (elemPalette || isSilver) {
        const tipGlowMat = new THREE.SpriteMaterial({
            map: _getGlowTex(),
            color: elemPalette ? elemPalette.hex : 0xeef6ff,
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: elemPalette ? 0.85 : 0.55,
            depthWrite: false,
        });
        tipGlow = new THREE.Sprite(tipGlowMat);
        tipGlow.scale.setScalar(elemPalette ? 0.24 : 0.16);
        tipGlow.position.set(0, 0, shaftLen * 0.5 + headLen * 0.55);
        tipGlow.userData.noAO = true;
        tipGlow.renderOrder = 4;
        group.add(tipGlow);
    }

    return { group, slipGroup, tipGlow, shaftLen };
}

function _spawnArrowWallSparks(pos, elemPalette) {
    if (!batchRenderer || !sceneRef) return;
    const tex = _getGlowTex();
    const startCol = elemPalette ? elemPalette.vecStart : [1.0, 0.9, 0.7, 0.9];
    const endCol = elemPalette ? elemPalette.vecEnd : [0.55, 0.45, 0.35, 0];

    const sparks = new ParticleSystem({
        duration: 0.3, looping: false,
        startLife: new IntervalValue(0.14, 0.36),
        startSpeed: new IntervalValue(1.4, 4.8),
        startSize: new IntervalValue(0.025, 0.095),
        startColor: new ConstantColor(new Vector4(...startCol)),
        worldSpace: true, maxParticle: 40,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(elemPalette ? 32 : 18), cycle: 1, interval: 0.008, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.08, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    sparks.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(...startCol),
        new Vector4(...endCol),
    )));
    sparks.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(sparks, pos, 0.8);
}

function _spawnArrowTrailSpark(pos, elemPalette) {
    if (!batchRenderer || !sceneRef || !elemPalette) return;
    const tex = _getGlowTex();
    const burst = new ParticleSystem({
        duration: 0.16, looping: false,
        startLife: new IntervalValue(0.1, 0.24),
        startSpeed: new IntervalValue(0.15, 0.65),
        startSize: new IntervalValue(0.03, 0.09),
        startColor: new ConstantColor(new Vector4(...elemPalette.vecStart)),
        worldSpace: true, maxParticle: 8,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(4), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.035, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    burst.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(...elemPalette.vecStart),
        new Vector4(...elemPalette.vecEnd),
    )));
    burst.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(burst, pos, 0.4);
}

/**
 * Launch a 3D bow arrow or crossbow bolt down the corridor until it hits a
 * monster or embeds into a stone wall with a brief quiver.
 */
export function triggerArrowShotEffect(travelCells = 2, options = {}) {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const isCrossbow = options.ammoType === 'bolt';
    const hitType = options.hitType ?? 'monster';
    const ammoName = options.ammoName ?? '';
    const elementKey = options.elementId
        ?? (options.damageType === 'poison' ? 'poison' : null);
    const elemPalette = elementKey ? (ARROW_ELEMENT_PALETTE[elementKey] ?? null) : null;
    const memberIndex = options.memberIndex ?? 0;

    const dir = new THREE.Vector3();
    cameraRef.getWorldDirection(dir);
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(dir, up).normalize();

    const WORLD_PER_CELL = 2;
    const rawDist = Math.max(0.5, travelCells) * WORLD_PER_CELL;
    const impactDist = hitType === 'wall'
        ? Math.max(0.75, rawDist - 0.12)
        : Math.max(1.0, rawDist - 0.35);

    // Offset slightly toward the shooter's party column & below eye-level so the
    // arrow/bolt visibly streaks from the shooter into the target down the hall.
    const sideSign = (memberIndex % 2 === 1) ? 1 : -1;
    const startOffset = Math.min(0.55, impactDist * 0.4);
    const startPos = new THREE.Vector3()
        .copy(cameraRef.position)
        .addScaledVector(dir, startOffset)
        .addScaledVector(right, sideSign * 0.15)
        .addScaledVector(up, -0.14);
    const endPos = new THREE.Vector3()
        .copy(cameraRef.position)
        .addScaledVector(dir, impactDist)
        .addScaledVector(up, -0.04);

    const flightVec = endPos.clone().sub(startPos);
    const flightDist = Math.max(0.25, flightVec.length());
    const flightDir = flightVec.clone().divideScalar(flightDist);

    const speed = isCrossbow ? 26 : 22;
    const arcHeight = isCrossbow
        ? Math.min(0.03, flightDist * 0.004)
        : Math.min(0.14, flightDist * 0.018);

    const { group, slipGroup, tipGlow, shaftLen } = _buildArrowMesh({ isCrossbow, ammoName, elemPalette });
    group.position.copy(startPos);
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), flightDir);
    sceneRef.add(group);

    let light = null;
    if (elemPalette) {
        light = new THREE.PointLight(elemPalette.hex, 2.0, 4.5, 1.6);
        light.position.copy(startPos);
        sceneRef.add(light);
    }

    _activeArrows.push({
        group,
        slipGroup,
        tipGlow,
        shaftLen,
        light,
        elemPalette,
        hitType,
        startPos,
        endPos,
        flightDir,
        flightDist,
        speed,
        arcHeight,
        traveled: 0,
        distSinceTrail: 0,
        stuck: false,
        stuckElapsed: 0,
        stuckDuration: 0.45,
        stuckBaseQuat: null,
    });
}

function _updateArrows(dt) {
    if (!sceneRef) return;
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);
    const forwardAxis = new THREE.Vector3(0, 0, 1);
    const tmpPos = new THREE.Vector3();
    const tmpNext = new THREE.Vector3();
    const tmpTangent = new THREE.Vector3();

    for (let i = _activeArrows.length - 1; i >= 0; i--) {
        const a = _activeArrows[i];

        if (a.stuck) {
            a.stuckElapsed += clampedDt;
            const p = Math.min(a.stuckElapsed / a.stuckDuration, 1);
            // High-frequency damped quiver as the shaft settles into stone
            const wobble = Math.sin(a.stuckElapsed * 58) * (1 - p) * 0.06;
            a.group.quaternion.copy(a.stuckBaseQuat);
            a.group.rotateX(wobble);
            a.group.rotateY(wobble * 0.6);
            if (a.light) a.light.intensity = 2.0 * (1 - p);

            if (p >= 1) {
                if (a.group.parent) sceneRef.remove(a.group);
                _disposeObjectTree(a.group);
                if (a.light && a.light.parent) sceneRef.remove(a.light);
                _activeArrows.splice(i, 1);
            }
            continue;
        }

        const step = a.speed * clampedDt;
        a.traveled += step;
        a.distSinceTrail += step;

        const t = Math.min(a.traveled / a.flightDist, 1);
        tmpPos.lerpVectors(a.startPos, a.endPos, t);
        tmpPos.y += 4 * t * (1 - t) * a.arcHeight;
        a.group.position.copy(tmpPos);
        if (a.light) a.light.position.copy(tmpPos);

        // Orient shaft along the curved flight tangent
        const tNext = Math.min(t + 0.02, 1);
        tmpNext.lerpVectors(a.startPos, a.endPos, tNext);
        tmpNext.y += 4 * tNext * (1 - tNext) * a.arcHeight;
        tmpTangent.subVectors(tmpNext, tmpPos);
        if (tmpTangent.lengthSq() > 1e-8) {
            tmpTangent.normalize();
            a.group.quaternion.setFromUnitVectors(forwardAxis, tmpTangent);
        }

        if (a.elemPalette && a.distSinceTrail >= 0.55 && t < 0.95) {
            a.distSinceTrail = 0;
            _spawnArrowTrailSpark(tmpPos.clone(), a.elemPalette);
        }

        if (t >= 1) {
            if (a.hitType === 'wall') {
                // Embed shaft slightly into wall face & trigger stone sparks + quiver
                _spawnArrowWallSparks(a.endPos.clone(), a.elemPalette);
                a.slipGroup.visible = false;
                if (a.tipGlow) a.tipGlow.visible = false;
                a.group.position.copy(a.endPos).addScaledVector(a.flightDir, -a.shaftLen * 0.28);
                a.stuckBaseQuat = a.group.quaternion.clone();
                a.stuck = true;
            } else {
                // Monster hit: burst elemental sparks if elemental/poison, then clean up
                if (a.elemPalette) _spawnArrowWallSparks(a.endPos.clone(), a.elemPalette);
                if (a.group.parent) sceneRef.remove(a.group);
                _disposeObjectTree(a.group);
                if (a.light && a.light.parent) sceneRef.remove(a.light);
                _activeArrows.splice(i, 1);
            }
        }
    }
}

// ══════════════════════════════════════════════════════════════════════════
//  FIREBALL — Ashar (Wizard)
// ══════════════════════════════════════════════════════════════════════════
export function triggerFireballEffect(travelCells = 2, options = {}) {
    _launchMagicalBolt('fireball', travelCells, options);
}

// ══════════════════════════════════════════════════════════════════════════
//  FROSTBOLT — ice-element crystalline lance projectile
// ══════════════════════════════════════════════════════════════════════════
export function triggerFrostboltEffect(travelCells = 2, options = {}) {
    _launchMagicalBolt('frostbolt', travelCells, options);
}

// ══════════════════════════════════════════════════════════════════════════
//  WATERBOLT — water-element surging hydro bolt
// ══════════════════════════════════════════════════════════════════════════
export function triggerWaterboltEffect(travelCells = 2, options = {}) {
    _launchMagicalBolt('waterbolt', travelCells, options);
}

// ══════════════════════════════════════════════════════════════════════════
//  LIGHTNINGBOLT — fast crackling electric bolt
// ══════════════════════════════════════════════════════════════════════════
export function triggerLightningboltEffect(travelCells = 2, options = {}) {
    _launchMagicalBolt('lightningbolt', travelCells, options);
}

// ══════════════════════════════════════════════════════════════════════════
//  LIGHTNING STRIKE — weapon-skill discharge (cold blue/white palette)
//  A blue electric burst at the target. Used by the Elven Dagger weapon skill.
// ══════════════════════════════════════════════════════════════════════════
export function triggerLightningStrikeEffect(travelCells = 1) {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const dir = new THREE.Vector3();
    cameraRef.getWorldDirection(dir);

    const WORLD_PER_CELL = 2;
    const travelDist = Math.max(0.5, travelCells * WORLD_PER_CELL);
    const pos = new THREE.Vector3().copy(cameraRef.position).addScaledVector(dir, travelDist);

    // Sharp outward discharge — fast, bright, electric blue
    const discharge = new ParticleSystem({
        duration: 0.4, looping: false,
        startLife: new IntervalValue(0.1, 0.5),
        startSpeed: new IntervalValue(3.0, 10.0),
        startSize: new IntervalValue(0.05, 0.22),
        startColor: new ConstantColor(new Vector4(0.6, 0.85, 1.0, 1)),
        worldSpace: true, maxParticle: 140,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(110), cycle: 1, interval: 0.005, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.2, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    discharge.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(0.9, 0.97, 1.0, 1),    // blinding blue-white flash
        new Vector4(0.1, 0.35, 0.9, 0),    // fades to deep blue
    )));
    discharge.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.2, 1.0, 0.6, 0), 0]])));
    _spawn(discharge, pos, 1.2);

    // Secondary lingering sparks
    const sparks = new ParticleSystem({
        duration: 0.6, looping: false,
        startLife: new IntervalValue(0.2, 0.6),
        startSpeed: new IntervalValue(1.0, 4.0),
        startSize: new IntervalValue(0.02, 0.08),
        startColor: new ConstantColor(new Vector4(0.7, 0.9, 1.0, 1)),
        worldSpace: true, maxParticle: 60,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0.05, count: new ConstantValue(45), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.35, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    sparks.addBehavior(new ColorOverLife(new ColorRange(new Vector4(0.7, 0.9, 1.0, 1), new Vector4(0.15, 0.3, 0.7, 0))));
    sparks.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(sparks, pos, 1.5);
}

// ══════════════════════════════════════════════════════════════════════════
//  HOLY STRIKE — weapon-skill burst (pure white radiant flash)
//  Used by holy weapon skills (e.g. "Holy Smite", "Holy Bash").
// ══════════════════════════════════════════════════════════════════════════
export function triggerHolyStrikeEffect(travelCells = 1) {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const dir = new THREE.Vector3();
    cameraRef.getWorldDirection(dir);

    const WORLD_PER_CELL = 2;
    const travelDist = Math.max(0.5, travelCells * WORLD_PER_CELL);
    const pos = new THREE.Vector3().copy(cameraRef.position).addScaledVector(dir, travelDist);

    // Radiant white flash bursting outward
    const burst = new ParticleSystem({
        duration: 0.5, looping: false,
        startLife: new IntervalValue(0.2, 0.7),
        startSpeed: new IntervalValue(2.5, 9.0),
        startSize: new IntervalValue(0.08, 0.3),
        startColor: new ConstantColor(new Vector4(1.0, 1.0, 1.0, 1)),
        worldSpace: true, maxParticle: 150,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(110), cycle: 1, interval: 0.005, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.22, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    burst.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1.0, 1.0, 1.0, 1),     // pure white core
        new Vector4(0.85, 0.9, 1.0, 0),    // fades to faint cool-white
    )));
    burst.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.3, 1.0, 0.7, 0), 0]])));
    _spawn(burst, pos, 1.5);

    // Lingering soft white motes
    const motes = new ParticleSystem({
        duration: 0.7, looping: false,
        startLife: new IntervalValue(0.3, 0.8),
        startSpeed: new IntervalValue(0.5, 2.5),
        startSize: new IntervalValue(0.03, 0.12),
        startColor: new ConstantColor(new Vector4(1.0, 1.0, 1.0, 1)),
        worldSpace: true, maxParticle: 60,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0.05, count: new ConstantValue(45), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.35, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    motes.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1, 1, 1, 1), new Vector4(0.8, 0.85, 1.0, 0))));
    motes.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(motes, pos, 1.5);
}

// ══════════════════════════════════════════════════════════════════════════
//  WATER STRIKE — weapon-skill burst (blue surging splash)
//  Used by water weapon skills (e.g. "Tidal Wave").
// ══════════════════════════════════════════════════════════════════════════
export function triggerWaterStrikeEffect(travelCells = 1) {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const dir = new THREE.Vector3();
    cameraRef.getWorldDirection(dir);

    const WORLD_PER_CELL = 2;
    const travelDist = Math.max(0.5, travelCells * WORLD_PER_CELL);
    const pos = new THREE.Vector3().copy(cameraRef.position).addScaledVector(dir, travelDist);

    // Surging splash — heavy outward burst of blue water
    const splash = new ParticleSystem({
        duration: 0.5, looping: false,
        startLife: new IntervalValue(0.15, 0.6),
        startSpeed: new IntervalValue(3.0, 9.0),
        startSize: new IntervalValue(0.08, 0.3),
        startColor: new ConstantColor(new Vector4(0.4, 0.7, 1.0, 1)),
        worldSpace: true, maxParticle: 160,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(120), cycle: 1, interval: 0.005, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.25, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    splash.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(0.8, 0.95, 1.0, 1),    // bright foam-white
        new Vector4(0.1, 0.35, 0.85, 0),   // fades to deep blue
    )));
    splash.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.3, 1.0, 0.6, 0), 0]])));
    _spawn(splash, pos, 1.4);

    // Lingering droplets
    const droplets = new ParticleSystem({
        duration: 0.7, looping: false,
        startLife: new IntervalValue(0.3, 0.7),
        startSpeed: new IntervalValue(1.0, 4.0),
        startSize: new IntervalValue(0.03, 0.12),
        startColor: new ConstantColor(new Vector4(0.5, 0.8, 1.0, 1)),
        worldSpace: true, maxParticle: 70,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0.04, count: new ConstantValue(50), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.4, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    droplets.addBehavior(new ColorOverLife(new ColorRange(new Vector4(0.6, 0.85, 1.0, 1), new Vector4(0.15, 0.3, 0.7, 0))));
    droplets.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(droplets, pos, 1.6);
}

// ══════════════════════════════════════════════════════════════════════════
//  FIRE STRIKE — weapon-skill ember explosion (blazing orange-gold)
//  Used by melee fire weapon skills (Searing Flurry, Molten Rend, Infernal Crush, etc.).
// ══════════════════════════════════════════════════════════════════════════
export function triggerFireStrikeEffect(travelCells = 1) {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const dir = new THREE.Vector3();
    cameraRef.getWorldDirection(dir);

    const WORLD_PER_CELL = 2;
    const travelDist = Math.max(0.5, travelCells * WORLD_PER_CELL);
    const pos = new THREE.Vector3().copy(cameraRef.position).addScaledVector(dir, travelDist);

    const burst = new ParticleSystem({
        duration: 0.45, looping: false,
        startLife: new IntervalValue(0.18, 0.55),
        startSpeed: new IntervalValue(2.8, 8.5),
        startSize: new IntervalValue(0.08, 0.28),
        startColor: new ConstantColor(new Vector4(1.0, 0.72, 0.2, 1)),
        worldSpace: true, maxParticle: 150,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(115), cycle: 1, interval: 0.005, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.22, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    burst.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1.0, 0.92, 0.45, 1),
        new Vector4(0.85, 0.16, 0.04, 0),
    )));
    burst.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(burst, pos, 1.3);

    const embers = new ParticleSystem({
        duration: 0.65, looping: false,
        startLife: new IntervalValue(0.28, 0.75),
        startSpeed: new IntervalValue(1.2, 4.2),
        startSize: new IntervalValue(0.03, 0.09),
        startColor: new ConstantColor(new Vector4(1.0, 0.55, 0.12, 1)),
        worldSpace: true, maxParticle: 70,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0.04, count: new ConstantValue(50), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.32, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    embers.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1.0, 0.8, 0.25, 1), new Vector4(0.7, 0.12, 0.02, 0))));
    embers.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(embers, pos, 1.5);
}

// ══════════════════════════════════════════════════════════════════════════
//  POISON STRIKE — weapon-skill venom splatter (toxic emerald-lime)
//  Used by Wyrmvenom Strike & Venom Flurry.
// ══════════════════════════════════════════════════════════════════════════
export function triggerPoisonStrikeEffect(travelCells = 1) {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const dir = new THREE.Vector3();
    cameraRef.getWorldDirection(dir);

    const WORLD_PER_CELL = 2;
    const travelDist = Math.max(0.5, travelCells * WORLD_PER_CELL);
    const pos = new THREE.Vector3().copy(cameraRef.position).addScaledVector(dir, travelDist);

    const splatter = new ParticleSystem({
        duration: 0.5, looping: false,
        startLife: new IntervalValue(0.22, 0.65),
        startSpeed: new IntervalValue(2.0, 6.8),
        startSize: new IntervalValue(0.07, 0.24),
        startColor: new ConstantColor(new Vector4(0.35, 0.95, 0.35, 1)),
        worldSpace: true, maxParticle: 130,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(95), cycle: 1, interval: 0.005, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.24, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    splatter.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(0.65, 1.0, 0.32, 1),
        new Vector4(0.12, 0.52, 0.14, 0),
    )));
    splatter.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(splatter, pos, 1.4);

    const mist = new ParticleSystem({
        duration: 0.75, looping: false,
        startLife: new IntervalValue(0.35, 0.85),
        startSpeed: new IntervalValue(0.6, 2.2),
        startSize: new IntervalValue(0.10, 0.28),
        startColor: new ConstantColor(new Vector4(0.28, 0.82, 0.26, 0.8)),
        worldSpace: true, maxParticle: 55,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0.05, count: new ConstantValue(40), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.38, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    mist.addBehavior(new ColorOverLife(new ColorRange(new Vector4(0.38, 0.9, 0.3, 0.75), new Vector4(0.08, 0.32, 0.1, 0))));
    mist.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(mist, pos, 1.6);
}

// ══════════════════════════════════════════════════════════════════════════
//  BLOOD DRAIN — weapon-skill crimson siphon (Vampiric Dagger)
//  Burst at the target + crimson life motes streaming back toward the player.
// ══════════════════════════════════════════════════════════════════════════
export function triggerBloodDrainEffect(travelCells = 1) {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const dir = new THREE.Vector3();
    cameraRef.getWorldDirection(dir);

    const WORLD_PER_CELL = 2;
    const travelDist = Math.max(0.5, travelCells * WORLD_PER_CELL);
    const pos = new THREE.Vector3().copy(cameraRef.position).addScaledVector(dir, travelDist);

    const burst = new ParticleSystem({
        duration: 0.45, looping: false,
        startLife: new IntervalValue(0.18, 0.55),
        startSpeed: new IntervalValue(2.4, 7.2),
        startSize: new IntervalValue(0.07, 0.24),
        startColor: new ConstantColor(new Vector4(0.95, 0.18, 0.26, 1)),
        worldSpace: true, maxParticle: 120,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(90), cycle: 1, interval: 0.005, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.22, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    burst.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1.0, 0.38, 0.44, 1),
        new Vector4(0.45, 0.04, 0.1, 0),
    )));
    burst.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(burst, pos, 1.3);

    // Siphon stream pulled from target back toward the party camera
    const siphon = new ParticleSystem({
        duration: 0.65, looping: false,
        startLife: new IntervalValue(0.32, 0.62),
        startSpeed: new IntervalValue(3.4, 6.0),
        startSize: new IntervalValue(0.05, 0.15),
        startColor: new ConstantColor(new Vector4(1.0, 0.22, 0.32, 1)),
        worldSpace: true, maxParticle: 70,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0.03, count: new ConstantValue(52), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new ConeEmitter({ radius: 0.18, angle: 0.26, thickness: 1 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    siphon.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1.0, 0.48, 0.56, 1),
        new Vector4(0.55, 0.06, 0.14, 0),
    )));
    siphon.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(siphon, pos, 1.5);
    siphon.emitter.lookAt(cameraRef.position);
}

// ══════════════════════════════════════════════════════════════════════════
//  PHYSICAL BURST — bright steel-gold shockwave ring + impact sparks
//  Used by physical weapon skills (Twin Slash, Double Smash, Sundering Rend,
//  Piercing Bolt, Hail of Thorns, Goring Charge, etc.).
// ══════════════════════════════════════════════════════════════════════════
export function triggerPhysicalBurstEffect(travelCells = 1) {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const dir = new THREE.Vector3();
    cameraRef.getWorldDirection(dir);

    const WORLD_PER_CELL = 2;
    const travelDist = Math.max(0.5, travelCells * WORLD_PER_CELL);
    const pos = new THREE.Vector3().copy(cameraRef.position).addScaledVector(dir, travelDist);

    const ring = new ParticleSystem({
        duration: 0.38, looping: false,
        startLife: new IntervalValue(0.16, 0.42),
        startSpeed: new IntervalValue(3.2, 7.6),
        startSize: new IntervalValue(0.05, 0.18),
        startColor: new ConstantColor(new Vector4(1.0, 0.88, 0.52, 1)),
        worldSpace: true, maxParticle: 110,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(85), cycle: 1, interval: 0.005, probability: 1 }],
        shape: new CircleEmitter({ radius: 0.16, arc: Math.PI * 2, thickness: 0.15 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    ring.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1.0, 0.98, 0.82, 1),
        new Vector4(0.95, 0.65, 0.18, 0),
    )));
    ring.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(ring, pos, 1.1);
    ring.emitter.lookAt(cameraRef.position);

    const sparks = new ParticleSystem({
        duration: 0.45, looping: false,
        startLife: new IntervalValue(0.14, 0.45),
        startSpeed: new IntervalValue(2.5, 8.5),
        startSize: new IntervalValue(0.03, 0.08),
        startColor: new ConstantColor(new Vector4(1.0, 0.92, 0.68, 1)),
        worldSpace: true, maxParticle: 60,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0.02, count: new ConstantValue(45), cycle: 1, interval: 0.005, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.18, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    sparks.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1.0, 1.0, 0.9, 1), new Vector4(0.9, 0.58, 0.16, 0))));
    sparks.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(sparks, pos, 1.1);
}

// ══════════════════════════════════════════════════════════════════════════
//  ROOTS SNARE — earthy green-gold rising thorn burst (Entangling Roots)
// ══════════════════════════════════════════════════════════════════════════
export function triggerRootsSnareEffect(travelCells = 1) {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const dir = new THREE.Vector3();
    cameraRef.getWorldDirection(dir);

    const WORLD_PER_CELL = 2;
    const travelDist = Math.max(0.5, travelCells * WORLD_PER_CELL);
    const pos = new THREE.Vector3().copy(cameraRef.position).addScaledVector(dir, travelDist);
    pos.y -= 0.45;

    const snare = new ParticleSystem({
        duration: 0.6, looping: false,
        startLife: new IntervalValue(0.3, 0.8),
        startSpeed: new IntervalValue(2.0, 4.8),
        startSize: new IntervalValue(0.06, 0.2),
        startColor: new ConstantColor(new Vector4(0.45, 0.82, 0.28, 1)),
        worldSpace: true, maxParticle: 110,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(85), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new ConeEmitter({ radius: 0.35, angle: 0.35, thickness: 0.2 }),
        material: _mat(tex),
        startTileIndex: new ConstantValue(0), uTileCount: 1, vTileCount: 1,
        renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    snare.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(0.75, 0.92, 0.38, 1),
        new Vector4(0.18, 0.48, 0.14, 0),
    )));
    snare.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(snare, pos, 1.5);
    snare.emitter.rotation.x = -Math.PI / 2;
}

// ══════════════════════════════════════════════════════════════════════════
//  HOLYBOLT — radiant divine lance (holy element, warm gold/white palette)
// ══════════════════════════════════════════════════════════════════════════
export function triggerHolyboltEffect(travelCells = 2, options = {}) {
    _launchMagicalBolt('holybolt', travelCells, options);
}

// ══════════════════════════════════════════════════════════════════════════
//  DARKBOLT — sinister void lance (dark element, deep violet/indigo palette)
// ══════════════════════════════════════════════════════════════════════════
export function triggerDarkboltEffect(travelCells = 2, options = {}) {
    _launchMagicalBolt('darkbolt', travelCells, options);
}

// ══════════════════════════════════════════════════════════════════════════
//  INCINERATE — Ashar (Wizard) / Pyromancer
//  A long, sustained torrent of intense fire filling the area in front
// ══════════════════════════════════════════════════════════════════════════
export function triggerIncinerateEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const dir = new THREE.Vector3();
    cameraRef.getWorldDirection(dir);

    // Sustained fire stream — longer and wider than fireball
    const core = new ParticleSystem({
        duration: 2.2, looping: false,
        startLife: new IntervalValue(0.4, 1.0),
        startSpeed: new IntervalValue(4.0, 10.0),
        startSize: new IntervalValue(0.15, 0.45),
        startColor: new ConstantColor(new Vector4(1, 0.9, 0.3, 1)),
        worldSpace: true, maxParticle: 400,
        emissionOverTime: new ConstantValue(150),
        emissionBursts: [{ time: 0, count: new ConstantValue(60), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new ConeEmitter({ radius: 0.2, thickness: 1, arc: Math.PI * 2, angle: Math.PI / 8 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    core.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1.0, 0.8, 0.2, 1),
        new Vector4(0.8, 0.1, 0.0, 0),
    )));
    core.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(1, 1, 0.8, 0), 0]])));
    core.emitter.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    _spawn(core, cameraRef.position, 2.5);

    // Wide lingering fire bloom spread across the two squares
    const bloom = new ParticleSystem({
        duration: 2.0, looping: false,
        startLife: new IntervalValue(0.3, 0.8),
        startSpeed: new IntervalValue(0.5, 3.0),
        startSize: new IntervalValue(0.1, 0.35),
        startColor: new ConstantColor(new Vector4(1, 0.4, 0.05, 1)),
        worldSpace: true, maxParticle: 200,
        emissionOverTime: new ConstantValue(80),
        emissionBursts: [{ time: 0, count: new ConstantValue(40), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.6, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    bloom.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1, 0.5, 0.1, 1), new Vector4(0.5, 0.0, 0.0, 0))));
    bloom.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.5, 1.0, 0.8, 0), 0]])));
    _spawn(bloom, _frontPos(1.5), 2.5);
    
    // An extra bloom further out for the 2nd square
    const bloom2 = new ParticleSystem({
        duration: 1.8, looping: false,
        startLife: new IntervalValue(0.3, 0.8),
        startSpeed: new IntervalValue(0.5, 3.0),
        startSize: new IntervalValue(0.1, 0.35),
        startColor: new ConstantColor(new Vector4(1, 0.3, 0.0, 1)),
        worldSpace: true, maxParticle: 150,
        emissionOverTime: new ConstantValue(60),
        emissionBursts: [{ time: 0.2, count: new ConstantValue(30), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.6, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    bloom2.addBehavior(new ColorOverLife(new ColorRange(new Vector4(0.9, 0.4, 0.1, 1), new Vector4(0.4, 0.0, 0.0, 0))));
    bloom2.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.5, 1.0, 0.8, 0), 0]])));
    _spawn(bloom2, _frontPos(3.0), 2.5);
}

// ══════════════════════════════════════════════════════════════════════════
//  BANISHMENT — Seraphina (White Mage)
//  Piercing celestial white-cyan holy lance with collar halo ring
// ══════════════════════════════════════════════════════════════════════════
export function triggerBanishmentEffect(travelCells = 2, options = {}) {
    _launchMagicalBolt('banishment', travelCells, options);
}

// ══════════════════════════════════════════════════════════════════════════
//  REGENERATION — Ashar (Wizard)
//  Soft green pulse rippling outward, gentle and sustained  (healing)
// ══════════════════════════════════════════════════════════════════════════
export function triggerRegenerationEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const pos = cameraRef.position;

    // Expanding ring at body level
    const ring = new ParticleSystem({
        duration: 1.5, looping: false,
        startLife: new IntervalValue(0.6, 1.5),
        startSpeed: new IntervalValue(0.8, 3.0),
        startSize: new IntervalValue(0.05, 0.18),
        startColor: new ConstantColor(new Vector4(0.4, 1.0, 0.5, 1)),
        worldSpace: true, maxParticle: 120,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(90), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new CircleEmitter({ radius: 0.3, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    ring.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(0.6, 1.0, 0.6, 1),
        new Vector4(0.1, 0.6, 0.2, 0),
    )));
    ring.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(ring, pos, 2.5);

    // Gentle rising leaf-like motes
    const motes = new ParticleSystem({
        duration: 2.0, looping: false,
        startLife: new IntervalValue(1.0, 2.5),
        startSpeed: new IntervalValue(0.2, 0.8),
        startSize: new IntervalValue(0.03, 0.10),
        startColor: new ConstantColor(new Vector4(0.3, 0.9, 0.4, 1)),
        worldSpace: true, maxParticle: 60,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(45), cycle: 1, interval: 0.04, probability: 1 }],
        shape: new ConeEmitter({ radius: 0.5, thickness: 1, arc: Math.PI * 2, angle: Math.PI / 8 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    motes.addBehavior(new ColorOverLife(new ColorRange(new Vector4(0.5, 1.0, 0.5, 1), new Vector4(0.0, 0.4, 0.1, 0))));
    motes.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(motes, pos, 4.0);
}

// ══════════════════════════════════════════════════════════════════════════
//  CURE POISON — Ashar (Wizard)
//  Sickly green/purple toxin burst then cleansing violet overwrite
// ══════════════════════════════════════════════════════════════════════════
export function triggerCurePoisonEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const pos = cameraRef.position;

    // Toxic green burst — the poison being drawn out
    const toxin = new ParticleSystem({
        duration: 0.8, looping: false,
        startLife: new IntervalValue(0.3, 0.8),
        startSpeed: new IntervalValue(1.5, 5.0),
        startSize: new IntervalValue(0.04, 0.16),
        startColor: new ConstantColor(new Vector4(0.3, 0.9, 0.2, 1)),
        worldSpace: true, maxParticle: 80,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(55), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.2, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    toxin.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(0.2, 1.0, 0.1, 1),
        new Vector4(0.5, 0.3, 0.0, 0),
    )));
    toxin.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(toxin, pos, 1.5);

    // Cleansing violet overwrite — the purifying magic replacing the venom
    const cleanse = new ParticleSystem({
        duration: 1.2, looping: false,
        startLife: new IntervalValue(0.5, 1.2),
        startSpeed: new IntervalValue(0.5, 2.5),
        startSize: new IntervalValue(0.05, 0.20),
        startColor: new ConstantColor(new Vector4(0.7, 0.3, 1.0, 1)),
        worldSpace: true, maxParticle: 90,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(65), cycle: 1, interval: 0.02, probability: 1 }],
        shape: new ConeEmitter({ radius: 0.3, thickness: 1, arc: Math.PI * 2, angle: Math.PI / 5 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    cleanse.addBehavior(new ColorOverLife(new ColorRange(new Vector4(0.9, 0.6, 1.0, 1), new Vector4(0.3, 0.0, 0.7, 0))));
    cleanse.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(cleanse, pos, 2.5);
}

// ══════════════════════════════════════════════════════════════════════════
//  DEFAULT SPELL — generic arcane flash for any unregistered spell
//  Clean white/pale-blue burst — neutral, readable, not overshadowing
// ══════════════════════════════════════════════════════════════════════════
// ══════════════════════════════════════════════════════════════════════════
//  SLEEP — AoE lullaby spell
//  Slow indigo/violet dream-dust drifts down around the caster
// ══════════════════════════════════════════════════════════════════════════
export function triggerSleepEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();

    // Slow downward drift of dreamy motes — wide sphere burst, low speed
    const motes = new ParticleSystem({
        duration: 2.0, looping: false,
        startLife: new IntervalValue(1.0, 2.0),
        startSpeed: new IntervalValue(0.2, 1.2),
        startSize: new IntervalValue(0.04, 0.18),
        startColor: new ConstantColor(new Vector4(0.45, 0.35, 1.0, 1)),
        worldSpace: true, maxParticle: 120,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(90), cycle: 1, interval: 0.02, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.6, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    motes.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(0.6, 0.5, 1.0, 1),
        new Vector4(0.2, 0.1, 0.6, 0)
    )));
    motes.addBehavior(new SizeOverLife(FADE_OUT));
    // Tilt emitter slightly downward so motes drift towards the floor
    motes.emitter.rotation.set(Math.PI * 0.25, 0, 0);
    _spawn(motes, cameraRef.position, 2.5);

    // Small bright star-sparks — twinkle burst at the centre
    const stars = new ParticleSystem({
        duration: 0.8, looping: false,
        startLife: new IntervalValue(0.4, 1.0),
        startSpeed: new IntervalValue(1.5, 4.0),
        startSize: new IntervalValue(0.02, 0.08),
        startColor: new ConstantColor(new Vector4(0.8, 0.7, 1.0, 1)),
        worldSpace: true, maxParticle: 60,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(45), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.05, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    stars.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1.0, 0.9, 1.0, 1),
        new Vector4(0.3, 0.2, 0.8, 0)
    )));
    stars.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(stars, cameraRef.position, 1.5);
}

export function triggerDefaultSpellEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();

    const flash = new ParticleSystem({
        duration: 0.6, looping: false,
        startLife: new IntervalValue(0.2, 0.6),
        startSpeed: new IntervalValue(1.5, 5.0),
        startSize: new IntervalValue(0.03, 0.14),
        startColor: new ConstantColor(new Vector4(0.8, 0.9, 1.0, 1)),
        worldSpace: true, maxParticle: 80,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(60), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.1, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    flash.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1, 1, 1, 1), new Vector4(0.4, 0.6, 1.0, 0))));
    flash.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(flash, cameraRef.position, 1.5);
}

// ══════════════════════════════════════════════════════════════════════════
//  DEFAULT SKILL — generic activation flash for any unregistered skill
//  Warm white/amber — "power used", subtle and quick
// ══════════════════════════════════════════════════════════════════════════
export function triggerDefaultSkillEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();

    const flash = new ParticleSystem({
        duration: 0.5, looping: false,
        startLife: new IntervalValue(0.2, 0.5),
        startSpeed: new IntervalValue(1.0, 4.0),
        startSize: new IntervalValue(0.03, 0.12),
        startColor: new ConstantColor(new Vector4(1.0, 0.9, 0.6, 1)),
        worldSpace: true, maxParticle: 60,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(45), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.1, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    flash.addBehavior(new ColorOverLife(new ColorRange(new Vector4(1, 1, 0.8, 1), new Vector4(1.0, 0.5, 0.1, 0))));
    flash.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(flash, cameraRef.position, 1.5);
}

// ─────────────────────────────────────────────
//  PUBLIC INIT / UPDATE
// ─────────────────────────────────────────────
export function initQuarks(scene, camera) {
    _clearActiveBolts();
    sceneRef = scene;
    cameraRef = camera;
    batchRenderer = new BatchedParticleRenderer();
    scene.add(batchRenderer);
}

export function updateQuarks(dt) {
    if (batchRenderer) batchRenderer.update(dt);
    _updateMagicalBolts(dt);
    _updateArrows(dt);
}

// ══════════════════════════════════════════════════════════════════════════
//  WHIRLWIND — Lumni (War Dancer)
//  A swirling vortex of white/blue air particles
// ══════════════════════════════════════════════════════════════════════════
export function triggerWhirlwindEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const pos = _frontPos(1.2);

    const vortex = new ParticleSystem({
        duration: 0.8, looping: false,
        startLife: new IntervalValue(0.4, 0.8),
        startSpeed: new IntervalValue(2.0, 4.0),
        startSize: new IntervalValue(0.05, 0.15),
        startColor: new ConstantColor(new Vector4(0.8, 0.9, 1.0, 1)),
        worldSpace: true, maxParticle: 100,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(80), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new CircleEmitter({ radius: 0.2, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    vortex.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1.0, 1.0, 1.0, 1),
        new Vector4(0.5, 0.7, 1.0, 0),
    )));
    vortex.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(vortex, pos, 1.5);
}

// ══════════════════════════════════════════════════════════════════════════
//  WAR DANCE — Lumni (War Dancer)
//  Elegant swirling rose/gold petals and air  (party-wide inspiration)
// ══════════════════════════════════════════════════════════════════════════
export function triggerWarDanceEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const pos = cameraRef.position;

    // A more vibrant/multi-color vortex
    const vortex = new ParticleSystem({
        duration: 1.0, looping: false,
        startLife: new IntervalValue(0.5, 1.0),
        startSpeed: new IntervalValue(3.0, 6.0),
        startSize: new IntervalValue(0.04, 0.18),
        startColor: new ConstantColor(new Vector4(1, 0.5, 0.8, 1)), // Rose/Pink
        worldSpace: true, maxParticle: 120,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(100), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.3, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    vortex.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1.0, 0.8, 1.0, 1), // White/Pink
        new Vector4(0.8, 0.2, 0.5, 0), // Darker Pink
    )));
    vortex.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(vortex, pos, 2.0);

    // Add some golden sparkles
    const sparkles = new ParticleSystem({
        duration: 1.2, looping: false,
        startLife: new IntervalValue(0.6, 1.2),
        startSpeed: new IntervalValue(1.0, 3.0),
        startSize: new IntervalValue(0.02, 0.08),
        startColor: new ConstantColor(new Vector4(1, 0.9, 0.5, 1)), // Gold
        worldSpace: true, maxParticle: 60,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(40), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.5, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    sparkles.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(sparkles, pos, 2.0);
}

// ══════════════════════════════════════════════════════════════════════════
//  TRUE SHOT — Baldur (Ranger)
//  A sharp golden flash/pulse symbolizing focus
// ══════════════════════════════════════════════════════════════════════════
export function triggerTrueShotEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const pos = _frontPos(1.0);

    const pulse = new ParticleSystem({
        duration: 0.5, looping: false,
        startLife: new IntervalValue(0.3, 0.6),
        startSpeed: new IntervalValue(4.0, 8.0),
        startSize: new IntervalValue(0.04, 0.12),
        startColor: new ConstantColor(new Vector4(1.0, 0.9, 0.2, 1)),
        worldSpace: true, maxParticle: 60,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(50), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.05, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    pulse.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1.0, 1.0, 0.5, 1),
        new Vector4(1.0, 0.5, 0.0, 0),
    )));
    pulse.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(pulse, pos, 1.0);
}
// ══════════════════════════════════════════════════════════════════════════
//  DOUBLE ATTACK — (New Skill)
//  Fast, sharp horizontal slice in bright orange/red
// ══════════════════════════════════════════════════════════════════════════
export function triggerDoubleAttackEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const pos = _frontPos(1.0);

    // Fast horizontal slash of particles
    const slash = new ParticleSystem({
        duration: 0.4, looping: false,
        startLife: new IntervalValue(0.15, 0.4),
        startSpeed: new IntervalValue(6.0, 12.0),
        startSize: new IntervalValue(0.04, 0.12),
        startColor: new ConstantColor(new Vector4(1, 0.4, 0.1, 1)),
        worldSpace: true, maxParticle: 120,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(100), cycle: 1, interval: 0.005, probability: 1 }],
        // Narrow horizontal fan
        shape: new ConeEmitter({ radius: 0.1, thickness: 1, arc: Math.PI / 1.5, angle: Math.PI / 10 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    slash.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1.0, 0.9, 0.2, 1),
        new Vector4(1.0, 0.1, 0.0, 0),
    )));
    slash.addBehavior(new SizeOverLife(FADE_OUT));

    // Orient to face camera and then rotate so it's a horizontal slash
    const dir = new THREE.Vector3();
    cameraRef.getWorldDirection(dir);
    slash.emitter.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    // Rotate 90 degrees around the local forward axis maybe? 
    // For now, let's just use the cone angle to make it look sharp.
    _spawn(slash, pos, 0.8);
}

// ══════════════════════════════════════════════════════════════════════════
//  RAMPART — (New Skill)
//  A golden burst that forms a protective shell shape (golden-yellow)
// ══════════════════════════════════════════════════════════════════════════
export function triggerRampartEffect() {
    if (!batchRenderer || !sceneRef || !cameraRef) return;
    const tex = createGlowTexture();
    const pos = cameraRef.position;

    // Golden sphere shell expansion
    const shell = new ParticleSystem({
        duration: 1.0, looping: false,
        startLife: new IntervalValue(0.4, 0.8),
        startSpeed: new IntervalValue(2.5, 5.0),
        startSize: new IntervalValue(0.08, 0.3),
        startColor: new ConstantColor(new Vector4(1, 0.85, 0.2, 1)),
        worldSpace: true, maxParticle: 140,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(100), cycle: 1, interval: 0.01, probability: 1 }],
        shape: new SphereEmitter({ radius: 0.2, thickness: 1, arc: Math.PI * 2 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    shell.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1, 0.95, 0.5, 1),
        new Vector4(1, 0.7, 0.1, 0),
    )));
    shell.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(shell, pos, 1.5);

    // Some sparks rising 
    const sparks = new ParticleSystem({
        duration: 1.5, looping: false,
        startLife: new IntervalValue(0.6, 1.2),
        startSpeed: new IntervalValue(0.5, 2.0),
        startSize: new IntervalValue(0.02, 0.08),
        startColor: new ConstantColor(new Vector4(1, 1, 0.8, 1)),
        worldSpace: true, maxParticle: 60,
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [{ time: 0, count: new ConstantValue(40), cycle: 1, interval: 0.05, probability: 1 }],
        shape: new ConeEmitter({ radius: 0.7, thickness: 1, arc: Math.PI * 2, angle: Math.PI / 6 }),
        material: _mat(tex), startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    sparks.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(1, 1, 0.6, 1),
        new Vector4(1, 0.8, 0.4, 0),
    )));
    sparks.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(sparks, pos.clone().add(new THREE.Vector3(0, -0.5, 0)), 2.5);
}

// ══════════════════════════════════════════════════════════════════════════
//  CAVE-IN DUST — Level 0 opening sequence
//  Billowing stone dust sweeping past the party from the collapse behind them
//  plus lingering dust motes suspended in the air in front of the camera
// ══════════════════════════════════════════════════════════════════════════
export function triggerCaveInDustEffect(rubbleWorldPos, playerWorldPos = null) {
    if (!batchRenderer || !sceneRef || !rubbleWorldPos) return;
    const toVec3 = (p) => new THREE.Vector3(p.x, p.y, p.z);
    const rubbleVec = toVec3(rubbleWorldPos);
    const playerVec = playerWorldPos ? toVec3(playerWorldPos) : rubbleVec.clone();

    const tex = createGlowTexture();
    const dustMat = new THREE.MeshBasicMaterial({
        map: tex,
        blending: THREE.NormalBlending,
        transparent: true,
        depthWrite: false,
    });

    // 1. Billowing dust wave rolling westward from the collapse behind the party
    //    straight past the camera into the camp room
    const cloud = new ParticleSystem({
        duration: 6.0, looping: false,
        startLife: new IntervalValue(3.8, 7.0),
        startSpeed: new IntervalValue(0.9, 2.2),
        startSize: new IntervalValue(0.65, 1.55),
        startColor: new ConstantColor(new Vector4(0.62, 0.57, 0.49, 0.52)),
        worldSpace: true, maxParticle: 160,
        emissionOverTime: new ConstantValue(16),
        emissionBursts: [{ time: 0, count: new ConstantValue(50), cycle: 1, interval: 0.05, probability: 1 }],
        shape: new ConeEmitter({ radius: 0.7, thickness: 1, arc: Math.PI * 2, angle: Math.PI / 3 }),
        material: dustMat, startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    cloud.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(0.65, 0.60, 0.52, 0.52),
        new Vector4(0.38, 0.35, 0.31, 0.0),
    )));
    cloud.addBehavior(new SizeOverLife(GROW_FADE));
    // Aim cone West (-X) out of the east wall breach past the player
    cloud.emitter.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, -0.05, 0).normalize());
    _spawn(cloud, new THREE.Vector3(rubbleVec.x + 0.2, 0.9, rubbleVec.z), 13.5);

    // 2. Lingering dusty haze suspended right in front of the player's view
    //    (between the player at col 22 and the crystals at col 19)
    const frontCenter = new THREE.Vector3(playerVec.x - 1.8, 0.85, playerVec.z);

    const frontHaze = new ParticleSystem({
        duration: 8.0, looping: false,
        startLife: new IntervalValue(5.0, 8.5),
        startSpeed: new IntervalValue(0.15, 0.45),
        startSize: new IntervalValue(0.85, 1.85),
        startColor: new ConstantColor(new Vector4(0.62, 0.57, 0.48, 0.38)),
        worldSpace: true, maxParticle: 140,
        emissionOverTime: new ConstantValue(12),
        emissionBursts: [{ time: 0, count: new ConstantValue(35), cycle: 1, interval: 0.05, probability: 1 }],
        shape: new SphereEmitter({ radius: 1.15, thickness: 1, arc: Math.PI * 2 }),
        material: dustMat, startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    frontHaze.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(0.64, 0.58, 0.49, 0.40),
        new Vector4(0.38, 0.35, 0.31, 0.0),
    )));
    frontHaze.addBehavior(new SizeOverLife(GROW_FADE));
    _spawn(frontHaze, frontCenter, 17.0);

    // 3. Fine floating stone dust motes drifting lazily across the view ahead
    const motes = new ParticleSystem({
        duration: 9.6, looping: false,
        startLife: new IntervalValue(4.2, 8.0),
        startSpeed: new IntervalValue(0.10, 0.38),
        startSize: new IntervalValue(0.035, 0.095),
        startColor: new ConstantColor(new Vector4(0.82, 0.76, 0.65, 0.85)),
        worldSpace: true, maxParticle: 180,
        emissionOverTime: new ConstantValue(16),
        emissionBursts: [{ time: 0, count: new ConstantValue(50), cycle: 1, interval: 0.02, probability: 1 }],
        shape: new SphereEmitter({ radius: 1.3, thickness: 1, arc: Math.PI * 2 }),
        material: dustMat, startTileIndex: new ConstantValue(0),
        uTileCount: 1, vTileCount: 1, renderMode: RenderMode.BillBoard, renderOrder: 2,
    });
    motes.addBehavior(new ColorOverLife(new ColorRange(
        new Vector4(0.84, 0.78, 0.66, 0.85),
        new Vector4(0.50, 0.46, 0.40, 0.0),
    )));
    motes.addBehavior(new SizeOverLife(FADE_OUT));
    _spawn(motes, new THREE.Vector3(playerVec.x - 1.5, 0.95, playerVec.z), 18.0);
}

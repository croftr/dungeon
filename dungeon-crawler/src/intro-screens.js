import './intro-screens.css';
import { asset } from './assets.js';
import { RECRUITS, recruitCharacter } from './recruits.js';
import { getSkillExpertise } from './skill-tree.js';
import { renderSavesList, listSaves } from './save.js';
import {
  prefetchBuffer,
  playThemeTune,
  startIntroAmbience,
  playSoundByUrl,
  isIntroAudioMuted,
  setIntroAudioMuted,
} from './audio.js';

// ─────────────────────────────────────────────────────────────────────────────
//  HERO METADATA (subtle alcove aura colors & tactical role hints)
// ─────────────────────────────────────────────────────────────────────────────
const HERO_META = {
  recruit_1: { role: 'Ranged',  roleIcon: 'bow',    aura: [90, 224, 130],  accent: '#5ce082' }, // Elrond
  recruit_2: { role: 'Front',   roleIcon: 'shield', aura: [242, 198, 92],  accent: '#f0c45c' }, // Alaric
  recruit_3: { role: 'Front',   roleIcon: 'shield', aura: [232, 146, 68],  accent: '#e89244' }, // Thorek
  recruit_4: { role: 'Arcane',  roleIcon: 'flame',  aura: [255, 124, 48],  accent: '#ff7c30' }, // Ashar
  recruit_5: { role: 'Front',   roleIcon: 'axe',    aura: [235, 98, 56],   accent: '#eb6238' }, // Korg
  recruit_6: { role: 'Ranged',  roleIcon: 'bow',    aura: [152, 206, 118], accent: '#98ce76' }, // Baldur
  recruit_7: { role: 'Front',   roleIcon: 'blade',  aura: [110, 218, 240], accent: '#6edaf0' }, // Lumni
  recruit_8: { role: 'Arcane',  roleIcon: 'sun',    aura: [250, 216, 128], accent: '#fad880' }, // Seraphina
};

const QUICK_PICK_ORDER = ['recruit_2', 'recruit_7', 'recruit_8', 'recruit_1'];
const ROMAN = ['I', 'II', 'III', 'IV'];

// Normalized (0..1) light-source positions in title-gate.webp (16:9 painting)
const GATE_LIGHTS = [
  { u: 0.264, v: 0.375, kind: 'brazier', radius: 0.16, color: [255, 152, 54] },
  { u: 0.734, v: 0.375, kind: 'brazier', radius: 0.16, color: [255, 152, 54] },
  { u: 0.483, v: 0.595, kind: 'torch',   radius: 0.055, color: [255, 148, 52] },
  { u: 0.533, v: 0.660, kind: 'crystal', radius: 0.085, color: [96, 215, 242] },
];

const INTRO_SOUNDS = {
  ambience: asset('/sounds/intro/gate-ambience.mp3'),
  gateOpen: asset('/sounds/intro/gate-open.mp3'),
  hover:    asset('/sounds/intro/stone-hover.mp3'),
  inspect:  asset('/sounds/intro/hero-inspect.mp3'),
  recruit:  asset('/sounds/intro/hero-recruit.mp3'),
  dismiss:  asset('/sounds/intro/hero-dismiss.mp3'),
  descent:  asset('/sounds/intro/party-descent.mp3'),
};

export function prefetchIntroAssets() {
  Object.values(INTRO_SOUNDS).forEach(url => prefetchBuffer(url));
  prefetchBuffer(asset('/sounds/backing/theme-tune.mp3'));

  // Warm browser image cache for static hero paintings & backgrounds
  const imgPaths = [
    '/images/intro/title-gate.webp',
    '/images/intro/hall-of-champions-bg.webp',
    ...RECRUITS.map(r => `/images/intro/heroes/${r.id}.webp`),
  ];
  imgPaths.forEach(p => {
    const img = new Image();
    img.src = asset(p);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
//  INLINE SVG ICONS (crisp forged-metal iconography)
// ─────────────────────────────────────────────────────────────────────────────
const SVG_SOUND_ON = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const SVG_SOUND_OFF = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;

function roleMicroSvg(kind) {
  switch (kind) {
    case 'shield':
      return `<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 1.5L13 3.5V7.8C13 11 10.8 13.4 8 14.5C5.2 13.4 3 11 3 7.8V3.5L8 1.5Z"/></svg>`;
    case 'axe':
    case 'blade':
      return `<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M13 3L5 11"/><path d="M3 13L5.5 10.5"/><path d="M4 9L7 12"/></svg>`;
    case 'bow':
      return `<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 13C10 12 12 10 13 4"/><path d="M4 13L13 4"/><path d="M9.5 4H13V7.5"/></svg>`;
    default:
      return `<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 1.5L9.7 6.3L14.5 8L9.7 9.7L8 14.5L6.3 9.7L1.5 8L6.3 6.3Z"/></svg>`;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  AMBIENT CANVAS ENGINE (embers, torchlight bloom, cavern mist, dust motes)
// ─────────────────────────────────────────────────────────────────────────────
function createAtmosphericCanvas(canvas, modeRef, parallaxRef) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  let rafId = null;
  let running = true;
  let w = 0;
  let h = 0;
  let dpr = 1;

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    w = canvas.clientWidth || window.innerWidth;
    h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  // Map normalized painting coords (16:9 cover) to viewport coords
  const IMG_ASPECT = 16 / 9;
  function coverToScreen(u, v) {
    const viewAspect = w / Math.max(1, h);
    let drawW, drawH, offX, offY;
    if (viewAspect > IMG_ASPECT) {
      drawW = w * 1.04;
      drawH = drawW / IMG_ASPECT;
    } else {
      drawH = h * 1.04;
      drawW = drawH * IMG_ASPECT;
    }
    offX = (w - drawW) * 0.5 + (parallaxRef.x || 0);
    offY = (h - drawH) * 0.5 + (parallaxRef.y || 0);
    return {
      x: offX + u * drawW,
      y: offY + v * drawH,
      scale: drawW,
    };
  }

  // Embers spawning from the two braziers on Title Gate
  const embers = Array.from({ length: 30 }, (_, i) => ({
    brazierIdx: i % 2,
    age: Math.random(),
    speed: 0.12 + Math.random() * 0.15,
    drift: (Math.random() - 0.5) * 34,
    swayFreq: 1.4 + Math.random() * 2.2,
    swayPhase: Math.random() * Math.PI * 2,
    size: 0.9 + Math.random() * 1.4,
    hot: Math.random() > 0.35,
  }));

  // Floating torchlit dust motes (shared across Title Gate and Hall of Champions)
  const motes = Array.from({ length: 38 }, () => ({
    x: Math.random(),
    y: Math.random(),
    vx: (Math.random() - 0.5) * 0.008,
    vy: -0.004 - Math.random() * 0.009,
    r: 0.9 + Math.random() * 1.8,
    phase: Math.random() * Math.PI * 2,
    speed: 0.6 + Math.random() * 1.2,
  }));

  // Low cavern mist plumes along the threshold
  const mists = Array.from({ length: 5 }, (_, i) => ({
    x: (i / 5) * 1.2 - 0.1,
    y: 0.78 + (i % 3) * 0.06,
    rx: 0.28 + (i % 2) * 0.11,
    ry: 0.08 + (i % 3) * 0.025,
    vx: 0.005 + (i % 3) * 0.0025,
    alpha: 0.045 + (i % 2) * 0.02,
  }));

  let last = performance.now();

  const frame = (now) => {
    if (!running) return;
    const curW = canvas.clientWidth || window.innerWidth;
    const curH = canvas.clientHeight || window.innerHeight;
    const curDpr = Math.min(window.devicePixelRatio || 1, 1.75);
    if (curW !== w || curH !== h || curDpr !== dpr) resize();

    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const t = now / 1000;

    ctx.clearRect(0, 0, w, h);

    const mode = modeRef.mode; // 'gate' | 'hall'

    if (mode === 'gate') {
      // 1. Subtle additive torchlight & distant cyan crystal pulses
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < GATE_LIGHTS.length; i++) {
        const L = GATE_LIGHTS[i];
        const pt = coverToScreen(L.u, L.v);
        const r = L.radius * pt.scale;
        let flicker;
        if (L.kind === 'crystal') {
          flicker = 0.78 + 0.22 * Math.sin(t * 1.35);
        } else {
          flicker = 0.80
            + 0.11 * Math.sin(t * (5.3 + i * 1.7) + i * 2.1)
            + 0.07 * Math.sin(t * (11.1 + i * 2.3))
            + 0.04 * Math.cos(t * 17.7 + i);
        }
        const peakAlpha = L.kind === 'crystal' ? 0.13 : (L.kind === 'torch' ? 0.11 : 0.14);
        const a = peakAlpha * flicker;
        const grad = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r);
        const [cr, cg, cb] = L.color;
        grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${a.toFixed(3)})`);
        grad.addColorStop(0.42, `rgba(${cr}, ${Math.round(cg * 0.72)}, ${Math.round(cb * 0.55)}, ${(a * 0.42).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 2. Soft creeping cavern mist along lower threshold
      for (const m of mists) {
        m.x += m.vx * dt;
        if (m.x > 1.35) m.x = -0.35;
        const cx = m.x * w;
        const cy = m.y * h;
        const rad = m.rx * w;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, (m.ry * h) / Math.max(1, rad));
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
        g.addColorStop(0, `rgba(155, 182, 188, ${m.alpha.toFixed(3)})`);
        g.addColorStop(0.6, `rgba(110, 134, 142, ${(m.alpha * 0.35).toFixed(3)})`);
        g.addColorStop(1, 'rgba(90, 110, 120, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 3. Rising glowing brazier embers
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const e of embers) {
        e.age += e.speed * dt;
        if (e.age >= 1) {
          e.age = 0;
          e.drift = (Math.random() - 0.5) * 44;
          e.size = 1.0 + Math.random() * 2.0;
        }
        const src = GATE_LIGHTS[e.brazierIdx];
        const pt = coverToScreen(src.u, src.v);
        const rise = e.age * (h * 0.28);
        const sway = Math.sin(t * e.swayFreq + e.swayPhase) * 14 * e.age;
        const x = pt.x + e.drift * e.age + sway;
        const y = pt.y - rise;
        const fade = Math.sin(e.age * Math.PI);
        const alpha = Math.max(0, Math.min(1, fade * 0.85));
        const r = e.size * (1 - e.age * 0.45);
        ctx.fillStyle = e.hot
          ? `rgba(255, 206, 110, ${alpha.toFixed(3)})`
          : `rgba(245, 118, 42, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else {
      // Hall of Champions: warm torchlit atmosphere + subtle hero-accented motes
      const [ar, ag, ab] = modeRef.aura || [232, 198, 120];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // Subtle ambient sconce warmth left & right
      const sconceA = 0.075 + 0.025 * Math.sin(t * 4.7);
      for (const sx of [0.11, 0.89]) {
        const gx = sx * w;
        const gy = 0.42 * h;
        const gr = w * 0.22;
        const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
        grad.addColorStop(0, `rgba(255, 165, 72, ${sconceA.toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255, 140, 40, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(gx, gy, gr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft central alcove aura tinted to the inspected hero
      const cgx = w * 0.5;
      const cgy = h * 0.46;
      const cgr = Math.min(w, h) * 0.42;
      const cAlpha = 0.065 + 0.018 * Math.sin(t * 1.9);
      const cGrad = ctx.createRadialGradient(cgx, cgy, 0, cgx, cgy, cgr);
      cGrad.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${cAlpha.toFixed(3)})`);
      cGrad.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, 0)`);
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.arc(cgx, cgy, cgr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Drifting torchlit dust motes (both modes)
    const [mr, mg, mb] = mode === 'hall' ? (modeRef.aura || [235, 200, 128]) : [245, 210, 142];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of motes) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
      if (p.x < -0.05) p.x = 1.05;
      if (p.x > 1.05) p.x = -0.05;
      const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * p.speed + p.phase));
      const a = (mode === 'hall' ? 0.32 : 0.28) * twinkle;
      ctx.fillStyle = `rgba(${mr}, ${mg}, ${mb}, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    rafId = requestAnimationFrame(frame);
  };

  rafId = requestAnimationFrame(frame);

  return () => {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
  };
}

// ─────────────────────────────────────────────────────────────────────────────
//  MAIN INTRO CONTROLLER
// ─────────────────────────────────────────────────────────────────────────────
export function initIntroScreens({ onEnterDungeon }) {
  const introOverlay = document.getElementById('intro-overlay');
  if (!introOverlay) return { destroy() {} };

  const titleGateScreen = document.getElementById('title-gate-screen');
  const loadGameScreen = document.getElementById('load-game-screen');
  const charSelectScreen = document.getElementById('char-select-screen');
  const fxCanvas = document.getElementById('intro-fx-canvas');
  const gateBgLayer = document.getElementById('tg-parallax-bg');
  const gateImg = document.getElementById('tg-gate-image');

  const preStartBtn = document.getElementById('pre-start-btn');
  const preLoadBtn = document.getElementById('pre-load-btn');
  const loadCountBadge = document.getElementById('tg-save-count');
  const loadGameCancelBtn = document.getElementById('load-game-cancel-btn');
  const soundToggleBtn = document.getElementById('tg-sound-toggle');

  if (gateImg) {
    gateImg.src = asset('/images/intro/title-gate.webp');
  }

  // Show save count pill on Load Chronicle button
  try {
    const saves = listSaves();
    if (loadCountBadge) {
      if (saves.length > 0) {
        loadCountBadge.textContent = `${saves.length}`;
        loadCountBadge.style.display = 'inline-flex';
      } else {
        loadCountBadge.style.display = 'none';
      }
    }
  } catch (_) {}

  // Audio awakening on first user gesture (zero ugly black pre-start screen!)
  let audioUnlocked = false;
  let lastHoverSfxAt = 0;

  function updateAllSoundButtons() {
    const muted = !audioUnlocked || isIntroAudioMuted();
    introOverlay.querySelectorAll('.intro-sound-btn').forEach(btn => {
      btn.innerHTML = muted ? SVG_SOUND_OFF : SVG_SOUND_ON;
      btn.classList.toggle('is-muted', muted);
      btn.setAttribute('aria-label', muted ? 'Enable sound' : 'Mute intro sound');
      btn.title = !audioUnlocked
        ? 'Click to awaken dungeon sound'
        : (isIntroAudioMuted() ? 'Unmute intro audio' : 'Mute intro audio');
    });
  }

  function ensureAudioAwake() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    playThemeTune();
    startIntroAmbience();
    updateAllSoundButtons();
  }

  function playHoverTick() {
    if (!audioUnlocked || isIntroAudioMuted()) return;
    const now = performance.now();
    if (now - lastHoverSfxAt < 75) return;
    lastHoverSfxAt = now;
    playSoundByUrl(INTRO_SOUNDS.hover, 0.22);
  }

  function playUiSfx(url, vol = 0.55) {
    ensureAudioAwake();
    if (isIntroAudioMuted()) return;
    playSoundByUrl(url, vol);
  }

  function handleSoundToggle(e) {
    if (e) e.stopPropagation();
    if (!audioUnlocked) {
      ensureAudioAwake();
      return;
    }
    setIntroAudioMuted(!isIntroAudioMuted());
    updateAllSoundButtons();
  }

  const onFirstGesture = () => {
    ensureAudioAwake();
    introOverlay.removeEventListener('pointerdown', onFirstGesture);
    window.removeEventListener('keydown', onFirstGesture);
  };
  introOverlay.addEventListener('pointerdown', onFirstGesture);
  window.addEventListener('keydown', onFirstGesture);
  updateAllSoundButtons();

  if (soundToggleBtn) {
    soundToggleBtn.addEventListener('click', handleSoundToggle);
  }

  // Subtle mouse parallax for Title Gate
  const modeRef = { mode: 'gate', aura: [242, 198, 92] };
  const parallaxRef = { x: 0, y: 0, tx: 0, ty: 0 };
  let parallaxRaf = null;
  let alive = true;

  const onPointerMove = (e) => {
    if (!alive) return;
    const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    parallaxRef.tx = -nx * 9;
    parallaxRef.ty = -ny * 6;
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  const stepParallax = () => {
    if (!alive) return;
    parallaxRef.x += (parallaxRef.tx - parallaxRef.x) * 0.06;
    parallaxRef.y += (parallaxRef.ty - parallaxRef.y) * 0.06;
    if (gateBgLayer && modeRef.mode === 'gate') {
      gateBgLayer.style.transform = `translate3d(${parallaxRef.x.toFixed(2)}px, ${parallaxRef.y.toFixed(2)}px, 0) scale(1.045)`;
    }
    parallaxRaf = requestAnimationFrame(stepParallax);
  };
  parallaxRaf = requestAnimationFrame(stepParallax);

  const stopCanvas = createAtmosphericCanvas(fxCanvas, modeRef, parallaxRef);

  function readStartOptions() {
    const diffRadio = document.querySelector('input[name="difficulty"]:checked');
    window.easyMode = diffRadio ? diffRadio.value === 'normal' : true;
    window.helpEnabled = document.getElementById('help-toggle')?.checked ?? false;
  }

  // Option toggle foley & hover ticks on Title Gate
  titleGateScreen?.querySelectorAll('button, .tg-diff-pill, .tg-help-toggle').forEach(el => {
    el.addEventListener('mouseenter', playHoverTick);
  });
  document.querySelectorAll('#difficulty-select input, #help-toggle').forEach(el => {
    el.addEventListener('change', () => {
      playUiSfx(INTRO_SOUNDS.inspect, 0.42);
    });
  });

  // ── Load Chronicle Screen ──
  function openLoadScreen() {
    playUiSfx(INTRO_SOUNDS.inspect, 0.5);
    if (loadGameScreen) {
      loadGameScreen.style.display = 'flex';
      requestAnimationFrame(() => loadGameScreen.classList.add('is-open'));
      renderSavesList('#load-game-list', { requireConfirmOnLoad: false });
      const list = document.getElementById('load-game-list');
      if (list && list.children.length === 0) {
        list.innerHTML = `<div class="lg-empty">No chronicles have yet been inscribed in the depths.</div>`;
      }
    }
  }

  function closeLoadScreen() {
    if (!loadGameScreen) return;
    playUiSfx(INTRO_SOUNDS.dismiss, 0.42);
    loadGameScreen.classList.remove('is-open');
    setTimeout(() => {
      if (!loadGameScreen.classList.contains('is-open')) {
        loadGameScreen.style.display = 'none';
      }
    }, 260);
  }

  if (preLoadBtn) preLoadBtn.addEventListener('click', openLoadScreen);
  if (loadGameCancelBtn) loadGameCancelBtn.addEventListener('click', closeLoadScreen);

  // ── Screen 1 → Screen 2: Title Gate → Hall of Champions ──
  let hallKeyHandler = null;

  function returnToGate() {
    playUiSfx(INTRO_SOUNDS.dismiss, 0.45);
    if (hallKeyHandler) {
      window.removeEventListener('keydown', hallKeyHandler);
      hallKeyHandler = null;
    }
    charSelectScreen.classList.remove('is-visible');
    setTimeout(() => {
      charSelectScreen.style.display = 'none';
      titleGateScreen.style.display = 'flex';
      modeRef.mode = 'gate';
      requestAnimationFrame(() => titleGateScreen.classList.remove('is-hidden'));
    }, 260);
  }

  if (preStartBtn) {
    preStartBtn.addEventListener('click', () => {
      readStartOptions();
      playUiSfx(INTRO_SOUNDS.gateOpen, 0.65);
      titleGateScreen.classList.add('is-hidden');
      setTimeout(() => {
        titleGateScreen.style.display = 'none';
        modeRef.mode = 'hall';
        showHallOfChampions();
      }, 280);
    });
  }

  // Escape closes Load Chronicle modal
  const onGlobalKeyDown = (e) => {
    if (e.key === 'Escape' && loadGameScreen?.classList.contains('is-open')) {
      closeLoadScreen();
    }
  };
  window.addEventListener('keydown', onGlobalKeyDown);

  // ───────────────────────────────────────────────────────────────────────────
  //  SCREEN 2: HALL OF CHAMPIONS (Choose Your Party — Static Painted Alcoves)
  // ───────────────────────────────────────────────────────────────────────────
  // Persistent formation slots across returns to gate: [frontL, frontR, backL, backR]
  const partySlots = [null, null, null, null];
  let activeRecruitId = RECRUITS[1]?.id || RECRUITS[0]?.id; // Start focused on Alaric (iconic knight)
  let swapSourceSlot = null;

  function showHallOfChampions() {
    charSelectScreen.style.display = 'flex';
    const hallBg = asset('/images/intro/hall-of-champions-bg.webp');

    charSelectScreen.innerHTML = `
      <div class="hoc-bg-layer" style="background-image: url('${hallBg}')"></div>
      <div class="hoc-vignette"></div>

      <div class="hoc-shell">
        <header class="hoc-topbar">
          <div class="hoc-topbar-left">
            <button type="button" class="hoc-ghost-btn" id="hoc-back-btn">
              <span class="hoc-btn-arrow">&larr;</span> Return to Gate
            </button>
          </div>
          <div class="hoc-topbar-center">
            <h2 class="hoc-title">Hall of Champions</h2>
            <p class="hoc-subtitle">Awaken four souls &mdash; Front Row shields the line, Back Row strikes from afar</p>
          </div>
          <div class="hoc-topbar-right">
            <button type="button" class="hoc-ghost-btn hoc-ghost-btn--gold" id="quick-pick-btn" title="Recruit a balanced classic party">
              &#10022; Quick Pick
            </button>
            <button type="button" class="hoc-ghost-btn" id="hoc-clear-btn" style="display:none" title="Dismiss all chosen heroes">
              Clear
            </button>
            <button type="button" class="intro-sound-btn" id="hoc-sound-toggle" aria-label="Toggle sound"></button>
          </div>
        </header>

        <div class="hoc-grid">
          <!-- LEFT: 2x4 Stone Portrait Alcoves -->
          <aside class="hoc-roster-col" aria-label="Available Champions">
            <div class="hoc-panel-kicker">
              <span class="hoc-kicker-line"></span>
              <span>The Alcoves</span>
              <span class="hoc-kicker-line"></span>
            </div>
            <div class="hoc-roster-grid" id="hoc-roster-grid">
              ${RECRUITS.map((r, idx) => {
                const meta = HERO_META[r.id] || { role: 'Hero', roleIcon: 'shield' };
                return `
                  <button type="button" class="hoc-alcove-card" data-recruit-id="${r.id}" style="--reveal-i:${idx}">
                    <div class="hoc-alcove-frame">
                      <img class="hoc-alcove-img" crossorigin="anonymous" src="${asset(r.image)}" alt="${r.name}" />
                      <span class="hoc-alcove-role" title="${meta.role}">${roleMicroSvg(meta.roleIcon)}</span>
                      <span class="hoc-alcove-seal" data-seal-for="${r.id}"></span>
                    </div>
                    <div class="hoc-alcove-plate">
                      <span class="hoc-alcove-name">${r.name}</span>
                      <span class="hoc-alcove-job">${r.job}</span>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
          </aside>

          <!-- CENTER: Painted Hero Masterpiece Archway -->
          <section class="hoc-stage-col" aria-label="Champion Portrait">
            <div class="hoc-arch-frame" id="hoc-arch-frame">
              <span class="hoc-rivet hoc-rivet--tl"></span>
              <span class="hoc-rivet hoc-rivet--tr"></span>
              <span class="hoc-rivet hoc-rivet--bl"></span>
              <span class="hoc-rivet hoc-rivet--br"></span>

              <div class="hoc-painting-wrap">
                <img class="hoc-hero-painting is-current" id="hoc-hero-img-a" alt="" />
                <img class="hoc-hero-painting" id="hoc-hero-img-b" alt="" />
                <div class="hoc-painting-shade"></div>
              </div>

              <div class="hoc-stage-caption" id="hoc-stage-caption"></div>
            </div>
          </section>

          <!-- RIGHT: Champion Ledger + 2x2 Tactical Formation -->
          <aside class="hoc-dossier-col">
            <div class="hoc-ledger" id="hoc-ledger"></div>

            <div class="hoc-formation-box">
              <div class="hoc-formation-head">
                <span class="hoc-formation-title">Party Formation</span>
                <span class="hoc-formation-status" id="cs-party-hint">0 / 4 Sworn</span>
              </div>

              <div class="hoc-row-group">
                <div class="hoc-row-label">
                  <span>Front Row</span>
                  <span class="hoc-row-sub">Vanguard &middot; Melee</span>
                </div>
                <div class="hoc-row-slots">
                  <div class="hoc-slot" data-slot="0"></div>
                  <div class="hoc-slot" data-slot="1"></div>
                </div>
              </div>

              <div class="hoc-row-group">
                <div class="hoc-row-label">
                  <span>Back Row</span>
                  <span class="hoc-row-sub">Support &middot; Ranged &amp; Magic</span>
                </div>
                <div class="hoc-row-slots">
                  <div class="hoc-slot" data-slot="2"></div>
                  <div class="hoc-slot" data-slot="3"></div>
                </div>
              </div>

              <div class="hoc-swap-hint" id="hoc-swap-hint">Click a slot to place or swap positions</div>

              <button type="button" id="begin-adventure-btn" disabled>
                Awaken 4 Champions (0 / 4)
              </button>
            </div>
          </aside>
        </div>
      </div>
    `;

    updateAllSoundButtons();
    requestAnimationFrame(() => charSelectScreen.classList.add('is-visible'));

    const backBtn = charSelectScreen.querySelector('#hoc-back-btn');
    const quickPickBtn = charSelectScreen.querySelector('#quick-pick-btn');
    const clearBtn = charSelectScreen.querySelector('#hoc-clear-btn');
    const hocSoundBtn = charSelectScreen.querySelector('#hoc-sound-toggle');
    const rosterCards = charSelectScreen.querySelectorAll('.hoc-alcove-card');
    const imgA = charSelectScreen.querySelector('#hoc-hero-img-a');
    const imgB = charSelectScreen.querySelector('#hoc-hero-img-b');
    const archFrame = charSelectScreen.querySelector('#hoc-arch-frame');
    const stageCaption = charSelectScreen.querySelector('#hoc-stage-caption');
    const ledger = charSelectScreen.querySelector('#hoc-ledger');
    const slotEls = charSelectScreen.querySelectorAll('.hoc-slot');
    const partyHint = charSelectScreen.querySelector('#cs-party-hint');
    const swapHint = charSelectScreen.querySelector('#hoc-swap-hint');
    const beginBtn = charSelectScreen.querySelector('#begin-adventure-btn');

    let showingA = true;
    let currentPaintingUrl = '';

    backBtn?.addEventListener('click', returnToGate);
    hocSoundBtn?.addEventListener('click', handleSoundToggle);
    [backBtn, quickPickBtn, clearBtn].forEach(el => el?.addEventListener('mouseenter', playHoverTick));

    function getSlotIndexOf(recruitId) {
      return partySlots.indexOf(recruitId);
    }

    function firstEmptySlotIndex() {
      return partySlots.indexOf(null);
    }

    function filledCount() {
      return partySlots.filter(Boolean).length;
    }

    function swapPainting(url, altText, accentHex) {
      if (archFrame && accentHex) {
        archFrame.style.setProperty('--hero-accent', accentHex);
      }
      if (url === currentPaintingUrl) return;
      currentPaintingUrl = url;
      const incoming = showingA ? imgB : imgA;
      const outgoing = showingA ? imgA : imgB;
      showingA = !showingA;

      incoming.alt = altText;
      incoming.classList.remove('is-current');
      incoming.onload = () => {
        incoming.classList.add('is-current');
        outgoing.classList.remove('is-current');
      };
      incoming.src = url;
      if (incoming.complete) {
        incoming.classList.add('is-current');
        outgoing.classList.remove('is-current');
      }
    }

    function renderStageCaption(r) {
      const spellSet = new Set(r.startingSpells || []);
      const loadout = [r.rightHand, r.leftHand, r.ammo]
        .filter(item => item && item !== '—' && item !== '-' && !spellSet.has(item));
      const abilities = [
        ...(r.startingSkills || []).map(s => (typeof s === 'string' ? s : s.name)),
        ...(r.startingSpells || []),
      ];

      stageCaption.innerHTML = `
        ${loadout.length ? `
        <div class="hoc-caption-row">
          <span class="hoc-caption-label">Loadout</span>
          <div class="hoc-caption-chips">
            ${loadout.map(item => `<span class="hoc-chip">${item}</span>`).join('')}
          </div>
        </div>` : ''}
        ${abilities.length ? `
        <div class="hoc-caption-row">
          <span class="hoc-caption-label">Innate</span>
          <div class="hoc-caption-chips">
            ${abilities.map(ab => `<span class="hoc-chip hoc-chip--arcane">${ab}</span>`).join('')}
          </div>
        </div>` : ''}
      `;
    }

    function renderLedger(r) {
      const slotIdx = getSlotIndexOf(r.id);
      const isSelected = slotIdx !== -1;
      const nextSlot = firstEmptySlotIndex();
      const full = nextSlot === -1;
      const nextRowLabel = nextSlot < 2 ? 'Front Row' : 'Back Row';

      const expertise = getSkillExpertise(r.skillTree);
      const jobIcon = asset(`/skills/jobs/${r.job.toLowerCase().replace(/\s+/g, '-')}.webp`);
      const raceKey = r.race.toLowerCase().includes('elf') ? 'elf' : r.race.toLowerCase();
      const raceIcon = asset(`/skills/race/${raceKey}.webp`);

      const stats = [
        { label: 'STR', name: 'Strength',     val: r.stats.strength },
        { label: 'DEX', name: 'Dexterity',    val: r.stats.dexterity },
        { label: 'VIT', name: 'Vitality',     val: r.stats.vitality },
        { label: 'INT', name: 'Intelligence', val: r.stats.intelligence },
        { label: 'RES', name: 'Resilience',   val: r.stats.resilience },
      ];

      const btnLabel = isSelected
        ? `&#10003; Dismiss from ${slotIdx < 2 ? 'Front' : 'Back'} Row`
        : (full ? 'Party Full (4 / 4)' : `Swear Into ${nextRowLabel}`);

      ledger.innerHTML = `
        <div class="hoc-ledger-head">
          <div class="hoc-ledger-name">${r.name}</div>
          <div class="hoc-ledger-meta">${r.race} &middot; ${r.job}</div>
        </div>

        <p class="hoc-ledger-bio">&ldquo;${r.bio || ''}&rdquo;</p>

        <div class="hoc-stat-grid">
          ${stats.map(s => {
            const pct = Math.min(100, Math.round((s.val / 10) * 100));
            const high = s.val >= 8 ? ' is-high' : '';
            return `
              <div class="hoc-stat-cell${high}" title="${s.name}: ${s.val}">
                <div class="hoc-stat-label">${s.label}</div>
                <div class="hoc-stat-num">${s.val}</div>
                <div class="hoc-stat-bar"><span style="width:${pct}%"></span></div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="hoc-medallions-label">Heritage &amp; Mastery</div>
        <div class="hoc-medallions">
          <div class="hoc-medallion" title="${r.job}">
            <img src="${jobIcon}" alt="${r.job}" />
            <span>${r.job}</span>
          </div>
          <div class="hoc-medallion" title="${r.race}">
            <img src="${raceIcon}" alt="${r.race}" />
            <span>${r.race}</span>
          </div>
          ${expertise.entries.map(e => `
            <div class="hoc-medallion" title="${e.name}">
              ${e.icon
                ? `<img src="${asset(e.icon)}" alt="${e.name}" />`
                : `<span class="hoc-medallion-glyph">&#10022;</span>`}
              <span>${e.name}</span>
            </div>
          `).join('')}
        </div>

        <button type="button" class="hoc-recruit-btn ${isSelected ? 'is-selected' : ''} ${!isSelected && full ? 'is-full' : ''}" id="hoc-detail-recruit-btn" ${!isSelected && full ? 'disabled' : ''}>
          ${btnLabel}
        </button>
      `;

      const recruitBtn = ledger.querySelector('#hoc-detail-recruit-btn');
      recruitBtn?.addEventListener('mouseenter', playHoverTick);
      recruitBtn?.addEventListener('click', () => {
        toggleRecruit(r.id);
      });
    }

    function inspectRecruit(recruitId, { silent = false } = {}) {
      const r = RECRUITS.find(x => x.id === recruitId);
      if (!r) return;
      activeRecruitId = recruitId;

      const meta = HERO_META[r.id] || { aura: [242, 198, 92], accent: '#e8c87a' };
      modeRef.aura = meta.aura;

      if (!silent) playUiSfx(INTRO_SOUNDS.inspect, 0.45);

      swapPainting(asset(`/images/intro/heroes/${r.id}.webp`), `${r.name} — ${r.race} ${r.job}`, meta.accent);
      renderStageCaption(r);
      renderLedger(r);

      rosterCards.forEach(c => {
        c.classList.toggle('is-active', c.dataset.recruitId === recruitId);
      });
    }

    function toggleRecruit(recruitId, targetSlot = null) {
      const existing = getSlotIndexOf(recruitId);
      if (existing !== -1) {
        partySlots[existing] = null;
        if (swapSourceSlot === existing) swapSourceSlot = null;
        playUiSfx(INTRO_SOUNDS.dismiss, 0.48);
      } else {
        const dest = targetSlot !== null && partySlots[targetSlot] === null
          ? targetSlot
          : firstEmptySlotIndex();
        if (dest === -1) return;
        partySlots[dest] = recruitId;
        swapSourceSlot = null;
        playUiSfx(INTRO_SOUNDS.recruit, 0.56);
      }
      refreshPartyState();
    }

    function refreshPartyState() {
      const count = filledCount();
      const full = count === 4;

      // Update left roster seals & dimmed state
      rosterCards.forEach(card => {
        const id = card.dataset.recruitId;
        const idx = getSlotIndexOf(id);
        const recruited = idx !== -1;
        card.classList.toggle('is-recruited', recruited);
        card.classList.toggle('is-muted', full && !recruited);
        const seal = card.querySelector(`[data-seal-for="${id}"]`);
        if (seal) {
          if (recruited) {
            seal.textContent = `${ROMAN[idx]}`;
            seal.title = `${idx < 2 ? 'Front Row' : 'Back Row'} (Slot ${idx + 1})`;
          } else {
            seal.textContent = '';
          }
        }
      });

      // Update 2x2 formation slots
      slotEls.forEach((slotEl, i) => {
        const id = partySlots[i];
        slotEl.classList.toggle('is-filled', !!id);
        slotEl.classList.toggle('is-swap-source', swapSourceSlot === i);
        slotEl.classList.toggle('is-swap-target', swapSourceSlot !== null && swapSourceSlot !== i);

        if (id) {
          const r = RECRUITS.find(x => x.id === id);
          slotEl.innerHTML = `
            <img class="hoc-slot-img" crossorigin="anonymous" src="${asset(r.image)}" alt="${r.name}" />
            <div class="hoc-slot-info">
              <span class="hoc-slot-name">${r.name}</span>
              <span class="hoc-slot-job">${r.job}</span>
            </div>
            <span class="hoc-slot-num">${ROMAN[i]}</span>
            <button type="button" class="hoc-slot-remove" data-remove-slot="${i}" title="Dismiss ${r.name}" aria-label="Dismiss ${r.name}">&times;</button>
          `;
        } else {
          const posLabel = i === 0 ? 'Front Left' : i === 1 ? 'Front Right' : i === 2 ? 'Back Left' : 'Back Right';
          slotEl.innerHTML = `
            <span class="hoc-slot-empty-num">${ROMAN[i]}</span>
            <span class="hoc-slot-empty-label">${posLabel}</span>
          `;
        }
      });

      if (partyHint) {
        partyHint.textContent = full ? '4 / 4 Ready' : `${count} / 4 Sworn`;
        partyHint.classList.toggle('is-ready', full);
      }

      if (swapHint) {
        if (swapSourceSlot !== null) {
          const srcHero = RECRUITS.find(x => x.id === partySlots[swapSourceSlot]);
          swapHint.textContent = `Click another slot to move ${srcHero?.name || 'hero'} (or click again to cancel)`;
          swapHint.classList.add('is-active');
        } else if (full) {
          swapHint.textContent = 'Click any two slots to swap Front & Back Row';
          swapHint.classList.remove('is-active');
        } else {
          swapHint.textContent = 'Double-click any portrait or click an empty slot to place';
          swapHint.classList.remove('is-active');
        }
      }

      if (clearBtn) {
        clearBtn.style.display = count > 0 ? 'inline-flex' : 'none';
      }

      if (beginBtn) {
        beginBtn.disabled = !full;
        beginBtn.classList.toggle('ready', full);
        beginBtn.innerHTML = full
          ? 'Descend Into the Dungeon'
          : `Awaken 4 Champions (${count} / 4)`;
      }

      const active = RECRUITS.find(x => x.id === activeRecruitId);
      if (active) renderLedger(active);
    }

    // Wire roster clicks & double-clicks
    rosterCards.forEach(card => {
      card.addEventListener('mouseenter', playHoverTick);
      card.addEventListener('click', () => {
        swapSourceSlot = null;
        inspectRecruit(card.dataset.recruitId);
        refreshPartyState();
      });
      card.addEventListener('dblclick', () => {
        inspectRecruit(card.dataset.recruitId, { silent: true });
        toggleRecruit(card.dataset.recruitId);
      });
    });

    // Wire 2x2 formation slot interactions (place / inspect / swap / remove)
    slotEls.forEach((slotEl, slotIdx) => {
      slotEl.addEventListener('click', (e) => {
        const removeBtn = e.target.closest('[data-remove-slot]');
        if (removeBtn) {
          e.stopPropagation();
          const rmIdx = Number(removeBtn.dataset.removeSlot);
          if (partySlots[rmIdx]) {
            partySlots[rmIdx] = null;
            if (swapSourceSlot === rmIdx) swapSourceSlot = null;
            playUiSfx(INTRO_SOUNDS.dismiss, 0.48);
            refreshPartyState();
          }
          return;
        }

        // If a swap is armed, swap/move into clicked slot
        if (swapSourceSlot !== null) {
          if (swapSourceSlot === slotIdx) {
            swapSourceSlot = null;
          } else {
            const tmp = partySlots[slotIdx];
            partySlots[slotIdx] = partySlots[swapSourceSlot];
            partySlots[swapSourceSlot] = tmp;
            swapSourceSlot = null;
            playUiSfx(INTRO_SOUNDS.inspect, 0.5);
          }
          refreshPartyState();
          return;
        }

        // Empty slot: directly place the currently inspected hero if not already recruited
        if (!partySlots[slotIdx]) {
          if (activeRecruitId && getSlotIndexOf(activeRecruitId) === -1) {
            toggleRecruit(activeRecruitId, slotIdx);
          }
          return;
        }

        // Filled slot: inspect that hero and arm swap mode
        inspectRecruit(partySlots[slotIdx], { silent: true });
        swapSourceSlot = slotIdx;
        playUiSfx(INTRO_SOUNDS.inspect, 0.4);
        refreshPartyState();
      });
    });

    // Quick Pick (balanced classic party: Front: Alaric + Lumni, Back: Seraphina + Elrond)
    quickPickBtn?.addEventListener('click', () => {
      swapSourceSlot = null;
      QUICK_PICK_ORDER.forEach((id, i) => { partySlots[i] = id; });
      playUiSfx(INTRO_SOUNDS.recruit, 0.6);
      inspectRecruit(QUICK_PICK_ORDER[0], { silent: true });
      refreshPartyState();
    });

    // Clear all slots
    clearBtn?.addEventListener('click', () => {
      swapSourceSlot = null;
      for (let i = 0; i < 4; i++) partySlots[i] = null;
      playUiSfx(INTRO_SOUNDS.dismiss, 0.5);
      refreshPartyState();
    });

    // Descend into the dungeon!
    beginBtn?.addEventListener('click', () => {
      if (filledCount() !== 4) return;
      beginBtn.disabled = true;
      readStartOptions();
      playUiSfx(INTRO_SOUNDS.descent, 0.72);
      for (const id of partySlots) {
        const r = RECRUITS.find(x => x.id === id);
        if (r) recruitCharacter(r);
      }
      if (typeof onEnterDungeon === 'function') {
        onEnterDungeon();
      }
    });

    // Keyboard browsing inside Hall of Champions
    hallKeyHandler = (e) => {
      if (charSelectScreen.style.display === 'none') return;
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      const curIdx = RECRUITS.findIndex(r => r.id === activeRecruitId);
      if (curIdx === -1) return;

      let nextIdx = null;
      if (e.key === 'ArrowRight') nextIdx = (curIdx + 1) % RECRUITS.length;
      else if (e.key === 'ArrowLeft') nextIdx = (curIdx - 1 + RECRUITS.length) % RECRUITS.length;
      else if (e.key === 'ArrowDown') nextIdx = (curIdx + 2) % RECRUITS.length;
      else if (e.key === 'ArrowUp') nextIdx = (curIdx - 2 + RECRUITS.length) % RECRUITS.length;
      else if (e.key === 'Escape') {
        if (swapSourceSlot !== null) {
          swapSourceSlot = null;
          refreshPartyState();
        } else {
          returnToGate();
        }
        return;
      }

      if (nextIdx !== null) {
        e.preventDefault();
        swapSourceSlot = null;
        inspectRecruit(RECRUITS[nextIdx].id);
        refreshPartyState();
      }
    };
    window.addEventListener('keydown', hallKeyHandler);

    // Initial render
    inspectRecruit(activeRecruitId, { silent: true });
    refreshPartyState();
  }

  function destroy() {
    alive = false;
    if (parallaxRaf) cancelAnimationFrame(parallaxRaf);
    stopCanvas();
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('keydown', onGlobalKeyDown);
    window.removeEventListener('keydown', onFirstGesture);
    if (hallKeyHandler) {
      window.removeEventListener('keydown', hallKeyHandler);
      hallKeyHandler = null;
    }
  }

  return { destroy };
}

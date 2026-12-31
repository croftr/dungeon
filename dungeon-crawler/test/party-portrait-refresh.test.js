import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { freshImport } from './helpers/fresh-modules.js';

function makeMockCtx() {
  return {
    clearRect: vi.fn(),
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    bezierCurveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
  };
}

function makeFakeCanvas(id) {
  const ctx = makeMockCtx();
  const canvas = document.createElement('canvas');
  canvas.id = id;
  canvas.width = 84;
  canvas.height = 84;
  canvas.getContext = vi.fn(() => ctx);
  document.body.appendChild(canvas);
  return { canvas, ctx };
}

class FakeImage {
  static instances = [];
  constructor() {
    this.crossOrigin = '';
    this.complete = false;
    this.naturalWidth = 0;
    this._listeners = { load: [], error: [] };
    this._src = '';
    FakeImage.instances.push(this);
  }
  get src() {
    return this._src;
  }
  set src(val) {
    this._src = val;
  }
  addEventListener(type, fn) {
    (this._listeners[type] ||= []).push(fn);
  }
  triggerLoad() {
    this.complete = true;
    this.naturalWidth = 84;
    const fns = this._listeners.load.splice(0);
    fns.forEach((fn) => fn());
  }
}

describe('party panel portrait refresh (no flash on attack)', () => {
  const origImage = globalThis.Image;

  beforeEach(() => {
    document.body.innerHTML = '';
    FakeImage.instances = [];
    globalThis.Image = FakeImage;
  });

  afterEach(() => {
    globalThis.Image = origImage;
  });

  it('does not clear or reload unchanged portraits when refreshPartyCards() runs', async () => {
    const mod = await freshImport('src/party.js');
    const c0 = makeFakeCanvas('portrait-0');
    const c1 = makeFakeCanvas('portrait-1');
    makeFakeCanvas('portrait-2');
    makeFakeCanvas('portrait-3');

    Object.assign(mod.party[0], {
      id: 0,
      isEmpty: false,
      isDead: false,
      name: 'Alaric',
      image: '/portraits/alaric.webp',
      hp: 100,
      hpMax: 100,
      mp: 50,
      mpMax: 50,
      sp: 100,
      spMax: 100,
    });
    Object.assign(mod.party[1], {
      id: 1,
      isEmpty: false,
      isDead: false,
      name: 'Seraphina',
      image: '/portraits/seraphina.webp',
      hp: 80,
      hpMax: 80,
      mp: 90,
      mpMax: 90,
      sp: 100,
      spMax: 100,
    });

    // Initial render starts loading the two portrait images
    mod.refreshPartyCards();
    expect(FakeImage.instances).toHaveLength(2);
    expect(c0.ctx.clearRect).not.toHaveBeenCalled();
    expect(c1.ctx.clearRect).not.toHaveBeenCalled();

    // Finish loading both images
    FakeImage.instances[0].triggerLoad();
    FakeImage.instances[1].triggerLoad();
    expect(c0.ctx.drawImage).toHaveBeenCalledTimes(1);
    expect(c1.ctx.drawImage).toHaveBeenCalledTimes(1);

    c0.ctx.clearRect.mockClear();
    c0.ctx.drawImage.mockClear();
    c1.ctx.clearRect.mockClear();
    c1.ctx.drawImage.mockClear();

    // Simulating an attack calling refreshPartyCards() repeatedly must NOT clear or redraw portraits
    mod.refreshPartyCards();
    mod.refreshPartyCards();
    mod.refreshPartyCards();

    expect(c0.ctx.clearRect).not.toHaveBeenCalled();
    expect(c0.ctx.drawImage).not.toHaveBeenCalled();
    expect(c1.ctx.clearRect).not.toHaveBeenCalled();
    expect(c1.ctx.drawImage).not.toHaveBeenCalled();
    expect(FakeImage.instances).toHaveLength(2);
  }, 15000);

  it('draws cached portrait synchronously when swapped to another canvas', async () => {
    const mod = await freshImport('src/party.js');
    const c0 = makeFakeCanvas('portrait-0');
    const c1 = makeFakeCanvas('portrait-1');

    Object.assign(mod.party[0], {
      id: 0,
      isEmpty: false,
      isDead: false,
      name: 'Alaric',
      image: '/portraits/alaric.webp',
      hp: 100,
      hpMax: 100,
      mp: 50,
      mpMax: 50,
      sp: 100,
      spMax: 100,
    });

    mod.refreshPartyCards();
    FakeImage.instances[0].triggerLoad();

    // Draw the same member onto a new canvas (e.g. tactics/equipment modal or slot swap)
    mod.drawPortrait(c1.canvas, mod.party[0]);
    expect(FakeImage.instances).toHaveLength(1);
    expect(c1.ctx.drawImage).toHaveBeenCalledTimes(1);
    expect(c0.ctx.drawImage).toHaveBeenCalledTimes(1);
  });

  it('ignores stale image load if member died before portrait image finished loading', async () => {
    const mod = await freshImport('src/party.js');
    const c0 = makeFakeCanvas('portrait-0');

    Object.assign(mod.party[0], {
      id: 0,
      isEmpty: false,
      isDead: false,
      name: 'Alaric',
      image: '/portraits/alaric.webp',
      hp: 100,
      hpMax: 100,
      mp: 50,
      mpMax: 50,
      sp: 100,
      spMax: 100,
    });

    mod.refreshPartyCards();
    const pendingImg = FakeImage.instances[0];

    // Member dies before the portrait image finishes loading
    mod.party[0].isDead = true;
    mod.refreshPartyCards();
    expect(c0.ctx.fillRect).toHaveBeenCalled();

    // Late image load must NOT overwrite the skull portrait
    pendingImg.triggerLoad();
    expect(c0.ctx.drawImage).not.toHaveBeenCalled();
  });
});

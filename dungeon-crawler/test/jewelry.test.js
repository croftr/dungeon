import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { isJewelry } from '../src/items.js';
import RINGS from '../src/data/items/rings.json';
import NECK from '../src/data/items/neck.json';

describe('isJewelry helper', () => {
  it('identifies rings as jewelry', () => {
    RINGS.forEach((ring) => {
      expect(isJewelry(ring.name)).toBe(true);
    });
  });

  it('identifies neck items as jewelry', () => {
    NECK.forEach((neckItem) => {
      expect(isJewelry(neckItem.name)).toBe(true);
    });
  });

  it('does not identify non-jewelry items as jewelry', () => {
    expect(isJewelry('Iron Sword')).toBe(false);
    expect(isJewelry('Minor Healing Potion')).toBe(false);
    expect(isJewelry('Gold Coins')).toBe(false);
    expect(isJewelry(null)).toBe(false);
    expect(isJewelry('')).toBe(false);
  });
});

describe('audio.js jewelry play logic', () => {
  let originalFetch;
  let originalAudioContext;
  let mockFetch;
  let mockDecodeAudioData;
  let mockCreateBufferSource;
  let mockCreateGain;

  beforeEach(() => {
    originalFetch = global.fetch;
    originalAudioContext = global.AudioContext;

    mockFetch = vi.fn().mockImplementation(() =>
      Promise.resolve({
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
      })
    );
    global.fetch = mockFetch;

    mockDecodeAudioData = vi.fn().mockImplementation(() => Promise.resolve({}));
    mockCreateBufferSource = vi.fn().mockImplementation(() => ({
      connect: vi.fn(),
      start: vi.fn(),
      buffer: null,
    }));
    mockCreateGain = vi.fn().mockImplementation(() => ({
      connect: vi.fn(),
      gain: { value: 1.0 },
    }));

    class MockAudioContext {
      constructor() {
        this.state = 'running';
        this.destination = {};
      }
      resume() {
        return Promise.resolve();
      }
      decodeAudioData(ab) {
        return mockDecodeAudioData(ab);
      }
      createBufferSource() {
        return mockCreateBufferSource();
      }
      createGain() {
        return mockCreateGain();
      }
    }
    global.AudioContext = MockAudioContext;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    global.AudioContext = originalAudioContext;
    vi.restoreAllMocks();
  });

  it('plays jewelary.mp3 when a jewelry item is passed to playItemSound', async () => {
    // Import the actual audio module bypass alias
    const realAudio = await vi.importActual('../src/audio.js');

    await realAudio.playItemSound('Ring of Vigour');

    // Fetch should have been called with the jewelry sound URL
    expect(mockFetch).toHaveBeenCalled();
    const calledUrl = mockFetch.mock.calls[0][0];
    expect(calledUrl).toContain('/sounds/actions/jewelary.mp3');

    // It should have created the buffer and started playing it
    expect(mockCreateBufferSource).toHaveBeenCalled();
  });
});

describe('Treasure Goblin jewelry pool tiering by level', () => {
  it('restricts jewelry drops by item value tier per dungeon level', async () => {
    const { getTreasureJewelryPool } = await import('../src/monster.js');

    const lvl1 = getTreasureJewelryPool(1);
    const lvl2 = getTreasureJewelryPool(2);
    const lvl3 = getTreasureJewelryPool(3);
    const lvl5 = getTreasureJewelryPool(5);

    // Level 1: only value <= 400
    expect(lvl1).toContain('Iron Ring');
    expect(lvl1).toContain('Ring of Vigour');
    expect(lvl1).not.toContain('Rune Pendant');
    expect(lvl1).not.toContain('Tidecaller Band');
    expect(lvl1).not.toContain('Infernal Pendant');

    // Level 2: value <= 850 (adds mid-tier pendants, still excludes 900+ boss jewelry)
    expect(lvl2).toContain('Ring of Vigour');
    expect(lvl2).toContain('Rune Pendant');
    expect(lvl2).toContain('Balance Pendant');
    expect(lvl2).not.toContain('Tidecaller Band');
    expect(lvl2).not.toContain('Labyrinth Horn Pendant');

    // Level 3+: value >= 360 (includes high-tier jewelry, drops starter Iron pieces)
    expect(lvl3).toContain('Ring of Vigour');
    expect(lvl3).toContain('Rune Pendant');
    expect(lvl3).toContain('Tidecaller Band');
    expect(lvl3).toContain('Infernal Pendant');
    expect(lvl3).not.toContain('Iron Ring');
    expect(lvl3).not.toContain('Iron Pendant');
    expect(lvl5).toEqual(lvl3);
  });

  it('scales Treasure Goblin hit and kill gold ranges around Level 4 = 1.0x', async () => {
    const { getTreasureGoblinGoldRange } = await import('../src/monster.js');

    // Hit gold baseline [15, 35] at Level 4
    expect(getTreasureGoblinGoldRange([15, 35], 1)).toEqual([4, 9]);
    expect(getTreasureGoblinGoldRange([15, 35], 2)).toEqual([8, 18]);
    expect(getTreasureGoblinGoldRange([15, 35], 3)).toEqual([11, 26]);
    expect(getTreasureGoblinGoldRange([15, 35], 4)).toEqual([15, 35]);
    expect(getTreasureGoblinGoldRange([15, 35], 5)).toEqual([20, 47]);
    expect(getTreasureGoblinGoldRange([15, 35], 6)).toEqual([26, 60]);

    // Kill gold baseline [120, 220] at Level 4
    expect(getTreasureGoblinGoldRange([120, 220], 1)).toEqual([30, 55]);
    expect(getTreasureGoblinGoldRange([120, 220], 2)).toEqual([60, 110]);
    expect(getTreasureGoblinGoldRange([120, 220], 3)).toEqual([90, 165]);
    expect(getTreasureGoblinGoldRange([120, 220], 4)).toEqual([120, 220]);
    expect(getTreasureGoblinGoldRange([120, 220], 5)).toEqual([162, 297]);
    expect(getTreasureGoblinGoldRange([120, 220], 6)).toEqual([204, 374]);
  });
});

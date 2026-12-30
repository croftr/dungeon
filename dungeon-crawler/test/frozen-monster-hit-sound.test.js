import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { playSoundByUrlMock, playHitSoundMock } = vi.hoisted(() => ({
  playSoundByUrlMock: vi.fn(),
  playHitSoundMock: vi.fn(),
}));

vi.mock('../src/audio.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    playSoundByUrl: playSoundByUrlMock,
    playHitSound: playHitSoundMock,
  };
});

import { monsters, tryHitFrozenMonsterInFront, hitMonster } from '../src/monster.js';
import { player } from '../src/player.js';

describe('Frozen monster hit sound feedback (Level 2 Iron Wardens)', () => {
  const warden901 = monsters.find((m) => m.id === 901);
  let origMesh;
  let origFrozen;
  let origHp;
  let origLevel;
  let origRow;
  let origCol;
  let origFacing;

  beforeEach(() => {
    vi.useFakeTimers();
    playSoundByUrlMock.mockClear();
    playHitSoundMock.mockClear();

    origMesh = warden901.mesh;
    origFrozen = warden901._frozen;
    origHp = warden901.hp;
    origLevel = window.currentLevel;
    origRow = player.gridRow;
    origCol = player.gridCol;
    origFacing = player.facing;

    warden901.mesh = { position: { x: 0, y: 0, z: 0 } };
    warden901._frozen = true;
    warden901.hp = warden901.hpMax;
    window.currentLevel = 2;
    // Stand at (row=5, col=8) facing West (facing=3) toward warden 901 at (row=5, col=7)
    player.gridRow = 5;
    player.gridCol = 8;
    player.facing = 3;
  });

  afterEach(() => {
    warden901.mesh = origMesh;
    warden901._frozen = origFrozen;
    warden901.hp = origHp;
    window.currentLevel = origLevel;
    player.gridRow = origRow;
    player.gridCol = origCol;
    player.facing = origFacing;
    vi.useRealTimers();
  });

  it('plays the Iron Warden metal physicalHitSound when hitting a frozen warden in front', () => {
    expect(warden901.physicalHitSound).toBe('/monsters/iron-warden/getting-hit-sound.mp3');

    const hit = tryHitFrozenMonsterInFront(1, 'slash');
    expect(hit).toBe(true);
    expect(warden901.hp).toBe(warden901.hpMax);
    expect(warden901.engaged).toBeFalsy();

    vi.advanceTimersByTime(250);
    expect(playSoundByUrlMock).toHaveBeenCalledTimes(1);
    expect(playSoundByUrlMock).toHaveBeenCalledWith('/monsters/iron-warden/getting-hit-sound.mp3', 0.7);
    expect(playHitSoundMock).not.toHaveBeenCalled();
  });

  it('returns false and plays nothing when facing away or on another level', () => {
    // Face East (away from col 7)
    player.facing = 1;
    expect(tryHitFrozenMonsterInFront(1, 'slash')).toBe(false);

    // Face West but on level 1
    player.facing = 3;
    window.currentLevel = 1;
    expect(tryHitFrozenMonsterInFront(1, 'slash')).toBe(false);

    vi.advanceTimersByTime(500);
    expect(playSoundByUrlMock).not.toHaveBeenCalled();
    expect(playHitSoundMock).not.toHaveBeenCalled();
  });

  it('returns false once the warden is unfrozen (handled by normal combat)', () => {
    warden901._frozen = false;
    expect(tryHitFrozenMonsterInFront(1, 'slash')).toBe(false);

    vi.advanceTimersByTime(500);
    expect(playSoundByUrlMock).not.toHaveBeenCalled();
  });

  it('plays physicalHitSound when hitMonster is called directly on a frozen warden', () => {
    const res = hitMonster(901, 50, 'slash');
    expect(res.hit).toBe(false);
    expect(res.damage).toBe(0);
    expect(warden901.hp).toBe(warden901.hpMax);

    vi.advanceTimersByTime(250);
    expect(playSoundByUrlMock).toHaveBeenCalledTimes(1);
    expect(playSoundByUrlMock).toHaveBeenCalledWith('/monsters/iron-warden/getting-hit-sound.mp3', 0.7);
  });
});

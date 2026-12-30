import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { BREAKABLE_PROPS } from '../src/levels/breakable-props.js';

describe('Breakable prop sounds', () => {
  const entries = Object.entries(BREAKABLE_PROPS);

  it('assigns an inspectSound to every breakable prop preset', () => {
    const missing = entries
      .filter(([, preset]) => !preset.inspectSound)
      .map(([id]) => id);

    expect(missing).toEqual([]);
  });

  const hasPublicSounds = !process.env.CI && fs.existsSync(path.resolve('public', 'sounds'));

  it.skipIf(!hasPublicSounds)('resolves every breakable prop sound (inspect, hit, smash) to a non-empty file in public/', () => {
    const missingOrEmpty = [];
    for (const [id, preset] of entries) {
      for (const field of ['inspectSound', 'hitSound', 'smashSound']) {
        const url = preset[field];
        if (!url) continue;
        const rel = url.replace(/^\/+/, '');
        const fullPath = path.resolve('public', rel);
        if (!fs.existsSync(fullPath) || fs.statSync(fullPath).size === 0) {
          missingOrEmpty.push(`${id}.${field} -> ${rel}`);
        }
      }
    }

    expect(missingOrEmpty).toEqual([]);
  });
});

/**
 * test/round-trip-map-notes.test.js
 *
 * Unit and save round-trip tests for src/map-notes.js.
 */

import { describe, it, expect } from 'vitest';
import { freshImport } from './helpers/fresh-modules.js';

function jsonRoundTrip(obj) {
  return JSON.parse(JSON.stringify(obj));
}

describe('map-notes.js — player map notes', () => {
  it('stores, updates, lists, and deletes notes per level', async () => {
    const mod = await freshImport('src/map-notes.js');

    mod.setMapNote(1, 10, 12, 'Locked bronze gate', 'key');
    mod.setMapNote(1, 4, 8, 'Watch out for ogre', 'danger');
    mod.setMapNote(2, 18, 3, 'Secret cauldron wall', 'star');

    expect(mod.getMapNote(1, 10, 12)).toEqual({ text: 'Locked bronze gate', icon: 'key' });
    expect(mod.getMapNote(1, 99, 99)).toBeNull();
    expect(mod.getMapNotesForLevel(1)).toHaveLength(2);
    expect(mod.getMapNotesForLevel(2)).toHaveLength(1);
    expect(mod.getMapNotesForLevel(0)).toEqual([]);

    // Empty text with default icon deletes the note
    mod.setMapNote(1, 10, 12, '   ', 'note');
    expect(mod.getMapNote(1, 10, 12)).toBeNull();
    expect(mod.getMapNotesForLevel(1)).toHaveLength(1);

    // Explicit non-default icon with empty text keeps an icon-only pin
    mod.setMapNote(1, 10, 12, '', 'star');
    expect(mod.getMapNote(1, 10, 12)).toEqual({ text: '', icon: 'star' });

    mod.deleteMapNote(1, 10, 12);
    expect(mod.getMapNote(1, 10, 12)).toBeNull();
  });
});

describe('round-trip: map-notes.js', () => {
  it('empty state survives round-trip', async () => {
    const mod1 = await freshImport('src/map-notes.js');
    const saved = jsonRoundTrip(mod1.captureMapNotes());
    expect(saved).toEqual({});

    const mod2 = await freshImport('src/map-notes.js');
    mod2.restoreMapNotes(saved);
    expect(mod2.captureMapNotes()).toEqual({});
  });

  it('multi-level notes survive JSON round-trip', async () => {
    const mod1 = await freshImport('src/map-notes.js');
    mod1.setMapNote(0, 11, 14, 'Merchant room', 'star');
    mod1.setMapNote(2, 32, 33, 'Pit trap!', 'danger');

    const saved = jsonRoundTrip(mod1.captureMapNotes());
    expect(saved).toEqual({
      '0': { '11,14': { text: 'Merchant room', icon: 'star' } },
      '2': { '32,33': { text: 'Pit trap!', icon: 'danger' } },
    });

    const mod2 = await freshImport('src/map-notes.js');
    mod2.restoreMapNotes(saved);
    expect(mod2.getMapNote(0, 11, 14)).toEqual({ text: 'Merchant room', icon: 'star' });
    expect(mod2.getMapNote(2, 32, 33)).toEqual({ text: 'Pit trap!', icon: 'danger' });
    expect(mod2.captureMapNotes()).toEqual(saved);
  });

  it('restoreMapNotes(null) clears state without throwing', async () => {
    const mod = await freshImport('src/map-notes.js');
    mod.setMapNote(0, 10, 10, 'Temp note', 'note');
    expect(() => mod.restoreMapNotes(null)).not.toThrow();
    expect(mod.getMapNotesForLevel(0)).toEqual([]);
    expect(mod.captureMapNotes()).toEqual({});
  });
});

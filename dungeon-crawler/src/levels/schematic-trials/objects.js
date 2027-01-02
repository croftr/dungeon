import { addSwirlPortal } from '../swirl-portal.js';

// ─────────────────────────────────────────────────────────────────────────────
//  SCHEMATIC TRIALS  — side zone reached via swirl portal in Level 1 SW corner.
//
//  Layout: compact 15×15 labyrinth with southern entry hub (row 12, col 7) and
//  four gated dead-end alcoves in the NW, NE, SW, and SE corners. Each dead end
//  holds the reward chest for one of the four merchant schematic quests behind
//  a locked portcullis, while the Eye-Tyrant patrols the far northern wing.
//  Chest contents persist via the normal _containerContentsPersistence
//  mechanism, so once a schematic is claimed it stays claimed — the player
//  cannot farm the same trial twice.
//
//  Everything in this zone is spawned fresh on entry and torn down on exit by
//  the standard clearObjects() pass, so it adds zero load to Level 1.
// ─────────────────────────────────────────────────────────────────────────────

// Where the party lands when they leave the trials — the cell just north of
// the Level 1 entry swirl, facing south so the portal is visible.
export const SCHEMATIC_TRIALS_RETURN = { level: 1, row: 46, col: 3, facing: 2 };

export function spawnSchematicTrialsObjects(ctx) {
    const { group, loader, addChest, addPortcullis, addKeyhole, addPlaque, interactables, openedTrialGates } = ctx;

    // ── Four locked gates, one guarding each dead-end alcove ──────────────────
    // Each portcullis consumes one Schematic Key. Keyholes sit on the west wall
    // of each dead-end approach corridor, with a plaque on the opposite east wall.
    const wasOpened = (col, row) => openedTrialGates?.has(`${col},${row}`);

    // NW dead-end gate (Savage Fury) — portcullis at (col 1, row 2).
    // Approach cell is (col 1, row 3); chest behind gate at (col 1, row 1).
    addPortcullis(group, loader, 1, 2, 0, wasOpened(1, 2));
    addKeyhole(group, loader, 1, 3, Math.PI / 2, -0.85, 0, 2, 1, 'Schematic Key');
    addPlaque(group, 1, 3, -Math.PI / 2, 0.99, 0, 'Savage Fury');

    // NE dead-end gate (Wizard's Regalia) — portcullis at (col 13, row 2).
    // Approach cell is (col 13, row 3); chest behind gate at (col 13, row 1).
    addPortcullis(group, loader, 13, 2, 0, wasOpened(13, 2));
    addKeyhole(group, loader, 13, 3, Math.PI / 2, -0.85, 0, 2, 13, 'Schematic Key');
    addPlaque(group, 13, 3, -Math.PI / 2, 0.99, 0, "Wizard's Regalia");

    // SW dead-end gate (Tracker's Guise) — portcullis at (col 1, row 12).
    // Approach cell is (col 1, row 11); chest behind gate at (col 1, row 13).
    addPortcullis(group, loader, 1, 12, 0, wasOpened(1, 12));
    addKeyhole(group, loader, 1, 11, Math.PI / 2, -0.85, 0, 12, 1, 'Schematic Key');
    addPlaque(group, 1, 11, -Math.PI / 2, 0.99, 0, "Tracker's Guise");

    // SE dead-end gate (Steel Vanguard) — portcullis at (col 13, row 12).
    // Approach cell is (col 13, row 11); chest behind gate at (col 13, row 13).
    addPortcullis(group, loader, 13, 12, 0, wasOpened(13, 12));
    addKeyhole(group, loader, 13, 11, Math.PI / 2, -0.85, 0, 12, 13, 'Schematic Key');
    addPlaque(group, 13, 11, -Math.PI / 2, 0.99, 0, 'Steel Vanguard');

    // ── Return swirl in the southern entry hub (col 7, row 12) ────────────────
    // Sends the party back to the Level 1 entry swirl in the SW corner.
    addSwirlPortal(group, interactables, 7, 12,
        SCHEMATIC_TRIALS_RETURN.level,
        SCHEMATIC_TRIALS_RETURN.row,
        SCHEMATIC_TRIALS_RETURN.col,
        SCHEMATIC_TRIALS_RETURN.facing);

    // ── Four reward chests, one behind each dead-end gate ─────────────────────
    // NW alcove — Savage Fury (orc tribal armour)
    addChest(group, loader, 1, 1, 0, -0.7, [
        "Savage Schematics"
    ]);

    // NE alcove — Wizard's Regalia (mage robes)
    addChest(group, loader, 13, 1, 0, -0.7, [
        "Wizard Schematics"
    ]);

    // SW alcove — Tracker's Guise (ranger leather)
    addChest(group, loader, 1, 13, Math.PI, 0.7, [
        "Trackers Schematics"
    ]);

    // SE alcove — Steel Vanguard (heavy plate)
    addChest(group, loader, 13, 13, Math.PI, 0.7, [
        "Steel Schematics"
    ]);
}

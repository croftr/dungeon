---
name: bespoke-weapon-animation
description: >-
  Workflow for adding a bespoke 3D first-person weapon model and/or custom
  melee swing animation for a specific weapon in Dungeon Crawler via the
  `swingVariant` registry (`src/bespoke-weapons.js` + `src/sword-swing.js`).
  Use whenever the user asks to give a specific weapon its own custom attack
  animation, bespoke 3D swing mesh, or visual variant instead of its base
  weapon archetype.
---

# Bespoke Weapon Animation Pipeline

Follow this procedure when adding a bespoke 3D first-person attack model and/or
custom swing choreography for a specific weapon.

## Architecture Overview
- **Base archetypes** (`sword`, `dagger`, `axe`, `mace`, `staff`, `trident`, `shield`, `punch`) live in `src/sword-swing.js`.
- **Bespoke weapon overrides** live in `src/bespoke-weapons.js` (`BESPOKE_WEAPONS`).
- Individual weapons opt in via `"swingVariant": "<id>"` in their item JSON (`src/data/items/weapons.json` or `src/data/items/*-set.json`).
- **Keep `weaponType` and `attackType` unchanged** so combat math, proficiencies, weapon skills, and audio continue to work as expected.

## 1. Inspect the Weapon & Art Reference
1. Locate the weapon definition in `src/data/items/weapons.json` (or the relevant `*-set.json`) and note its `name`, `weaponType`, `slot`, `attackType`, `description`, and `icon`.
2. **View the weapon's icon** (`public/icons/...`) with `read_file` so the procedural 3D silhouette, materials, proportions, and signature details (bands, spikes, curves, gems, flames, etc.) match the in-game icon.

## 2. Build the Procedural 3D Model in `src/bespoke-weapons.js`
1. Write a `_build<WeaponName>Mesh(mats, tag)` builder returning a `THREE.Group`.
2. **Coordinate & framing conventions** (critical for first-person camera clearance `z ≈ -0.40..-0.86`):
   - Orient the weapon upright along `+Y`:
     - Handle / pommel: `y ≈ -0.09 .. 0.20` (anchored off-screen at the bottom/side).
     - Main visible shaft / blade / head: `y ≈ 0.25 .. 0.66` (sweeps prominently across the viewport).
   - Wrap every mesh with `tag(mesh)` so `userData.noAO = true` and `renderOrder = 996` are set.
3. **Materials** (passed in via `mats`):
   - `mats.steelMat` — bright reflective steel (auto-tinted by elemental damage & weapon skills)
   - `mats.bronzeMat` — burnished bronze/gold trim (auto-tinted by weapon skills)
   - `mats.ironMat` — rough dark hammered iron (bands, fittings, crude metal)
   - `mats.woodMat` — warm medium-dark wood (clearly reads as timber in dark dungeons)
   - `mats.darkWoodMat` — very dark espresso hardwood
   - `mats.leatherMat` — matte worn dark leather grip wrap
   - `mats.crystalMat` — glowing arcane crystal (auto-tinted by elemental damage & weapon skills)
   - Custom `MeshStandardMaterial`s are also supported; `sword-swing.js` automatically collects every material on bespoke meshes into `slot.allMaterials` with `transparent = true` so fade-in/fade-out works automatically.
   - Put shiny/metallic highlights (edges, spikes, runes) on `mats.steelMat` or `mats.crystalMat` so elemental buffs and weapon skills make them glow naturally.

## 3. Register in `BESPOKE_WEAPONS`
Add a snake_case entry to `BESPOKE_WEAPONS` in `src/bespoke-weapons.js`:

```js
my_weapon_id: {
  baseArchetype: 'mace', // inherits defaults from ARCHETYPE_CONFIGS[baseArchetype]
  mirrorLeftHand: false, // set true for asymmetric single-edge blades (like 1H axes)
  buildMesh: _buildMyWeaponMesh,
  // Optional: override any subset of ARCHETYPE_CONFIGS fields
  config: {
    duration: 390,
    smearBaseY: 0.34,
    smearTipY: 0.66,
    defaultSmearColor: 0xe8c48a,
    keys: [
      // [t, px, py, pz, rx, ry, rz] — authored for right hand (+1), auto-mirrored for left (-1)
      // Segment 1 (keys[1] -> keys[2]) uses explosive quadratic easing for the main strike.
    ],
  },
  // Optional: custom element/weapon-skill tint hook
  // applyTint(group, mats, colorHex, isWeaponSkill) { ... }
}
```

## 4. Wire the Item JSON (and Shop if Requested)
1. Add `"swingVariant": "<id>"` to the weapon entry in `src/data/items/weapons.json` (or set JSON).
2. If the user asks to make the weapon easy to test or buy in the Quartermaster's shop, add its exact `"name"` to `stock` in `src/data/merchant.json`.
   - Note: `merchantStock` is persisted in existing save games, so newly added Quartermaster stock appears in new games (or when starting fresh).

## 5. Test & Verify
1. Update `test/melee-swing.test.js`:
   - Verify `resolveSwingVariant(weaponDef)` returns the expected ID.
   - Verify the bespoke weapon activates a distinct 3D model index from its base archetype and hides cleanly after the tween completes.
2. Run `npm test` and `npm run build` and confirm both pass with zero errors.

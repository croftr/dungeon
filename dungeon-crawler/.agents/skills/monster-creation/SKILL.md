---
name: monster-creation
description: >-
  End-to-end pipeline for creating or replacing animated 3D monsters in Dungeon
  Crawler using Meshy AI (model, rig, animations, separate hand-held weapon prop)
  and ElevenLabs (combat, hit, death, and aggro SFX) with bone-velocity timing
  sync and WebP + Draco compression. Use whenever the user asks to create,
  redesign, or replace a monster or add a monster variant.
---

# Monster Creation Pipeline (Meshy + ElevenLabs)

Follow this procedure when creating or replacing a monster in this repository.
Reference templates: `scripts/generate-goblin-warrior-model.mjs`,
`scripts/generate-goblin-warrior-sounds.mjs`, and `docs/monster-asset-guide.md`.

## 1. Character Model, Rig & Animations (Meshy API)
1. **Preview** (`POST /v2/text-to-3d`, `mode: "preview"`):
   - Use `ai_model: "latest"`, `pose_mode: "a-pose"`, `target_polycount: 20000`, `should_remesh: true`.
   - **Keep hands empty in the A-pose prompt** — Meshy strips or distorts held weapons during A-pose rigging. Generate weapons separately in Step 2.
2. **Refine** (`POST /v2/text-to-3d`, `mode: "refine"`): `enable_pbr: true` with a gritty dark-fantasy `texture_prompt`.
3. **Auto-Rigging** (`POST /v1/rigging`): Set `height_meters` appropriately (`1.25` for goblins, `1.7–2.2` for humanoids/brutes). Save `result.basic_animations.walking_glb_url` as `walking.glb`.
4. **Animations** (`POST /v1/animations`): Query `GET /v1/animations/library?category=Fighting` for live `action_id`s. Proven biped defaults:
   - Idle: `0` (`Idle`) or `11` (`Idle_02`)
   - Combat idle: `89` (`Combat Idel`)
   - Standard attack: `219` (`Right-hand Sword Slash`), `240` (`Thrust Slash`), or `4` (`Attack`)
   - Combo attack: `92` (`Double Combo Attack`)
   - Special attack: `238` (`Axe Spin Attack`) or `242` (`Charged Slash`)
   - Hit reaction: `178` (`Hit Reaction`) or `179` (`Hit Reaction 1`) — avoid `7` (`BeHit_FlyUp`)
   - Death: `8` (`Dead`) or `189` (`Dying Backwards`)
5. Remove unused `base.glb` and `.meshy-state.json` from `public/monsters/<slug>/`.

## 2. Separate Weapon Prop (`handWeapon`)
If the monster carries a weapon:
1. Generate vertically upright (handle at `-Y`, head/blade at `+Y`) via `scripts/meshy-generate.mjs --model latest --polycount 8000`.
2. Measure bounding box (`minY..maxY`) and verify handle vs. head end before mounting.
3. Configure `handWeapon` on the monster entry in `src/data/monsters.json` (`Armature` scale is `0.01`, so bone local units are centimeters):
   - `bone`: `"RightHand"`
   - `position`: `[-3.0, 8.5, 0.0]` (`-X` shifts inward into palm, `+Y` moves from wrist into fingers)
   - `rotation`: `[1.5708, 0, 0]` (`+π/2` points weapon forward along `RightHand` `+Z`)
   - `scale` & `gripOffsetY`: size proportionally to rig height with handle grip centered at pivot origin.

## 3. Measure Swing Peaks & Sync ElevenLabs Audio
1. **Before Draco compression**, parse each attack GLB's animation channels and compute right-arm + spine angular velocity peaks (normalized `0..1`).
   - Set `damageTimings` at the exact swing peak(s).
   - Set `soundTimings` `0.06–0.12` earlier so the whoosh/cry crests right at impact.
2. Generate 6 crisp, immediate-onset MP3s via ElevenLabs (`/v1/sound-generation?output_format=mp3_44100_128`):
   - Attack variants (matching weapon material: wood/club vs. steel/blade) → `_applyMultiAttacks(...)` in `src/monster.js`
   - `getting-hit.mp3` → `physicalHitSound` in `src/data/monsters.json`
   - `death.mp3` → `deathSound` in `src/data/monsters.json`
   - `aggro.mp3` → `aggroSound` in `src/data/monsters.json`

## 4. Compress Assets (Order Matters)
Run WebP texture conversion **first**, then Draco geometry compression **second** on every GLB in `public/monsters/<slug>/`:
1. `npx gltf-transform webp <file> <file> --slots "*"`
2. `gltf-pipeline -i <file> -o <file> -d --quiet`
3. Verify with `npx gltf-transform inspect` (`image/webp` + `KHR_draco_mesh_compression`).

Note: `src/monster.js` automatically sanitizes zero/degenerate `TANGENT` vectors at load time (preventing `NaN` full-screen flashes in `UnrealBloomPass`).

## 5. Stage in Level 0, Test & Deploy
1. Stage the new monster in `src/levels/level0/monsters.js` (east room, e.g. `row 10, col 17–20` with a small patrol box) so the user can test patrol, aggro, attacks, hit reactions, and death safely before replacing dungeon spawns.
2. Check `test/corpse-types.test.js` if removing an old monster def.
3. Run `npm test` and `npm run build`.
4. Remind the user to run `bash sync-s3.sh` (since `public/monsters/*` and `public/icons/*` are gitignored).

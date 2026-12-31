# Monster Asset Integration Guide

This guide covers the full pipeline for adding a new monster — from receiving raw `.glb` animation files through to uploading to AWS S3.

---

## Step 1: Place the Animation Files

Create a new folder under `public/monsters/<monster-name>/` and place all `.glb` animation files and any `.mp3` sound files into it.

**Typical animation files expected by `src/monster.js`:**
- `idle.glb`
- `combat-idle.glb`
- `walking.glb`
- `getting-hit.glb`
- `dead.glb`
- `standard-attack.glb`
- `special-attack.glb` (if applicable)

---

## Step 2: Compress the GLB Files

Raw `.glb` files from Meshy.ai contain large embedded PNG textures and uncompressed geometry. **Both must be compressed before upload to S3.** The tools are already installed as project devDependencies.

> ⚠️ **Order matters:** Apply WebP texture compression first, then Draco geometry compression. Doing it in reverse causes gltf-transform to decode and re-encode the Draco data (lossy).

### 2a. Convert embedded textures to WebP

Run from the project root. Replace `<monster-name>` with your folder name:

```powershell
Get-ChildItem -Path "public/monsters/<monster-name>" -Filter "*.glb" | ForEach-Object {
    npx gltf-transform webp $_.FullName $_.FullName --slots "*"
}
```

This typically reduces each file from ~5–7 MB down to ~1–3 MB depending on mesh complexity.

### 2b. Apply Draco geometry compression

```powershell
Get-ChildItem -Path "public/monsters/<monster-name>" -Filter "*.glb" | ForEach-Object {
    gltf-pipeline -i $_.FullName -o $_.FullName -d --quiet
}
```

> `gltf-pipeline` is installed globally. If it's not found, run `npm install -g gltf-pipeline` once.

### Compressing multiple monsters at once

To process several new monster folders in one pass:

```powershell
# Step 1: WebP textures (run first)
$folders = @("public/monsters/monster-one", "public/monsters/monster-two")
Get-ChildItem -Path $folders -Filter "*.glb" | ForEach-Object {
    Write-Host "WebP: $($_.Name)..."
    npx gltf-transform webp $_.FullName $_.FullName --slots "*"
}

# Step 2: Draco geometry (run second)
Get-ChildItem -Path $folders -Filter "*.glb" | ForEach-Object {
    Write-Host "Draco: $($_.Name)..."
    gltf-pipeline -i $_.FullName -o $_.FullName -d --quiet
}
```

### Verifying compression

To inspect any `.glb` file and confirm textures are `image/webp` and geometry is Draco-compressed:

```powershell
npx gltf-transform inspect "public/monsters/<monster-name>/idle.glb"
```

Look for `mimeType: image/webp` in the TEXTURES table and `KHR_draco_mesh_compression` in the extensions.

---

## Step 3: Add to `src/data/monsters.json`

Add the monster definition entry. Key fields:

```json
{
  "id": "monster_id",
  "name": "Monster Name",
  "animationPath": "/monsters/<monster-name>/",
  "scale": 0.45,
  ...
}
```

---

## Step 4: Scaling Rules of Thumb

Different asset sources export using different unit sizes. Three.js expects models where 1 unit = 1 meter.

### Meshy.ai Models (`.glb`)
Meshy exports are generally too large. As a baseline:
- **Initial Check Scale:** `0.45` — visually appropriate for standard humanoid characters (goblins, warriors, etc.)
- *Code Example:* `model.scale.setScalar(0.45);`

### Mixamo Animations/Characters (`.fbx`)
Mixamo exports are often *extremely* large (100× bigger than expected scale).
- **Target Scale:** `0.0085` — works well for humanoid zombies and characters
- *Code Example:* `fbx.scale.setScalar(0.0085);`

### Procedural Three.js Geometries
- If combining capsules and boxes, create them around standard unit sizes (e.g. body is `1.0` unit tall) and scale the parent group accordingly.
- **Target Scale (for small characters):** `0.35`
- *Code Example:* `group.scale.setScalar(0.35);`

---

## Step 5: Material & Sidedness Fixes

AI tools often generate models with incorrect material flags that cause rendering errors (strange shading, transparency artifacts, extreme shininess). **Always apply this material reset** inside the `model.traverse` loop in `src/monster.js`:

```javascript
model.traverse((child) => {
  if (child.isMesh) {
    child.castShadow = true;
    child.receiveShadow = true;

    if (child.material) {
      // 1. Disable accidental transparency (fixes inside-out rendering)
      child.material.transparent = false;
      child.material.depthWrite = true;

      // 2. Remove unintended metallic sheen and set maximum roughness
      if (child.material.metalness !== undefined) child.material.metalness = 0.0;
      if (child.material.roughness !== undefined) child.material.roughness = 1.0;

      // 3. Ensure both sides are rendered if geometry is thin
      // Uncomment if there are holes in the mesh:
      // child.material.side = THREE.DoubleSide;
    }
  }
});
```

---

## Step 6: Upload to AWS S3

The Draco decoder is handled centrally by `src/gltf-loader.js` — **no code changes are needed** for the runtime to decompress the files. Once the GLBs are compressed and tested locally, sync to S3:

```bash
# Run from Git Bash in the project root
bash sync-s3.sh
```

You may need to invalidate the CloudFront cache afterwards if the old files are being served from CDN.

---

## Runtime Decompression (Reference)

`src/gltf-loader.js` exports a singleton `gltfLoader` with a `DRACOLoader` already attached. All monster loading goes through this — nothing needs to change per-monster:

```javascript
// src/gltf-loader.js (for reference — do not modify per monster)
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath(asset('/draco/'));

export const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);
```

---

## AI Monster Generation Playbook (Meshy + ElevenLabs)

End-to-end recipe for generating complete, animated, weapon-wielding monsters via API (see `scripts/generate-goblin-warrior-model.mjs`, `scripts/generate-goblin-cutthroat-model.mjs`, and their `*-sounds.mjs` counterparts as templates):

### 1. Character Model, Rig & Animations (Meshy API)
- **Preview (`/v2/text-to-3d`, `mode: "preview"`)**: Use `ai_model: "latest"`, `pose_mode: "a-pose"`, `target_polycount: 20000`, `should_remesh: true`. Keep hands empty in the A-pose prompt — Meshy strips or distorts handheld props during A-pose rigging; attach weapons separately via `handWeapon` (step 2).
- **Refine (`/v2/text-to-3d`, `mode: "refine"`)**: `enable_pbr: true` with a gritty dark-fantasy `texture_prompt`.
- **Auto-Rigging (`/v1/rigging`)**: Set `height_meters` (e.g. `1.25` for goblins, `1.7–2.2` for humanoids/brutes). Download `result.basic_animations.walking_glb_url` as `walking.glb`.
- **Animations (`/v1/animations`)**: Query `GET /v1/animations/library?category=Fighting` for live `action_id`s. Proven biped combat set:
  - Idle: `0` (`Idle`) or `11` (`Idle_02`)
  - Combat idle: `89` (`Combat Idel`)
  - Standard attack: `219` (`Right-hand Sword Slash`), `240` (`Thrust Slash`), or `4` (`Attack`)
  - Combo attack: `92` (`Double Combo Attack`)
  - Special attack: `238` (`Axe Spin Attack`) or `242` (`Charged Slash`)
  - Hit reaction: `178` (`Hit Reaction`) or `179` (`Hit Reaction 1`) — avoid `7` (`BeHit_FlyUp`)
  - Death: `8` (`Dead`) or `189` (`Dying Backwards`)
- Delete unused `base.glb` and `.meshy-state.json` before compression.

### 2. Separate Bone-Attached Weapon (`handWeapon`)
- Generate the weapon vertically upright (handle at `-Y`, business end at `+Y`) via `scripts/meshy-generate.mjs` (`--model latest --polycount 8000`).
- Compress with WebP → Draco.
- Configure `handWeapon` on the monster entry in `src/data/monsters.json` (loaded automatically by `src/monster.js` onto the `RightHand` bone; `Armature` scale is `0.01`, so bone local units are centimeters):
  ```json
  "handWeapon": {
    "glb": "/monsters/<monster-name>/weapon.glb",
    "bone": "RightHand",
    "scale": 32.5,
    "gripOffsetY": 0.65,
    "position": [-3.0, 8.5, 0.0],
    "rotation": [1.5708, 0, 0]
  }
  ```
  - `-X` moves inward into the palm; `+Y` moves from wrist into fingers; `rotation.x = 1.5708` (`+π/2`) points the weapon forward along `RightHand` `+Z`.

### 3. Animation Timing & Audio Sync
- **Measure swing peaks before compressing** (or via `@gltf-transform/core`): inspect each attack clip's duration and right-arm/spine angular velocity peaks (normalized `0..1`).
  - Place `damageTimings` at the exact swing apex.
  - Place `soundTimings` slightly ahead of impact (e.g. `0.06–0.12` earlier) so the whoosh/shriek crests right as damage lands.
- **ElevenLabs SFX (`/v1/sound-generation?output_format=mp3_44100_128`)**: Generate 6 crisp, immediate-onset MP3s (`slash-attack.mp3`, `double-slash.mp3`, special attack, `getting-hit.mp3`, `death.mp3`, `aggro.mp3`) and wire:
  - Attack sounds in `_applyMultiAttacks(...)` in `src/monster.js`
  - `physicalHitSound`, `deathSound`, `aggroSound` directly on the monster in `src/data/monsters.json`

### 4. Known Gotchas (Already Handled in `src/monster.js`)
- **Full-screen bloom flashing**: Meshy PBR + Draco quantization can produce zero-length `TANGENT` vertices (`normalize(vec3(0))` → `NaN` → smeared across the screen by `UnrealBloomPass` on `HalfFloatType`). `src/monster.js` automatically sanitizes degenerate tangents on both monster meshes and `handWeapon` props at load time.
- **Level 0 testing**: Spawn new monsters in `src/levels/level0/monsters.js` at `row 10, col 17–20` (east room, well clear of player spawn) with a small patrol box to inspect idle, walk, aggro, combat stance, attacks, hit reactions, and death before swapping them into dungeon levels.
- **S3 sync**: `public/monsters/*` and `public/icons/*` are gitignored — run `bash sync-s3.sh` to deploy new assets.

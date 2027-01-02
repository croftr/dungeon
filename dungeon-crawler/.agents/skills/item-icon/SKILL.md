---
name: item-icon
description: >-
  Workflow and house style bible for creating or updating inventory item icons
  (weapons, armor, armor sets, ammo, potions, scrolls, rings, amulets, relics,
  ingredients, keys, tomes) in Dungeon Crawler using `scripts/generate-icon.mjs`.
  Use whenever adding a new inventory item icon or restyling existing item icons
  so all items share the same dark-fantasy painterly look with clean transparent
  cutouts and zero baked-in borders or backgrounds.
---

# Inventory Item Icon Pipeline

Follow this procedure whenever creating a new inventory item icon or restyling
existing item icons in Dungeon Crawler.

## House Style Bible (Diablo / Legend of Grimrock Aesthetic)
- **Golden Style Reference**: `public/icons/weapons/goblin_club.webp`
  - Gritty, hand-painted dark-fantasy RPG brushwork
  - Weathered medieval materials (aged leather, pitted iron, scarred wood, beaten bronze, blown glass)
  - Soft top-left studio lighting with subtle warm rim highlights
  - Crisp, readable silhouette at `48×48`–`64×64` slot sizes (NO thick black cartoon ink outlines)
- **Zero Baked-In Framing**:
  - **NEVER** include borders, square frames, stone frames, rune circles, display stands, mannequins, background gradients, vignettes, or cast shadows in the icon image.
  - The game UI (`src/style.css` `.inv-cell` and `.pd-slot`) owns all slot backgrounds, rivets, borders, set-bonus glows, hover states, and subtle `drop-shadow`.
- **Technical Spec**:
  - Format: **`.webp`** with full alpha transparency (`RGBA`, `quality: 92`, `alphaQuality: 100`)
  - Dimensions: **`128×128` px** square (exact 2× Retina match for `64×64` slots; ~4–7 KB)
  - Framing: Auto-trimmed subject centered with **~8% transparent margin** on all sides

## Per-Category Orientation Conventions
Use the matching `--category` flag in `scripts/generate-icon.mjs` so icons within a category share a consistent silhouette and angle:
- `weapons`, `ammo`, `scrolls`, `key`: 45° diagonal from bottom-left (handle/fletching/bow) to top-right (blade/tip/bit)
- `belt`: 3/4 slightly elevated coiled oval loop, floating freely (no stand)
- `chest`, `legs`, `cloak`: Front-facing slight 3/4 view shaped as if worn (no mannequin)
- `head`, `shields`, `hands`, `feet`: Slight 3/4 hero view
- `rings`, `neck`, `potions`, `ingredients`, `relic`, `tomes`: Centered slight 3/4 hero view

## 1. Generate Single Icon (New Item)
Run `scripts/generate-icon.mjs` (requires `GEMINI_API_KEY` in `.env.local` and `sharp`):

```powershell
node scripts/generate-icon.mjs `
  --name "Iron Greatsword" `
  --category weapons `
  --desc "A heavy two-handed iron blade with a leather-wrapped grip and notched crossguard." `
  --out public/icons/weapons/iron_greatsword.webp
```

If restyling an existing icon to preserve its recognizable design/motif while removing frames/backgrounds, pass `--ref <existing-icon-path>` and `--force`.

## 2. Batch Restyle from Item Data JSON(s) (Recommended: 3×3 Sprite Sheets)
Use `--grid 3` to generate **9 icons per API call** at `2048×2048` (9× cheaper and more cohesive), with `--skip-transparent` to preserve icons that are already clean transparent cutouts:

```powershell
node scripts/generate-icon.mjs `
  --grid 3 `
  --skip-transparent `
  --from-json src/data/items/chest.json,src/data/items/hands.json `
  --out-dir scratch/armor-pilot `
  --force
```

Pass `--in-place` instead of `--out-dir` to write directly into `public/icons/...` (converting `.svg`/`.png` output paths to `.webp` automatically).

## 3. Update JSON Icon Paths (When Replacing `.svg` or `.png`)
If an item previously pointed to `.svg` or `.png` in `src/data/items/*.json`, update its `"icon"` field to `.webp` and remove the obsolete `.svg`/`.png` file.

## 4. Visual & Technical Verification
Before considering an icon done:
1. View the generated `.webp` with `read_file` to verify:
   - Matches the hand-painted `goblin_club.webp` house style
   - No baked-in borders, stands, glows, text, or cartoon ink outlines
   - No magenta fringe or cut-off edges
   - Recognizable at `64×64` slot size
2. Confirm technical properties: `128×128`, `.webp`, transparent corners (`alpha === 0`).
3. Note: `public/icons/*` is listed in `.gitignore`, so generated icon assets live locally while code/JSON/skill updates are committed to git.

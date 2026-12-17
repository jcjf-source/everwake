# Everwake — Card Art & Frame Style Bible

**Locked Direction:** **Style A (Faceted Low-Poly Atmospheric Diorama)** paired with **Frame 3 (Full-Bleed Art & Carved Banner)**.

This document is the canonical reference for generating consistent battle card art with **Nano Banana** (`gemini-nano-banana-2.1`) and for porting Frame 3 into the live game (`css/battle.css`, `src/ui/cardFace.js`) when ready.

---

## 1. Visual Identity — Style A (Faceted Low-Poly Atmospheric Diorama)

Bridges Everwake's low-poly 3D figures (`assets/models/everwake-figures.glb`) and faceted procedural style (`src/ui/cardArt.js`) into cohesive, moody illustrated card scenes.

### Core Rules (Must Follow on Every Card)
- **Geometry & Shading:** Crisp, flat-shaded low-poly facets with clean planar surfaces. Matte finish — no glossy plastic, no photorealistic skin/textures, no anime/cel-shaded outlines.
- **Lighting:** Strong directional key light from the **upper-left**, casting deep faceted shadows to the lower-right, with soft atmospheric fog/mist separating foreground and background, plus subtle rim lighting.
- **Tone:** Quiet, mysterious, natural, slightly melancholic northern-wilderness atmosphere. Avoid bright, saturated, generic MMO/mobile fantasy.
- **Composition (Frame 3 Safe Zone):**
  - **Aspect ratio:** `4:3` landscape.
  - **Full-bleed:** No borders, no card frames, no text, no UI elements inside the image.
  - **Upper 75% focal area:** Keep the primary subject and silhouette centered in the upper two-thirds to three-quarters of the frame; keep the bottom ~20–25% darker/simpler so Frame 3's lower vignette and seam title banner never obscure the focal point.
  - **Thumbnail readability:** Strong figure-ground value contrast and a single unmistakable focal silhouette readable at `112px` card width.

### Color Palette
- **Base / World:** Deep ink (`#0d1412`), dark slate (`#18211d`), moss green (`#3f5243`), fog grey-green (`#a3afa8`), warm parchment highlights (`#e8dfc8`), weathered steel (`#a9b8bf`), earthy wood/umber (`#6f5432`), restrained antique gold (`#c9a95c`).
- **Card Category Mood Tints (Background Fog / Accent):**
  - **Attack / Martial / Bleed:** Dark rust-crimson mist (`#5f2a20` → `#8a4033`), pale steel & muted blood accents.
  - **Block / Defense / Stance:** Deep desaturated slate-blue fog (`#263c4d` → `#3f5d75`), moss-stone & iron accents.
  - **Warden Magic / Spells:** Twilight indigo-violet mist (`#4a2a5e` → `#7a4a96`), eerie pale lavender (`#cfc6ff`) and muted antique gold (`#c9a95c`) light.
  - **Fire / Burn:** Smoky charcoal-umber mist with restrained ember amber (`#e46a26` / `#f6b440`) — never neon orange.
  - **Healing / Wilds / Herbs:** Deep pine & moss shadow (`#2f4034` → `#4d6853`) with muted sage-leaf (`#74b04e`) and warm lantern gold.
  - **Trick / Dodge / Utility:** Cool twilight slate-violet (`#3d3a55` → `#5b577c`) with pale mist trails.

### Banned Motifs
- No text, runes that look like English letters, numbers, borders, frames, or watermarks.
- No neon/cyberpunk glows, lens flares, high-gloss specular plastic, or anime faces.
- No cluttered multi-character crowds that turn illegible at small card sizes.

---

## 2. Canonical Style Reference Images

Saved in `tools/art/refs/` to pass as style anchors (`-i`) when generating new cards with Nano Banana:
- `tools/art/refs/rend.jpg` — Martial attack / bleed mood (`#5f2a20` rust-crimson mist, steel slash arc, faceted droplets)
- `tools/art/refs/hollowLight.jpg` — Warden magic mood (`#4a2a5e` twilight violet mist, mossy ruins, pale lavender-gold pillar)
- `tools/art/refs/standLikeStone.jpg` — Defensive / wanderer mood (`#263c4d` slate-blue fog, hooded moss-cloaked wanderer, standing stones, faint lavender ward)

---

## 3. Prompt Template for Nano Banana (`gemini-nano-banana-2.1`)

```text
4:3 landscape full-bleed card art illustration, no text, no borders, no card frame, no UI.
Match the exact faceted low-poly atmospheric diorama art style of the attached reference images:
crisp flat-shaded geometric low-poly facets, matte finish, dramatic upper-left key lighting,
soft atmospheric fog, subtle rim light, quiet mysterious slightly melancholic dark-fantasy tone.
Palette: deep ink (#0d1412), slate (#18211d), moss (#3f5243), weathered steel, muted antique gold (#c9a95c),
and [CATEGORY MOOD TINT]. Keep the main focal silhouette bold and readable in the upper 75% of the frame,
with a darker atmospheric lower edge for a bottom title banner.

Subject ("[CARD NAME]" — [SHORT EFFECT]): [1–2 SENTENCE SCENE DESCRIPTION].
```

### Generator Script (`tools/art/generate-cards.mjs`)

Zero-dependency Node.js script that calls **Nano Banana** (`gemini-nano-banana-2.1`) via the Gemini Interactions API with the 3 locked reference images in `tools/art/refs/`, writes to `assets/cards/<cardId>.jpg`, and automatically syncs `CARD_ART_IMAGES` in `src/ui/cardArt.js`:

```sh
# Preview exact prompts offline (no API key required)
node tools/art/generate-cards.mjs --dry-run slash brace spark

# Generate specific cards (reads GEMINI_API_KEY from env or .env)
node tools/art/generate-cards.mjs slash brace spark

# Batch-generate the next 5 cards that still use SVG fallback
node tools/art/generate-cards.mjs --missing --limit 5

# Optional: add custom scene descriptions per card in tools/art/prompts.json
# e.g. { "slash": "A sweeping low-poly iron blade cutting through pine mist..." }
```

### Example CLI Call (`gemini-api` CLI)
```sh
gemini-api image "<PROMPT>" \
  -m gemini-nano-banana-2.1 \
  -i tools/art/refs/rend.jpg \
  -i tools/art/refs/hollowLight.jpg \
  --aspect-ratio 4:3 \
  --image-size 1K \
  --out assets/cards/<cardId>.jpg
```

*(Target final runtime asset size in `assets/cards/`: `400×300` WebP or JPEG, ~15–25 KB per card.)*

---

## 4. Card Frame Spec — Frame 3 (Full-Bleed Art & Carved Banner)

Built in `css/battle.css` and `src/ui/cardFace.js`. The prototype page it was chosen from (`tools/browser/card-frames.html`) was removed and is in git history. The spec:

- **Proportions:** `width: var(--card-w)`, `height: calc(var(--card-w) * 1.44)`, `border-radius: calc(var(--card-w) * 0.055)`.
- **Outer Frame:** Dark obsidian ground (`#101714`), subtle inner light rim (`rgba(232, 223, 200, 0.22)`), crisp dark outer outline + muted gold hairline (`rgba(201, 169, 92, 0.45)`).
- **Art Panel (Top 58%):** Full-bleed edge-to-edge (`object-fit: cover`), with a vertical gradient vignette fading cleanly into `#101714` at the bottom seam.
- **Energy and effects** appear as plain text. Put “1 energy” or “Free” under the title and write effects such as “Deal 6” and “Block 3” below the band. Keep numbered icons off the artwork. The hand and pile previews can shorten the art panel to fit longer rules.
- **Title Banner:** Anchored across the seam between art and text (`top: calc(58% - var(--card-w) * 0.115)`), dark translucent slate gradient (`#141d19` → `#222e28`), gilded top/bottom hairlines (`#c9a95c`), Crimson Text serif (`#f6ebd0`). Warden spells shift the banner to deep violet-slate (`#181324` → `#2e2444`) with pale lavender top rule (`rgba(196, 182, 244, 0.8)`).
- **Text Plaque (Lower 42%):** Deep slate gradient (`#101714` → `#151f1b`), warm parchment body text (`#ded6c0`), gold bold keywords, coral-italic noise words (`Loud.`).
- **Footer & Rarity:** Dark foot strip (`#0c1210`) with uppercase tracked card kind + rarity label and a 3px inset rarity color bar along the bottom edge.
- **Incremental Rollout:** In `src/ui/cardFace.js`, render `<img class="battle-card__img">` when `assets/cards/<id>` exists, falling back cleanly to the existing procedural SVG (`cardScene`) or glyph.

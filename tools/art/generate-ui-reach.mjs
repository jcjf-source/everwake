#!/usr/bin/env node
/**
 * Everwake — Drowned Reach UI Craft & Ornament Kit Generator (Naval Flair Edition)
 *
 * Calls Gemini Nano Banana (gemini-nano-banana-2.1) via the Gemini Interactions API
 * using GEMINI_API_KEY from env or .env. Passes the matching base Everwake asset
 * from assets/ui/*.webp as a direct style anchor so every piece stays unmistakably
 * Everwake while carrying strong Nordic naval/maritime craft (anchor-chain brackets,
 * ship's-wheel helm medallions, compass-star inlays, cast ship's bell, mariner's
 * compass rose, and harbour anchor crest).
 *
 * Usage:
 *   node tools/art/generate-ui-reach.mjs --all --force
 *   node tools/art/generate-ui-reach.mjs frame-seastone bell-finial compass-rose
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const BASE_UI_DIR = join(ROOT, 'assets', 'ui');
const RAW_DIR = join(ROOT, 'tools', 'art', 'reach-raw');

const API_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const API_REVISION = '2026-05-20';
const MODEL = 'gemini-nano-banana-2.1';

const SHARED_STYLE = [
  'Hand-painted matte dark-fantasy Nordic game UI asset for Everwake: The Drowned Reach.',
  'Match the EXACT painterly matte brushwork, crisp dark ink outline weight, chiseled bevel lighting (upper-left key light), and rugged stone-and-forged-iron craft of the attached Everwake reference asset.',
  'No text, no letters, no numbers, no watermarks, no drop shadows outside the object silhouette, no glowing halos bleeding onto the background, no glossy plastic or bright cartoon colors.',
].join(' ');

const CHROMA_BG = 'Isolated on a completely flat, solid, uniform bright magenta (#FF00FF) background with razor-sharp clean edges and zero shadow, zero gradient, and zero glow on the magenta background.';

export const ASSETS = [
  // ---- 1. 9-Slice Panel Frames (square, hollow magenta interior) ----
  {
    id: 'frame-seastone',
    ref: 'frame-basalt.webp',
    aspect: '1:1',
    size: '1K',
    kind: 'frame',
    prompt: [
      SHARED_STYLE,
      'Create a square 9-slice UI panel border frame matching the exact thickness and layout of the attached Everwake reference frame, upgraded with unmistakable Nordic naval craft.',
      'Material: wet sea-weathered dark coastal basalt stone (#1c2329 to #2e3941) with subtle carved iron-bolt seams and faint salt-weathered grooves along the straight edges, bound at all four outer corners by heavy riveted forged iron & aged verdigris-bronze (#436e6b) ship-hull corner brackets with small moulded rope-cleat bolts and tiny clusters of dark coastal barnacles tucked into the inner stone crevices.',
      'Keep the outer edges straight and uniform for clean 9-slice tiling, and fill the entire square interior opening and any outer margin with completely flat, solid, uniform bright magenta (#FF00FF).',
    ].join('\n'),
  },
  {
    id: 'frame-tideglass',
    ref: 'frame-waystone.webp',
    aspect: '1:1',
    size: '1K',
    kind: 'frame',
    prompt: [
      SHARED_STYLE,
      'Create a square 9-slice nautical chart UI panel border frame matching the thickness and Nordic carved style of the attached Everwake reference frame, with clear mariner flair.',
      'Material: damp dark slate-teal Nordic stone (#1f2f36 to #354d56) deeply engraved with braided maritime hawser-rope knotwork and crisp nautical chart degree tick-marks along the four straight edges; at all four corners set dark pewter-and-verdigris corner mounts holding faceted 4-point mariner compass-star tide-glass gems (#86c2bf to #d6f0ee).',
      'Keep the outer edges straight and uniform for clean 9-slice tiling, and fill the entire square interior opening and any outer margin with completely flat, solid, uniform bright magenta (#FF00FF).',
    ].join('\n'),
  },
  {
    id: 'frame-abyssal',
    ref: 'frame-ember.webp',
    aspect: '1:1',
    size: '1K',
    kind: 'frame',
    prompt: [
      SHARED_STYLE,
      'Create a square 9-slice danger/Leviathan UI panel border frame matching the thickness and cracked ember style of the attached Everwake reference frame, with heavy naval hull-plate flair.',
      'Material: storm-charred coastal basalt (#191c1f) reinforced with riveted dark sea-bronze ship-armour corner plates and forged iron chain-link clamps along the seams, with narrow smoldering lighthouse beacon-ember fissures (#d95d39 to #f2a261) glowing inside the cracked stone.',
      'Keep the outer edges straight and uniform for clean 9-slice tiling, and fill the entire square interior opening and any outer margin with completely flat, solid, uniform bright magenta (#FF00FF).',
    ].join('\n'),
  },

  // ---- 2. Seamless Tileable Stone Backgrounds ----
  {
    id: 'stone-bg-seastone',
    ref: 'stone-bg-basalt.webp',
    aspect: '1:1',
    size: '1K',
    kind: 'tile',
    prompt: [
      SHARED_STYLE,
      'Create a seamless tileable full-bleed dark coastal basalt stone surface texture matching the brushwork, scale, and low contrast of the attached reference texture.',
      'Wet dark fjord-sea slate (#151a1e to #222930) with subtle cleaved stone strata, very faint damp blue-teal mineral tint, and dark hairline seams. Must stay very dark and calm so pale UI text is effortlessly legible over it. Full-bleed edge-to-edge, no borders, no frames.',
    ].join('\n'),
  },
  {
    id: 'stone-bg-tideglass',
    ref: 'stone-bg-waystone.webp',
    aspect: '1:1',
    size: '1K',
    kind: 'tile',
    prompt: [
      SHARED_STYLE,
      'Create a seamless tileable full-bleed dark abyssal sea-slate stone surface texture matching the brushwork, scale, and low contrast of the attached reference texture.',
      'Deep damp abyssal blue-teal slate (#111c21 to #1b2c33) with subtle weathered stone grain and faint salt-frost mineral veining. Must stay very dark and calm so pale UI text is effortlessly legible over it. Full-bleed edge-to-edge, no borders, no frames.',
    ].join('\n'),
  },
  {
    id: 'stone-bg-abyssal',
    ref: 'stone-bg-ember.webp',
    aspect: '1:1',
    size: '1K',
    kind: 'tile',
    prompt: [
      SHARED_STYLE,
      'Create a seamless tileable full-bleed dark storm-basalt stone surface texture matching the brushwork, scale, and low contrast of the attached reference texture.',
      'Dark charred coastal stone (#191414 to #261b19) with subtle weathered strata and very restrained warm ember-rust mineral undertone. Must stay very dark and calm so pale UI text is effortlessly legible over it. Full-bleed edge-to-edge, no borders, no frames.',
    ].join('\n'),
  },

  // ---- 3. Forged Maritime Buttons (horizontal plaques) ----
  {
    id: 'btn-beacon',
    ref: 'btn-primary.webp',
    aspect: '16:9',
    size: '1K',
    kind: 'button',
    prompt: [
      SHARED_STYLE,
      'Create a wide horizontal beveled naval CTA button plaque matching the silhouette and dark-iron rim of the attached Everwake reference button, upgraded with maritime bronze craft.',
      'Body: deep burnished lighthouse-beacon copper and dark hearth-ember (#4f271b to #261410) with a warm beveled inner rim (#d96a3f), framed in forged dark sea-iron etched with subtle braided-rope notches and capped at the left and right ends by riveted ship-brass compass-point arrow clasps.',
      'Keep the center interior completely blank and uncluttered for button label text.',
      CHROMA_BG,
    ].join('\n'),
  },
  {
    id: 'btn-hull',
    ref: 'btn-slate.webp',
    aspect: '16:9',
    size: '1K',
    kind: 'button',
    prompt: [
      SHARED_STYLE,
      'Create a wide horizontal chiseled sea-stone naval button plaque matching the proportions of the attached Everwake reference button, upgraded with ship-hull ironwork.',
      'Body: cleaved wet dark sea-basalt slab (#232d34 to #171f25) with weathered stone bevels, clamped at the left and right ends by riveted forged iron & verdigris-patinated (#436d6a) anchor-fluke hull straps with twin heavy bolts.',
      'Keep the center interior completely blank and uncluttered for button label text.',
      CHROMA_BG,
    ].join('\n'),
  },

  // ---- 4. Ship's-Wheel Octagonal Medallions ----
  {
    id: 'medallion-seastone',
    ref: 'medallion-stone.webp',
    aspect: '1:1',
    size: '1K',
    kind: 'medallion',
    prompt: [
      SHARED_STYLE,
      'Create a centered octagonal carved sea-stone UI medallion matching the exact matte craft and flat center well of the attached Everwake reference medallion, upgraded into a rugged Nordic ship-wheel / helm medallion.',
      'Design: dark wet coastal basalt octagonal face (#232c32) surrounded by a riveted verdigris-patinated forged iron rim with 8 short, sturdy turned iron-and-bronze ship-helm spoke handles protruding evenly from all 8 sides (top, bottom, left, right, and diagonals). Scale the medallion slightly smaller (~72% of the square) with generous solid magenta margin all around so NONE of the 8 spoke tips touch or get clipped by the image edges. Keep the flat octagonal center completely blank and uncluttered so an icon sits cleanly on top.',
      CHROMA_BG,
    ].join('\n'),
  },
  {
    id: 'medallion-beacon',
    ref: 'medallion-ember.webp',
    aspect: '1:1',
    size: '1K',
    kind: 'medallion',
    prompt: [
      SHARED_STYLE,
      'Create a centered octagonal active naval UI medallion matching the matte craft and glowing cracked rim of the attached Everwake reference medallion, upgraded into an active ship-wheel / beacon helm medallion.',
      'Design: dark storm-basalt octagonal face (#2c2422) surrounded by a riveted dark sea-bronze rim with warm glowing lighthouse beacon-ember fissures (#e37352 to #f6bd72) and 8 short sturdy dark-bronze ship-helm spoke handles protruding evenly from the 8 corners. Keep the flat octagonal center completely blank and uncluttered so an icon sits cleanly on top.',
      CHROMA_BG,
    ].join('\n'),
  },

  // ---- 5. Gauges & Finials ----
  {
    id: 'lighthouse-finial',
    ref: 'lantern-finial.webp',
    aspect: '9:16',
    size: '1K',
    kind: 'finial',
    prompt: [
      SHARED_STYLE,
      'Create a single upright hanging coastal storm-lantern / lighthouse beacon finial directly matching the silhouette, proportion, hanging iron ring, and matte painted craft of the attached reference lantern.',
      'Design: heavy sea-weathered forged iron and aged verdigris-bronze caged ship lantern with riveted storm-ribs, salt-misted panes, and a warm glowing amber lighthouse beacon flame inside, ending in a small tapered iron plumb finial at the bottom.',
      CHROMA_BG,
    ].join('\n'),
  },
  {
    id: 'sea-wake-frame',
    ref: 'wake-frame.webp',
    aspect: '16:9',
    size: '1K',
    kind: 'wake',
    prompt: [
      SHARED_STYLE,
      'Create a wide horizontal carved standing-stone ocean Wake gauge frame matching the elongated rectangular trough proportions of the attached Everwake reference frame, upgraded with strong Nordic maritime carvings.',
      'Material: wet sea-weathered coastal basalt (#28343b to #1b2328) with a deep recessed dark rectangular bar trough in the center; the left and right stone end-caps are richly carved with curling Nordic wave-crest scrolls, forged iron anchor-chain collars, and faint tide-glass mineral highlights.',
      CHROMA_BG,
    ].join('\n'),
  },

  // ---- 6. Faceted Pips ----
  {
    id: 'pip-tide',
    ref: 'pip-frost.webp',
    aspect: '1:1',
    size: '1K',
    kind: 'pip',
    prompt: [
      SHARED_STYLE,
      'Create a single centered circular faceted gem pip directly matching the exact circular dark-iron bezel and faceted jewel geometry of the attached reference pip.',
      'Gem: luminous matte-faceted sea-glass / tide-frost crystal (#78b8b8 to #d4f0ee) set inside a weathered dark forged iron circular bezel with subtle verdigris tint.',
      CHROMA_BG,
    ].join('\n'),
  },
  {
    id: 'pip-beacon',
    ref: 'pip-ember.webp',
    aspect: '1:1',
    size: '1K',
    kind: 'pip',
    prompt: [
      SHARED_STYLE,
      'Create a single centered circular faceted gem pip directly matching the exact circular dark-iron bezel and faceted jewel geometry of the attached reference pip.',
      'Gem: warm glowing faceted lighthouse beacon-amber / hearth-ember crystal (#d95d39 to #f6c278) set inside a dark riveted sea-bronze bezel.',
      CHROMA_BG,
    ].join('\n'),
  },
  {
    id: 'pip-drowned',
    ref: 'pip-spent.webp',
    aspect: '1:1',
    size: '1K',
    kind: 'pip',
    prompt: [
      SHARED_STYLE,
      'Create a single centered circular faceted stone pip directly matching the exact circular dark-iron bezel and spent dull stone geometry of the attached reference pip.',
      'Gem: dark unlit wet sea-basalt faceted stone (#22292f to #38434a) set inside a weathered dark iron circular bezel — clearly spent/extinguished like a drowned lantern.',
      CHROMA_BG,
    ].join('\n'),
  },

  // ---- 7. Dividers & Flourishes ----
  {
    id: 'divider-beacon',
    ref: 'divider-lantern.webp',
    aspect: '21:9',
    size: '1K',
    kind: 'divider-tall',
    prompt: [
      SHARED_STYLE,
      'Create a wide horizontal symmetrical ornamental UI divider directly matching the exact composition, slim proportions, spear-tipped iron rod, and hanging central lantern of the attached reference divider.',
      'Design: a slender forged dark sea-iron rod with barbed harpoon-pointed tips at left and right, wrapped symmetrically in twisted dark iron anchor-chain and verdigris-patinated scrollwork, with a small hanging caged ship storm-lantern glowing with a warm golden-amber beacon flame behind solid warm-amber glass panes dead-center beneath the bar.',
      CHROMA_BG,
    ].join('\n'),
  },
  {
    id: 'divider-compass',
    ref: 'divider-sunwheel.webp',
    aspect: '21:9',
    size: '1K',
    kind: 'divider-flat',
    prompt: [
      SHARED_STYLE,
      'Create a wide horizontal symmetrical carved stone naval UI divider matching the slim tapered bar proportions of the attached Everwake reference divider, upgraded with unmistakable ship-helm and compass craft.',
      'Design: carved wet coastal basalt stone (#2a353c to #4c5e68) ending in sharp barbed harpoon-fluke stone tips at left and right, engraved with braided anchor-rope knotwork along the arms, with a detailed carved stone & aged verdigris-bronze 8-point Ship-Helm Compass Rose (with protruding helm spokes and a pale tide-glass center gem) in the exact center.',
      CHROMA_BG,
    ].join('\n'),
  },

  // ---- 8. Brand-New Naval Instruments & Ornaments ----
  {
    id: 'bell-finial',
    ref: 'lantern-finial.webp',
    aspect: '3:4',
    size: '1K',
    kind: 'ornament',
    prompt: [
      SHARED_STYLE,
      'Create a single upright hanging Nordic Ship Bell UI ornament matching the exact matte painterly brushwork, dark ink outline weight, and weathered forged-metal craft of the attached Everwake reference lantern.',
      'Design: a heavy cast sea-bronze & aged verdigris-patinated ship watch bell hanging from a small riveted dark forged-iron wall yoke ring at the top, engraved with a simple Nordic wave band near the rim, with an iron clapper and a short braided dark-hemp bell-rope knot hanging cleanly beneath.',
      CHROMA_BG,
    ].join('\n'),
  },
  {
    id: 'compass-rose',
    ref: 'divider-sunwheel.webp',
    aspect: '1:1',
    size: '1K',
    kind: 'compass',
    prompt: [
      SHARED_STYLE,
      'Create a single centered circular Mariner Compass Rose & Ship-Helm Wind Dial UI ornament matching the exact matte painterly carved-stone and forged-iron craft of the attached Everwake reference.',
      'Design: a symmetrical carved coastal basalt & weathered verdigris-bronze outer compass ring engraved with subtle degree ticks and Nordic knotwork, 8 sharp faceted cardinal and intercardinal compass points (alternating pale tide-glass steel and dark iron, with the top North point slightly taller and tipped in warm beacon-bronze), and a small faceted tide-glass boss in the dead center. No letters (no N/S/E/W text).',
      CHROMA_BG,
    ].join('\n'),
  },
  {
    id: 'anchor-seal',
    ref: 'medallion-stone.webp',
    aspect: '1:1',
    size: '1K',
    kind: 'ornament',
    prompt: [
      SHARED_STYLE,
      'Create a single centered Harbour Anchor & Rope Crest UI ornament matching the exact matte painterly carved-stone and forged-iron craft of the attached Everwake reference.',
      'Design: a rugged forged dark-iron Nordic ship anchor with weathered verdigris-bronze rivets and beveled flukes, wound symmetrically with a heavy dark braided iron anchor-chain and coiled rope, with a small glowing warm amber lantern-diamond set in the anchor crown.',
      CHROMA_BG,
    ].join('\n'),
  },
  {
    id: 'corner-cleat',
    ref: 'frame-basalt.webp',
    aspect: '1:1',
    size: '1K',
    kind: 'corner',
    prompt: [
      SHARED_STYLE,
      'Create a single L-shaped top-left UI corner flourish bracket matching the exact matte painterly forged-iron and verdigris-bronze craft of the attached Everwake reference corners.',
      'Design: an ornate yet rugged Nordic naval top-left corner plate in forged dark sea-iron and verdigris-bronze patina, featuring a riveted curved iron ship-bracket, a tiny coiled rope-cleat curl, and a small faceted tide-glass diamond stud right at the outer corner vertex, tapering cleanly along the top and left edges.',
      CHROMA_BG,
    ].join('\n'),
  },
];

async function loadApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const envPath = join(ROOT, '.env');
  if (!existsSync(envPath)) return null;
  const text = await readFile(envPath, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^GEMINI_API_KEY\s*=\s*(.*)$/.exec(line);
    if (m) return m[1].trim().replace(/^['"]|['"]$/g, '');
  }
  return null;
}

function extractImage(payload) {
  let found = null;
  const scanParts = (parts) => {
    if (!Array.isArray(parts)) return;
    for (const part of parts) {
      if (part?.type === 'image' && part.data) {
        found = { data: part.data, mimeType: part.mime_type || 'image/png' };
      }
    }
  };
  if (Array.isArray(payload?.steps)) {
    for (const step of payload.steps) scanParts(step?.content);
  }
  scanParts(payload?.outputs);
  return found;
}

async function generateOne({ apiKey, asset }) {
  const refPath = join(BASE_UI_DIR, asset.ref);
  const refBuf = await readFile(refPath);
  const input = [
    { type: 'image', data: refBuf.toString('base64'), mime_type: 'image/webp' },
    { type: 'text', text: asset.prompt },
  ];

  const body = {
    model: MODEL,
    input,
    response_format: {
      type: 'image',
      aspect_ratio: asset.aspect,
      image_size: asset.size,
      mime_type: 'image/png',
    },
    store: false,
  };

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'Content-Type': 'application/json',
      'Api-Revision': API_REVISION,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API ${res.status} for ${asset.id}: ${errText.slice(0, 400)}`);
  }

  const json = await res.json();
  const img = extractImage(json);
  if (!img) throw new Error(`No image returned for ${asset.id} (status=${json.status ?? 'unknown'})`);
  return img;
}

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const all = args.includes('--all');
  const dryRun = args.includes('--dry-run');
  const concurrencyIdx = args.indexOf('--concurrency');
  const concurrency = concurrencyIdx !== -1 ? Math.max(1, Number(args[concurrencyIdx + 1]) || 4) : 4;
  const ids = args.filter((a, i) => !a.startsWith('-') && (concurrencyIdx === -1 || i !== concurrencyIdx + 1));

  const targets = all ? ASSETS : ASSETS.filter((a) => ids.includes(a.id));
  if (targets.length === 0) {
    console.log('Usage: node tools/art/generate-ui-reach.mjs --all | <id...>');
    console.log('Available IDs:', ASSETS.map((a) => a.id).join(', '));
    return;
  }

  if (dryRun) {
    for (const a of targets) console.log(`\n=== ${a.id} (ref=${a.ref}, ${a.aspect}) ===\n${a.prompt}`);
    return;
  }

  const apiKey = await loadApiKey();
  if (!apiKey) {
    console.error('Missing GEMINI_API_KEY in environment or .env');
    process.exit(1);
  }

  await mkdir(RAW_DIR, { recursive: true });

  const queue = targets.filter((a) => {
    const outPath = join(RAW_DIR, `${a.id}.png`);
    if (existsSync(outPath) && !force) {
      console.log(`skip  ${a.id}`);
      return false;
    }
    return true;
  });

  let failed = 0;
  async function worker() {
    while (queue.length > 0) {
      const asset = queue.shift();
      const outPath = join(RAW_DIR, `${asset.id}.png`);
      try {
        console.log(`gen   ${asset.id} (ref: ${asset.ref})...`);
        const img = await generateOne({ apiKey, asset });
        await writeFile(outPath, Buffer.from(img.data, 'base64'));
        console.log(`saved tools/art/reach-raw/${asset.id}.png`);
      } catch (err) {
        failed++;
        console.error(`FAIL  ${asset.id}: ${err.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length || 1) }, worker));
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

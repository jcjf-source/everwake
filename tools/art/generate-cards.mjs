#!/usr/bin/env node
/**
 * Everwake Card Art Generator (Nano Banana / Gemini Interactions API)
 *
 * Generates 4:3 full-bleed faceted low-poly card illustrations matching
 * docs/CARD_ART_STYLE.md using the locked reference images in tools/art/refs/.
 * Zero npm dependencies (uses built-in Node.js fetch).
 *
 * Setup:
 *   Set GEMINI_API_KEY in your environment, or put GEMINI_API_KEY=... in .env
 *
 * Usage:
 *   node tools/art/generate-cards.mjs slash brace spark          # generate specific cards
 *   node tools/art/generate-cards.mjs --missing --limit 5        # next 5 cards without raster art
 *   node tools/art/generate-cards.mjs --dry-run slash spark      # preview prompts offline
 *   node tools/art/generate-cards.mjs --force rend               # regenerate existing art
 *   node tools/art/generate-cards.mjs --sync-manifest            # sync CARD_ART_IMAGES in src/ui/cardArt.js
 *
 * Options:
 *   --model <id>     Model id (default: gemini-nano-banana-2.1)
 *   --size <1K|2K>   Output resolution tier (default: 1K -> 1200x896 at 4:3)
 *   --limit <n>      Max cards to generate in one run
 *   --missing        Target all cards without an image in assets/cards/
 *   --force          Overwrite existing files in assets/cards/
 *   --dry-run        Print prompts and targets without calling the API
 *   --sync-manifest  Update CARD_ART_IMAGES in src/ui/cardArt.js from assets/cards/
 */
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BATTLE_CARD_IDS, BATTLE_CARDS } from '../../src/data/battleCards.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const REFS_DIR = join(ROOT, 'tools', 'art', 'refs');
const OUT_DIR = join(ROOT, 'assets', 'cards');
const PROMPTS_FILE = join(ROOT, 'tools', 'art', 'prompts.json');
const CARD_ART_JS = join(ROOT, 'src', 'ui', 'cardArt.js');

const API_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const API_REVISION = '2026-05-20';
const REF_FILES = ['rend.jpg', 'hollowLight.jpg', 'standLikeStone.jpg'];

/** Load GEMINI_API_KEY from env or a gitignored .env file in repo root. */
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

/** Pick the Everwake mood tint for a card based on its gameplay role. */
function moodFor(card) {
  if (card.school === 'magic' || card.attack?.spell) {
    if (card.burn || card.burst === 'burn') {
      return 'smoky twilight indigo-umber mist (#3a2228) with restrained ember amber (#e46a26) and pale lavender-gold (#cfc6ff) arcane sparks';
    }
    return 'dark twilight indigo-violet mist (#4a2a5e to #7a4a96) with eerie pale lavender (#cfc6ff) and muted antique gold (#c9a95c) light';
  }
  if (card.burn) {
    return 'smoky charcoal-umber mist with restrained ember amber (#e46a26) and warm gold sparks';
  }
  if (card.heal || card.mend) {
    return 'deep pine and moss shadow (#2f4034 to #4d6853) with muted sage-leaf (#74b04e) and warm lantern gold (#c9a95c)';
  }
  if (card.block || card.ward || card.doubleBlock) {
    return 'deep desaturated slate-blue fog (#263c4d to #3f5d75) with weathered moss-stone and muted iron accents';
  }
  if (card.dodge || card.fleeAnywhere) {
    return 'cool twilight slate-violet mist (#3d3a55 to #5b577c) with pale ghostly motion trails';
  }
  if (card.attack || card.bleed) {
    return 'dark rust-crimson mist (#5f2a20 to #8a4033) with weathered steel and muted crimson accents';
  }
  return 'deep mossy slate fog (#2f4034 to #3f5243) with warm parchment highlights and antique gold (#c9a95c) accents';
}

/** Build a strict Style A prompt for a given card. */
function buildPrompt(card, customScene) {
  const mood = moodFor(card);
  const scene = customScene
    || `An evocative symbolic low-poly diorama depicting the combat action "${card.name}" (${card.about}), featuring weathered wilderness gear, the hooded moss-cloaked wanderer or ancient stone ruins as appropriate, with a clear, unmistakable focal silhouette.`;

  return [
    '4:3 landscape full-bleed card art illustration, no text, no letters, no numbers, no borders, no card frame, no UI.',
    'Match the exact faceted low-poly atmospheric diorama art style of the attached reference images:',
    'crisp flat-shaded geometric low-poly facets, matte finish (no glossy plastic), dramatic directional key light from the upper-left,',
    'deep faceted shadows, soft atmospheric fog, subtle rim lighting, quiet mysterious slightly melancholic dark-fantasy tone.',
    `Palette: deep ink (#0d1412), dark slate (#18211d), moss green (#3f5243), weathered steel, muted antique gold (#c9a95c), and ${mood}.`,
    'Composition: keep the primary subject and silhouette bold, centered, and readable in the upper 75% of the frame, with a darker simpler lower 25% so a bottom title banner never obscures the focal point.',
    `Subject ("${card.name}" — ${card.about}): ${scene}`,
  ].join('\n');
}

/** Extract the last generated base64 image from an Interactions API response. */
function extractImage(payload) {
  let found = null;
  const scanParts = (parts) => {
    if (!Array.isArray(parts)) return;
    for (const part of parts) {
      if (part?.type === 'image' && part.data) {
        found = { data: part.data, mimeType: part.mime_type || 'image/jpeg' };
      }
    }
  };
  if (Array.isArray(payload?.steps)) {
    for (const step of payload.steps) scanParts(step?.content);
  }
  scanParts(payload?.outputs);
  return found;
}

/** Call Nano Banana via the Gemini Interactions REST API. */
async function generateImage({ apiKey, model, size, prompt, refInputs }) {
  const body = {
    model,
    input: [
      ...refInputs,
      { type: 'text', text: prompt },
    ],
    response_format: {
      type: 'image',
      aspect_ratio: '4:3',
      image_size: size,
      mime_type: 'image/jpeg',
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
    throw new Error(`Gemini API ${res.status}: ${errText}`);
  }

  const json = await res.json();
  const img = extractImage(json);
  if (!img) {
    throw new Error(`No image returned in response (status=${json.status ?? 'unknown'})`);
  }
  return img;
}

/** Sync CARD_ART_IMAGES in src/ui/cardArt.js with all files present in assets/cards/. */
async function syncManifest() {
  await mkdir(OUT_DIR, { recursive: true });
  const files = (await readdir(OUT_DIR))
    .filter((f) => ['.jpg', '.jpeg', '.png', '.webp'].includes(extname(f).toLowerCase()))
    .sort();
  const validIds = new Set(BATTLE_CARD_IDS);
  const entries = [];
  for (const file of files) {
    const id = file.slice(0, -extname(file).length);
    if (!validIds.has(id)) continue;
    entries.push(`  ${id}: '${file}',`);
  }

  const src = await readFile(CARD_ART_JS, 'utf8');
  const blockRe = /export const CARD_ART_IMAGES = Object\.freeze\(\{[\s\S]*?\}\);/;
  if (!blockRe.test(src)) {
    throw new Error('Could not find CARD_ART_IMAGES block in src/ui/cardArt.js');
  }
  const replacement = `export const CARD_ART_IMAGES = Object.freeze({\n${entries.join('\n')}\n});`;
  await writeFile(CARD_ART_JS, src.replace(blockRe, replacement), 'utf8');
  console.log(`Synced CARD_ART_IMAGES (${entries.length} cards) in src/ui/cardArt.js.`);
}

function parseArgs(argv) {
  const opts = {
    model: 'gemini-nano-banana-2.1',
    size: '1K',
    limit: Infinity,
    missing: false,
    force: false,
    dryRun: false,
    syncManifest: false,
    ids: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--model') opts.model = argv[++i];
    else if (a === '--size') opts.size = argv[++i];
    else if (a === '--limit') opts.limit = Number(argv[++i]);
    else if (a === '--missing') opts.missing = true;
    else if (a === '--force') opts.force = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--sync-manifest') opts.syncManifest = true;
    else if (a === '--help' || a === '-h') {
      console.log('Usage: node tools/art/generate-cards.mjs [cardIds...] [--missing] [--limit N] [--force] [--dry-run] [--model ID] [--size 1K|2K] [--sync-manifest]');
      process.exit(0);
    } else if (a.startsWith('-')) {
      throw new Error(`Unknown flag: ${a}`);
    } else {
      opts.ids.push(a);
    }
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  await mkdir(OUT_DIR, { recursive: true });

  if (opts.syncManifest && !opts.missing && opts.ids.length === 0) {
    await syncManifest();
    return;
  }

  let targets = opts.ids;
  if (opts.missing) {
    targets = BATTLE_CARD_IDS.filter((id) => !existsSync(join(OUT_DIR, `${id}.jpg`)) && !existsSync(join(OUT_DIR, `${id}.webp`)));
  }
  if (targets.length === 0) {
    console.log('No target cards specified. Pass card IDs (e.g. `slash brace spark`), `--missing`, or `--sync-manifest`.');
    return;
  }

  for (const id of targets) {
    if (!BATTLE_CARDS[id]) throw new Error(`Unknown battle card id: "${id}"`);
  }
  targets = targets.slice(0, opts.limit);

  const customPrompts = existsSync(PROMPTS_FILE) ? JSON.parse(await readFile(PROMPTS_FILE, 'utf8')) : {};

  if (opts.dryRun) {
    for (const id of targets) {
      const card = BATTLE_CARDS[id];
      console.log(`\n=== ${id} (${card.name}) -> assets/cards/${id}.jpg ===`);
      console.log(buildPrompt(card, customPrompts[id]));
    }
    return;
  }

  const apiKey = await loadApiKey();
  if (!apiKey) {
    console.error('Missing GEMINI_API_KEY. Set it in your environment or in a local .env file.');
    process.exit(1);
  }

  const refInputs = [];
  for (const file of REF_FILES) {
    const p = join(REFS_DIR, file);
    if (!existsSync(p)) continue;
    const buf = await readFile(p);
    refInputs.push({ type: 'image', data: buf.toString('base64'), mime_type: 'image/jpeg' });
  }
  if (refInputs.length === 0) {
    console.warn('Warning: no style reference images found in tools/art/refs/.');
  }

  let generated = 0;
  for (const id of targets) {
    const outPath = join(OUT_DIR, `${id}.jpg`);
    if (existsSync(outPath) && !opts.force) {
      console.log(`skip  ${id} (already exists; pass --force to overwrite)`);
      continue;
    }
    const card = BATTLE_CARDS[id];
    const prompt = buildPrompt(card, customPrompts[id]);
    process.stdout.write(`gen   ${id} (${card.name})... `);
    const img = await generateImage({ apiKey, model: opts.model, size: opts.size, prompt, refInputs });
    const ext = img.mimeType === 'image/png' ? '.png' : img.mimeType === 'image/webp' ? '.webp' : '.jpg';
    const finalPath = join(OUT_DIR, `${id}${ext}`);
    await writeFile(finalPath, Buffer.from(img.data, 'base64'));
    generated++;
    console.log(`saved assets/cards/${id}${ext}`);
  }

  if (generated > 0 || opts.syncManifest) {
    await syncManifest();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

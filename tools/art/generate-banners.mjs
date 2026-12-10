#!/usr/bin/env node
/**
 * Everwake Event Site Banner Generator (Nano Banana / Gemini Interactions API)
 *
 * Generates 16:9 wide full-bleed faceted low-poly atmospheric diorama banners
 * matching docs/CARD_ART_STYLE.md using the locked reference images in tools/art/refs/.
 * Zero npm dependencies (uses built-in Node.js fetch).
 *
 * Usage:
 *   node tools/art/generate-banners.mjs --missing
 *   node tools/art/generate-banners.mjs chest ruins camp
 *   node tools/art/generate-banners.mjs --dry-run --missing
 */
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENE_KINDS } from '../../src/render/sceneArt.js';
import { EVENTS } from '../../src/data/events.js';
import { ROOM_ART_IMAGES } from '../../src/ui/iconArt.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const REFS_DIR = join(ROOT, 'tools', 'art', 'refs');
const OUT_DIR = join(ROOT, 'assets', 'banners');
const PROMPTS_FILE = join(ROOT, 'tools', 'art', 'banner-prompts.json');
const SCENE_BANNER_JS = join(ROOT, 'src', 'ui', 'sceneBanner.js');

const API_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const API_REVISION = '2026-05-20';
const REF_FILES = ['hollowLight.jpg', 'standLikeStone.jpg', 'rend.jpg'];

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

function buildPrompt(id, customScene) {
  const ev = EVENTS.byId[id];
  const label = ev ? `"${ev.title}" — ${ev.hint}` : `"${id}"`;
  const scene = customScene || `An evocative northern-wilderness dark-fantasy scene of ${label}.`;
  return [
    '16:9 widescreen full-bleed environmental landscape illustration, no text, no letters, no numbers, no borders, no frames, no UI.',
    'Match the exact faceted low-poly atmospheric diorama art style of the attached reference images:',
    'crisp flat-shaded geometric low-poly facets, matte finish (no glossy plastic, no photorealism), dramatic directional key light from the upper-left,',
    'deep faceted shadows, soft atmospheric fog separating foreground and background, subtle rim lighting, quiet mysterious slightly melancholic dark-fantasy northern-wilderness tone.',
    'Palette: deep ink (#0d1412), dark slate (#18211d), moss green (#3f5243), fog grey-green (#a3afa8), weathered stone, muted antique gold (#c9a95c), desaturated slate blue (#263c4d), restrained warm ember where lit, and faint pale lavender (#cfc6ff) only where arcane.',
    'Composition: place the main focal subject cleanly in the upper-middle band (between 18% and 62% from the top) with moody misty sky/trees above and a darker simpler atmospheric foreground across the lower 35% where overlaid text and buttons sit.',
    `Subject (${label}): ${scene}`,
  ].join('\n');
}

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

async function generateImage({ apiKey, model, size, prompt, refInputs }) {
  const body = {
    model,
    input: [...refInputs, { type: 'text', text: prompt }],
    response_format: {
      type: 'image',
      aspect_ratio: '16:9',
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
  if (!img) throw new Error(`No image returned (status=${json.status ?? 'unknown'})`);
  return img;
}

async function syncManifest() {
  await mkdir(OUT_DIR, { recursive: true });
  const files = (await readdir(OUT_DIR))
    .filter((f) => ['.jpg', '.jpeg', '.png', '.webp'].includes(extname(f).toLowerCase()))
    .sort();
  const siteSet = new Set(SCENE_KINDS);
  const entries = [];
  for (const file of files) {
    const id = file.slice(0, -extname(file).length);
    if (siteSet.has(id) || !EVENTS.byId[id]) continue;
    entries.push(`  ${id}: '${file}',`);
  }
  const src = await readFile(SCENE_BANNER_JS, 'utf8');
  const blockRe = /export const EVENT_BANNER_IMAGES = Object\.freeze\(\{[\s\S]*?\}\);/;
  if (!blockRe.test(src)) throw new Error('Could not find EVENT_BANNER_IMAGES in src/ui/sceneBanner.js');
  const replacement = entries.length
    ? `export const EVENT_BANNER_IMAGES = Object.freeze({\n${entries.join('\n')}\n});`
    : 'export const EVENT_BANNER_IMAGES = Object.freeze({});';
  await writeFile(SCENE_BANNER_JS, src.replace(blockRe, replacement), 'utf8');
  console.log(`Synced EVENT_BANNER_IMAGES (${entries.length} events) in src/ui/sceneBanner.js.`);
}

function parseArgs(argv) {
  const opts = { model: 'gemini-nano-banana-2.1', size: '1K', limit: Infinity, missing: false, travel: false, remaining: false, force: false, dryRun: false, syncManifest: false, concurrency: 3, ids: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--model') opts.model = argv[++i];
    else if (a === '--size') opts.size = argv[++i];
    else if (a === '--limit') opts.limit = Number(argv[++i]);
    else if (a === '--concurrency') opts.concurrency = Math.max(1, Number(argv[++i]));
    else if (a === '--missing') opts.missing = true;
    else if (a === '--travel') opts.travel = true;
    else if (a === '--remaining') opts.remaining = true;
    else if (a === '--force') opts.force = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--sync-manifest') opts.syncManifest = true;
    else if (a.startsWith('-')) throw new Error(`Unknown flag: ${a}`);
    else opts.ids.push(a);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  await mkdir(OUT_DIR, { recursive: true });

  if (opts.syncManifest && !opts.missing && !opts.travel && !opts.remaining && opts.ids.length === 0) {
    await syncManifest();
    return;
  }

  let targets = opts.ids;
  if (opts.remaining) {
    targets = Object.values(EVENTS.byId)
      .filter((e) => !ROOM_ART_IMAGES[e.id] && !existsSync(join(OUT_DIR, `${e.id}.webp`)) && !existsSync(join(OUT_DIR, `${e.id}.jpg`)))
      .map((e) => e.id);
  } else if (opts.travel) {
    targets = Object.values(EVENTS.byId).filter((e) => e.sites.includes('travel')).map((e) => e.id);
  } else if (opts.missing) {
    targets = SCENE_KINDS.filter((id) => !existsSync(join(OUT_DIR, `${id}.webp`)) && !existsSync(join(OUT_DIR, `${id}.jpg`)));
  }
  if (targets.length === 0) {
    console.log('No target banners specified (or all already exist).');
    return;
  }
  for (const id of targets) {
    if (!SCENE_KINDS.includes(id) && !EVENTS.byId[id]) throw new Error(`Unknown scene kind or event id: "${id}"`);
  }
  targets = targets.slice(0, opts.limit);

  const customPrompts = existsSync(PROMPTS_FILE) ? JSON.parse(await readFile(PROMPTS_FILE, 'utf8')) : {};
  if (opts.dryRun) {
    for (const id of targets) {
      console.log(`\n=== ${id} ===\n${buildPrompt(id, customPrompts[id])}`);
    }
    return;
  }

  const apiKey = await loadApiKey();
  if (!apiKey) {
    console.error('Missing GEMINI_API_KEY.');
    process.exit(1);
  }

  const refInputs = [];
  for (const file of REF_FILES) {
    const p = join(REFS_DIR, file);
    if (!existsSync(p)) continue;
    refInputs.push({ type: 'image', data: (await readFile(p)).toString('base64'), mime_type: 'image/jpeg' });
  }

  const queue = targets.filter((id) => {
    const exists = existsSync(join(OUT_DIR, `${id}.webp`)) || existsSync(join(OUT_DIR, `${id}.jpg`));
    if (exists && !opts.force) {
      console.log(`skip  ${id}`);
      return false;
    }
    return true;
  });

  let idx = 0;
  let generated = 0;
  const worker = async () => {
    while (idx < queue.length) {
      const id = queue[idx++];
      const prompt = buildPrompt(id, customPrompts[id]);
      console.log(`gen   ${id}...`);
      const img = await generateImage({ apiKey, model: opts.model, size: opts.size, prompt, refInputs });
      const ext = img.mimeType === 'image/png' ? '.png' : img.mimeType === 'image/webp' ? '.webp' : '.jpg';
      await writeFile(join(OUT_DIR, `${id}${ext}`), Buffer.from(img.data, 'base64'));
      generated++;
      console.log(`saved assets/banners/${id}${ext}`);
    }
  };

  await Promise.all(Array.from({ length: Math.min(opts.concurrency, queue.length) }, worker));
  console.log(`Done. Generated ${generated} banners.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

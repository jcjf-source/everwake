/**
 * Asset preloader for mobile reliability: gathers all 2D art URLs and
 * sound-effect / field-ambience URLs from their canonical manifests and
 * downloads them in a concurrency-limited pool with stall timeouts and
 * automatic retries, warming the browser's HTTP cache without retaining
 * decoded bitmaps in memory.
 */
import { CARD_ART_IMAGES, WEAPON_ART_IMAGES } from '../ui/cardArt.js';
import { ICON_ART_IMAGES, ROOM_ART_IMAGES } from '../ui/iconArt.js';
import { TROPHY_ART_IMAGES } from '../ui/trophyArt.js';
import { EVENT_BANNER_IMAGES } from '../ui/sceneBanner.js';
import { SCENE_KINDS } from '../render/sceneArt.js';
import { COUNTRIES } from '../data/countries.js';
import { SAMPLE_SOUNDS } from '../audio/sfx.js';

const LOOT_FILES = Object.freeze([
  'strongbox-shut.webp',
  'strongbox-open.webp',
  'reliquary-shut.webp',
  'reliquary-open.webp',
]);

const SANCTUARY_FILES = Object.freeze([
  'sanctuary.webp',
  'clearing.webp',
]);

const FIELD_AUDIO_FILES = Object.freeze([
  'birds.mp3',
  'wind.mp3',
]);

const assetUrl = (rel) => new URL(rel, import.meta.url).href;

/** Every illustrated 2D art URL used by the game, deduplicated. */
export function artUrls() {
  const urls = new Set();
  for (const file of Object.values(CARD_ART_IMAGES)) urls.add(assetUrl(`../../assets/cards/${file}`));
  for (const file of Object.values(WEAPON_ART_IMAGES)) urls.add(assetUrl(`../../assets/cards/${file}`));
  for (const file of Object.values(ICON_ART_IMAGES)) urls.add(assetUrl(`../../assets/icons/${file}`));
  for (const file of Object.values(TROPHY_ART_IMAGES)) urls.add(assetUrl(`../../assets/icons/${file}`));
  for (const file of Object.values(ROOM_ART_IMAGES)) urls.add(assetUrl(`../../assets/rooms/${file}`));
  for (const file of Object.values(EVENT_BANNER_IMAGES)) urls.add(assetUrl(`../../assets/banners/${file}`));
  for (const kind of SCENE_KINDS) urls.add(assetUrl(`../../assets/banners/${kind}.webp`));
  for (const country of COUNTRIES) urls.add(assetUrl(`../../assets/lands/${country.id}.webp`));
  for (const file of LOOT_FILES) urls.add(assetUrl(`../../assets/loot/${file}`));
  for (const file of SANCTUARY_FILES) urls.add(assetUrl(`../../assets/sanctuary/${file}`));
  return [...urls];
}

/** Sound effects and field ambience URLs (lightweight; full music tracks stream on demand). */
export function audioUrls() {
  const urls = new Set();
  for (const file of Object.values(SAMPLE_SOUNDS)) urls.add(assetUrl(`../audio/${file}`));
  for (const file of FIELD_AUDIO_FILES) urls.add(assetUrl(`../audio/field/${file}`));
  return [...urls];
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Fetch one URL and drain its body into the HTTP cache, retrying transient failures and stalls. */
async function fetchWithRetry(url, { fetchImpl, timeoutMs, retries, backoffMs }) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = timeoutMs > 0 && ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetchImpl(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (typeof res.arrayBuffer === 'function') await res.arrayBuffer();
      if (timer) clearTimeout(timer);
      return true;
    } catch {
      if (timer) clearTimeout(timer);
      if (attempt < retries) await wait(backoffMs * (1 << attempt));
    }
  }
  return false;
}

/**
 * Preload `urls` with bounded concurrency, per-request timeout, and retries.
 * Never throws; returns `{ loaded, failed, total, failedUrls }`.
 */
export async function preloadBatch(urls, {
  concurrency = 6,
  timeoutMs = 15000,
  retries = 2,
  backoffMs = 500,
  fetchImpl = globalThis.fetch,
  onProgress = null,
} = {}) {
  const list = [...urls];
  const total = list.length;
  if (total === 0 || typeof fetchImpl !== 'function') {
    onProgress?.({ loaded: total, failed: 0, total, ratio: 1 });
    return { loaded: total, failed: 0, total, failedUrls: [] };
  }
  let next = 0;
  let loaded = 0;
  const failedUrls = [];

  const worker = async () => {
    while (next < total) {
      const url = list[next++];
      const ok = await fetchWithRetry(url, { fetchImpl, timeoutMs, retries, backoffMs });
      if (ok) loaded++;
      else failedUrls.push(url);
      onProgress?.({ loaded, failed: failedUrls.length, total, ratio: (loaded + failedUrls.length) / total });
    }
  };

  const count = Math.max(1, Math.min(concurrency, total));
  await Promise.all(Array.from({ length: count }, worker));
  return { loaded, failed: failedUrls.length, total, failedUrls };
}

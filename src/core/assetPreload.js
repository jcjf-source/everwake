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
import { hashString } from './rng.js';

const assetUrl = (rel) => new URL(`../../assets/${rel}`, import.meta.url).href;
const soundUrl = (rel) => new URL(`../audio/${rel}`, import.meta.url).href;

/** Every illustrated 2D art URL used by the game, deduplicated. */
export function artUrls() {
  const webp = (names) => names.map((name) => `${name}.webp`);
  const art = [
    ['cards', CARD_ART_IMAGES], ['cards', WEAPON_ART_IMAGES], ['icons', ICON_ART_IMAGES], ['icons', TROPHY_ART_IMAGES],
    ['rooms', ROOM_ART_IMAGES], ['banners', EVENT_BANNER_IMAGES], ['banners', webp([...SCENE_KINDS])],
    ['lands', webp(COUNTRIES.map((c) => c.id))], ['loot', webp(['strongbox-shut', 'strongbox-open', 'reliquary-shut', 'reliquary-open'])],
    ['sanctuary', webp(['sanctuary', 'clearing'])],
  ];
  return [...new Set(art.flatMap(([folder, files]) => Object.values(files).map((file) => assetUrl(`${folder}/${file}`))))];
}

/** Sound effects and field ambience URLs (lightweight; full music tracks stream on demand). */
export const audioUrls = () => [...new Set([...Object.values(SAMPLE_SOUNDS), ...['birds', 'wind'].map((name) => `field/${name}.mp3`)].map(soundUrl))];

/** Where a browser keeps a mark of the art it has had in full: another list of art, or another address, has another mark. */
export const ART_KEY = 'everwake-art';
const markOf = (urls) => hashString(urls.join(' ')).toString(36);

/**
 * Has all of `urls` come to this browser on an earlier visit? Then the game need not wait while the host is asked about
 * each again (every ten minutes, on GitHub Pages). One the browser has dropped since is fetched when it is shown.
 * @param {{ getItem: (k: string) => string | null } | null} storage
 */
export function artCame(storage, urls) {
  try { return storage?.getItem(ART_KEY) === markOf(urls); } catch { return false; }
}
/** All of it has. */
export function noteArt(storage, urls) {
  try { storage?.setItem(ART_KEY, markOf(urls)); } catch { /* full or blocked: waited for next time too */ }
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

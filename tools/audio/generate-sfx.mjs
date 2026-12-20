#!/usr/bin/env node
/**
 * Everwake AAA SFX Generator (Gemini Omni 1.2 Flash + FFmpeg)
 *
 * Generates short 3s 360p video clips with native synchronized sound design via
 * the Gemini Interactions API, extracts and trims the audio track to the exact
 * transient onset, normalizes loudness, and encodes stereo 44.1 kHz 128 kbps MP3
 * files into `src/audio/sfx/<id>.mp3`.
 *
 * Zero npm dependencies (uses built-in Node.js fetch + local ffmpeg).
 *
 * Usage:
 *   node tools/audio/generate-sfx.mjs fire
 *   node tools/audio/generate-sfx.mjs --concurrency 3 arcane lightning sleep burn
 *   node tools/audio/generate-sfx.mjs --reprocess fire
 *   node tools/audio/generate-sfx.mjs --force lordRise
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const runFile = promisify(execFile);

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PROMPTS_FILE = join(ROOT, 'tools', 'audio', 'sfx-prompts.json');
const OUT_DIR = join(ROOT, 'src', 'audio', 'sfx');
const DEFAULT_RAW_DIR = 'C:\\Users\\James\\.gemini\\antigravity\\brain\\6f475913-fcf5-4c95-875b-d378d089ae07\\scratch\\sfx-raw';
const RAW_DIR = process.env.SFX_RAW_DIR || DEFAULT_RAW_DIR;
const FFMPEG = process.env.FFMPEG || 'C:\\Program Files\\Virtual Desktop Streamer\\ffmpeg.exe';

const API_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const API_REVISION = '2026-05-20';
const DEFAULT_MODEL = 'gemini-omni-1.2-flash';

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

function extractVideo(payload) {
  let found = null;
  const scanParts = (parts) => {
    if (!Array.isArray(parts)) return;
    for (const part of parts) {
      if (part?.type === 'video' && (part.uri || part.data)) {
        found = { uri: part.uri || null, data: part.data || null, mimeType: part.mime_type || 'video/mp4' };
      }
    }
  };
  if (Array.isArray(payload?.steps)) {
    for (const step of payload.steps) scanParts(step?.content);
  }
  scanParts(payload?.outputs);
  return found;
}

function toDownloadUrl(uri) {
  if (!uri) return null;
  if (uri.startsWith('files/')) {
    return `https://generativelanguage.googleapis.com/v1beta/${uri}:download?alt=media`;
  }
  if (uri.includes('generativelanguage.googleapis.com') && uri.includes('/files/') && !uri.includes('alt=media')) {
    const base = uri.split('?')[0];
    if (base.endsWith(':download')) return `${base}?alt=media`;
    return `${base}:download?alt=media`;
  }
  return uri;
}

async function generateRawVideo({ apiKey, model, prompt, rawPath, duration = '3s' }) {
  const body = {
    model,
    input: [{ type: 'text', text: prompt }],
    response_format: {
      type: 'video',
      delivery: 'uri',
      aspect_ratio: '16:9',
      duration,
      resolution: '360p',
    },
    store: true,
  };

  let res;
  let lastErrText = '';
  for (let attempt = 0; attempt < 6; attempt++) {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'Content-Type': 'application/json',
        'Api-Revision': API_REVISION,
      },
      body: JSON.stringify(body),
    });
    if (res.status !== 429) break;
    lastErrText = await res.text();
    if (/per day|daily|RPD/i.test(lastErrText)) {
      throw new Error(`Gemini API 429 (daily quota): ${lastErrText.slice(0, 600)}`);
    }
    const waitSec = Math.min(70, Math.max(15, Number(/retry in\s+(\d+)s/i.exec(lastErrText)?.[1] ?? 35) + 3));
    console.log(`429 rate limit (${lastErrText.slice(0, 140).replace(/\s+/g, ' ')}), waiting ${waitSec}s...`);
    await new Promise((r) => setTimeout(r, waitSec * 1000));
  }

  if (!res.ok) {
    const errText = res.status === 429 ? lastErrText : await res.text();
    throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 600)}`);
  }

  let json = await res.json();
  // If async/in-progress, poll until completed.
  let polls = 0;
  while ((json.status === 'queued' || json.status === 'in_progress') && json.id && polls < 60) {
    polls++;
    await new Promise((r) => setTimeout(r, 3000));
    const pollRes = await fetch(`${API_URL}/${json.id}`, {
      headers: { 'x-goog-api-key': apiKey, 'Api-Revision': API_REVISION },
    });
    if (!pollRes.ok) throw new Error(`Poll failed ${pollRes.status}`);
    json = await pollRes.json();
  }

  const video = extractVideo(json);
  if (!video) {
    const summary = JSON.stringify({ status: json.status, keys: Object.keys(json), stepsCount: json.steps?.length, outputsCount: json.outputs?.length });
    throw new Error(`No video output returned (${summary})`);
  }

  if (video.data) {
    await writeFile(rawPath, Buffer.from(video.data, 'base64'));
    return;
  }

  const downloadUrl = toDownloadUrl(video.uri);
  const dlRes = await fetch(downloadUrl, {
    headers: { 'x-goog-api-key': apiKey },
    redirect: 'follow',
  });
  if (!dlRes.ok) {
    const errText = await dlRes.text();
    throw new Error(`Video download failed ${dlRes.status}: ${errText.slice(0, 400)}`);
  }
  const buf = Buffer.from(await dlRes.arrayBuffer());
  await writeFile(rawPath, buf);
}

async function processAudio({ rawPath, outPath, maxDur = 1.5, fadeOut = 0.25, startOffset = 0, threshold = '-42dB', tempo = 1, tailPad = 0, tailEcho = null }) {
  const fadeStart = Math.max(0.05, maxDur - fadeOut).toFixed(3);
  const trimFilters = [
    ...(startOffset > 0 ? [`atrim=start=${startOffset.toFixed(3)},asetpts=PTS-STARTPTS`] : []),
    `silenceremove=start_periods=1:start_duration=0:start_threshold=${threshold}`,
    ...(tempo && tempo !== 1 ? [`atempo=${tempo}`] : []),
    ...(tailPad > 0 ? [`apad=pad_dur=${tailPad}`] : []),
    ...(tailEcho ? [`aecho=${tailEcho}`] : []),
    `atrim=0:${maxDur.toFixed(3)}`,
    'asetpts=PTS-STARTPTS',
    'afade=t=in:st=0:d=0.005',
    `afade=t=out:st=${fadeStart}:d=${fadeOut.toFixed(3)}`,
  ].join(',');

  // Pass 1: measure trimmed clip's exact mean and peak dB (avoids FFmpeg 4.4 single-pass loudnorm attenuation bug).
  const { stderr } = await runFile(FFMPEG, [
    '-i', rawPath, '-vn', '-af', `${trimFilters},volumedetect`, '-f', 'null', process.platform === 'win32' ? 'NUL' : '/dev/null',
  ]);
  const meanMatch = /mean_volume:\s*([-\d.]+)\s*dB/.exec(stderr);
  const maxMatch = /max_volume:\s*([-\d.]+)\s*dB/.exec(stderr);
  const meanDb = meanMatch ? Number(meanMatch[1]) : -18;
  const maxDb = maxMatch ? Number(maxMatch[1]) : -3;
  // Target -16 dB mean, allowing gentle soft limiting for sparse crackle transients (e.g. burn).
  const gainDb = Math.max(-12, Math.min(20, -16 - meanDb));
  const needsLimit = maxDb + gainDb > -1.5;
  const finalFilters = [
    trimFilters,
    `volume=${gainDb.toFixed(2)}dB`,
    ...(needsLimit ? ['alimiter=limit=0.84:attack=2:release=40:level=false'] : []),
  ].join(',');

  await runFile(FFMPEG, [
    '-y',
    '-i', rawPath,
    '-vn',
    '-af', finalFilters,
    '-ar', '44100',
    '-ac', '2',
    '-c:a', 'libmp3lame',
    '-b:a', '128k',
    outPath,
  ]);
}

function parseArgs(argv) {
  const opts = { model: DEFAULT_MODEL, force: false, reprocess: false, concurrency: 3, ids: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--model') opts.model = argv[++i];
    else if (a === '--concurrency') opts.concurrency = Math.max(1, Number(argv[++i]));
    else if (a === '--force') opts.force = true;
    else if (a === '--reprocess') opts.reprocess = true;
    else if (a.startsWith('-')) throw new Error(`Unknown flag: ${a}`);
    else opts.ids.push(a);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const specs = JSON.parse(await readFile(PROMPTS_FILE, 'utf8'));
  const targets = opts.ids.length ? opts.ids : Object.keys(specs);
  for (const id of targets) {
    if (!specs[id]) throw new Error(`Unknown SFX id: "${id}"`);
  }

  await mkdir(OUT_DIR, { recursive: true });
  await mkdir(RAW_DIR, { recursive: true });

  const apiKey = opts.reprocess ? null : await loadApiKey();
  if (!opts.reprocess && !apiKey) {
    console.error('Missing GEMINI_API_KEY.');
    process.exit(1);
  }

  let idx = 0;
  let done = 0;
  const worker = async () => {
    while (idx < targets.length) {
      const id = targets[idx++];
      const spec = specs[id];
      const rawPath = join(RAW_DIR, `${id}.mp4`);
      const outPath = join(OUT_DIR, `${id}.mp3`);

      if (opts.reprocess) {
        if (!existsSync(rawPath)) {
          console.error(`skip  ${id} (no raw mp4 at ${rawPath})`);
          continue;
        }
        console.log(`trim  ${id}...`);
      } else {
        if (existsSync(outPath) && !opts.force) {
          console.log(`skip  ${id} (exists)`);
          continue;
        }
        console.log(`gen   ${id}...`);
        await generateRawVideo({ apiKey, model: opts.model, prompt: spec.prompt, rawPath, duration: spec.genDur ?? '3s' });
        console.log(`trim  ${id}...`);
      }

      await processAudio({
        rawPath,
        outPath,
        maxDur: spec.maxDur,
        fadeOut: spec.fadeOut,
        startOffset: spec.startOffset ?? 0,
        threshold: spec.threshold ?? '-42dB',
        tempo: spec.tempo ?? 1,
        tailPad: spec.tailPad ?? 0,
        tailEcho: spec.tailEcho ?? null,
      });
      done++;
      console.log(`saved src/audio/sfx/${id}.mp3`);
    }
  };

  await Promise.all(Array.from({ length: Math.min(opts.concurrency, targets.length) }, worker));
  console.log(`Done. Processed ${done} SFX.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

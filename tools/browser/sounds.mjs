/**
 * How loud every sound effect is. Each sound in audio/sfx.js is rendered off
 * line in headless Chrome (an OfflineAudioContext: nothing is played) and its
 * peak, its loudness over the part that sounds, and its length are printed,
 * so a new sound can be set against the ones already there without ears:
 * a footstep should sit well under a blow, and nothing should clip.
 *
 * Usage: node tools/browser/sounds.mjs [name ...]
 *
 * Peak and RMS are in dB below full scale, at the synth's own master gain and
 * the volume slider at its top. They say how loud, not how it sounds.
 */
import { startSession } from './cdp.mjs';

const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const s = await startSession();
try {
  // Any page of the dev server will do: the synth is imported from it by itself.
  await s.send('Page.navigate', { url: s.appUrl });
  await s.wait(500);
  const rows = await s.ev(`(async () => {
    const { createSfx, SOUND_NAMES } = await import('${s.appUrl}src/audio/sfx.js');
    const RATE = 44100, SECONDS = 5;
    const rows = [];
    for (const name of SOUND_NAMES) {
      for (const variant of name === 'band' ? [1, 2, 3, 4] : name === 'nook' ? [0, 1] : [0]) {
        const ctx = new OfflineAudioContext(1, RATE * SECONDS, RATE);
        const sfx = createSfx({ context: ctx });
        await sfx.ready();
        sfx.play(name, 0, variant);
        const d = (await ctx.startRendering()).getChannelData(0);
        let peak = 0, last = 0, first = -1;
        for (let i = 0; i < d.length; i++) {
          const a = Math.abs(d[i]);
          if (a > peak) peak = a;
          if (a > 0.001) { last = i; if (first < 0) first = i; }
        }
        let sum = 0;
        for (let i = Math.max(0, first); i <= last; i++) sum += d[i] * d[i];
        const rms = Math.sqrt(sum / Math.max(1, last - Math.max(0, first) + 1));
        rows.push({ name: variant ? name + ' ' + variant : name, peak, rms, ms: Math.round(((last - Math.max(0, first)) / RATE) * 1000) });
      }
    }
    return rows;
  })()`);
  if (!Array.isArray(rows)) throw new Error(`the sounds were not rendered: ${JSON.stringify(rows)}\n${s.logs.join('\n')}`);
  const db = (x) => (x > 0 ? (20 * Math.log10(x)).toFixed(1) : '-inf').padStart(7);
  console.log(`${'sound'.padEnd(12)} ${'peak dB'.padStart(7)} ${'rms dB'.padStart(7)} ${'ms'.padStart(6)}`);
  for (const r of rows) {
    if (only.length && !only.some((o) => r.name.startsWith(o))) continue;
    console.log(`${r.name.padEnd(12)} ${db(r.peak)} ${db(r.rms)} ${String(r.ms).padStart(6)}${r.peak >= 0.98 ? '  CLIPS' : ''}`);
  }
} finally {
  await s.close();
}

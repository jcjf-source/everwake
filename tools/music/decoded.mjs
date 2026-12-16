/**
 * What a browser really plays: decodes the game's tracks in Chrome, and checks src/audio/tracks.js
 * against them. For a loop, the sound at `loopStart` and at `loopEnd` must be the same, sample for
 * sample (but for what MP3 loses), or the join is heard.
 *
 *   node tools/music/decoded.mjs
 */
import { startSession } from '../browser/cdp.mjs';

const session = await startSession();
let bad = 0;
try {
  // (Any page of the server's will do: the game itself is not needed.)
  await session.send('Page.navigate', { url: session.appUrl + 'package.json' });
  await session.wait(500);
  const rows = await session.ev(`(async () => {
    const { TRACKS } = await import('/src/audio/tracks.js');
    const { MUSIC_LIST } = await import('/src/ui/musicPanel.js');
    const files = Object.values(TRACKS).map(t => t.file);
    const map = MUSIC_LIST.flatMap(group => group.tracks.map(([name]) => name + '.mp3'))
      .filter(file => !files.includes(file)).map(file => ['stream', { file }]);
    const out = [];
    for (const [key, t] of [...Object.entries(TRACKS), ...map]) {
      const bytes = await (await fetch('/src/audio/assets/' + encodeURIComponent(t.file))).arrayBuffer();
      const size = bytes.byteLength;
      const buf = await new OfflineAudioContext(2, 44100, 44100).decodeAudioData(bytes);
      const row = { key, file: t.file, size, samples: buf.length, seconds: buf.duration, bar: t.bpm ? 60 / t.bpm * t.beatsPerBar : null };
      let peak = 0;
      for (let c = 0; c < 2; c++) for (const v of buf.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
      row.peak = 20 * Math.log10(peak);
      // The loop render carries a quarter-second beyond the join for checking.
      if (t.loopEnd) {
        const expected = Math.round((t.loopEnd + (t.loopStart ? 0.25 : 0)) * 44100);
        if (buf.length !== expected) throw new Error(t.file + ' length mismatch: ' + buf.length + ' vs ' + expected);
      }
      if (t.loopStart) {
        const a = Math.round(t.loopStart * 44100), b = Math.round(t.loopEnd * 44100), n = 6000;
        row.joins = [0, 1].map((channel) => {
          const x = buf.getChannelData(channel);
          // The lag at which the two ends agree best, and how far apart they are there.
          let best = [Infinity, 0];
          for (let lag = -1300; lag <= 1300; lag++) {
            let d = 0, e = 0;
            for (let i = 0; i < n; i++) { const u = x[a + i], w = x[b + i + lag]; d += (u - w) ** 2; e += u * u; }
            if (d / e < best[0]) best = [d / e, lag];
          }
          const lag = best[1];
          const seam = 10 * Math.log10(best[0]);
          const step = Math.abs(x[b] - x[a]);
          // Beside the jump: the largest step between neighbours near it, for scale.
          let near = 0;
          for (let i = -200; i < 200; i++) near = Math.max(near, Math.abs(x[a + i + 1] - x[a + i]));
          return { lag, seam, step, near };
        });
        row.bars = (t.loopEnd - t.loopStart) / row.bar;
      }
      out.push(row);
    }
    return out;
  })().catch(error => String(error.stack))`);
  if (!Array.isArray(rows)) throw new Error('Decoding failed: ' + rows);
  for (const r of rows) {
    if (!r.samples || !Number.isFinite(r.peak)) { console.error('No signal in ' + r.file); bad++; continue; }
    console.log(`${r.key.padEnd(8)} ${r.file.padEnd(28)} ${(r.size / 1e6).toFixed(2)} MB  ${r.samples} samples, ${r.seconds.toFixed(3)} s  peak ${r.peak.toFixed(1)} dB`
      + (r.bars ? `  loop of ${r.bars.toFixed(4)} bars, ${r.joins.map(j => 'lag ' + j.lag + ', ' + j.seam.toFixed(1) + ' dB, step ' + j.step.toFixed(4) + ' vs ' + j.near.toFixed(4)).join(' / ')}` : ''));
    if (r.bars && (r.joins.some(j => j.lag !== 0 || !(j.seam < -20)) || Math.abs(r.bars - Math.round(r.bars)) > 1e-3)) bad++;
  }
} finally {
  await session.close();
}
process.exitCode = bad ? 1 : 0;

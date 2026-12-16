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
      if (t.loopEnd && t.loopEnd < buf.duration) {
        const x = buf.getChannelData(0);
        const a = Math.round(t.loopStart * 44100), b = Math.round(t.loopEnd * 44100), n = 6000;
        // The lag at which the two ends agree best, and how far apart they are there.
        let best = [Infinity, 0];
        for (let lag = -1300; lag <= 1300; lag++) {
          let d = 0, e = 0;
          for (let i = 0; i < n; i++) { const u = x[a + i], w = x[b + i + lag]; d += (u - w) ** 2; e += u * u; }
          if (d / e < best[0]) best = [d / e, lag];
        }
        row.lag = best[1];
        row.seam = 10 * Math.log10(best[0]);
        row.step = Math.abs(x[b] - x[a]);
        // Beside the jump: the largest step between neighbours near it, for scale.
        let near = 0;
        for (let i = -200; i < 200; i++) near = Math.max(near, Math.abs(x[a + i + 1] - x[a + i]));
        row.near = near;
        row.bars = (t.loopEnd - t.loopStart) / row.bar;
      }
      out.push(row);
    }
    return out;
  })()`);
  for (const r of rows) {
    if (!r.samples || !Number.isFinite(r.peak)) { console.error('No signal in ' + r.file); bad++; continue; }
    console.log(`${r.key.padEnd(8)} ${r.file.padEnd(28)} ${(r.size / 1e6).toFixed(2)} MB  ${r.samples} samples, ${r.seconds.toFixed(3)} s  peak ${r.peak.toFixed(1)} dB`
      + (r.bars ? `  loop of ${r.bars.toFixed(4)} bars, lag ${r.lag}, ends differ by ${r.seam.toFixed(1)} dB, step ${r.step.toFixed(4)} (neighbours up to ${r.near.toFixed(4)})` : ''));
    if (r.bars && (r.lag !== 0 || Math.abs(r.bars - Math.round(r.bars)) > 1e-3)) bad++;
  }
} finally {
  await session.close();
}
process.exitCode = bad ? 1 : 0;

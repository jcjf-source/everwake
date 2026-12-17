/**
 * Play through the real Web Audio engine, at full music volume, in Chrome.
 * Measure both channels after the slider and the fades. No audio is saved.
 * Run from the repository root with node tools/music/playback.mjs.
 */
import { startSession } from '../browser/cdp.mjs';

const meter = `
class Meter extends AudioWorkletProcessor {
  constructor() {
    super();
    this.clear();
  }
  clear() { this.peak = this.n = this.energy = 0; }
  process([channels]) {
    for (const channel of channels) {
      for (const v of channel) {
        this.peak = Math.max(this.peak, Math.abs(v));
        this.energy += v * v;
      }
      this.n += channel.length;
    }
    if (this.n >= 4096) {
      this.port.postMessage({ peak: this.peak, energy: this.energy, n: this.n });
      this.clear();
    }
    return true;
  }
}
registerProcessor('meter', Meter);
`;

// Runs only in the test page. Route the engine's destination to a silent meter.
async function runPlayer(code) {
  const { createMusic, recordings } = await import('/src/audio/music.js');
  const ac = window.ac;
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  await ac.audioWorklet.addModule(url);
  URL.revokeObjectURL(url);
  const node = new AudioWorkletNode(ac, 'meter', { channelCount: 2, channelCountMode: 'explicit' });
  node.connect(ac.destination);
  window.samples = [];
  node.port.onmessage = (e) => window.samples.push(e.data);
  window.AudioContext = function () {
    return new Proxy(ac, { get(target, key) {
      if (key === 'destination') return node;
      const value = target[key];
      return typeof value === 'function' ? value.bind(target) : value;
    } });
  };
  window.tracks = recordings((name) => '/src/audio/assets/' + encodeURIComponent(name) + '.mp3');
  window.music = createMusic({ tracks: window.tracks });
  window.music.setTitle(true);
  window.music.unlock();
  return ac.state;
}

const s = await startSession();
try {
  await s.send('Page.navigate', { url: s.appUrl + 'package.json' });
  await s.until(() => s.ev('location.pathname.endsWith("package.json") && !!document.body'));
  await s.ev(`document.body.innerHTML = '<button>Listen</button>';
    document.querySelector('button').onclick = () => { window.ac = new AudioContext(); ac.resume(); }`);
  await s.click('button');
  const state = await s.ev(`(${runPlayer})(${JSON.stringify(meter)}).catch(e => String(e.stack))`);
  if (state !== 'running') throw new Error('Could not start music: ' + state);

  const db = (amp) => 20 * Math.log10(amp);
  async function check(step, action, expected, duration = 5400) {
    const acted = await s.ev(`(async () => { ${action}; return true; })().catch(e => String(e.stack))`);
    if (acted !== true) throw new Error(step + ' failed: ' + acted);
    await s.wait(duration);
    const result = await s.ev(`({ url: music.track, chunks: samples.splice(0) })`);
    const track = decodeURIComponent(result.url?.split('/').pop() ?? '');
    let peak = 0, n = 0, energy = 0;
    for (const block of result.chunks) {
      peak = Math.max(peak, block.peak);
      energy += block.energy;
      n += block.n;
    }
    const rms = db(Math.sqrt(energy / n));
    const ok = track === expected + '.mp3' && db(peak) < -1 && rms > -50 && rms < -15;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${step.padEnd(18)} ${track.padEnd(32)} peak ${db(peak).toFixed(2)} dBFS  RMS ${rms.toFixed(2)} dBFS`);
    if (!ok) process.exitCode = 1;
  }
  await check('Title', '', 'Awakening of the Deep', 6500);
  await check('First land', 'music.setMap({country:"greenwood"}); music.setTitle(false)', 'Under the Boughs');
  await check('Across a border', 'music.setMap({country:"drownmoor", band:2})', 'Bells Below Water');
  await check('Surging', 'music.setTense(3)', 'The Tide Ascends');
  await check('Breaking', 'music.setTense(4)', 'Riven Earth');
  await check('Hunt', 'music.setHound(true)', 'Deep Terror 1');
  await check('Fight', 'music.setBattle("keeper")', 'Keepers of the Seals');
  await check('Hunt resumes', 'music.setBattle(null)', 'Deep Terror 1');
  await check('Hound slain', 'music.setHound(false)', 'Riven Earth');
  await check('Home', 'music.setMap({sanctuary:true})', 'A Fire Kept');
  await check('Rapid borders', `for (const country of Object.keys(tracks.lands)) {
    music.setMap({ country }); await new Promise(r => setTimeout(r, 220));
  }`, 'Where Shadows Root');
  await check('Rapid auditions', `for (const t of Object.values(tracks.lands)) {
    music.audition(t.url); await new Promise(r => setTimeout(r, 110));
  }`, 'Where Shadows Root', 2500);
  await check('Close music menu', 'music.setMap({sanctuary:true}); music.audition(null)', 'A Fire Kept');
  // Exercise both entrances to Steel, then give each Warden change a full
  // bar to land and leave time to measure the music on the far side.
  await check('First fight', 'music.setBattle("fight")', 'Steel on the Hill');
  await check('Back to the map', 'music.setMap({country:"emberwood"}); music.setBattle(null)', 'Cinders in the Crown');
  await check('Fight resumes', 'music.setBattle("fight")', 'Steel on the Hill');
  await check('The approach', 'music.setTense(4); music.setBattle(null)', 'Riven Earth');
  await check('First watch', 'music.setBattle("boss1")', 'The Stair-warden I');
  await check('Three seals', 'music.setBattle("boss2")', 'The Stair-warden II');
  await check('Last watch', 'music.setBattle("boss3")', 'The Stair-warden III');
  await check('Warden falls', 'music.playWayDown(); music.setBattle(null)', 'The Way Down');
} finally {
  await s.close();
}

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
  const { createGameOutput, createMusic, createSfx, recordings } = await import('/src/audio/music.js');
  const { createAmbience } = await import('/src/audio/ambience.js');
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
  const output = createGameOutput();
  window.music = createMusic({ tracks: window.tracks, output });
  window.ambience = createAmbience({ output });
  window.sfx = createSfx({ output });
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
  async function check(step, action, expected, duration = 5400, minRms = -54) {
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
    const ok = track === expected + '.mp3' && db(peak) <= -6 && rms > minRms && rms < -17;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${step.padEnd(18)} ${track.padEnd(32)} peak ${db(peak).toFixed(2)} dBFS  RMS ${rms.toFixed(2)} dBFS`);
    if (!ok) process.exitCode = 1;
  }
  // A long average can hide a silent opening when the player quickly presses Continue.
  if (!await s.until(() => s.ev('!!music.track'))) throw new Error('Title did not start');
  await check('Title first second', 'samples.length = 0', 'Awakening of the Deep', 1000, -40);
  await check('Title', '', 'Awakening of the Deep', 5500);
  await check('First land', 'music.setMap({country:"greenwood"}); music.setTitle(false)', 'The Dorian March');
  await check('Across a border', 'music.setMap({country:"drownmoor", band:2})', 'The Dorian March');
  await check('Surging', 'music.setTense(3)', 'The Dorian March');
  await check('Breaking', 'music.setTense(4)', 'The Dorian March');
  await check('Hunt', 'music.setHound(true)', 'Deep Terror');
  await check('Fight', 'music.setBattle("keeper")', 'The Ancient Presence Stirs');
  await check('Hunt resumes', 'music.setBattle(null)', 'Deep Terror');
  await check('Hound slain', 'music.setHound(false)', 'The Dorian March');
  await check('Home', 'music.setMap({sanctuary:true})', 'The Dorian March');
  await check('Rapid borders', `for (const country of Object.keys(tracks.lands)) {
    music.setMap({ country }); await new Promise(r => setTimeout(r, 220));
  }`, 'The Dorian March');
  await check('Rapid auditions', `for (const t of Object.values(tracks.lands)) {
    music.audition(t.url); await new Promise(r => setTimeout(r, 110));
  }`, 'Awakening of the Deep', 3500);
  await check('Close music menu', 'music.setMap({sanctuary:true}); music.audition(null)', 'The Dorian March');
  await check('First fight', 'music.setBattle("fight")', "The Anvil's Roll");
  await check('Back to the map', 'music.setMap({country:"emberwood"}); music.setBattle(null)', 'The Dorian March');
  await check('Fight resumes', 'music.setBattle("fight")', "The Anvil's Roll");
  await check('The approach', 'music.setTense(4); music.setBattle(null)', 'The Dorian March');
  await check('First watch', 'music.setBattle("boss1")', 'The Forbidden Divinity');
  await check('Three seals', 'music.setBattle("boss2")', "The Anvil's Roll");
  await check('Last watch', 'music.setBattle("boss3")', 'Deep Terror');
  await check('Warden falls', 'music.playWayDown(); music.setBattle(null)', "The Bell's Last Chime");
  await check('Woodland alone', `music.setVolume(0); ambience.unlock();
    ambience.set({country:"greenwood",terrain:"denseForest"}); await ambience.ready;
    await new Promise(r => setTimeout(r, 1500)); samples.length = 0`, "The Bell's Last Chime", 9000);
  await check('Storm and blows', `music.setVolume(1); ambience.set({weather:"storm"});
    ambience.thunder(0, 1900); sfx.play("heavy", 2000); sfx.play("wardenFall", 2000)`, "The Bell's Last Chime");
  await check('Cliff stair', `music.setMap({descent:true});
    ambience.set({weather:"coast",inside:true})`, 'Awakening of the Deep');
  await check('Overlook', 'ambience.set({weather:"coast"})', 'Awakening of the Deep');
  await check('Back to the pass', 'music.setMap({country:"emberwood"})', 'The Dorian March');
} finally {
  await s.close();
}

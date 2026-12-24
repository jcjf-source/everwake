/** Stand-ins for the browser's audio, for the real music and sound engines: Node has none. */
/** Anything: every property is another, every call returns another, and what is set is kept. */
function anything() {
  const kept = new Map();
  return new Proxy(function () {}, {
    get(_, k) { if (typeof k === 'symbol') return undefined; if (!kept.has(k)) kept.set(k, anything()); return kept.get(k); },
    set(_, k, v) { kept.set(k, v); return true; },
    apply: () => anything(),
  });
}
/** An audio context that makes anything, and an Audio element that only keeps what it is told. */
export function fakeAudio(battle = {}) {
  const made = [];
  const voices = [];
  let latest = null;
  class Ctx {
    constructor() {
      latest = this;
      const own = { currentTime: 0, createBufferSource: () => {
        const v = { start(at, from) { v.at = at; v.from = from; voices.push(v); }, stop(at = 0) { v.until = at; }, connect: () => anything(), disconnect() {} };
        return v;
      },
      // A stream's first gain node sets its level before the shared volume slider.
      createMediaElementSource: (el) => ({ connect(node) {
        node.gain.linearRampToValueAtTime = (target, at) => { el.ramp = { target, at }; };
        return node;
      } }),
      // The bytes stand for the URL. A real loop has a quarter-second of tail past its join.
      decodeAudioData: async (url) => {
        const track = Object.values(battle).find((tr) => tr.url === url);
        const duration = track?.loopEnd ? track.loopEnd + 0.25 : 16;
        return { url, duration, length: Math.round(duration * 4000), numberOfChannels: 2 };
      },
      sampleRate: 4000, state: 'running', destination: anything(), resume() {}, suspend() {},
        createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }) };
      this.own = own;
      return new Proxy(own, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : () => anything()) });
    }
  }
  class El {
    constructor() { this.paused = true; this.loop = false; this.currentTime = 0; this.duration = 100; this.on = {}; made.push(this); }
    addEventListener(type, fn) { (this.on[type] ??= []).push(fn); }
    emit(type) { for (const fn of this.on[type] ?? []) fn(); }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
  }
  return {
    Ctx, El, voices, made,
    el: (url) => made.findLast((e) => e.src === url), // (the latest engine's)
    /** Move the context's clock on. */
    pass: (seconds) => { latest.own.currentTime += seconds; },
    /** The voices of a decoded track that have not been told to stop by now. */
    sounding: (url) => voices.filter((v) => v.buffer.url === url && !(v.until <= latest.own.currentTime)),
  };
}

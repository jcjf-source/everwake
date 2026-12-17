// One output for the whole game, opened on the first sound gesture. Keep
// ordinary signals linear. Even if several attacks land on top of thunder
// the combined waveform rounds off smoothly below half scale (−6 dBFS).
export function createGameOutput() {
  let bus = null;
  return () => {
    if (bus) return bus;
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    bus = ctx.createWaveShaper();
    const curve = new Float32Array(4097);
    for (let i = 0; i < curve.length; i++) {
      const x = 2 * i / (curve.length - 1) - 1;
      const over = Math.max(0, Math.abs(x) - 0.3);
      curve[i] = over ? Math.sign(x) * (0.3 + 0.2 * Math.tanh(over / 0.2)) : x;
    }
    bus.curve = curve;
    bus.connect(ctx.destination);
    return bus;
  };
}

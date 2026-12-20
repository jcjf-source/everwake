/** Opt-in map frame pacing for a phone without devtools (?debug=fps). */
export function frameSamples(report) {
  let last = null;
  let elapsed = 0;
  const gaps = [];
  return (now) => {
    const gap = last === null ? 0 : now - last;
    last = now;
    // Start a new sample after a dialog, a hidden tab or an idle static map.
    if (gap >= 1000) { elapsed = 0; gaps.length = 0; return; }
    if (gap <= 0) return;
    gaps.push(gap);
    elapsed += gap;
    if (elapsed < 1000) return;
    gaps.sort((a, b) => a - b);
    report(Math.round(1000 * gaps.length / elapsed), Math.round(gaps[Math.ceil(gaps.length * 0.95) - 1]));
    elapsed = 0;
    gaps.length = 0;
  };
}

/** Count submitted map frames, including full repaints between ambient ticks. No extra animation loop. */
export function createFrameMeter(quality, renderer) {
  const meter = document.createElement('div');
  meter.id = 'frame-meter';
  meter.setAttribute('aria-hidden', 'true');
  meter.style.cssText = 'position:fixed;left:4px;top:35%;z-index:9999;pointer-events:none;background:#101816e0;color:white;font:12px monospace;padding:4px';
  document.body.append(meter);
  return frameSamples((fps, p95) => {
    meter.textContent = `${renderer} ${quality.tier} · ${fps} fps · p95 ${p95} ms`;
  });
}

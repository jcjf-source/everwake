/** Opt-in map frame pacing from Settings or ?debug=fps. */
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
export function createFrameMeter({ button, display, quality, renderer, storage, debug = false }) {
  const key = 'everwake-fps';
  const meter = { tick: null };
  function show(on) {
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? 'On' : 'Off';
    display.hidden = !on;
    display.textContent = on ? `${renderer} ${quality.tier} · Measuring FPS…` : '';
    meter.tick = on ? frameSamples((fps, p95) => {
      display.textContent = `${renderer} ${quality.tier} · ${fps} fps · p95 ${p95} ms`;
    }) : null;
  }
  let saved = false;
  try { saved = storage?.getItem(key) === 'on'; } catch { /* Storage may be unavailable. */ }
  show(debug || saved);
  button.addEventListener('click', () => {
    show(!meter.tick);
    try { storage?.setItem(key, meter.tick ? 'on' : 'off'); } catch { /* Keep the setting for this session. */ }
  });
  return meter;
}

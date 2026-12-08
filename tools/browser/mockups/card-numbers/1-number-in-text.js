for (const card of document.querySelectorAll('#battle-hand .battle-card')) {
  const about = card.querySelector('.battle-card__about');
  const chip = (tone) => card.querySelector(`.battle-card__number[data-tone="${tone}"]`)?.textContent.trim();
  const dmg = chip('damage') ?? chip('spell');
  const n = (v, tone) => `<b class="mock-n" data-tone="${tone}">${v}</b>`;
  let t = about.textContent.trim();
  if (dmg) t = t.replace(/^Strike(?: every enemy)?(?:, \+\d+ attack)?/, (m) => `${m.includes('every') ? 'Deal ' + n(dmg, 'damage') + ' to every enemy' : 'Deal ' + n(dmg, 'damage')}`);
  t = t.replace(/(\d+) block/g, (_, v) => `${n(chip('block') ?? v, 'block')} block`).replace(/(Bleed|Burn) (\d+)/g, (_, w, v) => `${w} ${n(v, 'status')}`).replace(/for (\d+) turns?/g, (m, v) => m.replace(v, n(v, 'status')));
  about.innerHTML = `<span>${t}</span>`;
}

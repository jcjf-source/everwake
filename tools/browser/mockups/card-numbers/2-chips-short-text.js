for (const card of document.querySelectorAll('#battle-hand .battle-card')) {
  const about = card.querySelector('.battle-card__about');
  let t = about.textContent.trim().replace(/^Strike(?: every enemy)?(?:, \+\d+ attack)?[,.]?\s*(?:and\s+)?/, '').replace(/^\d+ block[,.]?\s*/, '').replace(/^Bleed \d+[,.]?\s*/, '').replace(/^Expose for \d+ turns?[,.]?\s*/, '').replace(/^Stagger for \d+ turns?[,.]?\s*/, '');
  about.textContent = t ? t[0].toUpperCase() + t.slice(1) : '';
}

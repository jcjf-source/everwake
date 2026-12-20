/**
 * Look before committing a turn. Hover on a computer, press and hold on a
 * touchscreen. Knowledge is checked before querying a single thing about a
 * hex. In particular a sighting in the mist says nothing about the ground.
 */
import { hexDistance } from '../world/hex.js';
import { keepDots } from './hud.js';

/** Use the same sight and battle effects as standing on the inspected hex. */
export function terrainNote({ startWard, firstQuick }, sight) {
  const notes = [];
  if (sight) notes.push(`${sight > 0 ? '+' : '−'}${Math.abs(sight)} sight`);
  if (startWard) notes.push(`Cover (+${startWard} starting Ward)`);
  if (firstQuick) notes.push(`High ground (+${firstQuick} card play per fight)`);
  return notes.length ? ' · ' + notes.join(' · ') : '';
}

export function fieldNote(h, { memory, from, site, ground, notes, sighted }) {
  if (!h) return null;
  if (!memory.isKnown(h)) {
    return memory.isSighted(h) ? { title: 'Sighted in the mist', line: sighted(h) } : null;
  }
  const d = hexDistance(from, h);
  const distance = d ? `${d} ${d === 1 ? 'hex' : 'hexes'} away` : 'You are here';
  const terrain = ground(h);
  const cost = !d ? '' : terrain.walkable ? `Move cost ${terrain.moveCost}` : 'Impassable';
  return { title: site(h), line: [distance, cost].filter(Boolean).join(' · ') + notes(h) };
}

export function createFieldNote(el, describe) {
  const heading = el.querySelector('strong');
  const body = el.querySelector('span');
  let timer;
  function clear() {
    clearTimeout(timer);
    if (!el.hidden) el.hidden = true;
  }
  function show(h, point, touch = false) {
    clear();
    if (!h || !point) return;
    function put() {
      if (document.querySelector('dialog[open]')) return;
      const entry = describe(h);
      if (!entry) return;
      heading.textContent = entry.title;
      body.textContent = keepDots(entry.line);
      el.hidden = false;
      const w = el.offsetWidth;
      const height = el.offsetHeight;
      const x = touch ? point.x - w / 2 : point.x + 23;
      const above = point.y - height - (touch ? 60 : 26);
      const y = above < 12 ? point.y + (touch ? 65 : 24) : above;
      el.style.left = `${Math.max(10, Math.min(innerWidth - w - 10, x))}px`;
      el.style.top = `${Math.max(10, Math.min(innerHeight - height - 10, y))}px`;
      if (touch) timer = setTimeout(clear, 4200);
    }
    if (touch) put();
    else timer = setTimeout(put, 310);
  }
  window.addEventListener('resize', clear);
  return { show, clear };
}

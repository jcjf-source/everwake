// One panel follows the card being read, including a moving hand card.
let current = null;

function close() {
  if (!current) return;
  current.events.abort();
  current.panel.remove();
  current = null;
}

function position(anchor, panel) {
  if (current?.panel !== panel) return;
  const row = anchor.getBoundingClientRect();
  if (!row.width || !row.height || row.bottom < 0 || row.top > innerHeight) return close();
  // A mastery row shows its full card beside the list (ui/masteryPreview.js): keep clear of that card, on its far
  // side from the list where there is room.
  const card = anchor.querySelector('[data-previewing]') && document.querySelector('.mastery-preview:not([hidden])');
  const r = card ? card.getBoundingClientRect() : row;
  const w = panel.offsetWidth;
  const h = panel.offsetHeight;
  const gap = 10;
  const right = r.right + gap;
  const left = r.left - gap - w;
  const fitsRight = right + w <= innerWidth - gap;
  const beside = fitsRight || left >= gap;
  const x = beside ? (fitsRight && !(card && left >= gap) ? right : left) : (r.left + r.right - w) / 2;
  const y = beside ? (r.top + r.bottom - h) / 2
    : r.top > innerHeight - r.bottom ? r.top - gap - h : r.bottom + gap;
  panel.style.left = Math.round(Math.max(gap, Math.min(x, innerWidth - w - gap))) + 'px';
  panel.style.top = Math.round(Math.max(gap, Math.min(y, innerHeight - h - gap))) + 'px';
  requestAnimationFrame(() => position(anchor, panel));
}

export function showGlossary(anchor, pinned = false) {
  const notes = anchor?.dataset.glossary;
  if (!notes || (current?.pinned && !pinned)) return;
  close();
  const panel = document.createElement('aside');
  panel.className = 'card-glossary';
  panel.setAttribute('role', 'tooltip');
  panel.popover = 'manual';
  for (const note of notes.split('\n')) {
    const split = note.indexOf(': ');
    const entry = document.createElement('div');
    if (split === -1) entry.textContent = note;
    else {
      const term = document.createElement('strong');
      term.textContent = note.slice(0, split);
      const said = note.slice(split + 2);
      entry.append(term, said.charAt(0).toUpperCase() + said.slice(1));
    }
    panel.append(entry);
  }
  const events = new AbortController();
  current = { anchor, panel, pinned, events };
  (anchor.closest('dialog') ?? document.body).append(panel);
  panel.showPopover?.();
  position(anchor, panel);
  const options = { capture: true, signal: events.signal };
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    close();
  }, options);
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.card-info')) close();
  }, options);
}

export function previewHandKeywords(card) {
  if (current?.anchor.matches('[data-card-index]') && !current.pinned) close();
  showGlossary(card);
}

// A hand card uses the fan's geometric hit test. Elsewhere the enclosing
// reward button, pile entry or workshop row owns hover and keyboard focus.
export function bindGlossary(host, face = host, hand = false) {
  if (!face.dataset.glossary) return;
  host.setAttribute('aria-description', face.dataset.glossary);
  if (!hand) {
    const leave = () => { if (current?.anchor === face && !current.pinned) close(); };
    host.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') showGlossary(face); });
    host.addEventListener('pointerleave', leave);
    host.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) showGlossary(face); });
    host.addEventListener('focusout', leave);
  }
  const info = document.createElement('span');
  info.className = 'card-info';
  info.textContent = 'i';
  info.setAttribute('aria-hidden', 'true');
  // Keep the gesture away from both pointer-driven combat and click-driven rewards.
  for (const type of ['pointerdown', 'pointerup', 'click']) {
    info.addEventListener(type, (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (type !== 'click') return;
      if (current?.anchor === face && current.pinned) close();
      else showGlossary(face, true);
    });
  }
  (face.querySelector('.pack-row__name') ?? face).append(info);
}

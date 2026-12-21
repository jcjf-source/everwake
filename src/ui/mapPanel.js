/**
 * The atlas. The full realm and close chart share one live view of the
 * save. Picking a destination sets a bearing only. Looking at mapped ground
 * retains the original centre-on-hex action, never an order to travel.
 */
import { attachCanvasSurface } from '../render/canvasSurface.js';
import { screenToHex } from '../render/gridView.js';
import { chartHit } from '../render/atlasChart.js';
import { MARK_PATHS, MARK_COLOURS } from '../render/mapMarks.js';
import { eventToCanvasPoint } from './pointerInput.js';
import { placesIn } from './atlas.js';
import { wayTo } from './bearings.js';

const picture = (country) => country.image ?? new URL(`../../assets/lands/${country.id}.webp`, import.meta.url).href;
const number = new Intl.NumberFormat('en');
const make = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
};

function seal(kind) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.color = MARK_COLOURS[kind] ?? MARK_COLOURS.place;
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', MARK_PATHS[kind] ?? MARK_PATHS.place);
  svg.append(path);
  return svg;
}

function landCard(c) {
  if (!c) {
    const empty = make('p', 'atlas__unknown', 'Beyond your travels');
    empty.prepend(seal('place'));
    return empty;
  }
  const row = make('article', 'atlas__land');
  const image = new Image();
  image.src = picture(c);
  image.alt = '';
  image.loading = 'lazy';
  const sealNote = c.remaining ? `Sealed · Defeat ${c.remaining} ${c.remaining === 1 ? 'keeper' : 'keepers'} to lift the seal. ` : '';
  row.append(image, make('h4', '', c.name), make('p', '', sealNote + c.line),
    make('small', '', [c.here ? 'You are here' : '', `${number.format(c.mapped)} mapped`, c.trophy ? `${c.trophy} defeated` : ''].filter(Boolean).join(' · ')));
  return row;
}

export function createMapPanel(el, handlers, report) {
  const { dialog, canvas } = el;
  const get = (selector) => dialog.querySelector(selector);
  const list = get('#atlas-list');
  const tip = get('#atlas-tip');
  const clear = get('#atlas-clear');
  const tracked = get('#atlas-tracked');
  const scales = [...dialog.querySelectorAll('[data-scale]')];
  const tabs = [...dialog.querySelectorAll('[data-tab]')];
  let realm = true;
  let tab = 'journey';
  let last = null;
  let data;

  const surface = attachCanvasSurface(canvas, (ctx, width, height) => {
    if (!dialog.open) return;
    last = handlers.draw(ctx, width, height, {
      realm, target: data.target, places: placesIn(data.places, tab === 'sites' ? 'sites' : 'journey'),
    });
  }, report, { maxDpr: 2 });

  function updateTarget() {
    const target = data.target;
    tracked.textContent = target
      ? `Tracking ${target.label} · ${wayTo(data.position, target.at)}`
      : 'Tracking shows the direction and distance without spending a turn.';
    clear.hidden = !target;
    for (const button of list.querySelectorAll('[data-track]')) {
      const selected = button.dataset.track === target?.id;
      button.setAttribute('aria-pressed', String(selected));
      button.querySelector('b').textContent = selected ? 'Tracking' : 'Track';
    }
    surface.requestRepaint();
  }

  function track(place) {
    if (place && !place.distance) return;
    data.target = data.target?.id === place?.id ? null : place;
    handlers.onTrack(data.target);
    updateTarget();
  }

  function pick(h) {
    if (!handlers.isPickable(h)) return;
    dialog.close();
    handlers.onPick(h);
  }

  function row(p) {
    const line = make('div', 'atlas__row');
    const button = make('button', 'atlas__pin');
    button.type = 'button';
    if (p.distance) {
      button.dataset.track = p.id;
      button.addEventListener('click', () => track(p));
    } else {
      button.disabled = true;
    }
    const words = make('span');
    const distance = p.distance ? `${p.distance} ${p.distance === 1 ? 'hex' : 'hexes'} ${p.direction}` : 'You are here';
    const where = make('small', 'journal-agenda__where', `${p === data.guide?.next ? 'Suggested keeper' : p.type} · `);
    where.append(make('span', '', distance));
    words.append(make('strong', 'journal-agenda__name', p.label), where);
    button.append(seal(p.kind), words, make('b', '', p.distance ? 'Track' : 'Here'));
    line.append(button);
    if (p.mapped && !data.inside) {
      const look = make('button', 'atlas__look');
      look.type = 'button';
      look.title = `Centre the view on ${p.label}`;
      look.setAttribute('aria-label', look.title);
      look.append(document.querySelector('#recenter svg').cloneNode(true));
      look.addEventListener('click', () => pick(p.at));
      line.append(look);
    }
    return line;
  }

  function directory() {
    last = null; // Ignore clicks on the previous page while the chart is repainting.
    for (const b of tabs) {
      const on = tab === b.dataset.tab;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      if (on) list.setAttribute('aria-labelledby', b.id);
    }
    const brief = get('#atlas-brief');
    if (tab === 'lands') {
      brief.textContent = data.harbour ? 'Islands on your chart'
        : `${data.lands.filter(Boolean).length} of ${data.lands.length} countries visited · ${data.lands.filter((l) => l?.trophy).length} lords defeated`;
      list.replaceChildren(...data.lands.map(landCard));
    } else {
      const places = placesIn(data.places, tab);
      const guide = tab === 'journey' && data.guide;
      const ordered = guide ? [guide.next, ...places.filter((p) => p !== guide.next)] : places;
      brief.textContent = tab === 'journey' ? guide?.text ?? data.brief
        : data.harbour ? 'Coastal landmarks, nearest first.' : 'Discovered sites and attuned waystones, nearest first.';
      list.replaceChildren(...ordered.map(row));
      if (!places.length) list.append(make('p', 'atlas__empty', 'Explore the mist to find new places.'));
    }
    list.scrollTop = 0;
    updateTarget();
  }

  function scale(whole) {
    realm = whole;
    last = null;
    scales.forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.scale === 'realm') === realm)));
    get('.map-dialog__legend').hidden = realm;
    canvas.setAttribute('aria-label', realm ? 'Chart of the entire realm' : 'Map of explored hexes');
    tip.textContent = data.inside ? 'Bearings resume when you leave this place.'
      : realm ? 'Select a landmark to track it.' : 'Select a landmark to track it or ground to look there.';
    surface.requestRepaint();
  }

  function refresh() {
    if (!dialog.open) return;
    const wasCoast = !!data?.harbour;
    data = handlers.snapshot();
    if (wasCoast !== !!data.harbour) realm = !data.harbour;
    const { current, known, total, seals } = data;
    el.summary.textContent = handlers.summary();
    get('#atlas-progress').textContent = `${number.format(known)} of ${number.format(total)} mapped`;
    get('#atlas-tab-lands').textContent = data.harbour ? 'Islands' : 'Countries';
    get('#atlas-tier').textContent = data.harbour ? current.kicker
      : `${data.guide ? 'Sealed ground' : current.kicker} · ${seals.won}/${seals.of} seals broken`;
    get('#atlas-country').textContent = current.name;
    get('#atlas-image').src = picture(current);
    directory();
    scale(realm);
  }
  function open() {
    if (dialog.open) return;
    handlers.onOpen?.();
    dialog.showModal();
    tab = handlers.target()?.group ?? 'journey';
    refresh();
    get('#map-close').focus({ preventScroll: true });
    list.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
  }
  el.button.addEventListener('click', open);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  tabs.forEach((b, i) => {
    b.addEventListener('click', () => { tab = b.dataset.tab; directory(); });
    // The arrow keys move along the tabs, as in the Log.
    b.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const next = tabs[(i + step + tabs.length) % tabs.length];
      next.click();
      next.focus();
    });
  });
  scales.forEach((b) => b.addEventListener('click', () => scale(b.dataset.scale === 'realm')));
  clear.addEventListener('click', () => { track(null); get('#map-close').focus(); });
  canvas.addEventListener('click', (e) => {
    if (!last) return;
    const point = eventToCanvasPoint(e, canvas.getBoundingClientRect());
    const place = chartHit(point, last.marks);
    if (place?.distance) {
      track(place);
      list.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
    } else if (!data.inside) {
      pick(place?.at ?? screenToHex(last.view, point.x, point.y));
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!last || e.pointerType === 'touch') return;
    const point = eventToCanvasPoint(e, canvas.getBoundingClientRect());
    const mark = chartHit(point, last.marks);
    canvas.style.cursor = mark || (!data.inside && handlers.isPickable(screenToHex(last.view, point.x, point.y))) ? 'pointer' : 'default';
  });
  return { get isOpen() { return dialog.open; }, open, refresh };
}

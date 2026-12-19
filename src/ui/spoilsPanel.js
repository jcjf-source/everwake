/**
 * The spoils of a fight, held up over the map (ui/spoils.js decides what and
 * when; css/loot.css draws it): a dialog of its own, so nothing else can be
 * pressed or opened while it is up, and nothing passes behind it.
 *
 * - What a turn won is `queue`d (main.js tellTurn) and put up by `flush` once
 *   nothing else is over the map (the fight's scene has closed): each spoil
 *   alone, the light round it climbing to its rung, then its picture, name
 *   and what it does. It stays until it is taken: the Take button, a tap
 *   anywhere, Enter or Escape. A tap before it can be taken only skips the
 *   climb.
 * - Taken, its picture goes to the Pack's button, which lights for a moment
 *   (`data-got`); then the next is put up, or the dialog closes and `onDone`
 *   is called (the pick the fight pays opens then).
 * - With reduced motion nothing climbs, rises or flies: it is there, and
 *   then it is not.
 *
 * The dialog is made here and added to the page once (no markup of its own
 * in index.html).
 */
import { beatOf, TAKE, FLY_MS, TAKEN_MS, GOT_MS } from './spoils.js';
import { iconImage, iconSvg, itemIcon, relicIcon } from './iconArt.js';
import { trophyIcon, trophyImage } from './trophyArt.js';

/** The picture of a spoil, as markup: a painted icon where there is one, else the drawn one. */
export function spoilArt(spoil) {
  if (spoil.kind === 'trophy') {
    const url = trophyImage(spoil.id);
    if (url) return `<img class="spoils__img" src="${url}" alt="" decoding="async" draggable="false">`;
    return iconSvg(trophyIcon(spoil.id), 'spoils__svg');
  }
  const url = iconImage(spoil.id);
  if (url) return `<img class="spoils__img" src="${url}" alt="" decoding="async" draggable="false">`;
  const inner = spoil.kind === 'relic' ? relicIcon(spoil.id) : itemIcon(spoil.id);
  return inner ? iconSvg(inner, 'spoils__svg') : '';
}

/**
 * @param {{ doc?: Document, packButton?: HTMLElement | null, motion?: boolean, isBlocked?: () => boolean,
 *   onSound?: (sounds: Array<{ name: string, at: number }>) => void, onTaken?: (spoil: object) => void, onDone?: () => void }} opts
 *   `isBlocked`: something else is over the map now, so spoils wait; `onTaken`: one was taken;
 *   `onDone`: the last was, and the dialog has closed.
 */
export function createSpoilsPanel({ doc = document, packButton = null, motion = true, isBlocked = () => false, onSound = () => {}, onTaken = () => {}, onDone = () => {} } = {}) {
  const make = (tag, cls, text) => { const n = doc.createElement(tag); n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const dialog = make('dialog', 'spoils');
  dialog.id = 'spoils-dialog';
  dialog.setAttribute('aria-labelledby', 'spoils-title');
  dialog.setAttribute('aria-describedby', 'spoils-line spoils-also spoils-more');
  const card = make('div', 'spoils__card');
  const kicker = make('p', 'spoils__kicker');
  const stage = make('div', 'spoils__stage');
  stage.setAttribute('aria-hidden', 'true');
  const art = make('span', 'spoils__art');
  const motes = make('span', 'spoils__motes');
  for (let i = 0; i < 6; i++) motes.append(doc.createElement('i'));
  stage.append(make('i', 'spoils__rays'), make('i', 'spoils__ring'), motes, art);
  const rankEl = make('p', 'spoils__rank');
  const title = make('h2', 'spoils__title');
  title.id = 'spoils-title';
  const line = make('p', 'spoils__line');
  line.id = 'spoils-line';
  const also = make('p', 'spoils__also');
  also.id = 'spoils-also';
  const more = make('p', 'spoils__more');
  more.id = 'spoils-more';
  const take = make('button', 'hud-button hud-button--primary hud-button--large spoils__take', TAKE);
  take.type = 'button';
  take.id = 'spoils-take';
  const count = make('p', 'spoils__count');
  card.append(kicker, stage, rankEl, title, line, also, more, take, count);
  dialog.append(card);
  doc.body.append(dialog);

  let waiting = [];
  let list = [];
  let index = 0;
  let timers = [];
  let gotTimer = null;
  const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
  const clearTimers = () => { for (const t of timers) clearTimeout(t); timers = []; };
  const state = () => dialog.dataset.state ?? null;

  function ready() {
    dialog.dataset.state = 'ready';
    take.disabled = false;
    take.focus({ preventScroll: true });
  }

  /** It has risen (`after` ms later it can be taken). */
  function reveal(spoil, after) {
    stage.dataset.rung = spoil.tier;
    dialog.dataset.state = 'shown';
    later(ready, after);
  }

  function put(spoil) {
    clearTimers();
    const beat = beatOf(spoil, { motion });
    dialog.dataset.kind = spoil.kind;
    dialog.dataset.tier = spoil.tier;
    dialog.toggleAttribute('data-crown', !!spoil.crown);
    kicker.textContent = spoil.kicker;
    art.innerHTML = spoilArt(spoil);
    rankEl.textContent = spoil.rank;
    title.textContent = spoil.title;
    line.textContent = spoil.line;
    also.textContent = spoil.also ?? '';
    more.textContent = spoil.more ?? '';
    more.hidden = !spoil.more;
    count.textContent = list.length > 1 ? `${index + 1} of ${list.length}` : '';
    take.disabled = true;
    take.textContent = spoil.kind === 'gear' ? TAKE : 'Continue';
    take.setAttribute('aria-label', `${take.textContent} ${spoil.title}`);
    stage.dataset.rung = beat.climb[0]?.tier ?? spoil.tier;
    // Start its motion again for the next one: take the mark off, let the browser see it gone, put it back.
    delete dialog.dataset.state;
    void dialog.offsetWidth;
    dialog.dataset.state = beat.climb.length ? 'climb' : 'shown';
    onSound(beat.sounds);
    for (const step of beat.climb.slice(1)) later(() => { stage.dataset.rung = step.tier; stage.toggleAttribute('data-flash', true); void stage.offsetWidth; }, step.at);
    if (beat.climb.length) later(() => reveal(spoil, beat.readyAt - beat.revealAt), beat.revealAt);
    else later(ready, beat.readyAt);
  }

  /** The Pack's button lights: something has landed in it. */
  function light() {
    if (!packButton) return;
    clearTimeout(gotTimer);
    delete packButton.dataset.got;
    void packButton.offsetWidth;
    packButton.dataset.got = '';
    gotTimer = setTimeout(() => { delete packButton.dataset.got; }, GOT_MS);
  }

  /** Its picture goes to the Pack's button. */
  function fly() {
    const from = art.getBoundingClientRect();
    const to = packButton?.getBoundingClientRect();
    if (!to || !to.width || !from.width || typeof art.animate !== 'function') return;
    const ghost = art.cloneNode(true);
    ghost.className = 'spoils__art spoils__fly';
    Object.assign(ghost.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
    dialog.append(ghost);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const scale = Math.max(0.18, Math.min(0.5, (to.height * 0.6) / from.height));
    ghost.animate([
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.25}px, ${dy * 0.1 - 26}px) scale(1.06)`, opacity: 1, offset: 0.28 },
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 1, offset: 0.92 },
      { transform: `translate(${dx}px, ${dy}px) scale(${scale * 0.6})`, opacity: 0 },
    ], { duration: FLY_MS, easing: 'cubic-bezier(0.45, 0, 0.6, 1)', fill: 'forwards' });
    later(() => ghost.remove(), TAKEN_MS);
  }

  function next() {
    index += 1;
    if (index < list.length) { put(list[index]); return; }
    close();
    onDone();
  }

  function takeIt() {
    const spoil = list[index];
    clearTimers();
    take.disabled = true;
    dialog.dataset.state = 'taken';
    onSound([{ name: 'reward', at: 0 }]);
    onTaken(spoil);
    if (!motion) { light(); next(); return; }
    fly();
    later(light, FLY_MS - 60);
    later(next, TAKEN_MS);
  }

  /** A tap, a key: take it if it can be taken; before that, skip to where it can be read. */
  function press() {
    if (state() === 'ready') takeIt();
    else if (state() === 'climb') { clearTimers(); reveal(list[index], 320); }
  }

  function close() {
    clearTimers();
    list = [];
    index = 0;
    delete dialog.dataset.state;
    if (dialog.open) dialog.close();
  }

  dialog.addEventListener('click', press);
  // Escape takes it too: it is not something that can be turned down, only looked at for as long as is wanted.
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); press(); });

  function open(spoils) {
    list = spoils;
    index = 0;
    if (!dialog.open) dialog.showModal();
    put(list[0]);
  }

  return {
    /** Hold `spoils` (ui/spoils.js spoilsOf; an empty list does nothing) until the map is in view. */
    queue(spoils) { if (spoils?.length) waiting.push(...spoils); },
    /** Put up what is waiting, if nothing else is over the map. Whether it was. */
    flush() {
      if (!waiting.length || dialog.open || isBlocked()) return false;
      const spoils = waiting;
      waiting = [];
      open(spoils);
      return true;
    },
    /** Take it down, and forget what was waiting (the world it belonged to is gone). */
    clear() { waiting = []; close(); },
    get open() { return dialog.open; },
    get waiting() { return waiting.length; },
  };
}

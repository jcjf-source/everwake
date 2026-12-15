/**
 * A moment's title over the map: the kicker and title of the one thing about
 * a turn that changes what the expedition is from here on (which that is, is
 * decided in ui/worldFx.js momentOf). It is up for a few seconds, takes no
 * taps and stops nothing: the game goes on underneath.
 *
 * - A moment that comes while a panel is up (a fight, a scene) waits for the
 *   map to be in view again: `flush()` is called on every refresh.
 * - A weightier moment replaces a lighter one that is waiting or showing; a
 *   lighter one does not cut a weightier one short.
 * - It is decoration for the eye (`aria-hidden` in index.html): the readout
 *   tells the same news in words, and is the live region.
 * - Its coming and going are in css/motion.css; with reduced motion set it is
 *   simply there, then gone.
 */
import { MOMENT_ORDER } from './worldFx.js';

/** How long a moment is up, in ms (css/motion.css `moment-pass` agrees). */
export const MOMENT_MS = 3200;
/** …and one with a line under its title to read (a country's first sight, a lord's trophy; `moment-pass` there too). */
export const MOMENT_LINE_MS = 5600;

const weight = (m) => {
  const i = MOMENT_ORDER.indexOf(m.kind);
  return i < 0 ? MOMENT_ORDER.length : i;
};

/**
 * @param {HTMLElement} el the card, holding `.moment__kicker` and `.moment__title`
 * @param {{ isBlocked?: () => boolean, setTimer?: typeof setTimeout, clearTimer?: typeof clearTimeout }} [opts]
 *   `isBlocked`: something is over the map now (a panel), so a moment must wait.
 */
export function createMomentCard(el, { isBlocked = () => false, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  const kicker = el.querySelector('.moment__kicker');
  const title = el.querySelector('.moment__title');
  const line = el.querySelector('.moment__line');
  let waiting = null;
  let showing = null;
  let timer = null;

  function put(m) {
    kicker.textContent = m.kicker;
    title.textContent = m.title;
    if (line) line.textContent = m.line ?? '';
    el.dataset.tone = m.tone;
    el.dataset.kind = m.kind;
    el.toggleAttribute?.('data-long', !!m.line);
    // Gear's title wears its rarity (css/loot.css).
    if (m.rarity) el.dataset.rarity = m.rarity; else delete el.dataset.rarity;
    // Start its animation again if one is already up: take the mark off, let the browser see it gone, put it back.
    delete el.dataset.shown;
    el.hidden = false;
    void el.offsetWidth;
    el.dataset.shown = '';
    showing = m;
    clearTimer(timer);
    timer = setTimer(() => { showing = null; el.hidden = true; delete el.dataset.shown; }, m.line ? MOMENT_LINE_MS : MOMENT_MS);
  }

  return {
    /** Show `m` (ui/worldFx.js momentOf; null does nothing), now or when the map is next in view. */
    show(m) {
      if (!m) return;
      if (isBlocked()) {
        if (!waiting || weight(m) <= weight(waiting)) waiting = m;
        return;
      }
      if (showing && weight(m) > weight(showing)) return;
      waiting = null;
      put(m);
    },
    /** Show the moment that was waiting for the map, if it is in view now. */
    flush() {
      if (!waiting || isBlocked()) return;
      const m = waiting;
      waiting = null;
      put(m);
    },
    /** Take it down, and forget any that was waiting (the expedition it belonged to is over). */
    clear() {
      waiting = null;
      showing = null;
      clearTimer(timer);
      el.hidden = true;
      delete el.dataset.shown;
    },
    /** The moment on the map now, and the one waiting for it, or null. */
    get showing() { return showing; },
    get waiting() { return waiting; },
  };
}

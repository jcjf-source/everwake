/**
 * The Hound's coming, held over the map (systems/hound.js `houndCame`): the
 * screen darkens but for where it stands, and the news is told in display
 * type, with where it is. It stays until it is put away: by its button, a
 * tap anywhere, or Enter, Space or Escape. Until then the map takes nothing.
 *
 * - It can't be put away in its first moments (`LOCK_MS`): the tap that was
 *   walking the wanderer when it came is not an answer to it.
 * - Like a moment's title (ui/momentCard.js), one that comes while a panel is
 *   up waits for the map (`flush`, on every refresh), and none outlives its
 *   expedition (`clear`).
 * - Its coming is in css/hound.css; with reduced motion it is simply there.
 *
 * DOM only: its words are ui/houndText.js houndArrival, and where the mark
 * goes is houndMark.
 */

/** How long it can't be put away, in ms (css/hound.css brings the button in as this ends). */
export const LOCK_MS = 900;

const CLOSE_KEYS = new Set(['Enter', ' ', 'Spacebar', 'Escape']);

/**
 * @param {HTMLElement} el the overlay, holding `.hound-beat__kicker`, `__title`, `__line`, `__where`, `__go` and `__mark`
 * @param {{ isBlocked?: () => boolean, locate?: () => ({ x: number, y: number, inside: boolean, angle: number } | null),
 *   onOpen?: () => void, onClose?: () => void, keys?: { addEventListener: Function } | null, onFrame?: ((fn: () => void) => void) | null,
 *   setTimer?: typeof setTimeout, clearTimer?: typeof clearTimeout }} [opts]
 *   `isBlocked`: a panel is over the map, so it must wait. `locate`: where the Hound's mark goes on the screen
 *   now (ui/houndText.js houndMark), or null for none. `keys`: what to listen to for its keys (the window).
 *   `onFrame`: run a function on the next frame (the mark follows the Hound while the camera settles).
 */
export function createHoundBeat(el, { isBlocked = () => false, locate = () => null, onOpen = () => {}, onClose = () => {}, keys = null, onFrame = null, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  const part = (name) => el.querySelector(`.hound-beat__${name}`);
  const kicker = part('kicker');
  const title = part('title');
  const line = part('line');
  const where = part('where');
  const go = part('go');
  let waiting = null;
  let open = false;
  let locked = false;
  let timer = null;

  function put(m) {
    kicker.textContent = m.kicker;
    title.textContent = m.title;
    line.textContent = m.line;
    where.textContent = m.where ?? '';
    go.textContent = m.button;
    const mark = place();
    // The words keep clear of the mark: under it when it is in the upper half of the screen, over it otherwise.
    el.dataset.words = !mark || mark.y < (globalThis.innerHeight ?? 800) * 0.46 ? 'low' : 'high';
    el.hidden = false;
    open = true;
    locked = true;
    el.dataset.locked = '';
    clearTimer(timer);
    timer = setTimer(() => { locked = false; delete el.dataset.locked; go.focus?.({ preventScroll: true }); }, LOCK_MS);
    // The camera may still be coming to rest after the step that brought it: the mark keeps to the Hound until the lock is off.
    const follow = () => { if (open && locked) { place(); onFrame?.(follow); } };
    onFrame?.(follow);
    onOpen();
  }

  /** Put the mark where the Hound is on the screen now; the mark (`locate`'s), or null. */
  function place() {
    const mark = locate();
    if (mark) {
      el.style.setProperty('--hx', `${Math.round(mark.x)}px`);
      el.style.setProperty('--hy', `${Math.round(mark.y)}px`);
      el.style.setProperty('--ha', `${mark.angle}deg`);
    }
    const kind = !mark ? 'none' : mark.inside ? 'on' : 'edge';
    if (el.dataset.mark !== kind) el.dataset.mark = kind;
    return mark;
  }

  function close() {
    if (!open || locked) return false;
    open = false;
    el.hidden = true;
    onClose();
    return true;
  }

  el.addEventListener('click', (e) => { e.stopPropagation?.(); close(); });
  // Nothing under it hears a key while it is up; its own keys put it away.
  keys?.addEventListener('keydown', (e) => {
    if (!open) return;
    e.stopImmediatePropagation?.();
    e.preventDefault?.();
    if (CLOSE_KEYS.has(e.key)) close();
  }, true);

  return {
    /** Show the arrival `m` (ui/houndText.js houndArrival; null does nothing), now or when the map is next in view. */
    show(m) {
      if (!m) return;
      if (isBlocked()) { waiting = m; return; }
      waiting = null;
      put(m);
    },
    /** Show the one that was waiting for the map, if it is in view now. */
    flush() {
      if (!waiting || isBlocked()) return;
      const m = waiting;
      waiting = null;
      put(m);
    },
    /** Put it away once it may be (its button, a tap, a key); whether it went. */
    close,
    /** Take it down without a word, and forget any that was waiting (its expedition is over). */
    clear() {
      waiting = null;
      clearTimer(timer);
      locked = false;
      open = false;
      el.hidden = true;
      delete el.dataset.locked;
    },
    get open() { return open; },
    get locked() { return locked; },
    get waiting() { return waiting; },
  };
}

/**
 * The sign of being hunted, at the head of the Wake bar: a button holding one line (a `<span>`).
 * @param {HTMLElement} el
 * @param {{ onPress?: () => void }} [opts] `onPress`: it was pressed (main.js looks at the Hound)
 */
export function createHuntedSign(el, { onPress = () => {} } = {}) {
  const words = el.querySelector('span');
  el.addEventListener('click', () => onPress());
  return {
    /** Show `sign` (ui/houndText.js huntedSign), or hide it for null. */
    show(sign) {
      if (el.hidden !== !sign) el.hidden = !sign;
      if (!sign) return;
      if (words.textContent !== sign.text) words.textContent = sign.text;
      const label = `${sign.full} · press to look at it`;
      if (el.title !== label) { el.title = label; el.setAttribute('aria-label', sign.full); }
      el.toggleAttribute('data-close', sign.close);
      el.toggleAttribute('data-waiting', sign.waiting);
    },
  };
}

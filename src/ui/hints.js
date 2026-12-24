/**
 * First-time hints: one short note, in large type, the first time something
 * happens (the first fight, the first affix, the Wake's first rise, the
 * sanctuary's first return…). Each is shown once for this player
 * (ui/firstTime.js) and never blocks play: it sits at the foot of the screen,
 * or the top over a battle, until "Got it" (or the next hint) puts it away.
 *
 * Hints wait their turn: one at a time, in the order they came. A hint never
 * covers what it is about: in a scene or the sanctuary it is docked in the
 * page under the title or tabs; over a battle it sits under the top bar; on
 * the map, above the Wake bar (`place`).
 *
 * DOM only; what each hint says is in ui/hintText.js.
 */
import { glyphNode } from './glyphs.js';
import { isFightHint } from './hintText.js';

/**
 * @param {{ seen: ReturnType<import('./firstTime.js').createSeen> }} deps
 */
export function createHints({ seen }) {
  const box = document.createElement('aside');
  box.className = 'hint';
  box.hidden = true;
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'polite');
  const mark = document.createElement('span');
  const body = document.createElement('div');
  body.className = 'hint__body';
  const title = document.createElement('strong');
  title.className = 'hint__title';
  const text = document.createElement('span');
  text.className = 'hint__text';
  body.append(title, text);
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'hint__close';
  close.textContent = 'Got it';
  box.append(mark, body, close);
  document.body.append(box);

  const queue = [];
  let current = null;

  /**
   * Where the hint goes, so it never covers what it talks about:
   * - in a dialog with a dock (`.hint-dock`: under a scene's title, under the sanctuary's tabs),
   *   in the page's flow: it pushes the content down rather than lying over it;
   * - over a battle, fixed just under its top bar, clear of the hand and the enemies' marks;
   * - on the map, first in the bottom stack, so just above the Wake bar (nothing measured);
   * - in any other dialog, after its title.
   */
  /** The dialog the hint was last placed for (null: the map). */
  let placedIn;
  const topDialog = () => [...document.querySelectorAll('dialog[open]')].at(-1) ?? null;
  /** Has the moment for `hint` gone (its own `still` says no)? Then it is dropped: it would name a step already taken. */
  const past = (hint) => !!hint.still && !hint.still();
  /** May `hint` be told now? One about a fight waits for a fight to be up, and one about the way ahead (`onMap`) for the map. */
  const suits = (hint) => !past(hint) && (hint.inFight ? topDialog()?.id === 'battle-dialog' : !hint.onMap || !topDialog());
  function place() {
    const host = topDialog();
    placedIn = host;
    // Hold field hints through guardian fights, rewards and the walk
    // beyond the gate. They can resume when the player returns.
    box.hidden = host?.id === 'spoils-dialog' || host?.id === 'keeper-hall' || host?.id === 'descent'
      || host?.dataset.event === 'stairOpen'
      || (host?.id === 'battle-dialog' && (host.classList.contains('is-boss') || host.classList.contains('is-keeper')));
    if (box.hidden) return;
    box.style.top = '';
    box.style.bottom = '';
    if (!host) {
      // On the map: the first thing in the bottom stack, so it always sits just above the Wake bar,
      // with nothing to measure.
      const stack = document.querySelector('.hud-bottom') ?? document.body;
      if (stack.firstChild !== box) stack.prepend(box);
      box.dataset.at = 'map';
      return;
    }
    if (host.id === 'battle-dialog') {
      if (box.parentNode !== host) host.append(box);
      box.dataset.at = 'battle';
      const bar = host.querySelector('.battle-top');
      box.style.top = `${Math.max(8, (bar?.getBoundingClientRect().bottom ?? 48) + 8)}px`;
      return;
    }
    const dock = host.querySelector('.hint-dock') ?? host.querySelector('h2');
    box.dataset.at = 'dock';
    if (dock?.classList.contains('hint-dock')) { if (box.parentNode !== dock) dock.append(box); }
    else if (dock && box.previousElementSibling !== dock) dock.after(box);
    else if (!dock && box.parentNode !== host) host.prepend(box);
  }

  function hideBox() {
    box.hidden = true;
  }

  /** The glyph shown beside the hint (swapped for each hint's own). */
  let markEl = mark;

  function showNext() {
    for (let i = queue.length - 1; i >= 0; i--) if (past(queue[i])) queue.splice(i, 1);
    const next = queue.findIndex(suits);
    current = next < 0 ? null : queue.splice(next, 1)[0];
    if (!current) { hideBox(); return; }
    const g = glyphNode(current.glyph ?? 'new', 'glyph hint__glyph');
    markEl.replaceWith(g);
    markEl = g;
    title.textContent = current.title;
    text.textContent = current.text;
    place();
  }

  window.addEventListener('resize', () => { if (current && box.dataset.at === 'battle') place(); });

  close.addEventListener('click', (e) => {
    e.stopPropagation();
    showNext();
  });

  return {
    /**
     * Show hint `key` (`{ title, text, glyph?, still? }`; `still()` says whether its moment lasts) if this
     * player hasn't seen it. Returns whether it was queued. Marked seen at once, so a reload in the middle doesn't show it again.
     */
    once(key, hint) {
      if (!hint || !seen.first(`hint:${key}`)) return false;
      queue.push({ ...hint, inFight: isFightHint(key) });
      if (!current) showNext();
      return true;
    },
    /** Put the hint away (a new world, the menu). */
    clear() {
      queue.length = 0;
      current = null;
      hideBox();
    },
    /**
     * Re-place the hint if what is on top has changed (a dialog opened or closed). Called on every
     * refresh, so it measures nothing unless it must: a layout read on each step of a walk made it choppy.
     */
    replace() {
      if (current && !suits(current)) { queue.unshift(current); current = null; showNext(); return; }
      if (!current) { if (queue.length) showNext(); return; }
      if (topDialog() === placedIn) return;
      place();
    },
    get showing() { return current; },
  };
}

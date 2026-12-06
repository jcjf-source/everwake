/**
 * First-time hints: one short note, in large type, the first time something
 * happens (the first fight, the first affix, the Wake's first rise, the
 * sanctuary's first return…). Each is shown once for this player
 * (ui/firstTime.js) and never blocks play: it sits at the foot of the screen,
 * or the top over a battle, until "Got it" (or the next hint) puts it away.
 *
 * Hints wait their turn: one at a time, in the order they came. A hint shown
 * while a dialog is open (a battle, a scene, the sanctuary) goes into that
 * dialog, as a popover where the browser has them, so it is on top and can
 * be tapped.
 *
 * DOM only; what each hint says is in ui/hintText.js.
 */
import { glyphNode } from './glyphs.js';

/**
 * @param {{ seen: ReturnType<import('./firstTime.js').createSeen> }} deps
 */
export function createHints({ seen }) {
  const box = document.createElement('aside');
  box.className = 'hint';
  box.hidden = true;
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'polite');
  const popover = typeof box.showPopover === 'function';
  if (popover) box.setAttribute('popover', 'manual');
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

  function place() {
    const dialogs = [...document.querySelectorAll('dialog[open]')];
    const host = dialogs.at(-1) ?? document.body;
    if (box.parentNode !== host) host.append(box);
    // Over a dialog the foot of the screen is where its choices and buttons are (the hand, the options,
    // Set out): the hint goes to the top, over its picture. On the map it sits at the foot.
    box.dataset.at = host === document.body ? 'bottom' : 'top';
  }

  function hideBox() {
    if (popover && box.matches(':popover-open')) box.hidePopover();
    box.hidden = true;
  }

  /** The glyph shown beside the hint (swapped for each hint's own). */
  let markEl = mark;

  function showNext() {
    current = queue.shift() ?? null;
    if (!current) { hideBox(); return; }
    const g = glyphNode(current.glyph ?? 'new', 'glyph hint__glyph');
    markEl.replaceWith(g);
    markEl = g;
    title.textContent = current.title;
    text.textContent = current.text;
    hideBox();
    place();
    box.hidden = false;
    if (popover) { try { box.showPopover(); } catch { /* already shown */ } }
  }

  close.addEventListener('click', (e) => {
    e.stopPropagation();
    showNext();
  });

  return {
    /**
     * Show hint `key` (`{ title, text, glyph? }`) if this player hasn't seen it. Returns whether it
     * was queued. Marked seen at once, so a reload in the middle doesn't show it again.
     */
    once(key, hint) {
      if (!hint || !seen.first(`hint:${key}`)) return false;
      queue.push(hint);
      if (!current) showNext();
      return true;
    },
    /** Put the hint away (a new world, the menu). */
    clear() {
      queue.length = 0;
      current = null;
      hideBox();
    },
    /** Re-place the hint in whatever dialog is now on top (after a dialog opens or closes). */
    replace() {
      if (!current) return;
      place();
      if (popover) {
        try { if (box.matches(':popover-open')) box.hidePopover(); box.showPopover(); } catch { /* ignore */ }
      }
    },
    get showing() { return current; },
  };
}

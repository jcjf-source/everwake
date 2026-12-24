/**
 * The new-world screen: who sets out (the wanderer picker, ui/wandererPicker.js) and the world's seed, then
 * Set out, which goes straight into the Outer Wilds (not the sanctuary). Opened from the main menu's New world,
 * from the recovery screen, and from the Menu's New world.
 *
 * The seed is shown locked: Edit unlocks it for typing, with Random and Today's world beside it. The wanderer
 * chosen here is a draft until Set out: no game is touched while the screen is up. `handlers.onSetOut(seed,
 * choice)` makes the world (main.js asks first when a world would be replaced) and resolves true once it has;
 * false (the player kept their world) leaves the screen up.
 */
import { normalizeSeed, randomSeed, dailySeed, MAX_SEED_LENGTH } from '../world/seed.js';
import { createWandererPicker } from './wandererPicker.js';

/**
 * @param {{ dialog: HTMLDialogElement, form: HTMLFormElement, picker: HTMLElement, seed: HTMLInputElement,
 *   edit: HTMLButtonElement, random: HTMLButtonElement, daily: HTMLButtonElement, error: HTMLElement,
 *   back: HTMLButtonElement, go: HTMLButtonElement }} el
 * @param {{ start: () => { cloak: string, lantern: string, background: string },
 *   check: (choice: object) => { ok: boolean, reason?: string },
 *   locked: (background: string) => string | null,
 *   onSetOut: (seed: string, choice: object) => Promise<boolean>,
 *   onBack: () => void }} handlers `start`: the wanderer the screen opens on; `check`: whether a choice can be
 *   taken in a new world; `onBack`: the screen was left without a world (put back the look in force).
 */
export function createNewWorldPanel(el, handlers) {
  let choice = handlers.start();
  let busy = false;
  const picker = createWandererPicker(el.picker, {
    idPrefix: 'newworld',
    foldLocked: true,
    choice: () => choice,
    locked: handlers.locked,
    onChoose(next) {
      const r = handlers.check(next);
      if (r.ok) choice = { cloak: next.cloak, lantern: next.lantern, background: next.background };
      return r;
    },
  });
  el.seed.maxLength = MAX_SEED_LENGTH;

  const clearError = () => { el.error.textContent = ''; el.seed.removeAttribute('aria-invalid'); };
  /** Locked (shown, not typed in) or open for editing, with Random and Today's world beside it. */
  function setEditing(on) {
    el.seed.readOnly = !on;
    el.seed.toggleAttribute('data-locked', !on);
    el.edit.hidden = on;
    el.random.hidden = !on;
    el.daily.hidden = !on;
  }

  function open(seed = null) {
    choice = handlers.start();
    busy = false;
    el.seed.value = seed ?? randomSeed();
    clearError();
    setEditing(false);
    picker.reset();
    if (!el.dialog.open) el.dialog.showModal();
    // (Wide, the looks and the backgrounds scroll each on their own: css/main.css.)
    for (const part of el.form.querySelectorAll('.newworld__body, .wanderer__top, .wanderer__bg-section')) part.scrollTop = 0;
    el.go.focus({ preventScroll: true });
  }
  function close() {
    if (el.dialog.open) el.dialog.close();
  }

  el.edit.addEventListener('click', () => {
    setEditing(true);
    el.seed.focus();
    el.seed.select();
  });
  for (const [button, next] of [[el.random, randomSeed], [el.daily, dailySeed]]) {
    button.addEventListener('click', () => {
      el.seed.value = next();
      clearError(); // (The seed isn't focused: on a phone that would bring the keyboard up over the screen.)
    });
  }
  el.seed.addEventListener('input', clearError);
  el.back.addEventListener('click', () => { close(); });
  // Escape and Back alike: the world in hand is kept, and its look put back.
  el.dialog.addEventListener('close', () => { if (!busy) handlers.onBack(); });
  el.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const r = normalizeSeed(el.seed.value);
    if (!r.ok) {
      setEditing(true);
      el.error.textContent = r.error;
      el.seed.setAttribute('aria-invalid', 'true');
      el.seed.focus();
      return;
    }
    busy = true;
    try {
      if (await handlers.onSetOut(r.seed, { ...choice })) close();
    } finally {
      busy = false;
    }
  });

  return {
    open,
    close,
    get isOpen() { return el.dialog.open; },
  };
}

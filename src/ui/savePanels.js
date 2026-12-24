/**
 * Dialogs for saving and loading (Task 13). They hold no game state: main.js
 * passes in what to show and handles every choice.
 *
 *  - confirm:  asks before anything replaces the current world (a new world,
 *              an imported save). Cancel, Escape or the backdrop keep it.
 *              Can offer "Export save first" without closing.
 *  - start:    the main menu, on loading the page: first the wake screen (any
 *              tap or key), then Continue (also Escape; only with a save),
 *              New world (the new-world screen), or Import save. Held (no choices) behind the
 *              recovery screen when the save is damaged.
 *  - recovery: when the saved world cannot be loaded. It cannot be
 *              dismissed: the player chooses to download the damaged save,
 *              try again, import a save or start a new world. Autosave is
 *              off until then, so the damaged save is never overwritten
 *              behind their back.
 */

import { sanctuarySceneMarkup } from '../render/sanctuaryScene.js';

const openModal = (d) => { if (!d.open) d.showModal(); };
const closeModal = (d) => { if (d.open) d.close(); };

/**
 * @param {{ dialog: HTMLDialogElement, title: HTMLElement, lines: HTMLElement,
 *   confirm: HTMLButtonElement, cancel: HTMLButtonElement, exportFirst: HTMLButtonElement, message: HTMLElement }} el
 * @param {{ onExport: () => string }} handlers `onExport` downloads the save and returns what to show.
 */
export function createConfirmPanel(el, handlers) {
  let settle = null;
  let asked = null; // the question now up, answered or not
  const finish = (answer) => {
    const s = settle;
    settle = null;
    closeModal(el.dialog);
    if (s) s(answer);
  };
  let must = false; // the question has no safe way out: it stays up until one of its two buttons is pressed
  const dismiss = () => { if (!must) finish(false); };
  el.confirm.addEventListener('click', () => finish(true));
  el.cancel.addEventListener('click', () => finish(false));
  let onExport = handlers.onExport;
  el.exportFirst.addEventListener('click', () => { el.message.textContent = onExport(); });
  el.dialog.addEventListener('cancel', (e) => { e.preventDefault(); dismiss(); });
  // (A phone's Back, pressed twice, closes a dialog even where `cancel` is prevented.)
  el.dialog.addEventListener('close', () => { if (settle && must) openModal(el.dialog); });
  el.dialog.addEventListener('click', (e) => { if (e.target === el.dialog) dismiss(); });

  return {
    /**
     * Ask; resolves true only if the player confirms.
     * @param {{ title: string, lines: string[], confirm: string, cancel?: string }} text without `cancel`, there is only
     *   something to be told: the one button.
     * @param {{ offerExport?: boolean, exportText?: string, exportAs?: () => string, calm?: boolean, must?: boolean }} [opts]
     *   `exportText`, `exportAs`: another file than the current save. `calm`: nothing is destroyed by confirming.
     *   `must`: Escape and the backdrop don't answer it, and nor does another question: that one waits its turn.
     * @returns {Promise<boolean>}
     */
    async ask(text, { offerExport = false, exportText = 'Export save first', exportAs = handlers.onExport, calm = false, must: hold = false } = {}) {
      while (settle && must) await asked;
      if (settle) finish(false);
      el.title.textContent = text.title;
      el.lines.replaceChildren(...text.lines.map((line) => {
        const p = document.createElement('p');
        p.textContent = line;
        return p;
      }));
      el.confirm.textContent = text.confirm;
      el.cancel.textContent = text.cancel ?? '';
      el.cancel.hidden = !text.cancel;
      el.confirm.classList.toggle('hud-button--danger', !calm);
      el.confirm.classList.toggle('hud-button--primary', calm);
      el.exportFirst.hidden = !offerExport;
      el.exportFirst.textContent = exportText;
      onExport = exportAs;
      must = hold;
      el.message.textContent = '';
      openModal(el.dialog);
      (calm ? el.confirm : el.cancel).focus(); // the safe choice has focus
      asked = new Promise((resolve) => { settle = resolve; });
      return asked;
    },
    get open() { return el.dialog.open; },
  };
}

/**
 * The main menu: the game's name over the sanctuary's painting, and the way in (css/title.css).
 * Its track starts with the first tap or key (main.js unlockMusic). Continue is there only with a save (not `fresh`);
 * without one, New world is the way in (it leads, and Escape does nothing).
 * New world and Import save leave the menu up behind what they open; it closes when a world is taken.
 * It is up before this is made: index.html opens it as the loading screen, then makes it the wake screen once the
 * game is ready (data-waking), and shows its choices (and gives the way in the focus) at the first tap or key.
 * While it is waking (or held), Escape does not go on, and it cannot be closed but by a choice: Chrome lets
 * Escape close a dialog opened without a gesture even when `cancel` is prevented, so it is opened again.
 * @param {{ dialog: HTMLDialogElement, scene: SVGElement, link: HTMLElement, message: HTMLElement, cont: HTMLButtonElement,
 *   world: HTMLElement, newWorld: HTMLButtonElement, importSave: HTMLButtonElement }} el
 * @param {{ onContinue: () => void, onNewWorld: () => void, onImport: (show: (text: string) => void) => void, onReopened?: () => void }} handlers
 *   `onReopened`: it was closed from outside and is up again, over anything that was in front of it.
 */
export function createStartPanel(el, handlers) {
  const show = (text) => { el.message.textContent = text; };
  let up = false; // up until a choice takes it down
  let fresh = false; // no save: no Continue
  const waking = () => el.dialog.hasAttribute('data-waking');
  const held = () => el.dialog.hasAttribute('data-held');
  const leave = () => { up = false; closeModal(el.dialog); };
  const paint = (scene) => { el.scene.innerHTML = sanctuarySceneMarkup({ ...scene, idPrefix: 'title', backdrop: true }); };
  el.cont.addEventListener('click', () => { leave(); handlers.onContinue(); });
  el.dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (waking() || held() || fresh) return;
    leave();
    handlers.onContinue();
  });
  el.dialog.addEventListener('close', () => {
    if (!up || el.dialog.open) return;
    el.dialog.showModal();
    handlers.onReopened?.();
  });
  el.newWorld.addEventListener('click', () => handlers.onNewWorld());
  el.importSave.addEventListener('click', () => handlers.onImport(show));
  // Gone: the painting's lights stop once it has faded.
  el.dialog.addEventListener('close', () => setTimeout(() => { if (!el.dialog.open) el.scene.replaceChildren(); }, 1500));
  return {
    /** @param {{ link: string, fresh?: boolean, world?: string, scene?: object }} text `scene`: the saved world's sanctuary. */
    show(text) {
      el.dialog.removeAttribute('data-held');
      el.link.textContent = text.link;
      el.link.hidden = !text.link;
      el.message.textContent = '';
      fresh = !!text.fresh;
      el.cont.hidden = fresh;
      el.newWorld.classList.toggle('title-item--lead', fresh);
      el.world.textContent = fresh ? '' : (text.world ?? '');
      el.world.hidden = !el.world.textContent;
      paint(text.scene);
      up = true;
      openModal(el.dialog);
      if (!waking()) (fresh ? el.newWorld : el.cont).focus({ preventScroll: true });
    },
    /** Up with no choices: the name and the painting alone, behind the recovery screen. */
    hold() {
      el.dialog.setAttribute('data-held', '');
      paint();
      up = true;
      openModal(el.dialog);
    },
    /** Run `fn` once the menu has been woken (at once if it has). */
    whenWoken(fn) {
      if (!waking() && !el.dialog.hasAttribute('data-loading')) fn();
      else el.dialog.addEventListener('everwake-woken', () => fn(), { once: true });
    },
    close() { leave(); },
    get open() { return el.dialog.open; },
  };
}

/**
 * @param {{ dialog: HTMLDialogElement, title: HTMLElement, reason: HTMLElement, note: HTMLElement, message: HTMLElement,
 *   download: HTMLButtonElement, retry: HTMLButtonElement, importSave: HTMLButtonElement, newWorld: HTMLButtonElement }} el
 * @param {{ onDownload: () => string, onRetry: () => void, onImport: (show: (text: string) => void) => void, onNewWorld: () => void }} handlers
 */
export function createRecoveryPanel(el, handlers) {
  const show = (text) => { el.message.textContent = text; };
  let holding = false;
  el.dialog.addEventListener('cancel', (e) => e.preventDefault());
  // Chrome lets Escape close a dialog opened without a user gesture (as this
  // one is, on page load) even though `cancel` is prevented: reopen it.
  el.dialog.addEventListener('close', () => { if (holding) openModal(el.dialog); });
  el.download.addEventListener('click', () => show(handlers.onDownload()));
  el.retry.addEventListener('click', () => handlers.onRetry());
  el.importSave.addEventListener('click', () => handlers.onImport(show));
  el.newWorld.addEventListener('click', () => handlers.onNewWorld());
  return {
    /** @param {{ title: string, reason: string, note: string, download: string, retry: boolean }} text ui/saveText.js recoveryText */
    show(text) {
      el.title.textContent = text.title;
      el.reason.textContent = text.reason;
      el.note.textContent = text.note;
      el.download.textContent = text.download;
      el.retry.hidden = !text.retry;
      el.message.textContent = '';
      holding = true;
      openModal(el.dialog);
      el.newWorld.focus(); // the way on: a new world (the damaged save is kept as a backup)
    },
    showMessage: show,
    /**
     * In front again, if it is up. Android's Back (as Escape) can close this and the menu under it in one press; each
     * opens itself again, and the menu, last, would lie over this with nothing on it to press.
     */
    raise() {
      if (!holding) return;
      closeModal(el.dialog);
      openModal(el.dialog);
      el.newWorld.focus();
    },
    close() { holding = false; closeModal(el.dialog); },
    get open() { return el.dialog.open; },
  };
}

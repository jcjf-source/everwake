/**
 * Dialogs for saving and loading (Task 13). They hold no game state: main.js
 * passes in what to show and handles every choice.
 *
 *  - confirm:  asks before anything replaces the current world (a new world,
 *              an imported save). Cancel, Escape or the backdrop keep it.
 *              Can offer "Export save first" without closing.
 *  - start:    the main menu, on loading the page: Continue (also Escape; Begin
 *              in a new world), New world, or Import save.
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
  const finish = (answer) => {
    const s = settle;
    settle = null;
    closeModal(el.dialog);
    if (s) s(answer);
  };
  el.confirm.addEventListener('click', () => finish(true));
  el.cancel.addEventListener('click', () => finish(false));
  el.exportFirst.addEventListener('click', () => { el.message.textContent = handlers.onExport(); });
  el.dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish(false); });
  el.dialog.addEventListener('click', (e) => { if (e.target === el.dialog) finish(false); });

  return {
    /**
     * Ask; resolves true only if the player confirms.
     * @param {{ title: string, lines: string[], confirm: string, cancel: string }} text
     * @param {{ offerExport?: boolean }} [opts]
     * @returns {Promise<boolean>}
     */
    ask(text, { offerExport = false } = {}) {
      if (settle) finish(false);
      el.title.textContent = text.title;
      el.lines.replaceChildren(...text.lines.map((line) => {
        const p = document.createElement('p');
        p.textContent = line;
        return p;
      }));
      el.confirm.textContent = text.confirm;
      el.cancel.textContent = text.cancel;
      el.exportFirst.hidden = !offerExport;
      el.message.textContent = '';
      openModal(el.dialog);
      el.cancel.focus(); // the safe choice has focus
      return new Promise((resolve) => { settle = resolve; });
    },
    get open() { return el.dialog.open; },
  };
}

/**
 * The main menu: the game's name over the sanctuary's painting, and the way in (css/title.css).
 * Its track starts with the first tap or key (main.js unlockMusic). In a new world (`fresh`) the way in reads Begin and there is no New world.
 * New world and Import save leave the menu up behind what they open; it closes when a world is taken.
 * It is up before this is made: index.html opens it as the loading screen, and shows its choices (and gives the
 * way in the focus) once the game is ready.
 * @param {{ dialog: HTMLDialogElement, scene: SVGElement, link: HTMLElement, message: HTMLElement, cont: HTMLButtonElement, newWorld: HTMLButtonElement, importSave: HTMLButtonElement }} el
 * @param {{ onContinue: () => void, onNewWorld: () => void, onImport: (show: (text: string) => void) => void }} handlers
 */
export function createStartPanel(el, handlers) {
  const show = (text) => { el.message.textContent = text; };
  const leave = () => closeModal(el.dialog);
  el.cont.addEventListener('click', () => { leave(); handlers.onContinue(); });
  el.dialog.addEventListener('cancel', (e) => { e.preventDefault(); leave(); handlers.onContinue(); });
  el.newWorld.addEventListener('click', () => handlers.onNewWorld());
  el.importSave.addEventListener('click', () => handlers.onImport(show));
  // Gone: the painting's lights stop once it has faded.
  el.dialog.addEventListener('close', () => setTimeout(() => { if (!el.dialog.open) el.scene.replaceChildren(); }, 1500));
  return {
    /** @param {{ link: string, fresh?: boolean }} text */
    show(text) {
      el.link.textContent = text.link;
      el.link.hidden = !text.link;
      el.message.textContent = '';
      el.cont.textContent = text.fresh ? 'Begin' : 'Continue';
      el.newWorld.hidden = !!text.fresh;
      el.scene.innerHTML = sanctuarySceneMarkup({ idPrefix: 'title' });
      openModal(el.dialog);
      el.cont.focus({ preventScroll: true });
    },
    close() { leave(); },
    get open() { return el.dialog.open; },
  };
}

/**
 * @param {{ dialog: HTMLDialogElement, reason: HTMLElement, message: HTMLElement,
 *   download: HTMLButtonElement, retry: HTMLButtonElement, importSave: HTMLButtonElement, newWorld: HTMLButtonElement }} el
 * @param {{ onDownload: () => string, onRetry: () => void, onImport: (show: (text: string) => void) => void, onNewWorld: () => void }} handlers
 */
export function createRecoveryPanel(el, handlers) {
  const show = (text) => { el.message.textContent = text; };
  let holding = false;
  el.dialog.addEventListener('cancel', (e) => e.preventDefault());
  // Chrome lets Escape close a dialog opened without a user gesture (as this
  // one is, on page load) even though `cancel` is prevented: reopen it.
  el.dialog.addEventListener('close', () => { if (holding) el.dialog.showModal(); });
  el.download.addEventListener('click', () => show(handlers.onDownload()));
  el.retry.addEventListener('click', () => handlers.onRetry());
  el.importSave.addEventListener('click', () => handlers.onImport(show));
  el.newWorld.addEventListener('click', () => handlers.onNewWorld());
  return {
    /** @param {string} reason */
    show(reason) {
      el.reason.textContent = reason;
      el.message.textContent = '';
      holding = true;
      openModal(el.dialog);
      el.download.focus();
    },
    showMessage: show,
    close() { holding = false; closeModal(el.dialog); },
    get open() { return el.dialog.open; },
  };
}

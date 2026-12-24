/**
 * The Menu: the button in the top bar and its dialog, with the settings, the current world's seed, New world
 * (the new-world screen, ui/newWorldPanel.js, where the wanderer and the seed are chosen) and exporting or
 * importing the save (Task 13). The panel itself holds no game state.
 */
import { dailySeed, isDailySeed } from '../world/seed.js';

/** The current world's seed as the Menu shows it: a day's world says whether it is today's. */
export const worldLabel = (seed, today = dailySeed()) => (seed === today ? `${seed} · today’s world` : isDailySeed(seed) ? `${seed} · an earlier day’s world` : seed);

/**
 * @param {{
 *   button: HTMLButtonElement, buttonText: HTMLElement,
 *   dialog: HTMLDialogElement, form: HTMLFormElement, current: HTMLElement,
 *   newWorld: HTMLButtonElement, close: HTMLButtonElement,
 *   saveStatus: HTMLElement, saveMessage: HTMLElement,
 *   exportSave: HTMLButtonElement, importSave: HTMLButtonElement, backup: HTMLButtonElement,
 * }} el
 * @param {{
 *   onNewWorld: () => void,
 *   onExport: () => string,
 *   onImport: (show: (text: string) => void) => void,
 *   onBackup: () => string, onOpen?: () => void,
 * }} handlers `onNewWorld` opens the new-world screen over the Menu; `onExport` downloads the save and
 *   returns what to show; `onImport` picks a file and reports through `show`.
 */
export function createWorldPanel(el, handlers) {
  let currentSeed = '';
  const showMessage = (text) => { el.saveMessage.textContent = text; };

  function open() {
    el.current.textContent = worldLabel(currentSeed);
    el.saveMessage.textContent = '';
    handlers.onOpen?.();
    if (typeof el.dialog.showModal === 'function') { if (!el.dialog.open) el.dialog.showModal(); } else el.dialog.setAttribute('open', '');
  }

  function close() {
    if (typeof el.dialog.close === 'function') el.dialog.close();
    else el.dialog.removeAttribute('open');
  }

  el.button.addEventListener('click', () => open());
  el.close.addEventListener('click', close);
  el.newWorld.addEventListener('click', () => handlers.onNewWorld());
  el.exportSave.addEventListener('click', () => showMessage(handlers.onExport()));
  el.importSave.addEventListener('click', () => handlers.onImport(showMessage));
  el.backup.addEventListener('click', () => showMessage(handlers.onBackup()));
  // Tapping the backdrop (outside the form) closes the dialog.
  el.dialog.addEventListener('click', (e) => {
    if (e.target === el.dialog) close();
  });
  // (Nothing in the Menu is sent: Enter in it does nothing.)
  el.form.addEventListener('submit', (e) => e.preventDefault());

  return {
    open,
    close,
    showSeed(seed) {
      currentSeed = seed;
      el.buttonText.textContent = seed;
      el.button.title = `World seed: ${seed}. View it, begin a new world, or export and import your save.`;
      el.current.textContent = worldLabel(seed);
    },
    /** The save status line (ui/saveText.js describeSaveStatus). */
    showSaveStatus(text) { el.saveStatus.textContent = text; },
    /** The button for the saves put aside in this browser: what it says, or '' for none. */
    showBackups(text) { el.backup.hidden = !text; el.backup.textContent = text; },
  };
}

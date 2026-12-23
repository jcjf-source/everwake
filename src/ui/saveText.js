/**
 * Text for saving and loading (Task 13): the start screen, save status,
 * the confirmations before a world is replaced, import errors and the
 * damaged-save screen. Pure; unit tested, and mirrored by the browser
 * check (tools/browser/check-world.mjs).
 */

import { describeWake } from './wakeText.js';
import { DROWNED_REACH } from '../data/zones.js';

const zoneName = s => s.activeZone === DROWNED_REACH.id ? ' · The Drowned Reach' : '';
const plural = (n, one, many) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

/** "misty-tarn-417 · expedition 3 under way · Stirring" (the Wake's band, as the bar tells it: ui/wakeText.js), or "… over · at the sanctuary" */
export function describeSummary(s) {
  const exp = s.status === 'active' ? `expedition ${s.expedition} under way` : `expedition ${s.expedition} over · at the sanctuary`;
  return s.status === 'active' ? `${s.seed}${zoneName(s)} · ${exp} · ${describeWake(s.wake)}` : `${s.seed} · ${exp}`;
}

/** "412 of 4,921 hexes mapped · 5 places found · 37 insight · 2 upgrade levels" */
export function describeProgress(s) {
  return [
    `${s.mapped.toLocaleString('en-GB')} of ${s.total.toLocaleString('en-GB')} hexes mapped`,
    plural(s.places, 'place found', 'places found'),
    `${s.insight.toLocaleString('en-GB')} insight`,
    plural(s.upgrades, 'upgrade level', 'upgrade levels'),
  ].join(' · ');
}

/** The start screen's note when the page's link names a different world than the save. */
export const linkNote = (seed) => `This link is for another world, “${seed}”. Choose New world to start it: your saved world is erased only after you confirm.`;

/**
 * Save status, for the world dialog. `status`:
 *  - `{ state: 'saved', turn }` the last successful save;
 *  - `{ state: 'failed', error }` the last save failed;
 *  - `{ state: 'unavailable', error }` storage cannot be used at all;
 *  - `{ state: 'held' }` a damaged save is waiting for the player's decision.
 */
export function describeSaveStatus(status) {
  switch (status.state) {
    case 'saved': return `Saved in this browser after every turn · last saved on turn ${status.turn}.`;
    case 'failed': return `Not saved: ${status.error}. Your last good save is kept. Export your save to keep a copy of this game.`;
    case 'unavailable': return `Not saving: ${status.error}. Progress will be lost when this page closes; Export save keeps a copy.`;
    case 'held': return 'Not saving until you decide what to do with the damaged save.';
    default: return '';
  }
}

/** The short HUD warning while saving is not working, or '' when it is. */
export function hudSaveWarning(status) {
  switch (status.state) {
    case 'failed': return `Not saved · ${status.error}`;
    case 'unavailable': return 'Not saving · browser storage is unavailable';
    default: return '';
  }
}

/** What is about to be lost, for the confirmations. */
function losing(current) {
  if (!current) return [];
  return [`This erases ${current.seed}: ${describeProgress(current)}, and expedition ${current.expedition}.`];
}

const heldKind = (outdated) => (outdated ? 'old' : 'damaged');
const keptLine = (outdated) => `The ${heldKind(outdated)} save is kept as a backup in this browser, not deleted.`;

/**
 * The confirmation before a new world replaces the current one:
 * `{ title, lines, confirm, cancel }`. With `damaged`, the current save is
 * the damaged one (kept as a backup) rather than a playable world; with
 * `outdated` as well, one from too old a version, and called that.
 */
export function confirmReplace({ current, damaged = false, outdated = false, seed }) {
  return {
    title: damaged ? 'Begin a new world?' : 'Replace this world?',
    lines: damaged
      ? [`A new world, “${seed}”, will begin.`, keptLine(outdated)]
      : [`A new world, “${seed}”, will begin.`, ...losing(current), 'This cannot be undone. Export your save first to keep a copy.'],
    confirm: damaged ? 'Begin' : 'Replace world',
    cancel: damaged ? 'Cancel' : 'Keep my world',
  };
}

/** The confirmation before an imported save replaces the current world. */
export function confirmImport({ current, damaged = false, outdated = false, incoming }) {
  return {
    title: 'Load this save?',
    lines: [
      `The file holds ${describeSummary(incoming)}: ${describeProgress(incoming)}.`,
      ...(damaged ? [keptLine(outdated)] : [...losing(current), 'This cannot be undone. Export your save first to keep a copy.']),
    ],
    confirm: 'Load save',
    cancel: damaged ? 'Cancel' : 'Keep my world',
  };
}

/** When keeping a backup of the damaged save failed: replace it anyway? */
export function confirmNoBackup(error, outdated = false) {
  return {
    title: 'No room for a backup',
    lines: [
      `The ${heldKind(outdated)} save could not be kept as a backup (${error}).`,
      'Download it first if you want a copy. Replacing it now loses it for good.',
    ],
    confirm: 'Replace without a backup',
    cancel: 'Cancel',
  };
}

/** Largest save file Import accepts (a real save is a few kilobytes). */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/** Why an imported file was refused. The current world is untouched. */
export const describeImportError = (error) => `That file could not be loaded: ${error}. Your current world is unchanged.`;

/** The damaged-save screen's reason line. */
export const recoveryReason = (error) => `The save in this browser could not be loaded: ${error}.`;

/**
 * All the recovery screen says of the save it holds: `{ title, reason, note, download, retry }`. One from too old a
 * version is not broken, and trying it again can't help, so it is not offered (`retry` false).
 * @param {{ error: string, outdated?: boolean }} held
 */
export function recoveryText({ error, outdated = false }) {
  if (outdated) {
    return {
      title: 'This save is from an older Everwake',
      reason: 'The wilds have changed too much since it was made for it to be carried on.',
      note: 'Nothing has been deleted. Start a new world to play: the old save is kept as a backup in this browser, and you can download a copy.',
      download: 'Download old save',
      retry: false,
    };
  }
  return {
    title: 'Your save could not be loaded',
    reason: recoveryReason(error),
    note: 'Nothing has been deleted. Start a new world to play: the damaged save is kept as a backup in this browser. You can also download it, try loading it again, or import another save.',
    download: 'Download damaged save',
    retry: true,
  };
}

/** The held save as a file, and what is said once it is downloaded. */
export const heldFileName = (outdated) => `everwake-${heldKind(outdated)}-save.json`;
export const heldDownloaded = (outdated) => `${outdated ? 'Old' : 'Damaged'} save downloaded as ${heldFileName(outdated)}.`;

/** After a new world or an import replaced the damaged save. */
export const BACKUP_KEPT = 'The damaged save was kept as a backup in this browser.';

/**
 * Which world, and where it stands: "Misty-tarn-417 · expedition 3 under way". The main menu's line under
 * Continue. The world's name capitalised; the Wake's band is not told (the Wake bar tells it in play).
 */
export const describeWorldLine = (s) => {
  const name = String(s.seed ?? '').replace(/^./, (c) => c.toUpperCase());
  const where = s.status === 'active' ? `expedition ${s.expedition} under way` : `expedition ${s.expedition} over · at the sanctuary`;
  return `${name}${zoneName(s)} · ${where}`;
};

/** The readout on continuing a saved world: "Welcome back to Misty-tarn-417 · expedition 3 under way". */
export const describeContinued = (s) => `Welcome back to ${describeWorldLine(s)}`;

/** The readout after a save was imported. */
export const describeImported = (s) => `Save loaded · ${describeSummary(s)}`;

/**
 * A save carried over from an older version (systems/saveCarry.js): `{ dropped, keepers }`, as the load gives it
 * (`keepers`: the keepers that stay fallen, a list or a count) or as its `saveCarried` log event does.
 */
export function describeCarried({ dropped = false, keepers = 0 } = {}) {
  const fallen = Array.isArray(keepers) ? keepers.length : keepers;
  return [
    'This save was made by an older Everwake. Your progress, pack and relics came with you, and the land has been laid out anew: you are back at the sanctuary.',
    dropped ? 'The expedition you were on was let go.' : '',
    fallen ? `The ${fallen === 1 ? 'keeper' : `${fallen} keepers`} you beat ${fallen === 1 ? 'stays' : 'stay'} fallen.` : '',
  ].filter(Boolean).join(' ');
}

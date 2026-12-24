/** Where a voyage is saved, in the words of the build it is played in: the
 * public game's own slot, the playtest's on this device, or one tab. */
import { playtestKept, reachAccess } from '../world/zones.js';
import { describeSaveStatus } from './saveText.js';

export const playtest = () => !!reachAccess()?.preview;
export const whereKept = () => !playtest() ? 'Saved with your game on this device.' :
  playtestKept() ? 'This playtest saves on this device, apart from your main game.' : 'This playtest saves in this tab only.';

/** The Log's line. It says what the last save did, not what one should do. */
export const saveLine = status => !status || ['saved','none'].includes(status.state) ? whereKept() : describeSaveStatus(status);

/** The warning at the head of the ship's orders and over a sea fight, or
 * nothing. The map's own is behind both. */
export function saveAlert(host,text) {
  let line=host.querySelector(':scope > .save-alert');
  if(!text) return line?.remove();
  if(!line) {
    line=document.createElement('p');
    line.className='save-alert';
    line.setAttribute('role','alert');
    host.append(line);
  }
  if(line.textContent!==text) line.textContent=text;
}

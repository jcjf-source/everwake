/**
 * Setting out (main.js onSetOut): the screen fades to black, says where you
 * are going ("Entering the Outer Wilds", with which expedition it is over the
 * words and the next stone to light under them), and fades in on the map.
 *
 * The veil is a modal `<dialog>`, so it is drawn over the sanctuary screen
 * (also modal) and takes every tap and key while it is up. `cover` fades to
 * black and resolves once it is black, so the caller can close the
 * sanctuary and turn to the map unseen; `reveal` shows the words, holds them
 * and fades in on the map. A tap or a key while the words are up moves on.
 * With reduced motion nothing fades: black, the words, then the map.
 */
import { countryDef } from '../data/countries.js';

const TIMES = Object.freeze({ fade: 700, words: 600, hold: 1500, out: 500, open: 900 });
const STILL = Object.freeze({ fade: 0, words: 0, hold: 1400, out: 0, open: 0 });
const READ_MS = 900;

export function createCrossingVeil(dialog, { motion = true } = {}) {
  const words = dialog.querySelector('.crossing__words');
  const kicker = dialog.querySelector('.crossing__kicker');
  const sub = dialog.querySelector('.crossing__sub');
  const t = () => ((typeof motion === 'function' ? motion() : motion) ? TIMES : STILL);
  let skip = null;
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); skip?.(); });
  dialog.addEventListener('pointerdown', () => skip?.());
  dialog.addEventListener('keydown', (e) => { if (e.key !== 'Tab') skip?.(); });

  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  /** Wait `ms`, or less if the player moves on. */
  const hold = (ms) => new Promise((done) => {
    const timer = setTimeout(finish, ms);
    function finish() { clearTimeout(timer); skip = null; done(); }
    skip = finish;
  });

  return {
    get isOpen() { return dialog.open; },
    /** Fade to black over whatever is up; resolves once the screen is black. */
    async cover(text, { kicker: over = '', sub: under = '', country = null } = {}) {
      const times = t();
      const place = countryDef(country);
      if (place) {
        const url = new URL(`../../assets/lands/${place.id}.webp`, import.meta.url);
        dialog.style.setProperty('--horizon', `url("${url}")`);
      } else dialog.style.removeProperty('--horizon');
      words.textContent = text;
      // Which expedition this is, over the words, and what it is for, under them (ui/sagaText.js departure).
      if (kicker) kicker.textContent = over;
      if (sub) sub.textContent = under;
      dialog.style.setProperty('--crossing-fade', `${times.fade}ms`);
      dialog.style.setProperty('--crossing-words', `${times.words}ms`);
      dialog.dataset.phase = '';
      if (!dialog.open) dialog.showModal();
      void dialog.offsetWidth; // start from clear
      dialog.dataset.phase = 'dark';
      await wait(times.fade);
    },
    /** The words, held, then the fade in on what is now under the veil. */
    async reveal() {
      const times = t();
      dialog.dataset.phase = 'words';
      await wait(times.words);
      await hold(times.hold + (sub?.textContent ? READ_MS : 0)); // (longer when there is a line to read under the words)
      dialog.dataset.phase = 'dark';
      await wait(times.out);
      dialog.style.setProperty('--crossing-fade', `${times.open}ms`);
      dialog.dataset.phase = 'clear';
      await wait(times.open);
      dialog.close();
      dialog.dataset.phase = '';
    },
  };
}

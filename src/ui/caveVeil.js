/**
 * Going into a cave and coming out of one (main.js; systems/interior.js;
 * docs/INTERIORS_IDEAS.md §4): the dark between the land and the inside.
 *
 * It is a plain `<div>` over the map and the HUD, not a dialog: the map
 * goes on drawing under it (the camera closes on the cave's mouth as the
 * dark comes), and it takes every tap while it is up.
 *
 *  - `cover()` fades to black, and resolves once the screen is black: the
 *    caller turns the map to the other space unseen.
 *  - `arrive(card, at)` is the way in: the cave's name on the dark, held (a
 *    tap or a key moves on; the name is held for less once the player has
 *    walked a few), then the dark opens outwards from the
 *    wanderer's lantern (`at`: where it is on screen; `light`: its colour).
 *  - `bloom()` is the way out: shorter, and warm, as daylight is after a cave.
 *  - `flash()` is for a change of space nobody pressed a button for (a cave
 *    left be from its scene): black at once, then clear.
 *
 * With reduced motion nothing fades or opens: black, the name, the place.
 * Times are kept by timers, not frames, so a tab put in the background
 * never leaves the veil up.
 */
const TIMES = Object.freeze({ fade: 800, quick: 300, card: 350, hold: 1100, brief: 450, open: 750, bloom: 650, flash: 450 });
const STILL = Object.freeze({ fade: 0, quick: 0, card: 0, hold: 900, brief: 600, open: 0, bloom: 0, flash: 0 });

/** How long the way in takes to go dark (ms): the camera's push at the mouth lasts as long (main.js). */
export const caveCoverMs = (motion = true) => (motion ? TIMES.fade : STILL.fade);

/**
 * @param {HTMLElement} root the veil (`#cave-veil`: a dark layer, an iris and a card inside it)
 * @param {{ motion?: boolean | (() => boolean) }} [opts]
 */
export function createCaveVeil(root, { motion = true } = {}) {
  const kicker = root.querySelector('.cave-veil__kicker');
  const title = root.querySelector('.cave-veil__title');
  const line = root.querySelector('.cave-veil__line');
  const depth = root.querySelector('.cave-veil__depth');
  const t = () => ((typeof motion === 'function' ? motion() : motion) ? TIMES : STILL);
  let skip = null;
  let run = 0; // each showing has a number: a later one takes the veil from an earlier one's timers
  root.addEventListener('pointerdown', (e) => { e.preventDefault(); skip?.(); });
  globalThis.addEventListener?.('keydown', (e) => { if (!root.hidden && e.key !== 'Tab') skip?.(); }, true);

  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  /** Wait `ms`, or less if the player moves on: resolves to whether they did. */
  const hold = (ms) => new Promise((done) => {
    const timer = setTimeout(() => finish(false), ms);
    function finish(moved) { clearTimeout(timer); skip = null; done(moved); }
    skip = () => finish(true);
  });
  const phase = (name, ms = 0) => {
    root.style.setProperty('--cave-ms', `${ms}ms`);
    root.dataset.phase = name;
  };
  function show() {
    run += 1;
    root.hidden = false;
    return run;
  }
  function hide(mine) {
    if (mine !== run) return;
    root.hidden = true;
    phase('');
    skip = null;
  }

  return {
    get isUp() { return !root.hidden; },
    /** Fade to black over the map; resolves once it is black. `quick`: the way out's shorter fade. */
    async cover({ quick = false } = {}) {
      const ms = quick ? t().quick : t().fade;
      show();
      phase('', 0);
      void root.offsetWidth; // start from clear
      phase('dark', ms);
      await wait(ms);
    },
    /**
     * The way in, from black: the name card, held, then the dark opens from the lantern.
     * @param {{ kicker: string, title: string, line: string, depth?: Array<{ heart: boolean, label: string }>, depthLabel?: string }} card
     *   (`depth`: a pip a chamber under the line, the heart last: ui/interiorText.js arrivalCard)
     * @param {{ x: number, y: number } | null} at where the wanderer's lantern is on the screen (CSS px), or null for the middle
     * @param {[number, number, number]} [light] the lantern's colour
     * @param {{ brief?: boolean, onOpen?: () => void, onSkip?: () => void }} [opts] `brief`: the name held a moment only
     *   (one who has walked many places); `onOpen`: the dark begins to open (the camera settles, main.js arriveInside);
     *   `onSkip`: a tap or a key while it opens, which ends it
     */
    async arrive(card, at = null, light = [255, 214, 150], { brief = false, onOpen = null, onSkip = null } = {}) {
      const times = t();
      const mine = show();
      kicker.textContent = card.kicker;
      title.textContent = card.title;
      line.textContent = card.line;
      // How deep it goes: a pip a chamber, the heart last and larger, lit one after another (css/main.css).
      if (depth) {
        depth.replaceChildren(...(card.depth ?? []).map((d, i) => {
          const pip = document.createElement('i');
          pip.className = d.heart ? 'cave-veil__pip cave-veil__pip--heart' : 'cave-veil__pip';
          pip.style.setProperty('--i', String(i));
          pip.textContent = d.label;
          return pip;
        }));
        depth.hidden = !card.depth?.length;
        if (card.depthLabel) depth.setAttribute('aria-label', card.depthLabel);
      }
      root.style.setProperty('--cave-x', at ? `${Math.round(at.x)}px` : '50%');
      root.style.setProperty('--cave-y', at ? `${Math.round(at.y)}px` : '50%');
      root.style.setProperty('--cave-light', light.join(', '));
      phase('card', times.card);
      // (A tap as the name is still coming up moves on too.)
      if (!await hold(times.card)) await hold(brief ? times.brief : times.hold);
      if (mine !== run) { onSkip?.(); return; }
      phase('open', times.open);
      onOpen?.();
      if (await hold(times.open)) onSkip?.();
      hide(mine);
    },
    /** The way out, from black: a warm light that clears. */
    async bloom() {
      const times = t();
      const mine = show();
      phase('bloom', 0);
      void root.offsetWidth;
      phase('clear', times.bloom);
      await wait(times.bloom);
      hide(mine);
    },
    /** From black to clear, plainly (nothing was pressed for this change of place, or the way in was refused). */
    async flash() {
      const times = t();
      const mine = show();
      phase('dark', 0);
      void root.offsetWidth;
      phase('clear', times.flash);
      await wait(times.flash);
      hide(mine);
    },
  };
}

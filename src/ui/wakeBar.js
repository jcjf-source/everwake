/**
 * The Wake bar (W06): the Wake as a meter with marks at each band, and the
 * Home estimate. Crossing into a band flashes it (`flash`).
 *
 * DOM only: text comes from ui/wakeText.js.
 */
import { BREAKING } from '../systems/wake.js';

/** How long the band-crossing flash stays on (it matches the CSS animation). */
export const FLASH_MS = 1200;

/**
 * @param {{ root: HTMLElement, meter: HTMLElement, text: HTMLElement, home: HTMLElement }} el
 */
export function createWakeBar(el) {
  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  let timer = null;

  return {
    /**
     * @param {{ wake: number, band: string, text: string, label: string, home: string, danger?: boolean }} v
     *   `danger`: the way home costs health (past Breaking).
     */
    show(v) {
      setText(el.text, v.text);
      el.meter.style.setProperty('--wake', String(Math.max(0, Math.min(1, v.wake / BREAKING))));
      if (el.meter.dataset.band !== v.band) el.meter.dataset.band = v.band;
      el.meter.setAttribute('aria-valuenow', String(v.wake));
      if (el.meter.getAttribute('aria-valuetext') !== v.label) el.meter.setAttribute('aria-valuetext', v.label);
      setText(el.home, v.home);
      el.home.toggleAttribute('data-danger', Boolean(v.danger));
    },
    /** Mark a band crossing: a short flash of the bar. */
    flash() {
      el.root.removeAttribute('data-crossed');
      void el.root.offsetWidth; // restart the animation
      el.root.setAttribute('data-crossed', '');
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { el.root.removeAttribute('data-crossed'); timer = null; }, FLASH_MS);
    },
  };
}

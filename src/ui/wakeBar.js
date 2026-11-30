/**
 * The Wake bar (W06): the Wake as a meter with marks at each band, and the
 * Home estimate, and under them the weather when it does something
 * (systems/weather.js). Crossing into a band flashes it (`flash`).
 *
 * DOM only: text comes from ui/wakeText.js.
 */
import { BREAKING } from '../systems/wake.js';

/** How long the band-crossing flash stays on (it matches the CSS animation). */
export const FLASH_MS = 1200;

/**
 * @param {{ root: HTMLElement, meter: HTMLElement, text: HTMLElement, home: HTMLElement, weather?: HTMLElement | null }} el
 */
export function createWakeBar(el) {
  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  let timer = null;

  return {
    /**
     * @param {{ wake: number, band: string, text: string, label: string, home: string, danger?: boolean,
     *   weather?: { kind: string, text: string, urgent?: boolean } | null }} v
     *   `danger`: the way home costs health (past Breaking). `weather`: the line to show (ui/weatherText.js), or null for none.
     */
    show(v) {
      setText(el.text, v.text);
      el.meter.style.setProperty('--wake', String(Math.max(0, Math.min(1, v.wake / BREAKING))));
      if (el.meter.dataset.band !== v.band) el.meter.dataset.band = v.band;
      el.meter.setAttribute('aria-valuenow', String(v.wake));
      if (el.meter.getAttribute('aria-valuetext') !== v.label) el.meter.setAttribute('aria-valuetext', v.label);
      setText(el.home, v.home);
      el.home.toggleAttribute('data-danger', Boolean(v.danger));
      if (el.weather) {
        el.weather.hidden = !v.weather;
        if (v.weather) {
          setText(el.weather, v.weather.text);
          if (el.weather.dataset.kind !== v.weather.kind) el.weather.dataset.kind = v.weather.kind;
          el.weather.toggleAttribute('data-urgent', Boolean(v.weather.urgent));
        }
      }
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

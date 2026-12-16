/**
 * The Wake bar (W06): the Wake as a meter with marks at each band, and the
 * Home estimate, and under them the weather when it does something
 * (systems/weather.js). Crossing into a band flashes it (`flash`).
 *
 * When the Wake rises the bar shows it happen: the fill grows to its new
 * length (a CSS transition on `--wake`, css/motion.css), and the stretch
 * just gained is lit and fades (`gainOf`, the `.wake-bar__gain` strip), so
 * the eye is drawn to how much was added. A fall (a new expedition, a
 * Wakestorm passing) just settles. With reduced motion nothing moves.
 *
 * DOM only: text comes from ui/wakeText.js.
 */
import { BREAKING } from '../systems/wake.js';
import { keepDots } from './hud.js';

/** How long the band-crossing flash stays on (it matches the CSS animation). */
export const FLASH_MS = 1200;
/** How long the stretch just gained stays lit (it matches the CSS animation). */
export const GAIN_MS = 1500;

/**
 * The stretch of the bar a rise from `from` to `to` adds (both 0…1 of the
 * bar's length): `{ left, width }`, or null when it did not rise (or this
 * is the first time the bar is shown).
 */
export function gainOf(from, to) {
  if (from === null || from === undefined || !(to > from + 1e-9)) return null;
  return { left: from, width: to - from };
}

/**
 * @param {{ root: HTMLElement, meter: HTMLElement, text: HTMLElement, home?: HTMLElement | null, weather?: HTMLElement | null, bonus?: HTMLElement }} el
 *   `home` and `weather` may be left out: the battle's bar is the meter alone (`root` is then the meter).
 */
export function createWakeBar(el) {
  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  let timer = null;
  // The lit stretch: a strip inside the meter, under its text.
  const motion = !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const strip = document.createElement('span');
  strip.className = 'wake-bar__gain';
  strip.setAttribute('aria-hidden', 'true');
  el.meter.prepend(strip);
  let shown = null;
  let gainTimer = null;

  return {
    /**
     * @param {{ wake: number, band: string, text: string, label: string, home: string, danger?: boolean,
     *   weather?: { kind: string, text: string, urgent?: boolean } | null, returnBonus?: string, planningHome?: boolean }} v
     *   `danger`: the way home costs health (past Breaking). `weather`: the line to show (ui/weatherText.js), or null for none.
     *   `walk`: there is a way home to plan from here, so the Home line can be pressed (main.js plans the route).
     *   `homeFull`: the home line in full for its title, where `home` says it short. `walkHint`: what pressing it does, in its title (inside a cave the line is the way out, and it walks there).
     */
    show(v) {
      // The band in full, and the lean after it ("Stirring · growing restless") a quieter part of the same line.
      if (el.text.dataset.said !== v.text) {
        el.text.dataset.said = v.text;
        const at = v.text.indexOf(' · ');
        if (at < 0) el.text.textContent = v.text;
        else {
          const lean = document.createElement('span');
          lean.className = 'wake-bar__lean';
          lean.textContent = v.text.slice(at);
          el.text.replaceChildren(v.text.slice(0, at), lean);
        }
      }
      const share = Math.max(0, Math.min(1, v.wake / BREAKING));
      const gain = motion ? gainOf(shown, share) : null;
      shown = share;
      if (gain) {
        strip.style.left = `${gain.left * 100}%`;
        strip.style.width = `${gain.width * 100}%`;
        el.meter.removeAttribute('data-rising');
        void el.meter.offsetWidth; // restart the animation
        el.meter.setAttribute('data-rising', '');
        if (gainTimer) clearTimeout(gainTimer);
        gainTimer = setTimeout(() => { el.meter.removeAttribute('data-rising'); gainTimer = null; }, GAIN_MS);
      }
      el.meter.style.setProperty('--wake', String(share));
      if (el.meter.dataset.band !== v.band) el.meter.dataset.band = v.band;
      el.meter.setAttribute('aria-valuenow', String(v.wake));
      if (el.meter.getAttribute('aria-valuetext') !== v.label) { el.meter.setAttribute('aria-valuetext', v.label); el.meter.title = v.label; }
      if (el.home) {
        setText(el.home, v.home);
        // In full, where the line is cut short (or said shorter: `homeFull`); and what pressing it does.
        const bonus = v.returnBonus ? `On a safe return · ${v.returnBonus}` : '';
        const full = [v.homeFull ?? v.home, bonus].filter(Boolean).join(' · ');
        if (el.bonus) {
          setText(el.bonus, bonus);
          el.bonus.hidden = !bonus || !v.planningHome;
        }
        const title = v.walk ? `${full} · ${v.walkHint ?? 'press to plan the walk home'}` : full;
        if (el.home.title !== title) el.home.title = title;
        if ('disabled' in el.home) el.home.disabled = !v.walk;
        el.home.toggleAttribute('data-danger', Boolean(v.danger));
      }
      if (el.weather) {
        el.weather.hidden = !v.weather;
        if (v.weather) {
          setText(el.weather, keepDots(v.weather.text));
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

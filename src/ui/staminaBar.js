/**
 * The stamina bar: daily stamina meter, fatigue, Home estimate, and the
 * nightfall Make camp prompt.
 *
 * DOM only: text comes from ui/staminaText.js and ui/campText.js.
 */

/**
 * @param {{ root: HTMLElement, meter: HTMLElement, text: HTMLElement, fatigue: HTMLElement,
 *   home: HTMLElement, prompt: HTMLElement, promptText: HTMLElement, campButton: HTMLButtonElement }} el
 * @param {{ onCamp: () => void }} handlers
 */
export function createStaminaBar(el, handlers) {
  el.campButton.addEventListener('click', () => handlers.onCamp());

  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };

  return {
    /**
     * @param {{ stamina: number, max: number, text: string, label: string,
     *   fatigue: string, home: string, homeShort?: boolean,
     *   prompt: { text: string, button: { text: string, label: string } } | null }} v
     */
    show(v) {
      setText(el.text, v.text);
      el.meter.style.setProperty('--stamina', String(v.max > 0 ? Math.max(0, Math.min(1, v.stamina / v.max)) : 0));
      el.meter.toggleAttribute('data-low', v.max > 0 && v.stamina * 3 <= v.max);
      el.meter.setAttribute('aria-valuenow', String(v.stamina));
      el.meter.setAttribute('aria-valuemax', String(v.max));
      if (el.meter.getAttribute('aria-valuetext') !== v.label) el.meter.setAttribute('aria-valuetext', v.label);

      el.fatigue.hidden = !v.fatigue;
      if (v.fatigue) setText(el.fatigue, v.fatigue);

      setText(el.home, v.home);
      el.home.toggleAttribute('data-short', Boolean(v.homeShort));

      const p = v.prompt;
      el.prompt.hidden = !p;
      if (p) {
        setText(el.promptText, p.text);
        setText(el.campButton, p.button.text);
        el.campButton.setAttribute('aria-label', p.button.label);
      }
    },
  };
}

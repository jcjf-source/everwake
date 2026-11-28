/**
 * The camp screen (G05): what the night will bring before you confirm
 * (where you camp, supper and food, Weary cards after tonight, the hand at
 * dawn, the ambush chance once G09 knows it), and the choice: Make camp,
 * Rest (food and a card at dawn for one Weary card fewer) or Not yet.
 *
 * DOM only: the view comes from ui/campText.js campView (main.js passes it
 * in), and the choice is a `camp` action through the turn pipeline
 * (main.js). Not yet, Escape and the backdrop close it without a turn. At
 * nightfall it opens by itself; closing it leaves the Camp button, which
 * opens it again.
 */

/**
 * @param {{ dialog: HTMLDialogElement, title: HTMLElement, intro: HTMLElement, rows: HTMLElement,
 *   message: HTMLElement, cancel: HTMLButtonElement, rest: HTMLButtonElement, confirm: HTMLButtonElement }} el
 * @param {{ view: () => object, onCamp: (rest: boolean) => string | null }} handlers
 *   `onCamp` makes camp; it returns a refusal to show (the screen stays open), or null.
 */
export function createCampPanel(el, handlers) {
  const close = () => { if (el.dialog.open) el.dialog.close(); };
  const choose = (rest) => {
    const refused = handlers.onCamp(rest);
    if (refused) el.message.textContent = refused;
  };
  el.cancel.addEventListener('click', close);
  el.confirm.addEventListener('click', () => choose(false));
  el.rest.addEventListener('click', () => { if (!el.rest.disabled) choose(true); });
  el.dialog.addEventListener('click', (e) => { if (e.target === el.dialog) close(); });

  function render() {
    const v = handlers.view();
    el.title.textContent = v.title;
    el.intro.textContent = v.intro;
    el.rows.replaceChildren(...v.rows.flatMap((row) => {
      const dt = document.createElement('dt');
      dt.textContent = row.label;
      const dd = document.createElement('dd');
      dd.textContent = row.value;
      dd.dataset.key = row.key;
      return [dt, dd];
    }));
    el.confirm.textContent = v.camp.text;
    el.confirm.setAttribute('aria-label', v.camp.label);
    el.rest.textContent = v.rest.text;
    el.rest.setAttribute('aria-label', v.rest.label);
    el.rest.title = v.rest.label;
    el.rest.disabled = !v.rest.enabled;
    el.message.textContent = v.rest.note;
  }

  return {
    /** Open (or refresh) the screen, with Make camp focused. */
    show() {
      render();
      if (!el.dialog.open) el.dialog.showModal();
      el.confirm.focus({ preventScroll: true });
      el.dialog.scrollTop = 0;
    },
    close,
    get open() { return el.dialog.open; },
  };
}

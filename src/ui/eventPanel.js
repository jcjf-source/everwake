/**
 * The event panel (W02; design: docs/EXPLORATION_REWORK.md §6): a modal
 * dialog over the world map showing a site's scene and its options, then
 * the outcome of the one taken.
 *
 * DOM only. What it shows comes from ui/eventText.js; which event, which
 * options are open and what taking one does belong to the caller
 * (main.js), through the handlers below, so this panel never touches the
 * game.
 *
 * Every option is shown. One that can't be taken is greyed with what it
 * needs, but stays focusable (aria-disabled, not disabled), so keyboard and
 * screen-reader users meet it too; taking it only says what it needs.
 *
 * Keys: 1–4 take that option; arrow keys move between options; Enter or
 * Space take the focused one. On the outcome, Enter, Space or Escape go on.
 * Escape never leaves a scene unanswered: every event has an option with no
 * requirements for that (data/events.js), so leaving is a choice like any
 * other.
 *
 * A reward pick (W04) is shown the same way: its choices as buttons (1–4),
 * then **Take nothing**. Taking one shows what it gave, like an outcome.
 */
import { sceneView } from './eventText.js';
import { createCardFace } from './cardFace.js';

/**
 * @param {{ dialog: HTMLDialogElement, title: HTMLElement, text: HTMLElement, options: HTMLElement,
 *   outcome: HTMLElement, outcomeText: HTMLElement, outcomeLines: HTMLElement, message: HTMLElement,
 *   next: HTMLButtonElement }} el
 * @param {{ scene: () => { event: object, options: object[] } | { pick: object } | null,
 *   onChoose: (index: number) => { refused: string } | { view: { text: string, lines: string[], next: { text: string, label: string } } },
 *   onPick?: (index: number | null) => { refused: string } | { view: object },
 *   onNext: () => void }} handlers
 *   `scene` is the event in front of the player and its options (systems/events.js optionsOf), or
 *   a reward pick (`{ pick }`: ui/eventText.js pickView), or null when there is none. `onChoose`
 *   takes an option and `onPick` a choice of a pick (null: nothing); each returns a refusal to show
 *   (the scene stays) or the outcome (ui/eventText.js outcomeView). `onNext` is called when the
 *   player goes on from an outcome; if `scene` then returns a scene (a chain or a pick), the panel
 *   shows it, else it closes.
 */
export function createEventPanel(el, handlers) {
  /** 'choose' while the options are up, 'pick' while a reward pick is, 'outcome' after one is taken. */
  let stage = 'choose';

  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const optionButtons = () => [...el.options.querySelectorAll('button[data-option]')];

  function renderPick(v) {
    stage = 'pick';
    el.dialog.dataset.stage = stage;
    setText(el.title, v.title);
    setText(el.text, v.text);
    const items = v.choices.map((c) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'event-option event-option--pick event-pick';
      b.dataset.option = String(c.index);
      b.dataset.kind = c.face.kind;
      b.setAttribute('aria-label', c.label);
      const key = document.createElement('span');
      key.className = 'event-option__key';
      key.setAttribute('aria-hidden', 'true');
      key.textContent = String(c.key);
      const tag = document.createElement('span');
      tag.className = 'event-pick__tag';
      tag.textContent = c.face.tag;
      const head = document.createElement('span');
      head.className = 'event-pick__head';
      head.append(key, tag);
      const body = document.createElement('span');
      body.className = 'event-option__body';
      const label = document.createElement('span');
      label.className = 'event-option__label';
      label.textContent = c.text;
      body.append(label);
      if (c.detail) {
        const s = document.createElement('span');
        s.className = 'event-option__risk';
        s.textContent = c.detail;
        body.append(s);
      }
      b.append(head);
      // A card is shown as the card it is; its text is on its face, so the lines under it are for screen readers and small screens.
      if (c.face.card) {
        const face = createCardFace(c.face.card);
        face.setAttribute('aria-hidden', 'true');
        b.classList.add('event-pick--card');
        b.append(face);
      }
      b.append(body);
      li.append(b);
      return li;
    });
    const li = document.createElement('li');
    li.className = 'event-options__skip';
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.className = 'event-option event-option--skip';
    skip.dataset.option = 'skip';
    skip.setAttribute('aria-label', v.skip.label);
    const body = document.createElement('span');
    body.className = 'event-option__body';
    const label = document.createElement('span');
    label.className = 'event-option__label';
    label.textContent = v.skip.text;
    body.append(label);
    skip.append(body);
    li.append(skip);
    el.options.replaceChildren(...items, li);
    el.options.dataset.pick = String(v.choices.length);
    el.options.hidden = false;
    el.outcome.hidden = true;
    setText(el.message, '');
    return true;
  }

  function renderScene() {
    const sc = handlers.scene();
    if (!sc) return false;
    if (sc.pick) return renderPick(sc.pick);
    const v = sceneView(sc.event, sc.options);
    stage = 'choose';
    el.dialog.dataset.stage = stage;
    delete el.options.dataset.pick;
    setText(el.title, v.title);
    setText(el.text, v.text);
    el.options.replaceChildren(...v.options.map((o) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'event-option';
      b.dataset.option = String(o.index);
      b.setAttribute('aria-label', o.label);
      if (!o.enabled) b.setAttribute('aria-disabled', 'true');
      const key = document.createElement('span');
      key.className = 'event-option__key';
      key.setAttribute('aria-hidden', 'true');
      key.textContent = String(o.key);
      const body = document.createElement('span');
      body.className = 'event-option__body';
      const label = document.createElement('span');
      label.className = 'event-option__label';
      label.textContent = o.text;
      body.append(label);
      for (const [cls, line] of [['event-option__risk', o.risk], ['event-option__need', o.need]]) {
        if (!line) continue;
        const s = document.createElement('span');
        s.className = cls;
        s.textContent = line;
        body.append(s);
      }
      b.append(key, body);
      li.append(b);
      return li;
    }));
    el.options.hidden = false;
    el.outcome.hidden = true;
    setText(el.message, '');
    return true;
  }

  function renderOutcome(view) {
    stage = 'outcome';
    el.dialog.dataset.stage = stage;
    el.options.hidden = true;
    el.outcome.hidden = false;
    setText(el.outcomeText, view.text);
    el.outcomeLines.replaceChildren(...view.lines.map((line) => {
      const li = document.createElement('li');
      li.textContent = line;
      return li;
    }));
    el.outcomeLines.hidden = view.lines.length === 0;
    setText(el.next, view.next.text);
    el.next.setAttribute('aria-label', view.next.label);
    setText(el.message, '');
    el.next.focus({ preventScroll: true });
  }

  const focusFirst = () => {
    const bs = optionButtons();
    (bs.find((b) => !b.hasAttribute('aria-disabled')) ?? bs[0])?.focus({ preventScroll: true });
  };

  function choose(index) {
    if (stage !== 'choose' && stage !== 'pick') return;
    const r = stage === 'pick' ? handlers.onPick(index) : handlers.onChoose(index);
    if ('refused' in r) setText(el.message, r.refused);
    else renderOutcome(r.view);
  }

  function goOn() {
    if (stage !== 'outcome') return;
    handlers.onNext();
    if (renderScene()) {
      el.dialog.scrollTop = 0;
      focusFirst();
    } else close();
  }

  const close = () => { if (el.dialog.open) el.dialog.close(); };

  el.options.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-option]');
    if (b) choose(b.dataset.option === 'skip' ? null : Number(b.dataset.option));
  });
  el.next.addEventListener('click', goOn);
  el.dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    goOn(); // only on an outcome; a scene waits for a choice
  });
  el.dialog.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || (stage !== 'choose' && stage !== 'pick')) return;
    const bs = optionButtons();
    if (/^[1-9]$/.test(e.key)) {
      const b = bs.filter((x) => x.dataset.option !== 'skip')[Number(e.key) - 1];
      if (!b) return;
      e.preventDefault();
      b.focus({ preventScroll: true });
      choose(Number(b.dataset.option));
    } else if (['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(e.key)) {
      if (!bs.length) return;
      e.preventDefault();
      const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
      const at = bs.indexOf(document.activeElement);
      // From nothing focused, down goes to the first option and up to the last.
      const from = at < 0 ? (step > 0 ? -1 : bs.length) : at;
      bs[(from + step + bs.length) % bs.length].focus({ preventScroll: true });
    }
  });

  return {
    /** Show the current scene (handlers.scene), with the first option it can take focused. */
    show() {
      if (!renderScene()) return;
      if (!el.dialog.open) el.dialog.showModal();
      el.dialog.scrollTop = 0;
      focusFirst();
    },
    close,
    get open() { return el.dialog.open; },
    /** 'choose', 'pick' or 'outcome'. */
    get stage() { return stage; },
  };
}

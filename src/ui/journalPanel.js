/**
 * The Journal dialog: the places known and not yet searched, nearest first
 * with the way to each (ui/journalAgenda.js), then every place discovered and
 * what came of it, newest first. Tapping either closes the dialog and hands
 * its hex to `onPick` (main.js centres the view on it). Text comes from poiText.js.
 */
import { journalText, journalWhen, describeJournalSummary } from './poiText.js';
import { agendaHeading, agendaMore } from './journalAgenda.js';
import { scriptPage } from './scriptText.js';

/**
 * @param {{ button: HTMLButtonElement, dialog: HTMLDialogElement, list: HTMLOListElement, summary: HTMLElement, script?: HTMLElement,
 *   agenda?: { section: HTMLElement, heading: HTMLElement, list: HTMLElement, more: HTMLElement } }} el
 *   `script`: where the page on the wardens' marks goes (ui/scriptText.js); `handlers.game` gives the game it reads.
 *   `agenda`: where the places still to search go; `handlers.agenda` gives them (ui/journalAgenda.js agendaOf).
 *   The dialog's Close button is a `method="dialog"` submit, so it needs no handler.
 * @param {{
 *   entries: () => ReadonlyArray<{ turn: number, type: string, at: {q:number,r:number} }>,
 *   onPick: (h: {q:number,r:number}) => void,
 *   onOpen?: () => void,
 * }} handlers `onOpen` runs before the dialog shows (main.js stops travel there).
 */
export function createJournalPanel(el, handlers) {
  /** Entries as last rendered (newest first), so a click maps to its hex. */
  let shown = [];
  /** The agenda's rows as last rendered. */
  let agendaShown = [];

  function renderAgenda() {
    if (!el.agenda) return;
    const agenda = handlers.agenda?.() ?? { rows: [], more: 0 };
    agendaShown = agenda.rows;
    el.agenda.section.hidden = agenda.rows.length === 0;
    el.agenda.heading.textContent = agendaHeading(agenda);
    el.agenda.more.textContent = agendaMore(agenda);
    el.agenda.more.hidden = agenda.more === 0;
    el.agenda.list.replaceChildren(...agenda.rows.map((row, i) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'journal-agenda__row';
      btn.dataset.agenda = String(i);
      const name = document.createElement('span');
      name.className = 'journal-agenda__name';
      // "Traveller's cache (chest)": the name, and its kind small before it rather than in brackets after.
      const kind = /^(.*) \(([^)]+)\)$/.exec(row.name);
      if (kind) {
        const k = document.createElement('span');
        k.className = 'journal-agenda__kind';
        k.textContent = kind[2];
        name.replaceChildren(k, kind[1]);
      } else name.textContent = row.name;
      const where = document.createElement('span');
      where.className = 'journal-agenda__where';
      where.textContent = row.note ? `${row.where} · ${row.note}` : row.where;
      btn.append(name, where);
      li.append(btn);
      return li;
    }));
  }

  function render() {
    const entries = handlers.entries();
    el.summary.textContent = describeJournalSummary(entries);
    renderAgenda();
    // The wardens' marks: what is known of them and what has been copied, read as it can be read now.
    const page = el.script && handlers.game ? scriptPage(handlers.game()) : null;
    if (el.script) {
      el.script.hidden = !page;
      if (page) {
        const line = (cls, text) => { const p = document.createElement('p'); p.className = cls; p.textContent = text; return p; };
        el.script.replaceChildren(
          line('journal-script__heading', page.heading),
          line('journal-script__key', page.key),
          ...page.inscriptions.map((t) => line('journal-script__inscription', t)),
        );
      }
    }
    shown = [...entries].reverse();
    el.list.replaceChildren(...shown.map((e, i) => {
      const li = document.createElement('li');
      li.className = 'journal-list__item';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'journal-entry';
      btn.dataset.index = String(i);
      btn.dataset.kind = e.type;
      const when = document.createElement('span');
      when.className = 'journal-entry__when';
      when.textContent = journalWhen(e.turn);
      const what = document.createElement('span');
      what.className = 'journal-entry__text';
      what.textContent = journalText(e);
      btn.append(when, what);
      li.append(btn);
      return li;
    }));
    el.list.hidden = shown.length === 0;
  }

  function open() {
    handlers.onOpen?.();
    render();
    if (typeof el.dialog.showModal === 'function') el.dialog.showModal();
    else el.dialog.setAttribute('open', '');
  }

  function close() {
    if (typeof el.dialog.close === 'function') el.dialog.close();
    else el.dialog.removeAttribute('open');
  }

  el.button.addEventListener('click', open);
  // Tapping the backdrop (outside the form) closes the dialog.
  el.dialog.addEventListener('click', (e) => {
    if (e.target === el.dialog) close();
  });
  el.list.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-index]');
    const entry = btn && shown[Number(btn.dataset.index)];
    if (!entry) return;
    close();
    handlers.onPick({ q: entry.at.q, r: entry.at.r });
  });
  el.agenda?.list.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-agenda]');
    const row = btn && agendaShown[Number(btn.dataset.agenda)];
    if (!row) return;
    close();
    handlers.onPick({ q: row.at.q, r: row.at.r });
  });

  return {
    get isOpen() { return el.dialog.open; },
    /** Re-render if open. */
    refresh() {
      if (el.dialog.open) render();
    },
  };
}

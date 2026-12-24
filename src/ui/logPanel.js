/**
 * The Log dialog: what the wanderer keeps written down, in tabs down its left
 * side (the Pack's look: css/log.css).
 *  - Quests: a new wanderer's first quests (ui/questText.js questLog), each with
 *    a pip that turns gold when it is done.
 *  - Hunts: the lords of the countries known (ui/huntText.js huntLog), and the way
 *    to each lair found.
 *  - Journal: the places known and not yet searched, nearest first with the way
 *    to each (ui/journalAgenda.js), then every place discovered and what came of
 *    it, newest first. Tapping either closes the dialog and hands its hex to
 *    `onPick` (main.js centres the view on it). Text comes from poiText.js.
 * It opens on Quests while any is still to do and on the Journal after that,
 * until a tab is chosen; then it opens on the tab last chosen.
 */
import { journalText, journalWhen, describeJournalSummary } from './poiText.js';
import { agendaHeading, agendaMore } from './journalAgenda.js';
import { scriptPage } from './scriptText.js';

/**
 * @param {{ button: HTMLButtonElement, dialog: HTMLDialogElement, subtitle?: HTMLElement,
 *   tabs: Record<'quests'|'hunts'|'journal', HTMLButtonElement>, panels: Record<'quests'|'hunts'|'journal', HTMLElement>,
 *   quests: { list: HTMLElement, note: HTMLElement },
 *   hunts?: { list: HTMLElement, note: HTMLElement },
 *   list: HTMLOListElement, summary: HTMLElement, script?: HTMLElement,
 *   agenda?: { section: HTMLElement, heading: HTMLElement, list: HTMLElement, more: HTMLElement } }} el
 *   `subtitle`: the line beside the title, saying what the open tab holds.
 *   `script`: where the page on the wardens' marks goes (ui/scriptText.js); `handlers.game` gives the game it reads.
 *   `agenda`: where the places still to search go; `handlers.agenda` gives them (ui/journalAgenda.js agendaOf).
 *   The dialog's Close button is a `method="dialog"` submit, so it needs no handler.
 * @param {{
 *   quests: () => { quests: ReadonlyArray<{ id: string, title: string, how: string, insight: number, done: boolean, at?: {q:number,r:number} }>, left: number, note: string },
 *   onTrackKeeper: (at: {q:number,r:number}) => void,
 *   hunts?: () => { hunts: ReadonlyArray<object>, note: string },
 *   entries: () => ReadonlyArray<{ turn: number, type: string, at: {q:number,r:number} }>,
 *   onPick: (h: {q:number,r:number}) => void,
 *   onOpen?: (log: object) => boolean,
 * }} handlers `onOpen` returns true to reveal newly unlocked optional quests.
 */
export function createLogPanel(el, handlers) {
  const TABS = Object.keys(el.tabs);
  const SUBTITLE = { quests: 'What there is to do', hunts: 'The lords of the countries you know', journal: 'Places found and what came of them · tap one to look at it' };
  /** The tab the player last chose, or null while the Log still chooses for them. */
  let chosen = null;
  let tab = TABS[0];
  /** Entries as last rendered (newest first), so a click maps to its hex. */
  let shown = [];
  /** The agenda's rows as last rendered. */
  let agendaShown = [];
  /** The hunts as last rendered. */
  let huntsShown = [];

  function showTab(id) {
    tab = id;
    for (const t of TABS) {
      const on = t === id;
      el.tabs[t].setAttribute('aria-selected', String(on));
      el.tabs[t].tabIndex = on ? 0 : -1;
      el.panels[t].hidden = !on;
    }
    if (el.subtitle) el.subtitle.textContent = SUBTITLE[id] ?? '';
  }

  /** One row of the quests or the hunts: its pip, its name, what it gives and how to go about it. */
  function questRow(q) {
    const li = document.createElement('li');
    li.className = 'log-quest';
    li.dataset.done = String(q.done);
    const pip = document.createElement('span');
    pip.className = 'log-quest__pip';
    pip.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span');
    name.className = 'log-quest__name';
    name.textContent = q.optional ? `Optional · ${q.title}` : q.title;
    const state = document.createElement('span');
    state.className = 'sr-only';
    state.textContent = q.done ? 'Done: ' : 'To do: ';
    name.prepend(state);
    const reward = document.createElement('span');
    reward.className = 'log-quest__reward';
    reward.textContent = `+${q.insight} insight`;
    const how = document.createElement('span');
    how.className = 'log-quest__how';
    how.textContent = q.how;
    li.append(pip, name, reward, how);
    return li;
  }

  function renderHunts() {
    if (!el.hunts) return;
    const log = handlers.hunts?.() ?? { hunts: [], note: '' };
    huntsShown = log.hunts;
    // The lords known and still standing, on the tab.
    const standing = log.hunts.filter((h) => !h.done).length;
    if (standing > 0) el.tabs.hunts.dataset.badge = String(standing);
    else delete el.tabs.hunts.dataset.badge;
    el.hunts.note.textContent = log.note;
    el.hunts.list.replaceChildren(...log.hunts.map((h, i) => {
      const li = questRow(h);
      if (h.at) {
        const go = document.createElement('button');
        go.type = 'button';
        go.className = 'log-quest__go';
        go.dataset.hunt = String(i);
        go.textContent = 'Look at its lair';
        li.append(go);
      }
      return li;
    }));
  }

  function renderQuests() {
    renderHunts();
    const log = handlers.quests();
    // The count of quests still to do, on the tab.
    if (log.left > 0) el.tabs.quests.dataset.badge = String(log.left);
    else delete el.tabs.quests.dataset.badge;
    el.quests.note.textContent = log.note;
    el.quests.list.replaceChildren(...log.quests.map((q) => {
      const li = questRow(q);
      if (q.at) {
        const go = document.createElement('button');
        go.type = 'button';
        go.className = 'log-quest__go';
        go.textContent = 'Track keeper';
        go.addEventListener('click', () => { handlers.onTrackKeeper(q.at); close(); });
        li.append(go);
      }
      return li;
    }));
    return log;
  }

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

  function renderJournal() {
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
      // Several things on one turn: the turn is shown over the first of them (and still read out with each).
      btn.toggleAttribute('data-same-turn', i > 0 && shown[i - 1].turn === e.turn);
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

  /** Every tab is drawn, so changing tab is only a matter of showing another. */
  function render() {
    const log = renderQuests();
    renderJournal();
    return log;
  }

  /** Open the Log, at `at` if given, else at the tab last chosen. */
  function open(at = null) {
    const log = render();
    const reveal = handlers.onOpen?.(log);
    showTab(reveal ? 'quests' : at ?? chosen ?? (log.left > 0 ? 'quests' : 'journal'));
    if (typeof el.dialog.showModal === 'function') el.dialog.showModal();
    else el.dialog.setAttribute('open', '');
    if (reveal) {
      const index = log.quests.findIndex((q) => q.optional && !q.done);
      el.quests.list.children[index]?.scrollIntoView({ block: 'start' });
    }
  }

  function close() {
    if (typeof el.dialog.close === 'function') el.dialog.close();
    else el.dialog.removeAttribute('open');
  }

  el.button.addEventListener('click', () => open());
  for (const t of TABS) {
    el.tabs[t].addEventListener('click', () => { chosen = t; showTab(t); });
    // Up and down (and left and right) move along the tabs, as a tab list should.
    el.tabs[t].addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const next = TABS[(TABS.indexOf(t) + step + TABS.length) % TABS.length];
      chosen = next;
      showTab(next);
      el.tabs[next].focus();
    });
  }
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
  el.hunts?.list.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-hunt]');
    const at = btn && huntsShown[Number(btn.dataset.hunt)]?.at;
    if (!at) return;
    close();
    handlers.onPick(at);
  });
  el.agenda?.list.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-agenda]');
    const row = btn && agendaShown[Number(btn.dataset.agenda)];
    if (!row) return;
    close();
    handlers.onPick({ q: row.at.q, r: row.at.r });
  });

  return {
    open,
    get isOpen() { return el.dialog.open; },
    /** The tab shown: 'quests', 'hunts' or 'journal'. */
    get tab() { return tab; },
    /** Re-render if open. */
    refresh() {
      if (el.dialog.open) render();
    },
  };
}

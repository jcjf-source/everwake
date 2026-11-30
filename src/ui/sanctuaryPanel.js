/**
 * The sanctuary screen (Task 12): opens when an expedition ends, by return
 * or defeat. It shows the expedition report, the insight balance and the
 * upgrades to learn with it, and the Set out button that starts the next
 * expedition. It replaces the Task 10 defeat notice.
 *
 * Between expeditions nothing can happen in the world, so the dialog cannot
 * be dismissed (Escape is ignored): Set out is the way back to the map.
 * Learning an upgrade re-renders the dialog in place and keeps focus on the
 * same button. The view comes from main.js (the last report and
 * progression.upgradeView), so the panel holds no game state.
 *
 * The Prepare section (G13), above Set out, lists every known blueprint
 * with its charges, its cost against what the pack holds and a Craft
 * button (disabled, with the reason, when crafting is refused), then the
 * pouch with its capacity and a Drop button per card. Crafting and
 * dropping re-render in place and keep focus, as learning an upgrade does.
 *
 * Prepare also lists the techniques mastered (systems/deck.js), each with a
 * Forget button. Forgetting is hard to undo (the place must be earned back
 * from a guard), so the button is pressed twice: once to arm it, which
 * says what it will do, and again to do it. Anything else pressed disarms
 * it. `onForget(id)` returns the text to show.
 *
 * The Workshop (W13), after the upgrades: the tools owned, every research
 * project with what its next level gives and needs against what you have,
 * and a Research button (disabled, with what is missing); then a Study
 * row for each relic carried with an unknown catch and each anomaly
 * sample of a kind not yet studied. `onResearch(id)` and `onStudy(target)`
 * return the text to show.
 */
import {
  reportTitle, reportSummary, reportRows, describeInsight, describeBalance, upgradeRow, setOutText, startRow,
} from './expeditionText.js';
import { craftRow } from './craftText.js';
import { describePouchHeading, pouchRows, describeMasteryHeading, masteryRows, describeForgetArmed, NO_MASTERY } from './pouchText.js';
import { projectRow, studyRow, describeTools } from './researchText.js';

/** A Pack-style row: a name, detail lines, an optional note, and one button. */
function makeRow({ key, name, details, note, button }) {
  const li = document.createElement('li');
  li.className = 'pack-row upgrade-row';
  const text = document.createElement('span');
  text.className = 'pack-row__text';
  const n = document.createElement('span');
  n.className = 'pack-row__name';
  n.textContent = name;
  text.append(n);
  for (const d of details) {
    const el = document.createElement('span');
    el.className = 'pack-row__detail';
    el.textContent = d;
    text.append(el);
  }
  li.append(text);
  if (note) {
    const el = document.createElement('span');
    el.className = 'pack-row__note';
    el.textContent = note;
    li.append(el);
  }
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'hud-button hud-button--small pack-button';
  btn.dataset.key = key;
  btn.textContent = button.text;
  btn.setAttribute('aria-label', button.label);
  btn.title = button.label;
  btn.disabled = !!button.disabled;
  li.append(btn);
  return li;
}

/**
 * @param {{ dialog: HTMLDialogElement, title: HTMLElement, summary: HTMLElement, rows: HTMLElement,
 *   insight: HTMLElement, balance: HTMLElement, upgrades: HTMLElement, message: HTMLElement,
 *   setOut: HTMLButtonElement, crafts: HTMLElement, pouch: HTMLElement, pouchHeading: HTMLElement,
 *   starts: HTMLElement, startsHeading: HTMLElement, leads?: HTMLElement, leadsHeading?: HTMLElement }} el
 * @param {{
 *   view: () => { report: object, insight: number, upgrades: object[], next: number,
 *     crafts: object[], pouch: { id: string, charges: number }[], capacity: number,
 *     starts: { at: { q: number, r: number }, name: string, tier: string, distance: number }[],
 *     leads?: { title: string, text: string }[] },
 *   onBuy: (id: string) => string,
 *   onCraft: (id: string) => string,
 *   onDrop: (index: number, card: string) => string,
 *   onSetOut: (from: { q: number, r: number } | null) => void,
 * }} handlers (W12: `leads` are the open leads' lines, ui/leadText.js openLeadLines; W09: `starts` are the attuned waystones an expedition can set
 *   out from; the one chosen, or null for the sanctuary, goes to `onSetOut`) `onBuy` learns the upgrade, `onCraft` crafts the card
 *   (systems/crafting.js) and `onDrop` drops a pouch card; each returns the text to show.
 */
export function createSanctuaryPanel(el, handlers) {
  el.dialog.addEventListener('cancel', (e) => e.preventDefault());

  // The screen's four parts are tabs (Report, Insight, Workshop, Prepare): one shows at a time, and
  // Set out stays in reach below them. Arrow keys move between tabs, as a tablist's do.
  const tabs = [...el.dialog.querySelectorAll('[role="tab"][data-tab]')];
  const panels = [...el.dialog.querySelectorAll('[role="tabpanel"][data-tab]')];
  function showTab(name, { focus = false } = {}) {
    for (const t of tabs) {
      const on = t.dataset.tab === name;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    }
    for (const p of panels) p.hidden = p.dataset.tab !== name;
    el.dialog.dataset.tab = name;
  }
  for (const t of tabs) {
    t.addEventListener('click', () => { showTab(t.dataset.tab); el.dialog.scrollTop = 0; });
    t.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      showTab(tabs[(tabs.indexOf(t) + step + tabs.length) % tabs.length].dataset.tab, { focus: true });
    });
  }
  /** W09: where the next expedition sets out from: null (the sanctuary) or an attuned waystone's hex. */
  let from = null;
  el.setOut.addEventListener('click', () => handlers.onSetOut(from));
  el.starts.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-key]');
    if (!btn || btn.disabled) return;
    const [, q, r] = btn.dataset.key.split(':');
    from = q === 'home' ? null : { q: Number(q), r: Number(r) };
    render();
    el.starts.querySelector(`button[data-key="${btn.dataset.key}"]`)?.focus();
  });
  el.upgrades.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-upgrade]');
    if (!btn || btn.disabled) return;
    const id = btn.dataset.upgrade;
    el.message.textContent = handlers.onBuy(id);
    render();
    // Keep focus on the same button; if it is now disabled (maxed or not
    // affordable), move it to Set out rather than losing it to the page.
    const same = el.upgrades.querySelector(`button[data-upgrade="${id}"]`);
    (same && !same.disabled ? same : el.setOut).focus();
  });

  // Prepare (G13). Focus stays on the button pressed (for Drop: the one now at the same place),
  // else the first enabled one in the section, else Set out.
  const refocus = (same) => {
    const next = same && !same.disabled ? same
      : el.crafts.querySelector('button:not(:disabled)') ?? el.pouch.querySelector('button:not(:disabled)');
    (next ?? el.setOut).focus();
  };
  el.crafts.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-key]');
    if (!btn || btn.disabled) return;
    const key = btn.dataset.key;
    el.message.textContent = handlers.onCraft(key.slice('craft:'.length));
    render();
    refocus(el.crafts.querySelector(`button[data-key="${key}"]`));
  });
  el.pouch.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-key]');
    if (!btn || btn.disabled) return;
    const [, index, card] = btn.dataset.key.split(':');
    el.message.textContent = handlers.onDrop(Number(index), card);
    render();
    const buttons = [...el.pouch.querySelectorAll('button')];
    refocus(buttons[Math.min(Number(index), buttons.length - 1)] ?? null);
  });

  // Mastery: Forget is pressed twice (see the header).
  let armed = null;
  if (el.mastery) {
    el.mastery.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-key]');
      if (!btn || btn.disabled) return;
      const id = btn.dataset.key.slice('forget:'.length);
      if (armed !== id) {
        armed = id;
        el.message.textContent = describeForgetArmed(id);
        render();
        el.mastery.querySelector(`button[data-key="forget:${id}"]`)?.focus();
        return;
      }
      armed = null;
      el.message.textContent = handlers.onForget(id);
      render();
      (el.mastery.querySelector('button:not(:disabled)') ?? el.setOut).focus();
    });
    // Pressing anything else lets the armed Forget go. (By the click's path, not its target: the list has
    // been drawn again by the time the click reaches the dialog, so the button pressed is no longer in it.)
    el.dialog.addEventListener('click', (e) => {
      if (armed === null || e.composedPath().includes(el.mastery)) return;
      // (Its prompt goes with it, unless what was pressed has already said something of its own.)
      if (el.message.textContent === describeForgetArmed(armed)) el.message.textContent = '';
      armed = null;
      renderMastery(handlers.view());
    });
  }

  function renderMastery(v) {
    if (!el.mastery || !v.mastery) return;
    el.masteryHeading.textContent = describeMasteryHeading(v.mastery.mastered.length, v.mastery.most);
    if (v.mastery.mastered.length === 0) {
      const li = document.createElement('li');
      li.className = 'pack-row pack-row--empty';
      li.textContent = NO_MASTERY;
      el.mastery.replaceChildren(li);
      return;
    }
    el.mastery.replaceChildren(...masteryRows(v.mastery, armed).map((r) => makeRow({
      key: `forget:${r.id}`, name: r.name, details: [r.detail], note: '', button: r.forget,
    })));
  }

  // W13: the Workshop (research projects, then studies). Focus as in Prepare.
  if (el.research) {
    el.research.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-key]');
      if (!btn || btn.disabled) return;
      const key = btn.dataset.key;
      const [kind, id] = key.split(':');
      el.message.textContent = kind === 'research' ? handlers.onResearch(id)
        : handlers.onStudy(kind === 'relic' ? { relic: id } : { sample: id });
      render();
      const same = el.research.querySelector(`button[data-key="${key}"]`);
      (same && !same.disabled ? same : el.research.querySelector('button:not(:disabled)') ?? el.setOut).focus();
    });
  }

  function renderResearch(v) {
    if (!el.research || !v.research) return;
    el.tools.textContent = describeTools(v.tools ?? []);
    el.research.replaceChildren(
      ...v.research.projects.map((p) => {
        const t = projectRow(p);
        return makeRow({
          // The detail line already shows each need against what you have, so no note; the button's label says what is missing.
          key: `research:${p.id}`, name: t.name, details: [t.about, t.detail], note: '',
          button: { text: t.button, label: t.label, disabled: !p.check.ok },
        });
      }),
      ...v.research.studies.map((s) => {
        const t = studyRow(s);
        const key = s.target.relic ? `relic:${s.target.relic}` : `sample:${s.target.sample}`;
        return makeRow({ key, name: t.name, details: [t.about], note: '', button: { text: t.button, label: t.label, disabled: !s.check.ok } });
      }),
    );
  }

  function renderPrepare(v) {
    el.crafts.replaceChildren(...v.crafts.map((c) => {
      const t = craftRow(c);
      return makeRow({
        key: `craft:${c.id}`, name: t.name, details: [t.about, t.cost], note: t.note,
        button: { text: t.button, label: t.label, disabled: !c.check.ok },
      });
    }));
    el.pouchHeading.textContent = describePouchHeading(v.pouch.length, v.capacity);
    if (v.pouch.length === 0) {
      const li = document.createElement('li');
      li.className = 'pack-row pack-row--empty';
      li.textContent = 'No battle cards.';
      el.pouch.replaceChildren(li);
      return;
    }
    el.pouch.replaceChildren(...pouchRows(v.pouch).map((r) => makeRow({
      key: `drop:${r.index}:${r.card}`, name: r.name, details: [r.detail], note: '', button: { text: r.drop.text, label: r.drop.label },
    })));
  }

  function render() {
    const v = handlers.view();
    const r = v.report;
    el.dialog.dataset.outcome = r.outcome;
    el.title.textContent = reportTitle(r);
    el.summary.textContent = reportSummary(r);
    el.rows.replaceChildren(...reportRows(r).flatMap((row) => {
      const dt = document.createElement('dt');
      dt.textContent = row.label;
      const dd = document.createElement('dd');
      dd.textContent = row.value;
      dd.dataset.key = row.key;
      return [dt, dd];
    }));
    el.insight.textContent = describeInsight(r.insight);
    el.balance.textContent = describeBalance(v.insight);
    el.upgrades.replaceChildren(...v.upgrades.map((u) => {
      const t = upgradeRow(u);
      const li = document.createElement('li');
      li.className = 'pack-row upgrade-row';
      li.dataset.upgrade = u.id;
      const text = document.createElement('span');
      text.className = 'pack-row__text';
      const name = document.createElement('span');
      name.className = 'pack-row__name';
      name.textContent = `${t.name} · ${t.level}`;
      const about = document.createElement('span');
      about.className = 'pack-row__detail';
      about.textContent = t.about;
      const detail = document.createElement('span');
      detail.className = 'pack-row__detail upgrade-row__effect';
      detail.textContent = t.detail;
      text.append(name, about, detail);
      li.append(text);
      if (t.note) {
        const note = document.createElement('span');
        note.className = 'pack-row__note';
        note.textContent = t.note;
        li.append(note);
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hud-button hud-button--small pack-button';
      btn.dataset.upgrade = u.id;
      btn.textContent = t.button;
      btn.setAttribute('aria-label', t.label);
      btn.title = t.label;
      btn.disabled = !u.check.ok;
      li.append(btn);
      return li;
    }));
    renderResearch(v);
    renderPrepare(v);
    renderMastery(v);
    renderStarts(v);
    renderLeads(v);
    el.setOut.textContent = setOutText(v.next, from && v.starts.find((s) => s.at.q === from.q && s.at.r === from.r)?.name);
  }

  // W12: open leads (and your remains), so a lead is a goal for the next expedition. Hidden when there are none.
  function renderLeads(v) {
    if (!el.leads) return;
    const lines = v.leads ?? [];
    el.leadsHeading.hidden = lines.length === 0;
    el.leads.hidden = lines.length === 0;
    el.leads.replaceChildren(...lines.map((t) => {
      const li = document.createElement('li');
      li.className = 'pack-row lead-row';
      const text = document.createElement('span');
      text.className = 'pack-row__text';
      const n = document.createElement('span');
      n.className = 'pack-row__name';
      n.textContent = t.title;
      const d = document.createElement('span');
      d.className = 'pack-row__detail';
      d.textContent = t.text;
      text.append(n, d);
      li.append(text);
      return li;
    }));
  }

  // W09: set out from the sanctuary or an attuned waystone. Hidden until one is attuned.
  function renderStarts(v) {
    const starts = v.starts ?? [];
    if (from && !starts.some((s) => s.at.q === from.q && s.at.r === from.r)) from = null;
    el.startsHeading.hidden = starts.length === 0;
    el.starts.hidden = starts.length === 0;
    if (starts.length === 0) { el.starts.replaceChildren(); return; }
    const row = (key, t, chosen) => {
      const li = makeRow({ key, name: t.name, details: [t.detail], note: '', button: { text: chosen ? 'Chosen' : 'Choose', label: t.label } });
      li.querySelector('button').setAttribute('aria-pressed', String(chosen));
      return li;
    };
    el.starts.replaceChildren(
      row('start:home:', startRow(null), from === null),
      ...starts.map((s) => row(`start:${s.at.q}:${s.at.r}`, startRow(s), !!from && from.q === s.at.q && from.r === s.at.r)),
    );
  }

  return {
    /** Open on the latest report (main.js, after a return or a defeat). */
    show() {
      armed = null;
      el.message.textContent = '';
      render();
      if (!el.dialog.open) {
        if (tabs.length) showTab('report');
        el.dialog.showModal();
      }
      // Focus Set out without scrolling to it: the report opens at its top.
      el.setOut.focus({ preventScroll: true });
      el.dialog.scrollTop = 0;
    },
    close() {
      if (el.dialog.open) el.dialog.close();
    },
    get open() {
      return el.dialog.open;
    },
  };
}

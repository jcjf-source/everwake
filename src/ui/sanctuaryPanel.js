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
 */
import {
  reportTitle, reportSummary, reportRows, describeInsight, describeBalance, upgradeRow, setOutText,
} from './expeditionText.js';
import { craftRow } from './craftText.js';
import { describePouchHeading, pouchRows } from './pouchText.js';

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
 *   setOut: HTMLButtonElement, crafts: HTMLElement, pouch: HTMLElement, pouchHeading: HTMLElement }} el
 * @param {{
 *   view: () => { report: object, insight: number, upgrades: object[], next: number,
 *     crafts: object[], pouch: { id: string, charges: number }[], capacity: number },
 *   onBuy: (id: string) => string,
 *   onCraft: (id: string) => string,
 *   onDrop: (index: number, card: string) => string,
 *   onSetOut: () => void,
 * }} handlers `onBuy` learns the upgrade, `onCraft` crafts the card
 *   (systems/crafting.js) and `onDrop` drops a pouch card; each returns the text to show.
 */
export function createSanctuaryPanel(el, handlers) {
  el.dialog.addEventListener('cancel', (e) => e.preventDefault());
  el.setOut.addEventListener('click', () => handlers.onSetOut());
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
    renderPrepare(v);
    el.setOut.textContent = setOutText(v.next);
  }

  return {
    /** Open on the latest report (main.js, after a return or a defeat). */
    show() {
      el.message.textContent = '';
      render();
      if (!el.dialog.open) el.dialog.showModal();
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

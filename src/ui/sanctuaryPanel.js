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
 * The Report tab is more than a list. At the head of the screen is a
 * picture of the sanctuary under the sky of the Wake's peak
 * (render/sceneArt.js, kept moving by ui/sceneBanner.js). The expedition's
 * headline numbers are tiles, each with an icon (`reportTiles`), which
 * arrive one after another and count up when the screen opens; the insight
 * earned is the last and the brightest. Under them, only the rows with
 * something to say (`reportDetails`), the things in them as chips.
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
 *
 * The Wanderer tab: the wanderer picker (ui/wandererPicker.js), its look and
 * background, with `handlers.wanderer: { choice(), onChoose(choice) }`.
 */
import {
  reportTitle, reportSummary, reportTiles, reportDetails, reportKicker, reportHighlights, reportBests, describeInsight, describeBalance, upgradeRow, setOutText, startRow,
} from './expeditionText.js';
import { createSceneBanner } from './sceneBanner.js';
import { craftRow } from './craftText.js';
import { describePouchHeading, pouchRows, describeMasteryHeading, masteryRows, describeForgetArmed, describeDisciplines, NO_MASTERY } from './pouchText.js';
import { projectRow, studyRow, describeTools } from './researchText.js';
import { createWandererPicker } from './wandererPicker.js';
import { SLOT_NAMES, bonusText, rarityWord, weaponBar } from './itemText.js';
import { relicDef } from '../data/relics.js';
import { catchText } from './relicText.js';
import { chipRow, glyphNode } from './glyphs.js';
import { itemIcon } from './iconArt.js';

/** The tiles' icons: line drawings on a 24-unit square, by the name `reportTiles` gives. */
const ICONS = Object.freeze({
  road: 'M6 21c2-6 2-12 0-18M18 21c-2-6-2-12 0-18M12 4v2.5M12 10v3M12 16.5v3.5',
  hourglass: 'M7 3h10M7 21h10M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9s8 4 8 9',
  wake: 'M2.5 9.5c3.2-4 6.3-4 9.5 0s6.3 4 9.5 0M2.5 15.5c3.2-4 6.3-4 9.5 0s6.3 4 9.5 0',
  place: 'M12 3l7 9-7 9-7-9zM12 10.2a1.8 1.8 0 100 3.6 1.8 1.8 0 000-3.6z',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  swords: 'M5 4l11 11M19 4L8 15M4.5 17.5l2 2M19.5 17.5l-2 2M6.5 14.5l3 3M17.5 14.5l-3 3',
  depth: 'M2.5 19.5l6.5-11 4 6 3-4 5.5 9zM9 8.5l1.8-3 1.7 3',
  pass: 'M3 21h4v-4h4v-4h4V9h4V5M19 5V2.5M19 2.5l2.5 2',
  insight: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z',
});

function iconOf(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('report-tile__icon');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', ICONS[name] ?? ICONS.place);
  svg.append(path);
  return svg;
}

/** How long a tile's number takes to count up, and how long after the tile before it the next one starts. */
const COUNT_MS = 750;
const TILE_GAP_MS = 80;

/** A Pack-style row: a name, detail lines, an optional note, and one button. */
function makeRow({ key, name, details, note, button, headline = null, glyph = null, chips = null, flavour = null }) {
  const li = document.createElement('li');
  li.className = 'pack-row upgrade-row';
  const text = document.createElement('span');
  text.className = 'pack-row__text';
  // What it does comes first, big (`headline`); then its name; its costs as chips; its flavour on hover.
  if (headline) text.append(headlineOf(headline, glyph));
  const n = document.createElement('span');
  n.className = headline ? 'pack-row__name pack-row__name--small' : 'pack-row__name';
  n.textContent = name;
  text.append(n);
  if (chips?.length) text.append(chipRow(chips.map((c) => ({ ...c, icon: c.item ? itemIcon(c.item) : undefined })), 'chips pack-row__chips'));
  if (flavour) li.title = flavour;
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

/** A row's headline: its glyph and what it does, in large type. */
function headlineOf(text, glyph) {
  const h = document.createElement('span');
  h.className = 'pack-row__headline';
  if (glyph) h.append(glyphNode(glyph, 'glyph pack-row__glyph'));
  h.append(text);
  return h;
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
  const motion = !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const banner = el.art ? createSceneBanner(el.art, { motion, isShown: () => el.dialog.open }) : null;
  const picker = el.wanderer && handlers.wanderer
    ? createWandererPicker(el.wanderer, { idPrefix: 'sanctuary-wanderer', choice: handlers.wanderer.choice, onChoose: handlers.wanderer.onChoose, locked: handlers.wanderer.locked })
    : null;
  let counting = 0;

  /** What the expedition kept for good (ui/expeditionText.js keptChips), first on the report, as gold chips. */
  function renderKept(chips) {
    if (!el.kept) return;
    el.kept.hidden = chips.length === 0;
    el.keptList.replaceChildren(...chips.map((text) => { const li = document.createElement('li'); li.textContent = text; return li; }));
  }

  /** The Company's Ledger (expeditionText.ledgerView): the bar to the next step, and the steps this expedition passed. */
  function renderLedger(l) {
    if (!el.ledger || !l) return;
    el.ledger.hidden = false;
    el.ledgerTotal.textContent = l.gained ? `· ${l.total} (+${l.gained})` : `· ${l.total}`;
    el.ledgerFill.style.setProperty('--share', String(l.share));
    el.ledgerNext.textContent = l.nextText;
    el.ledgerPassed.replaceChildren(...l.passed.map((p) => {
      const li = document.createElement('li');
      li.className = 'report-ledger__step';
      const name = document.createElement('span');
      name.className = 'report-ledger__name';
      name.textContent = p.name;
      const text = document.createElement('span');
      text.className = 'report-ledger__text';
      text.textContent = p.text;
      li.append(name, text);
      return li;
    }));
  }

  /** The run's highlights over the tiles: its heaviest blow and toughest foe (`reportHighlights`), a new best marked. */
  function renderHighlights(r, earlier) {
    if (!el.highlights) return;
    const list = reportHighlights(r, earlier);
    el.highlights.hidden = list.length === 0;
    el.highlights.replaceChildren(...list.map((h) => {
      const li = document.createElement('li');
      li.className = 'report-highlight';
      li.dataset.key = h.key;
      if (h.best) li.dataset.best = '';
      const label = document.createElement('span');
      label.className = 'report-highlight__label';
      label.textContent = h.label;
      const value = document.createElement('span');
      value.className = 'report-highlight__value';
      value.textContent = h.value;
      li.append(label, value);
      if (h.note) {
        const note = document.createElement('span');
        note.className = 'report-highlight__note';
        note.textContent = h.note;
        li.append(note);
      }
      if (h.best) li.append(bestBadge());
      li.setAttribute('aria-label', [`${h.label}: ${h.value}`, h.note, h.best ? 'a new best' : ''].filter(Boolean).join(', '));
      return li;
    }));
  }
  function bestBadge() {
    const b = document.createElement('span');
    b.className = 'report-best';
    b.textContent = 'New best';
    b.setAttribute('aria-hidden', 'true');
    return b;
  }

  /** The report's tiles (see the header). `earlier`: the reports before it, to mark a new best. */
  function renderTiles(r, earlier = []) {
    if (!el.tiles) return;
    const bests = reportBests(r, earlier);
    el.tiles.replaceChildren(...reportTiles(r, earlier).map((t, i) => {
      const li = document.createElement('li');
      li.className = 'report-tile';
      li.dataset.key = t.key;
      if (bests.has(t.key)) li.dataset.best = '';
      li.style.setProperty('--i', String(i));
      if (t.band) li.dataset.band = t.band;
      if (t.count === undefined) li.dataset.text = '';
      const value = document.createElement('span');
      value.className = 'report-tile__value';
      value.textContent = t.key === 'insight' ? `+${t.value}` : t.value;
      if (t.count !== undefined) value.dataset.count = String(t.count);
      const label = document.createElement('span');
      label.className = 'report-tile__label';
      label.textContent = t.label;
      li.append(iconOf(t.icon), value, label);
      if (bests.has(t.key)) li.append(bestBadge());
      if (t.note) {
        const note = document.createElement('span');
        note.className = 'report-tile__note';
        note.textContent = t.note;
        li.append(note);
      }
      // The whole tile, said once: "12 hexes from home, 31 steps".
      li.setAttribute('aria-label', [`${value.textContent} ${t.label}`, t.note, bests.has(t.key) ? 'a new best' : ''].filter(Boolean).join(', '));
      return li;
    }));
  }

  /** The screen has just opened: the tiles arrive in turn and their numbers count up (not with reduced motion). */
  function arrive() {
    if (!el.tiles || !motion) return;
    cancelAnimationFrame(counting);
    el.tiles.classList.remove('is-fresh');
    void el.tiles.offsetWidth; // restart the tiles' entrance
    el.tiles.classList.add('is-fresh');
    const values = [...el.tiles.querySelectorAll('.report-tile__value[data-count]')];
    const tiles = [...el.tiles.children];
    const t0 = performance.now();
    const sign = (v) => (v.closest('[data-key="insight"]') ? '+' : '');
    for (const v of values) v.textContent = `${sign(v)}0`;
    const tick = (now) => {
      let going = false;
      for (const v of values) {
        const start = t0 + 200 + tiles.indexOf(v.parentElement) * TILE_GAP_MS;
        const x = Math.min(1, Math.max(0, (now - start) / COUNT_MS));
        const eased = 1 - (1 - x) ** 3;
        v.textContent = `${sign(v)}${Math.round(Number(v.dataset.count) * eased)}`;
        if (x < 1) going = true;
      }
      counting = going && el.dialog.open ? requestAnimationFrame(tick) : 0;
      if (!counting) for (const v of values) v.textContent = `${sign(v)}${v.dataset.count}`;
    };
    counting = requestAnimationFrame(tick);
  }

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
    t.addEventListener('click', () => { delete t.dataset.new; showTab(t.dataset.tab); el.dialog.scrollTop = 0; });
    t.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const shown = tabs.filter((x) => !x.hidden);
      showTab(shown[(shown.indexOf(t) + step + shown.length) % shown.length].dataset.tab, { focus: true });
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
  /** Briefly highlight the matching row after an upgrade, research, study or craft. */
  function flashRow(container, selector) {
    if (!motion) return;
    const row = container?.querySelector(selector)?.closest('.pack-row');
    if (!row) return;
    row.classList.remove('is-flashed');
    void row.offsetWidth;
    row.classList.add('is-flashed');
  }

  el.upgrades.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-upgrade]');
    if (!btn || btn.disabled) return;
    const id = btn.dataset.upgrade;
    el.message.textContent = handlers.onBuy(id);
    render();
    flashRow(el.upgrades, `button[data-upgrade="${id}"]`);
    // Keep focus on the same button; if it is now disabled (maxed or not
    // affordable), move it to Set out rather than losing it to the page.
    const same = el.upgrades.querySelector(`button[data-upgrade="${id}"]`);
    (same && !same.disabled ? same : el.setOut).focus();
  });

  if (el.requisitions) {
    el.requisitions.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-key]');
      if (!btn || btn.disabled) return;
      const key = btn.dataset.key;
      const id = key.slice('req:'.length);
      el.message.textContent = handlers.onRequisition?.(id) ?? '';
      render();
      flashRow(el.requisitions, `button[data-key="${key}"]`);
      const same = el.requisitions.querySelector(`button[data-key="${key}"]`);
      (same && !same.disabled ? same : el.setOut).focus();
    });
  }

  if (el.armory) {
    el.armory.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-key]');
      if (!btn || btn.disabled) return;
      const key = btn.dataset.key;
      const parts = key.split(':');
      const kind = parts[0];
      el.message.textContent = handlers.onArmory?.(kind, parts.slice(1)) ?? '';
      render();
      flashRow(el.armory, `button[data-key="${key}"]`);
      const same = el.armory.querySelector(`button[data-key="${key}"]`);
      (same && !same.disabled ? same : el.armory.querySelector('button:not(:disabled)') ?? el.setOut).focus();
    });
  }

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
    flashRow(el.crafts, `button[data-key="${key}"]`);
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
    el.masteryHeading.textContent = describeMasteryHeading(v.mastery.mastered.length, v.mastery.most, v.mastery);
    if (el.disciplines) el.disciplines.textContent = describeDisciplines(v.mastery.disciplines);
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
      flashRow(el.research, `button[data-key="${key}"]`);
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
          // What it opens up, then its costs as chips against what you have (green enough, red short);
          // how it is made is its flavour, on hover. The button's label says what is missing.
          key: `research:${p.id}`, name: t.name, details: [], note: '',
          headline: t.headline, glyph: 'tool', chips: t.chips, flavour: t.about,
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

  function renderRequisitions(v) {
    if (!el.requisitions || !v.requisitions) return;
    el.requisitions.replaceChildren(...v.requisitions.map((r) => {
      const why = r.check.ok ? '' : r.check.reason === 'tooCostly' ? `needs ${r.cost} insight`
        : r.check.reason === 'pouchFull' ? 'belt full'
        : r.check.reason === 'noneToHone' ? 'no rank I mastery' : r.check.reason;
      return makeRow({
        key: `req:${r.id}`,
        name: r.name,
        details: [r.detail],
        note: why,
        button: { text: `${r.cost} insight`, label: `${r.name} (${r.cost} insight)${why ? ` — ${why}` : ''}`, disabled: !r.check.ok },
      });
    }));
  }

  function renderArmory(v) {
    if (!el.armory || !v.armory) return;
    const rows = [];
    for (const w of v.armory.worn) {
      if (!w.item) continue;
      const bonus = bonusText(w.item);
      const tWhy = w.temper.ok ? '' : w.temper.reason === 'maxed' ? 'maxed'
        : w.temper.reason === 'tooCostly' ? '20 insight'
        : w.temper.reason === 'noMaterials' ? '2 stone, 1 wood' : '';
      rows.push(makeRow({
        key: `temper:${w.slot}`,
        name: `${SLOT_NAMES[w.slot]}: ${w.def.name}`,
        details: [[rarityWord(w.item), bonus].filter(Boolean).join(' · ') || 'Plain gear', ...(weaponBar(w.item) ? [weaponBar(w.item).text] : []), w.temper.ok ? 'Temper: 20 insight, 2 stone, 1 wood' : `Temper: ${tWhy || 'unavailable'}`],
        note: tWhy,
        button: { text: 'Temper', label: `Temper ${w.def.name}${tWhy ? ` (${tWhy})` : ' (20 insight, 2 stone, 1 wood)'}`, disabled: !w.temper.ok },
      }));
    }
    for (const c of v.armory.carried) {
      const li = document.createElement('li');
      li.className = 'pack-row upgrade-row';
      const text = document.createElement('span');
      text.className = 'pack-row__text';
      const n = document.createElement('span');
      n.className = 'pack-row__name';
      n.textContent = `${c.def.name}${c.count > 1 ? ` ×${c.count}` : ''}`;
      const d = document.createElement('span');
      d.className = 'pack-row__detail';
      const bonus = bonusText(c.item);
      const y = c.salvage.ok ? `Salvage: +${c.salvage.yield.wood} wood, +${c.salvage.yield.stone} stone, +${c.salvage.yield.insight} insight` : '';
      d.textContent = [rarityWord(c.item), bonus, weaponBar(c.item)?.text, y].filter(Boolean).join(' · ');
      text.append(n, d);
      li.append(text);
      const eq = document.createElement('button');
      eq.type = 'button';
      eq.className = 'hud-button hud-button--small pack-button';
      eq.dataset.key = `equip:${c.item}`;
      eq.textContent = 'Equip';
      eq.disabled = !c.equip.ok;
      eq.title = `Equip ${c.def.name}`;
      const sal = document.createElement('button');
      sal.type = 'button';
      sal.className = 'hud-button hud-button--small pack-button';
      sal.dataset.key = `salvage:${c.item}`;
      sal.textContent = 'Salvage';
      sal.disabled = !c.salvage.ok;
      sal.title = y || `Salvage ${c.def.name}`;
      li.append(eq, sal);
      rows.push(li);
    }
    for (const r of v.armory.relics) {
      const def = relicDef(r.id);
      if (!def) continue;
      rows.push(makeRow({
        key: `relic:${r.index}:${r.id}:${r.slotted ? '0' : '1'}`,
        name: `Relic: ${def.name}`,
        details: [`${def.upside} Catch: ${catchText(r.id, r.known)}`],
        note: r.slotted ? 'slotted' : '',
        button: {
          text: r.slotted ? 'Unslot' : 'Slot',
          label: `${r.slotted ? 'Unslot' : 'Slot'} ${def.name}`,
          disabled: !r.check.ok,
        },
      }));
    }
    if (rows.length === 0) {
      const li = document.createElement('li');
      li.className = 'pack-row pack-row--empty';
      li.textContent = 'Nothing worn or carried yet. Setting out equips the starting kit.';
      el.armory.replaceChildren(li);
      return;
    }
    el.armory.replaceChildren(...rows);
  }

  function renderPrepare(v) {
    el.crafts.replaceChildren(...v.crafts.map((c) => {
      const t = craftRow(c);
      return makeRow({
        // The same grammar as every row: what it does first (the card's words), its name small, its costs as chips.
        key: `craft:${c.id}`, name: t.name, details: [], headline: t.about, glyph: 'card', chips: t.chips, note: t.note,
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
    if (el.kicker) el.kicker.textContent = reportKicker(r);
    renderKept(v.kept ?? []);
    renderLedger(v.ledger);
    renderHighlights(r, v.earlier ?? []);
    renderTiles(r, v.earlier ?? []);
    el.rows.replaceChildren(...reportDetails(r).flatMap((row) => {
      const dt = document.createElement('dt');
      dt.textContent = row.label;
      const dd = document.createElement('dd');
      dd.dataset.key = row.key;
      if (row.items) {
        // A row that lists things: each thing a chip.
        const ul = document.createElement('ul');
        ul.className = 'report-chips';
        ul.append(...row.items.map((text) => { const li = document.createElement('li'); li.textContent = text; return li; }));
        dd.append(ul);
      } else dd.textContent = row.value;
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
      // What it does, big: "+4 → +8 max health". Its name and level under it; its flavour on hover.
      const name = document.createElement('span');
      name.className = 'pack-row__name pack-row__name--small';
      name.textContent = t.short;
      text.append(headlineOf(t.headline, t.glyph), name);
      li.title = t.about;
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
      // "Learn" and its price as a chip with insight's mark, like every other cost.
      const [verb, price] = t.button.split(' · ');
      btn.replaceChildren(verb);
      if (price) {
        const cost = document.createElement('span');
        cost.className = 'pack-button__cost';
        cost.append(glyphNode('insight', 'glyph'), price);
        btn.append(cost);
      }
      btn.setAttribute('aria-label', t.label);
      btn.title = t.label;
      btn.disabled = !u.check.ok;
      li.append(btn);
      return li;
    }));
    renderRequisitions(v);
    renderResearch(v);
    renderPrepare(v);
    renderArmory(v);
    renderMastery(v);
    renderStarts(v);
    renderLeads(v);
    picker?.render();
    // Mark tabs that have affordable upgrades, ready Workshop projects/studies, or craftable cards.
    const upgradesLeft = (v.upgrades ?? []).some((u) => u.cost !== null);
    const upgradeReady = (v.upgrades ?? []).filter((u) => u.check?.ok).length;
    const reqReady = (v.requisitions ?? []).filter((r) => r.check?.ok).length;
    const temperReady = (v.armory?.worn ?? []).filter((w) => w.temper?.ok).length;
    const counts = {
      insight: upgradesLeft ? upgradeReady : reqReady,
      workshop: (v.research?.projects ?? []).filter((p) => p.check?.ok).length
        + (v.research?.studies ?? []).filter((s) => s.check?.ok).length,
      prepare: (v.crafts ?? []).filter((c) => c.check?.ok).length + temperReady,
    };
    // The tabs open as they are needed (ui/firstTime.js): Report, Insight and the Wanderer always; the
    // Workshop once a project or study can be done, Prepare once something can be crafted or tempered
    // (or either from the third expedition on). A tab met for the first time says "New".
    const needed = {
      workshop: counts.workshop > 0 || v.next >= 3,
      prepare: counts.prepare > 0 || v.next >= 3,
    };
    const seen = handlers.seen ?? null;
    for (const t of tabs) {
      const name = t.dataset.tab;
      const gated = Object.hasOwn(needed, name);
      const open = !gated || !seen || seen.has(`tab:${name}`) || needed[name];
      if (gated && open && seen?.mark(`tab:${name}`) && !seen.showAll) {
        t.dataset.new = '';
        handlers.onNewTab?.(name);
      }
      t.hidden = !open;
      const n = counts[name] ?? 0;
      if (n > 0) t.dataset.badge = String(n);
      else delete t.dataset.badge;
    }
    if (tabs.find((t) => t.dataset.tab === el.dialog.dataset.tab)?.hidden) showTab('report');
    // "Set out", and under it, small, which expedition and from where: one line for the deed, on any screen.
    const said = setOutText(v.next, from && v.starts.find((s) => s.at.q === from.q && s.at.r === from.r)?.name);
    const [deed, ...rest] = said.split(' · ');
    const small = document.createElement('span');
    small.className = 'set-out__next';
    small.textContent = rest.join(' · ');
    el.setOut.replaceChildren(deed, ...(rest.length ? [small] : []));
    el.setOut.setAttribute('aria-label', said);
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
      picker?.reset();
      render();
      const opening = !el.dialog.open;
      if (opening) {
        if (tabs.length) showTab('report');
        el.dialog.showModal();
        banner?.show(handlers.view().banner ?? null);
        arrive();
      }
      // Focus Set out without scrolling to it: the report opens at its top.
      el.setOut.focus({ preventScroll: true });
      el.dialog.scrollTop = 0;
    },
    close() {
      cancelAnimationFrame(counting);
      counting = 0;
      banner?.stop();
      if (el.dialog.open) el.dialog.close();
    },
    get open() {
      return el.dialog.open;
    },
  };
}

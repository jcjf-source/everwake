/**
 * The sanctuary screen (Task 12; Sanctuary A, "the place itself"): opens
 * when an expedition ends, by return or defeat, and Set out is the way back
 * to the map.
 *
 * The screen is the place: the standing stones fill it
 * (render/sanctuaryScene.js), under the sky of the Wake's peak, and each
 * station stands in the scene with a button over it, its name and what is
 * ready there: the Wanderer's tent, the Workbench, the Insight stone, the
 * Armoury, the Hearth and the Gate. Tools researched at the workbench
 * appear in the scene as they are built. A short arrival card says how the
 * expedition went (its headline tiles count up as the screen opens); the
 * full report is at the hearth.
 *
 * Opening a station slides its panel in at the side (the whole screen on a
 * phone), with the scene lit behind it; "Back to the stones" or Escape
 * closes it and gives focus back to the station's button. What each station
 * holds:
 *  - the hearth: the full report (tiles, highlights, rows, the Ledger);
 *  - the insight stone: the upgrades to learn with insight, and requisitions;
 *  - the workbench: research, studies, permanent buildings and crafting
 *    cards for the pouch from blueprints (G13);
 *  - the armoury: gear, relics, tempering and salvage, the pouch with a Drop
 *    button per card, and the techniques mastered, each with a choice of
 *    Hone (where possible) and Forget
 *    (pressed twice: once to arm it, which says what it does, and again);
 *  - the tent: the wanderer picker (ui/wandererPicker.js);
 *  - the gate: open leads, where to set out from (W09), and Set out.
 *
 * Coming home is told in three parts (`data-stage` on the dialog). First the
 * arrival: the card says how the expedition went, in the place's own voice,
 * with Continue. Then the rite, a few seconds long and hurried by a tap: the
 * insight banked rises from the fire into the great stone, each stone of the
 * ring whose deed is newly done is lit (systems/saga.js), and at most one
 * station is uncovered. Then home: the card is the place itself, with the
 * stones lit so far and the one thing worth doing next, and a light stands on
 * that station. Opening a station or setting out at any point settles the
 * rite at once: nothing is ever waited for.
 *
 * The first visit teaches the Insight stone. As soon as the player can
 * afford a building the Workbench opens, even on this first return.
 * Otherwise the rite reveals one station per later visit, favouring the
 * Armoury when there is gear to see to.
 *
 * Between expeditions nothing can happen in the world, so the dialog cannot
 * be dismissed. Every action re-renders in place and keeps focus on the
 * same button (or the first one enabled near it). The view comes from
 * main.js, so the panel holds no game state. The workbench and armoury open
 * as they are needed (ui/firstTime.js keys `tab:workshop`, `tab:prepare`);
 * which stones this browser has seen lit, and which reports it has seen
 * banked, are kept there too (`stone:<world>:<id>`, `banked:<world>:<n>`),
 * with the lords' candles seen lit (`candle:<world>:<country>`): a candle
 * newly lit has its own part in the rite, after the stones.
 */
import { markCardKeywords } from './cardFace.js';
import { bindGlossary } from './cardGlossary.js';
import {
  reportTitle, reportSummary, reportTiles, reportDetails, reportKicker, reportHighlights, reportBests, describeInsight, describeBalance, upgradeRow, setOutText, startRow,
} from './expeditionText.js';
import { sanctuarySceneMarkup, projectArt, STATIONS, VIEW } from '../render/sanctuaryScene.js';
import { arrivalLine, arrivalRewards, arrivalTiles, waitingCard, homeCard, stationName, stationStatus, storesOf, sceneLabel, RITE, insightBought } from './sanctuaryText.js';
import { sagaStrip, kindleCard, kindleMany, roadAhead, roadHeading, arrivalVoice, nextStep, stoneName, STONES, candleCard, candleMany, candleTip, candleCount } from './sagaText.js';
import { toolDef, projectDef } from '../data/research.js';
import { MASTERY } from '../data/expeditionTuning.js';
import { makeCairn } from '../render/cairn/controller.js';
import { cairnVisit } from '../render/cairn/visit.js';
import { craftRow } from './craftText.js';
import { createMasteryPreview } from './masteryPreview.js';
import { createReturnPicker } from './returnPicker.js';
import { describePouchHeading, pouchRows, describeMasteryHeading, masteryRows, describeForgetArmed, describeDisciplines, NO_MASTERY } from './pouchText.js';
import { projectRow, studyRow, describeTools } from './researchText.js';
import { createWandererPicker } from './wandererPicker.js';
import { SLOT_NAMES, bonusText, rarityWord, weaponBar } from './itemText.js';
import { relicDef } from '../data/relics.js';
import { rarityOf, slotOf } from '../data/items.js';
import { TEMPER_COST } from '../systems/sanctuaryPrep.js';
import { catchText, RELIC_RARITY, RELIC_LABEL } from './relicText.js';
import { chipRow, chipNode, glyphNode, costChip } from './glyphs.js';
import { iconImage, heartImage, itemIcon, relicIcon } from './iconArt.js';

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

/** A filled diamond for each earned rank. The name gives the same count in text. */
function rankMarks(level, max) {
  const marks = document.createElement('span');
  marks.className = 'rank-marks';
  marks.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < max; i++) {
    const mark = document.createElement('i');
    if (i < level) mark.className = 'earned';
    marks.append(mark);
  }
  return marks;
}

/** One radio group per mastered technique. The selected number is the starting count. */
function copyPicker({ id, name, copies }) {
  const group = document.createElement('span');
  group.className = 'mastery-copies';
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', `Starting copies of ${name}`);
  group.append('Starting copies');
  const options = document.createElement('span');
  for (let n = 0; n <= MASTERY.maxCopies; n++) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = `copies-${id}`;
    input.dataset.copies = id;
    input.value = String(n);
    input.checked = n === copies;
    label.append(input, String(n));
    options.append(label);
  }
  group.append(options);
  return group;
}

function makeRow({ key, name, details, note, button, headline = null, glyph = null, chips = null, flavour = null, rarity = null, chipsLabel = '', second = null, art, img = null, preview, rank }) {
  const li = document.createElement('li');
  li.className = 'pack-row upgrade-row';
  li.dataset.action = key.split(':')[0];
  if (img) {
    const icon = document.createElement('span');
    icon.className = 'gear-art';
    icon.innerHTML = `<img src="${img}" alt="" decoding="async" draggable="false">`;
    li.append(icon);
  } else if (art) {
    const icon = document.createElement('span');
    icon.className = 'gear-art';
    icon.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${art}</svg>`;
    li.append(icon);
  }
  if (rarity) li.dataset.rarity = rarity; // a piece of gear: its name in its rarity's colour (css/main.css)
  const text = document.createElement('span');
  text.className = 'pack-row__text';
  // What it does comes first, big (`headline`); then its name; its costs as chips; its flavour on hover.
  if (headline) text.append(headlineOf(headline, glyph));
  const n = document.createElement('span');
  n.className = headline ? 'pack-row__name pack-row__name--small' : 'pack-row__name';
  n.textContent = name;
  if (rank) n.append(rankMarks(rank.level, rank.max));
  text.append(n);
  if (chips?.length) {
    const row = chipRow(chips.map((c) => ({ ...c, icon: c.item ? itemIcon(c.item) : undefined })), 'chips pack-row__chips');
    // What the chips are, where it is not the row's one price ("Temper", "Salvage gives").
    if (chipsLabel) row.prepend(Object.assign(document.createElement('span'), { className: 'pack-row__chips-label', textContent: chipsLabel }));
    text.append(row);
  }
  if (flavour) li.title = flavour;
  for (const d of details) {
    const el = document.createElement('span');
    el.className = 'pack-row__detail';
    el.textContent = d;
    text.append(el);
  }
  if (preview) {
    const line = document.createElement('span');
    line.className = 'gear-preview';
    line.textContent = preview;
    text.append(line);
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
  if (!button.disabled && /^(temper|research|craft|req|equip|hone|master):/.test(key)) btn.classList.add('hud-button--primary');
  btn.dataset.key = key;
  btn.textContent = button.text;
  if (button.price !== undefined) btn.append(priceOf(button.price, button.short));
  btn.setAttribute('aria-label', button.label);
  btn.title = button.label;
  btn.disabled = !!button.disabled;
  li.append(btn);
  // A second, quieter thing to do with the row (the Armoury's Salvage beside Equip).
  if (second) {
    const b2 = document.createElement('button');
    b2.type = 'button';
    b2.className = 'hud-button hud-button--small pack-button pack-button--ghost';
    b2.dataset.key = second.key;
    b2.textContent = second.text;
    if (second.price !== undefined) b2.append(priceOf(second.price, second.short));
    b2.setAttribute('aria-label', second.label);
    b2.title = second.label;
    b2.disabled = !!second.disabled;
    li.append(b2);
  }
  if (/^(craft|drop|master|hone|forget):/.test(key)) {
    markCardKeywords(li);
    if (li.dataset.glossary && btn.disabled) li.tabIndex = 0;
    bindGlossary(li);
  }
  return li;
}

/** What a button costs in insight, as a chip on it with insight's mark; `short`: more than you have (css/sanctuary.css). */
function priceOf(price, short = false) {
  const cost = document.createElement('span');
  cost.className = 'pack-button__cost';
  if (short) cost.dataset.short = '';
  cost.append(glyphNode('insight', 'glyph'), String(price));
  return cost;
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
 *   setOut: HTMLButtonElement, carry: HTMLDialogElement, crafts: HTMLElement, pouch: HTMLElement, pouchHeading: HTMLElement,
 *   research: HTMLElement, buildings: HTMLElement, requisitions: HTMLElement, armory: HTMLElement, mastery: HTMLElement,
 *   starts: HTMLElement, startsHeading: HTMLElement, leads?: HTMLElement, leadsHeading?: HTMLElement }} el
 * @param {{
 *   view: () => { report: object, insight: number, upgrades: object[], next: number, carry: { choices: string[], limit: number },
 *     research: object, buildings: string[], tools: string[], requisitions: object[], armory: object, mastery: object,
 *     crafts: object[], pouch: { id: string, charges: number }[], capacity: number,
 *     starts: { at: { q: number, r: number }, name: string, tier: string, distance: number }[],
 *     leads?: { title: string, text: string }[] },
 *   onBuy: (id: string) => string,
 *   onResearch: (id: string) => string,
 *   onStudy: (target: object) => string,
 *   onBearing: (kind: string) => string,
 *   onRequisition: (id: string, technique?: string) => string,
 *   onArmory: (kind: string, args: string[]) => string,
 *   onForget: (id: string) => string,
 *   onCopies: (id: string, copies: number) => string,
 *   onCraft: (id: string) => string,
 *   onDrop: (index: number, card: string) => string,
 *   onSetOut: (from: { q: number, r: number } | null, carry: string[]) => void,
 * }} handlers (W12: `leads` are the open leads' lines, ui/leadText.js openLeadLines; W09: `starts` are the attuned waystones an expedition can set
 *   out from; the one chosen, or null for the sanctuary, goes to `onSetOut`) `onBuy` learns the upgrade, `onCraft` crafts the card
 *   (systems/crafting.js) and `onDrop` drops a pouch card; each returns the text to show.
 */
export function createSanctuaryPanel(el, handlers) {
  const motion = !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const picker = el.wanderer && handlers.wanderer
    ? createWandererPicker(el.wanderer, {
      idPrefix: 'sanctuary-wanderer', choice: handlers.wanderer.choice, locked: handlers.wanderer.locked,
      onChoose(choice) {
        const result = handlers.wanderer.onChoose(choice);
        if (result.ok) {
          portrait = true;
          syncModel(handlers.view());
        }
        return result;
      },
    })
    : null;
  let counting = 0;
  /** Where focus goes when the button pressed is gone: Back in an open station, else Set out. */
  const fallback = () => (open ? el.back : el.setOut);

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
  function renderTiles(r, earlier = [], into = el.tiles, pick = null) {
    if (!into) return;
    const bests = reportBests(r, earlier);
    const all = reportTiles(r, earlier);
    into.replaceChildren(...(pick ? pick(all, bests, r) : all).map((t, i) => {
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
  function arrive(into = el.tiles) {
    if (!into || !motion) return;
    cancelAnimationFrame(counting);
    into.classList.remove('is-fresh');
    void into.offsetWidth; // restart the tiles' entrance
    into.classList.add('is-fresh');
    const values = [...into.querySelectorAll('.report-tile__value[data-count]')];
    const tiles = [...into.children];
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

  // The stations (see the header). One is open at a time, or none ("the stones").
  const buttons = [...el.dialog.querySelectorAll('button.station[data-station]')];
  const parts = [...el.dialog.querySelectorAll('.station-panel__part[data-station]')];
  // Each button stands at its station's foot in the scene (render/sanctuaryScene.js STATIONS), as fractions of the scene's box.
  for (const b of buttons) {
    const at = STATIONS[b.dataset.station]?.at;
    if (!at) continue;
    b.style.setProperty('--x', `${(at[0] / VIEW.w) * 100}%`);
    b.style.setProperty('--y', `${(at[1] / VIEW.h) * 100}%`);
    b.setAttribute('aria-expanded', 'false');
  }
  let open = null;
  let selectedPlot = null;
  let selectedTool = null;
  let portrait = false;
  const cairnLabels = new Map();
  const cairn = el.canvas && makeCairn({
    canvas: el.canvas, horizon: el.horizon, dialog: el.dialog, tip: el.cairnTip, quality: handlers.quality, reset: el.resetView,
    activate({ station, prop, portrait, upgrade }) {
      if (prop) return openProject(prop);
      if (upgrade) choices.set(el.upgrades.closest('[data-station]'), el.upgrades.closest('[data-section]'));
      openStation(station, { seated: portrait });
      if (upgrade) {
        const selector = `button[data-upgrade="${upgrade}"]`;
        el.upgrades.querySelector(selector)?.closest('li')?.scrollIntoView({ block: 'nearest' });
        flashRow(el.upgrades, selector);
      }
    },
    label({ station, prop, portrait, stone, country, upgrade }) {
      if (portrait) return 'Wanderer';
      return cairnLabels.get(stone ?? country ?? upgrade) ?? projectDef(prop)?.name ?? stationName(station);
    },
    highlight(id) {
      for (const b of buttons) b.classList.toggle('is-pointed', id === b.dataset.station);
      for (const [key, link] of shortcuts) link.classList.toggle('is-pointed', id === key);
    },
  });

  // Preview a site without spending anything. Only the existing Build action
  // changes the game. Read the same visit, including the timing of the rite.
  function syncModel(v, { uncover = null, cue = null } = {}) {
    if (!cairn) return;
    const shown = buttons.filter((b) => !b.hidden || b.dataset.station === uncover).map((b) => b.dataset.station);
    const page = open === 'workbench' ? choices.get(el.buildings.closest('[data-station]'))?.id : null;
    const building = page === 'workshop-build';
    if (building && !selectedPlot) {
      const proposals = v.research.projects.filter((p) => p.def.building);
      selectedPlot = (proposals.find((p) => p.check.ok) ?? proposals.find((p) => !p.level) ?? proposals[0])?.id;
    }
    for (const site of el.sites.querySelectorAll('[data-site]')) {
      site.setAttribute('aria-pressed', String(site.dataset.site === selectedPlot));
    }
    for (const row of el.buildings.children) row.toggleAttribute('data-preview', row.dataset.plot === selectedPlot);
    cairnLabels.clear();
    for (const s of v.saga ?? []) {
      const lit = s.lit && !pendingStones.includes(s.id);
      cairnLabels.set(s.id, `${stoneName(s.id)} · ${lit ? 'Lit' : STONES[s.id].deed}`);
    }
    for (const c of v.candles ?? []) cairnLabels.set(c.country, candleTip(c.lord, c.land));
    for (const u of v.upgrades) cairnLabels.set(u.id, `${u.def.name} · ${u.level} of ${u.max}`);
    const visit = cairnVisit(v, {
      stage, open, shown, pendingStones, pendingCandles, portrait, cue, look: handlers.wanderer?.choice(),
      project: building ? selectedPlot : page === 'workshop-research' ? selectedTool : null,
    });
    el.canvas.setAttribute('aria-label', sceneLabel(sceneProps(v), visit.sky.name));
    cairn.update(visit);
  }
  let pendingSalvage = null;
  function openStation(id, { focus = true, seated = false } = {}) {
    if (!STATIONS[id]) return;
    settleVisit();
    if (buttons.find((b) => b.dataset.station === id)?.hidden) return;
    if (fresh === id) fresh = null;
    open = id;
    portrait = seated;
    pendingSalvage = null;
    if (id !== 'armoury' && armed !== null) armed = null;
    el.message.textContent = '';
    el.dialog.dataset.view = 'station';
    el.dialog.dataset.open = id;
    for (const p of parts) p.hidden = p.dataset.station !== id;
    for (const b of buttons) b.setAttribute('aria-expanded', String(b.dataset.station === id));
    const btn = buttons.find((b) => b.dataset.station === id);
    if (btn) delete btn.dataset.new;
    el.station.hidden = false;
    el.stationTitle.textContent = stationName(id);
    const [x, y, w, h] = STATIONS[id].frame;
    el.stationArt?.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
    render();
    el.stationBody.scrollTop = 0;
    if (id === 'hearth') arrive(el.tiles);
    if (focus) el.back.focus();
  }
  function closeStation() {
    if (open === null) return;
    const was = open;
    open = null;
    pendingSalvage = null;
    armed = null;
    el.dialog.dataset.view = 'stones';
    delete el.dialog.dataset.open;
    el.station.hidden = true;
    for (const b of buttons) b.setAttribute('aria-expanded', 'false');
    render();
    const btn = buttons.find((b) => b.dataset.station === was && !b.hidden);
    (btn ?? fallback()).focus();
  }
  for (const b of buttons) b.addEventListener('click', () => openStation(b.dataset.station));
  // Mirror the available stations so a player can spend, compare and change
  // equipment without closing the panel between every decision.
  const nav = document.createElement('nav');
  nav.className = 'station-nav';
  nav.setAttribute('aria-label', 'Sanctuary stations');
  const shortcuts = new Map();
  for (const b of buttons) {
    const id = b.dataset.station;
    const caption = document.createElement('span');
    caption.className = 'cairn-caption';
    caption.textContent = { tent: 'Wanderer', stone: 'Insight', gate: 'Gate' }[id] ?? stationName(id);
    caption.dataset.short = { tent: 'Tent', workbench: 'Bench' }[id] ?? caption.textContent;
    b.append(caption);
    const link = document.createElement('button');
    link.type = 'button';
    link.dataset.shortcut = id;
    link.setAttribute('aria-controls', b.getAttribute('aria-controls'));
    const name = document.createElement('span');
    name.className = 'station__text';
    name.textContent = stationName(id);
    link.append(b.querySelector('.station__icon').cloneNode(true), name, caption.cloneNode(true));
    link.setAttribute('aria-label', stationName(id));
    link.addEventListener('click', () => openStation(id, { focus: false }));
    for (const control of [link, b]) {
      control.addEventListener('mouseenter', () => cairn?.focus(id));
      control.addEventListener('mouseleave', () => cairn?.focus(null));
      control.addEventListener('focus', () => cairn?.focus(id));
      control.addEventListener('blur', () => cairn?.focus(null));
    }
    shortcuts.set(id, link);
    nav.append(link);
  }
  el.stationBody.before(nav);

  // Keep the section controls above the scrolling list. Returning to a
  // station during this visit restores the section the player was using.
  const sections = document.createElement('div');
  sections.className = 'station-sections';
  sections.setAttribute('role', 'group');
  const choices = new Map();
  el.stationBody.before(sections);
  function showSection(part, chosen) {
    masteryPreview?.hide();
    choices.set(part, chosen);
    for (const page of part.querySelectorAll('[data-section]')) page.hidden = page !== chosen;
    for (const button of sections.children) {
      button.setAttribute('aria-pressed', String(button.getAttribute('aria-controls') === chosen.id));
    }
  }
  function renderSections(report) {
    const part = parts.find((p) => p.dataset.station === open);
    const pages = [...(part?.querySelectorAll('[data-section]') ?? [])];
    sections.hidden = !pages.length;
    if (!pages.length) return;
    sections.setAttribute('aria-label', stationName(open));
    // Count improvements. Equipping, forgetting and discarding are always
    // possible in a full pack and should never draw attention as upgrades.
    const available = (page) => (open === 'armoury' || page.dataset.section === 'Mastery'
      ? page.querySelectorAll('button[data-key^="temper:"]:enabled, button[data-key^="hone:"]:enabled, button[data-key^="master:"]:enabled').length
      : page.querySelectorAll('li:has(button:enabled:not([data-key^="bearing:"]))').length);
    sections.replaceChildren(...pages.map((page) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-controls', page.id);
      button.textContent = page.dataset.section;
      const count = available(page);
      if (count) {
        const badge = document.createElement('span');
        badge.textContent = String(count);
        badge.setAttribute('aria-label', `${count} available`);
        button.append(badge);
      }
      button.addEventListener('click', () => {
        selectedTool = null;
        showSection(part, page);
        syncModel(handlers.view());
        el.stationBody.scrollTop = 0;
        el.message.textContent = '';
      });
      return button;
    }));
    // (At the stone, a proven technique that can be mastered comes before an upgrade: it is what the road just found.)
    const returned = open === 'armoury' && report?.heart;
    const first = (returned && !returned.left && !returned.lost && pages.find((p) => p.dataset.section === 'Hearts'))
      || pages.find((p) => p.dataset.section === 'Mastery' && p.querySelector('button[data-key^="master:"]:enabled')) || pages.find(available) || pages[0];
    showSection(part, choices.get(part) ?? first);
  }
  el.back.addEventListener('click', closeStation);
  function openProject(id) {
    const project = projectDef(id);
    if (!project || !buttons.some((b) => b.dataset.station === 'workbench' && !b.hidden)) return;
    const part = parts.find((p) => p.dataset.station === 'workbench');
    const page = part.querySelector(project.building ? '#workshop-build' : '#workshop-research');
    if (project.building) selectedPlot = id;
    else selectedTool = id;
    choices.set(part, page);
    openStation('workbench');
    if (!project.building || !el.dialog.hasAttribute('data-cairn')) {
      page.querySelector(`[data-key="research:${id}"]`)?.closest('li')?.scrollIntoView({ block: 'nearest' });
    }
  }
  // Tapping a station drawn in the scene opens it too (its button is the way for the keyboard).
  el.scene.addEventListener('click', (e) => {
    // A finished project opens its own page at the bench.
    const prop = e.target.closest?.('[data-tool], [data-building]');
    if (prop) return openProject(prop.dataset.building ?? prop.dataset.tool);
    // A stone's mark: the road ahead is at the gate.
    if (e.target.closest?.('[data-stone]')) { openStation('gate'); return; }
    // A lord's candle: the hunts are told at the hearth, in the report.
    if (e.target.closest?.('[data-candle]')) { openStation('hearth'); return; }
    const g = e.target.closest?.('[data-station]');
    const btn = g && buttons.find((b) => b.dataset.station === g.dataset.station);
    if (btn && !btn.hidden) openStation(btn.dataset.station);
  });
  // Gentle pointer parallax on the living painting (desktop with motion allowed).
  if (motion) {
    const setShift = (px, py) => {
      el.dialog.style.setProperty('--px', `${px.toFixed(1)}px`);
      el.dialog.style.setProperty('--py', `${py.toFixed(1)}px`);
    };
    el.dialog.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || open || el.dialog.hasAttribute('data-cairn')) return;
      const nx = (e.clientX / Math.max(1, globalThis.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, globalThis.innerHeight)) * 2 - 1;
      setShift(-nx * 7, -ny * 4.5);
    });
    el.dialog.addEventListener('pointerleave', () => setShift(0, 0));
  }
  // Escape: back to the stones from a station; the screen itself cannot be dismissed.
  const back = (e) => {
    e.preventDefault();
    if (masteryPreview?.hide()) return;
    if (stage === 'rite') { settleVisit(); render(); return; }
    closeStation();
  };
  // Taken as a key, before it is a `cancel`: Chrome closes a dialog at the second `cancel` in a row, prevented or not.
  el.dialog.addEventListener('keydown', (e) => { if (e.key === 'Escape') back(e); });
  el.dialog.addEventListener('cancel', back);
  // (A phone's back gesture is only ever a `cancel`: closed by one, it comes back, until Set out takes it down.)
  el.dialog.addEventListener('close', () => {
    if (!up || el.dialog.open) return;
    el.dialog.showModal();
    (open !== null ? el.back : fallback()).focus({ preventScroll: true });
  });
  el.arrivalReport?.addEventListener('click', () => openStation('hearth'));
  el.arrivalDismiss?.addEventListener('click', () => { runRite(); });
  el.saga?.addEventListener('click', () => openStation('gate'));
  el.go?.addEventListener('click', () => {
    const id = guide?.station ?? 'gate';
    const { ready } = stationNeeds(handlers.view());
    const page = id === 'workbench' && ready.build ? 'Build'
      : id === 'stone' && ready.hone ? 'Mastery' : null;
    const part = parts.find((p) => p.dataset.station === id);
    if (page) choices.set(part, part.querySelector(`[data-section="${page}"]`));
    else choices.delete(part);
    openStation(id);
  });

  // ---------------------------------------------------------------- coming home: arrival, rite, home
  /** Where the visit stands: 'arrival' (the card, with Continue), 'rite' (the place answers) or 'home'. */
  let stage = 'home';
  /** The screen is wanted: from show() until close(). */
  let up = false;
  /** What the rite has still to show: the insight banked, the stones newly lit, the station to uncover. */
  let pendingBank = 0;
  let pendingStones = [];
  let pendingReveal = null;
  /** The lords' candles newly lit (their countries), for the rite. */
  let pendingCandles = [];
  /** The station uncovered this visit (the guide points at it until it has been opened). */
  let fresh = null;
  /** The one thing to do next (ui/sagaText.js nextStep), while home. */
  let guide = null;
  /** The balance shown while the insight banked is still rising to the stone (null: the real one). */
  let shownInsight = null;
  /** Hurries the rite's step in hand (a tap), and whether the whole rite has been cut short. */
  let hurry = null;
  let riteCut = false;
  const seen = handlers.seen ?? null;
  const SEEN_KEY = { workbench: 'workshop', armoury: 'prepare' };
  /**
   * Has this station been uncovered for this player? By the fourth expedition both have been, so a save that far on
   * has them wherever it is opened: what a player was shown is the browser's to remember, and an imported save on
   * another phone (or "Teach me again") had its workbench and armoury taken away until later visits.
   */
  const uncovered = (v, id) => seen.has(`tab:${SEEN_KEY[id]}`) || v.next > 4;
  const stoneKey = (v, id) => `stone:${v.world ?? ''}:${id}`;
  const candleKey = (v, country) => `candle:${v.world ?? ''}:${country}`;
  const bankKey = (v) => `banked:${v.world ?? ''}:${v.report?.number ?? 0}`;

  function setStage(next) {
    stage = next;
    el.dialog.dataset.stage = next;
    if (el.rite && next !== 'rite') el.rite.hidden = true;
  }

  /** What the stations have ready, and which of the two that wait are needed (see `renderStations`). */
  function stationNeeds(v) {
    const upgradesLeft = (v.upgrades ?? []).some((u) => u.cost !== null);
    const learn = upgradesLeft ? (v.upgrades ?? []).filter((u) => u.check?.ok).length
      : (v.requisitions ?? []).filter((q) => q.check?.ok).length;
    const ready = {
      learn,
      build: (v.research?.projects ?? []).filter((p) => p.def.building && p.check?.ok).length,
      research: (v.research?.projects ?? []).filter((p) => !p.def.building && p.check?.ok).length
        + (v.research?.studies ?? []).filter((s) => s.check?.ok).length,
      craft: (v.crafts ?? []).filter((c) => c.check?.ok).length,
      temper: (v.armory?.worn ?? []).filter((w) => w.temper?.ok).length,
      hone: (v.mastery?.mastered ?? []).filter((m) => m.hone?.shortfall === 0).length + (v.mastery?.proven ?? []).filter((m) => m.master?.ok).length,
    };
    const gear = (v.armory?.carried ?? []).length + (v.armory?.relics ?? []).length + (v.hearts?.rows ?? []).filter((r) => r.owned).length;
    const needed = {
      workbench: ready.build + ready.research + ready.craft > 0 || v.next >= 3,
      armoury: ready.temper > 0 || gear > 0 || v.next >= 3,
    };
    return { ready, gear, needed };
  }

  /** The screen is opening: what this visit has to show (see the header). */
  function planVisit(v) {
    riteCut = false;
    fresh = null;
    shownInsight = null;
    pendingStones = seen ? (v.saga ?? []).filter((x) => x.lit && !seen.has(stoneKey(v, x.id))).map((x) => x.id) : [];
    pendingCandles = seen ? (v.candles ?? []).filter((c) => c.lit && !seen.has(candleKey(v, c.country))).map((c) => c.country) : [];
    const banked = v.report?.insight?.banked ?? 0;
    pendingBank = seen && v.report && banked > 0 && !seen.has(bankKey(v)) ? banked : 0;
    if (pendingBank > 0) shownInsight = Math.max(0, v.insight - pendingBank);
    pendingReveal = null;
    if (seen && !seen.showAll) {
      const { ready, needed, gear } = stationNeeds(v);
      const waiting = (gear > 0 ? ['armoury', 'workbench'] : ['workbench', 'armoury']).filter((id) => needed[id] && !uncovered(v, id));
      // The stone leads on a first return unless the player can already build.
      const firstOfAll = !!v.report && (v.earlier ?? []).length === 0;
      if (ready.build && waiting.includes('workbench')) pendingReveal = 'workbench';
      else if (!firstOfAll) pendingReveal = waiting[0] ?? null;
    }
    setStage(v.report ? 'arrival' : 'home');
  }

  /** Light the stones still waiting, bank what is still rising and uncover the station, with nothing shown. */
  function settleVisit() {
    if (stage === 'home') return;
    riteCut = true;
    hurry?.();
    applyRite(handlers.view());
    setStage('home');
  }
  /** Everything the rite stands for, done (each part once: the rite's own steps call these as they go). */
  function applyRite(v) {
    bankNow(v);
    for (const id of pendingStones) seen?.mark(stoneKey(v, id));
    pendingStones = [];
    for (const c of pendingCandles) seen?.mark(candleKey(v, c));
    pendingCandles = [];
    uncoverNow();
  }
  function bankNow(v) {
    if (pendingBank > 0) seen?.mark(bankKey(v));
    pendingBank = 0;
    shownInsight = null;
  }
  function uncoverNow(id = pendingReveal) {
    if (!id) return;
    pendingReveal = null;
    fresh = id;
    if (seen?.mark(`tab:${SEEN_KEY[id]}`)) {
      const b = buttons.find((x) => x.dataset.station === id);
      if (b) b.dataset.new = '';
      // Its hint says what the rite has just said: only where the rite was cut short does the hint say it.
      if (riteCut) handlers.onNewTab?.(SEEN_KEY[id]);
    }
  }

  // Requisitions and salvage can supply the last missing materials between
  // trips. Let the player spend them straight away, including on a first visit.
  function checkWorkbench() {
    if (!seen || uncovered(handlers.view(), 'workbench') || !stationNeeds(handlers.view()).ready.build) return;
    uncoverNow('workbench');
    el.message.textContent += '. You can now build at the workbench.';
  }

  /** Wait `ms`, or less when the player taps (not at all once the rite is cut short). */
  const hold = (ms) => new Promise((done) => {
    if (riteCut) { done(); return; }
    const timer = setTimeout(finish, ms);
    function finish() { clearTimeout(timer); hurry = null; done(); }
    hurry = finish;
  });
  function say(card) {
    if (!el.rite || !card) return;
    el.riteKicker.textContent = card.kicker;
    el.riteTitle.textContent = card.title;
    el.riteLine.textContent = card.line;
    el.rite.hidden = false;
    // Each card arrives afresh (css/sanctuary.css).
    el.rite.classList.remove('is-in');
    void el.rite.offsetWidth;
    el.rite.classList.add('is-in');
  }
  const markOf = (id) => el.scene.querySelector(`.ss-stone-mark[data-stone="${id}"]`);
  function kindle(ids) {
    for (const id of ids) {
      const m = markOf(id);
      if (!m) continue;
      m.classList.add('is-lit', 'is-kindling');
      m.addEventListener('animationend', () => m.classList.remove('is-kindling'), { once: true });
    }
  }
  /** The insight banked rises from the fire into the great stone, and the balance counts up with it. */
  function riseInsight(from, to, ms) {
    cairn?.bank(ms);
    const layer = el.scene.querySelector('.ss-motes');
    if (layer && motion && !el.dialog.hasAttribute('data-cairn')) {
      const NS = 'http://www.w3.org/2000/svg';
      layer.replaceChildren();
      for (let i = 0; i < 16; i++) {
        const c = document.createElementNS(NS, 'circle');
        const x = 800 + ((i * 53) % 90) - 45;
        const y = 772 - ((i * 31) % 40);
        c.setAttribute('cx', String(x));
        c.setAttribute('cy', String(y));
        c.setAttribute('r', String(2.6 + (i % 3)));
        c.setAttribute('class', 'ss-mote');
        layer.append(c);
        const bend = (i % 2 ? 1 : -1) * (30 + ((i * 17) % 50));
        c.animate([
          { transform: 'translate(0, 0)', opacity: 0 },
          { transform: `translate(${bend}px, ${(365 - y) * 0.45}px)`, opacity: 1, offset: 0.4 },
          { transform: `translate(${800 - x}px, ${365 - y}px)`, opacity: 0.9, offset: 0.92 },
          { transform: `translate(${800 - x}px, ${365 - y}px)`, opacity: 0 },
        ], { duration: ms * 0.62, delay: i * (ms * 0.02), easing: 'cubic-bezier(0.5, 0, 0.3, 1)', fill: 'both' })
          .finished.then(() => c.remove(), () => c.remove());
      }
      const stone = el.scene.querySelector('.ss-station[data-station="stone"]');
      stone?.classList.add('is-flaring');
      setTimeout(() => stone?.classList.remove('is-flaring'), ms + 400);
    }
    if (!motion) return;
    const t0 = performance.now();
    const tick = (now) => {
      if (shownInsight === null) return;
      const x = Math.min(1, Math.max(0, (now - t0 - ms * 0.35) / (ms * 0.5)));
      shownInsight = Math.round(from + (to - from) * (1 - (1 - x) ** 3));
      renderBalance(shownInsight);
      if (x < 1 && stage === 'rite') requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /** Continue: the place answers the return, a part at a time, and then it is home. */
  async function runRite() {
    if (stage !== 'arrival') return;
    setStage('rite');
    render();
    const v = handlers.view();
    if (pendingBank > 0 && !riteCut) {
      const n = pendingBank;
      say(RITE.banked(n));
      handlers.onSound?.('riteBank');
      syncModel(v, { cue: 'bank' });
      riseInsight(Math.max(0, v.insight - n), v.insight, RITE.ms.bank);
      await hold(RITE.ms.bank);
      bankNow(v);
      renderBalance(v.insight);
    }
    if (pendingStones.length && !riteCut) {
      const groups = pendingStones.length > 2 ? [pendingStones.slice()] : pendingStones.map((id) => [id]);
      for (const ids of groups) {
        if (riteCut) break;
        say(ids.length > 1 ? kindleMany(ids.length) : kindleCard(ids[0]));
        handlers.onSound?.('stoneLit');
        kindle(ids);
        for (const id of ids) seen?.mark(stoneKey(v, id));
        pendingStones = pendingStones.filter((id) => !ids.includes(id));
        renderSaga(v);
        syncModel(v, { cue: ids.length === 1 ? ids[0] : null });
        await hold(RITE.ms.stone);
      }
    }
    if (pendingCandles.length && !riteCut) {
      const groups = pendingCandles.length > 2 ? [pendingCandles.slice()] : pendingCandles.map((c) => [c]);
      for (const countries of groups) {
        if (riteCut) break;
        const first = (v.candles ?? []).find((c) => c.country === countries[0]);
        if (countries.length === 1 && !first) {
          pendingCandles = pendingCandles.filter((c) => !countries.includes(c));
          continue;
        }
        say(countries.length > 1 ? candleMany(countries.length) : candleCard(first.lord, first.land));
        handlers.onSound?.('candle');
        for (const c of countries) {
          const g = el.scene.querySelector(`.ss-candle[data-candle="${c}"]`);
          g?.classList.add('is-lit', 'is-kindling');
          g?.addEventListener('animationend', () => g.classList.remove('is-kindling'), { once: true });
          seen?.mark(candleKey(v, c));
        }
        pendingCandles = pendingCandles.filter((c) => !countries.includes(c));
        renderSaga(v);
        syncModel(v, { cue: 'candle' });
        await hold(RITE.ms.stone);
      }
    }
    if (pendingReveal && !riteCut) {
      const id = pendingReveal;
      say(RITE.uncovered(id));
      handlers.onSound?.('uncover');
      syncModel(v, { uncover: id, cue: id });
      el.scene.querySelector(`.ss-shade[data-shade="${id}"]`)?.classList.remove('is-down');
      await hold(RITE.ms.station);
    }
    if (stage !== 'rite') return; // (settled meanwhile: a station opened, or Set out)
    applyRite(v);
    setStage('home');
    render();
    (el.go && !el.go.hidden ? el.go : fallback()).focus({ preventScroll: true });
  }
  // A tap or a key while the place answers moves it on; Escape ends it.
  // Remember where the press began. Even if the rite finishes while a
  // finger is down, its release must never open the station underneath.
  let ritePress = false;
  el.dialog.addEventListener('pointerdown', () => { ritePress = stage === 'rite'; }, true);
  el.dialog.addEventListener('pointercancel', () => { ritePress = false; });
  el.dialog.addEventListener('click', (e) => {
    if (!ritePress || e.detail === 0) return;
    ritePress = false;
    e.stopPropagation();
    e.preventDefault();
    if (stage === 'rite') hurry?.();
  }, true);
  el.dialog.addEventListener('keydown', (e) => { if (stage === 'rite' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); hurry?.(); } });
  /** W09: where the next expedition sets out from: null (the sanctuary) or an attuned waystone's hex. */
  let from = null;
  // Recheck the offer at departure, after any changes at the Insight stone.
  const pickReturn = createReturnPicker(el.carry, (chosen) => {
    settleVisit();
    handlers.onSetOut(from, chosen);
  });
  function chooseDeparture() {
    const { carry, next } = handlers.view();
    pickReturn(carry, next);
  }
  el.setOut.addEventListener('click', chooseDeparture);
  el.gateSetOut?.addEventListener('click', chooseDeparture);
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
    (same && !same.disabled ? same : fallback()).focus();
  });

  if (el.requisitions) {
    el.requisitions.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-key]');
      if (!btn || btn.disabled) return;
      const key = btn.dataset.key;
      const id = key.slice('req:'.length);
      el.message.textContent = handlers.onRequisition?.(id) ?? '';
      if (id === 'materials') checkWorkbench();
      render();
      flashRow(el.requisitions, `button[data-key="${key}"]`);
      const same = el.requisitions.querySelector(`button[data-key="${key}"]`);
      (same && !same.disabled ? same : fallback()).focus();
    });
  }

  for (const list of [el.armory, el.hearts].filter(Boolean)) {
    list.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-key]');
      if (!btn || btn.disabled) return;
      const key = btn.dataset.key;
      const parts = key.split(':');
      const kind = parts[0];
      if (kind === 'salvage' && pendingSalvage !== btn) {
        pendingSalvage = btn;
        btn.classList.add('hud-button--danger');
        btn.textContent = 'Confirm salvage';
        btn.setAttribute('aria-label', `Confirm ${btn.title}`);
        el.message.textContent = 'Salvaging destroys this item. Press again to confirm.';
        return;
      }
      pendingSalvage = null;
      el.message.textContent = handlers.onArmory?.(kind, parts.slice(1)) ?? '';
      if (kind === 'salvage') checkWorkbench();
      render();
      const selector = kind === 'heart' ? `button[data-key^="heart:${parts[1]}:"]` : `button[data-key="${key}"]`;
      flashRow(list, selector);
      const same = list.querySelector(selector);
      (same && !same.disabled ? same : list.querySelector('button:not(:disabled)') ?? fallback()).focus();
    });
  }

  el.dialog.addEventListener('click', (e) => {
    if (!pendingSalvage || pendingSalvage.contains(e.target)) return;
    pendingSalvage.classList.remove('hud-button--danger');
    pendingSalvage.textContent = 'Salvage';
    pendingSalvage.setAttribute('aria-label', pendingSalvage.title);
    pendingSalvage = null;
    if (el.message.textContent.startsWith('Salvaging destroys')) el.message.textContent = '';
  }, true);

  // Prepare (G13). Focus stays on the button pressed (for Drop: the one now at the same place),
  // else the first enabled one in the section, else Set out.
  const refocus = (same) => {
    const list = open === 'armoury' ? el.pouch : el.crafts;
    const next = same && !same.disabled ? same : list.querySelector('button[data-key]:not(:disabled)');
    (next ?? fallback()).focus();
  };
  el.crafts.addEventListener('click', (e) => {
    const thumb = e.target.closest('button[data-card-preview]');
    if (thumb) { masteryPreview.inspect(thumb); return; }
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
  const masteryPreview = el.mastery && createMasteryPreview(el.dialog, el.stationBody);
  if (el.mastery) {
    const forgetPrompt = (id) => describeForgetArmed(id, !!el.mastery.querySelector(`button[data-key="master:${id}"]`));
    function disarmForget() {
      if (armed === null) return;
      if (el.message.textContent === forgetPrompt(armed)) el.message.textContent = '';
      armed = null;
      renderMastery(handlers.view());
    }
    el.mastery.addEventListener('change', (e) => {
      const id = e.target.dataset.copies;
      if (!id || !e.target.checked) return;
      armed = null;
      el.message.textContent = handlers.onCopies(id, Number(e.target.value));
      renderMastery(handlers.view());
      el.mastery.querySelector(`input[data-copies="${id}"]:checked`)?.focus({ preventScroll: true });
    });
    el.mastery.addEventListener('click', (e) => {
      const card = e.target.closest('button[data-card-preview]')?.dataset.cardPreview;
      if (card) {
        disarmForget();
        // A confirmation redraws the row. Return focus to its current thumbnail.
        masteryPreview.inspect(el.mastery.querySelector(`[data-card-preview="${card}"]`));
        return;
      }
      const btn = e.target.closest('button[data-key]');
      if (!btn || btn.disabled) return;
      const [action, id] = btn.dataset.key.split(':');
      if (action === 'master') {
        armed = null;
        el.message.textContent = handlers.onMaster(id);
        render();
        flashRow(el.mastery, `button[data-key="forget:${id}"]`);
        (el.mastery.querySelector(`input[data-copies="${id}"]:checked`) ?? fallback()).focus();
        return;
      }
      if (action === 'hone') {
        armed = null;
        el.message.textContent = handlers.onRequisition('honeMastery', id);
        render();
        flashRow(el.mastery, `button[data-key="forget:${id}"]`);
        (el.mastery.querySelector('button[data-key^="hone:"]:enabled') ?? fallback()).focus();
        return;
      }
      if (armed !== id) {
        armed = id;
        el.message.textContent = forgetPrompt(id);
        render();
        el.mastery.querySelector(`button[data-key="forget:${id}"]`)?.focus();
        return;
      }
      armed = null;
      el.message.textContent = handlers.onForget(id);
      render();
      (el.mastery.querySelector('button[data-key^="forget:"]:enabled') ?? el.back).focus();
    });
    // Pressing anything else lets the armed Forget go. (By the click's path, not its target: the list has
    // been drawn again by the time the click reaches the dialog, so the button pressed is no longer in it.)
    el.dialog.addEventListener('click', (e) => {
      if (!e.composedPath().includes(el.mastery)) disarmForget();
    });
  }

  function renderMastery(v) {
    if (!el.mastery || !v.mastery) return;
    masteryPreview.hide();
    el.masteryHeading.textContent = describeMasteryHeading(v.mastery.mastered.length, v.mastery.most, v.mastery);
    if (el.disciplines) el.disciplines.textContent = describeDisciplines(v.mastery.disciplines);
    if (v.mastery.mastered.length + (v.mastery.proven ?? []).length === 0) {
      const li = document.createElement('li');
      li.className = 'pack-row pack-row--empty';
      li.textContent = NO_MASTERY;
      el.mastery.replaceChildren(li);
      return;
    }
    el.mastery.replaceChildren(...masteryRows({ ...v.mastery, insight: v.insight }, armed).map((r) => {
      const offer = r.master ?? r.hone;
      const row = makeRow({
        key: `${r.proven ? 'master' : r.hone ? 'hone' : 'forget'}:${r.id}`, name: r.name, details: [r.detail, r.next],
        preview: r.hone?.preview, note: offer?.note, button: offer ?? r.forget,
        second: offer ? { key: `forget:${r.id}`, ...r.forget } : null,
      });
      if (!r.proven) row.querySelector('.pack-row__text').append(copyPicker(r));
      return cardRow(row, { id: r.id, honed: r.honed });
    }));
  }

  // W13: the Workshop (research projects, then studies). Focus as in Prepare.
  for (const list of [el.research, el.buildings].filter(Boolean)) {
    list.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-key]');
      if (!btn || btn.disabled) return;
      const key = btn.dataset.key;
      const [kind, id] = key.split(':');
      const row = btn.closest('li').querySelector('button[data-key^="research:"]')?.dataset.key;
      if (list === el.buildings) selectedPlot = id;
      else selectedTool = projectDef(id)?.tool ?? null;
      el.message.textContent = kind === 'research' ? handlers.onResearch(id)
        : kind === 'bearing' ? handlers.onBearing(id)
        : handlers.onStudy(kind === 'relic' ? { relic: id } : { sample: id });
      render();
      flashRow(list, `button[data-key="${key}"]`);
      if (list === el.buildings && el.dialog.hasAttribute('data-cairn')) {
        el.sites.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
        return;
      }
      // A bearing taken leaves its project's row where it is: that row now says where to look.
      if (kind === 'bearing' && row) {
        const now = list.querySelector(`button[data-key="${row}"]`)?.closest('li');
        if (now) {
          now.tabIndex = -1;
          now.focus({ preventScroll: true });
          now.scrollIntoView({ block: 'nearest' });
          return;
        }
      }
      const same = list.querySelector(`button[data-key="${key}"]`);
      (same && !same.disabled ? same : list.querySelector('button[data-key]:enabled') ?? fallback()).focus();
    });
  }

  // The same three miniatures open the bench from home and change the selected
  // site at the bench. They never call a resource-spending handler.
  function projectButton(p, atBench) {
    const button = document.createElement('button');
    button.type = 'button';
    const t = projectRow(p);
    button.dataset.state = p.check.ok ? 'ready' : p.level ? 'built' : 'short';
    button.dataset.level = p.level;
    button.title = `${p.def.name} · ${t.done ? 'Fully built' : p.check.ok ? (p.level ? 'Ready to improve' : 'Ready to build') : p.level ? 'Built' : t.note}`;
    button.setAttribute('aria-label', button.title);
    button.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${projectArt(p.id)}</svg>`;
    if (atBench) {
      button.dataset.site = p.id;
      button.setAttribute('aria-controls', 'build-list');
      const name = document.createElement('span');
      name.textContent = p.def.name;
      button.append(name);
      button.addEventListener('click', () => {
        selectedPlot = p.id;
        el.message.textContent = '';
        syncModel(handlers.view());
      });
    } else {
      button.dataset.building = p.id;
      const words = document.createElement('small');
      words.textContent = t.caption.gives;
      button.append(words);
      if (t.caption.can) {
        const can = document.createElement('b');
        can.textContent = t.caption.can;
        button.append(can);
      }
      button.setAttribute('aria-label', `${button.title} · ${t.headline}`);
      button.addEventListener('click', () => openProject(p.id));
    }
    return button;
  }

  function renderResearch(v) {
    if (!el.research || !v.research) return;
    el.tools.textContent = describeTools(v.tools ?? []);
    const plans = v.research.projects.filter((p) => p.def.building);
    el.sites?.replaceChildren(...plans.map((p) => projectButton(p, true)));
    el.buildings?.replaceChildren(...plans.map((p) => {
      const t = projectRow(p);
      const row = makeRow({
        key: `research:${p.id}`, name: p.def.name, details: [t.headline, t.gain].filter(Boolean), rank: p,
        art: projectArt(p.id), chips: t.chips, flavour: t.about,
        preview: t.done ? 'Fully built' : p.level ? 'Built · can be improved' : '',
        button: { text: t.button, label: t.label, disabled: !p.check.ok },
      });
      row.dataset.state = t.done ? 'built' : p.check.ok ? 'ready' : 'short';
      row.dataset.level = p.level;
      row.dataset.plot = p.id;
      return row;
    }));
    el.research.replaceChildren(
      // What is done goes last: what can still be made is what you came to see.
      ...v.research.projects.filter((p) => !p.def.building).sort((a, b) => Number(a.level >= a.max) - Number(b.level >= b.max)).map((p) => {
        const t = projectRow(p);
        const art = projectArt(p.id);
        const img = art ? null : iconImage(p.id);
        return makeRow({
          // The price and any shortfall are visible. The button names the missing materials too.
          key: `research:${p.id}`, name: t.name, details: [t.hint].filter(Boolean), note: '',
          headline: t.headline, glyph: (p.def.tool || img) ? null : 'tool', art, img,
          chips: t.chips, flavour: t.about, rank: p.max > 1 ? p : null,
          second: t.bearing && { key: `bearing:${p.sample.kind}`, ...t.bearing },
          button: { text: t.button, label: t.label, disabled: !p.check.ok },
        });
      }),
      ...v.research.studies.map((s) => {
        const t = studyRow(s);
        const key = s.target.relic ? `relic:${s.target.relic}` : `sample:${s.target.sample}`;
        return makeRow({ key, name: t.name, rarity: s.target.relic ? RELIC_RARITY : null, details: [t.about], note: '', button: { text: t.button, label: t.label, disabled: !s.check.ok } });
      }),
    );
  }

  function renderRequisitions(v) {
    if (!el.requisitions || !v.requisitions) return;
    el.requisitions.replaceChildren(...v.requisitions.map((r) => {
      const short = r.check.reason === 'tooCostly';
      const why = r.check.ok ? '' : short ? `needs ${r.cost} insight`
        : r.check.reason === 'pouchFull' ? 'pouch full'
        : r.check.reason === 'noneToHone' ? 'nothing to hone' : 'not now';
      return makeRow({
        key: `req:${r.id}`,
        name: r.name,
        details: [r.detail],
        note: short ? `${r.cost - v.insight} short` : why,
        button: { text: 'Take', price: r.cost, short, label: `${r.name} (${r.cost} insight)${why ? ` — ${why}` : ''}`, disabled: !r.check.ok },
      });
    }));
  }

  function renderArmory(v) {
    if (!el.armory || !v.armory) return;
    const rows = [];
    const have = { insight: v.insight ?? 0, stone: v.stores?.stone ?? 0, wood: v.stores?.wood ?? 0 };
    const cost = (k, n) => costChip(k === 'insight' ? { glyph: 'insight' } : { item: k, image: iconImage(k) }, k, n, have[k]);
    const temperChips = [cost('insight', TEMPER_COST.insight), cost('stone', TEMPER_COST.stone), cost('wood', TEMPER_COST.wood)];
    const temperSaid = `${TEMPER_COST.insight} insight, ${TEMPER_COST.stone} stone, ${TEMPER_COST.wood} wood`;
    const what = (item) => [[rarityWord(item), bonusText(item)].filter(Boolean).join(' · ') || 'Plain gear', ...(weaponBar(item) ? [weaponBar(item).text] : [])];
    for (const w of v.armory.worn) {
      if (!w.item) continue;
      const maxed = !w.temper.ok && w.temper.reason === 'maxed';
      rows.push(makeRow({
        key: `temper:${w.slot}`,
        name: `${SLOT_NAMES[w.slot]}: ${w.def.name}`,
        rarity: rarityOf(w.item),
        art: itemIcon(w.item), img: iconImage(w.item),
        preview: w.preview ? `After tempering · ${bonusText(w.preview)}` : '',
        details: what(w.item),
        chips: maxed ? null : temperChips, chipsLabel: 'Temper',
        note: maxed ? 'fully tempered' : '',
        button: { text: 'Temper', label: maxed ? `${w.def.name} is fully tempered` : `Temper ${w.def.name} (${temperSaid})`, disabled: !w.temper.ok },
      }));
    }
    for (const c of v.armory.carried) {
      const worn = v.armory.worn.find((w) => w.slot === slotOf(c.item));
      const y = c.salvage.ok ? c.salvage.yield : null;
      const gives = y ? `+${y.wood} wood, +${y.stone} stone, +${y.insight} insight` : '';
      rows.push(makeRow({
        key: `equip:${c.item}`,
        name: `${c.def.name}${c.count > 1 ? ` ×${c.count}` : ''}`,
        rarity: rarityOf(c.item),
        art: itemIcon(c.item), img: iconImage(c.item),
        preview: worn?.item ? `Replaces ${worn.def.name} · ${bonusText(worn.item)}` : 'Empty slot',
        details: what(c.item),
        chips: y ? [{ item: 'wood', image: iconImage('wood'), text: `+${y.wood} wood`, tone: 'gain' }, { item: 'stone', image: iconImage('stone'), text: `+${y.stone} stone`, tone: 'gain' }, { glyph: 'insight', text: `+${y.insight} insight`, tone: 'gain' }].filter((ch) => !/^\+0 /.test(ch.text)) : null,
        chipsLabel: 'Salvage gives',
        note: c.salvage.reason === 'startingKit' ? 'starting kit · nothing to salvage' : '',
        button: { text: 'Equip', label: `Equip ${c.def.name}`, disabled: !c.equip.ok },
        second: { key: `salvage:${c.item}`, text: 'Salvage', label: gives ? `Salvage ${c.def.name}: ${gives}` : `Salvage ${c.def.name}`, disabled: !c.salvage.ok },
      }));
    }
    for (const r of v.armory.relics) {
      const def = relicDef(r.id);
      if (!def) continue;
      rows.push(makeRow({
        key: `relic:${r.index}:${r.id}:${r.slotted ? '0' : '1'}`,
        name: `${RELIC_LABEL} · ${def.name}`,
        rarity: RELIC_RARITY,
        art: relicIcon(r.id), img: iconImage(r.id),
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
      rows.push(li);
    }
    el.armory.replaceChildren(...rows);
    el.hearts.replaceChildren(...heartRows(v));
  }

  /** The Armoury's Hearts tab shows the socket and the permanent collection. */
  function heartRows(v) {
    const h = v.hearts;
    if (!h) return [];
    const head = document.createElement('li');
    head.className = 'pack-row pack-row--empty heart-socket';
    head.textContent = `${h.title} · ${h.line}`;
    const owned = h.rows.filter((r) => r.owned).map((r) => makeRow({
      key: `heart:${r.kind}:${r.set ? '0' : '1'}`,
      name: `Heart: ${r.name}`,
      img: heartImage(r.kind),
      details: [r.text],
      note: r.set ? 'Active' : '',
      button: { text: r.set ? 'Take out' : 'Set', label: `${r.set ? 'Take out' : 'Set'} the ${r.name}`, disabled: !r.can },
    }));
    return [head, ...owned];
  }

  /** A row of a card laid out as the Mastery list: the card beside its words, and what is done with it in a column of its own. */
  function cardRow(row, face) {
    const actions = document.createElement('div');
    actions.className = 'mastery-actions';
    actions.append(...row.querySelectorAll('.pack-row__note, .pack-button'));
    if (masteryPreview) row.prepend(masteryPreview.thumbnail(face));
    row.append(actions);
    return row;
  }

  function renderPrepare(v) {
    masteryPreview?.hide();
    el.crafts.replaceChildren(...v.crafts.map((c) => {
      const t = craftRow(c);
      return cardRow(makeRow({
        // The card is its picture; beside it its name, what it does, and its costs as chips.
        key: `craft:${c.id}`, name: t.name, details: [t.about], chips: t.chips, note: c.check.reason === 'noMaterials' ? '' : t.note, // (its chips say what is short)
        button: { text: t.button, label: t.label, disabled: !c.check.ok },
      }), { id: c.id, kind: 'charged', charges: c.charges });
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
    const gained = arrivalRewards(r, v.carry.limit, v.hearts);
    el.arrivalYield.hidden = !gained;
    el.arrivalYield.textContent = gained;
    renderScene(v);
    renderStores(v);
    // A new game not yet set out: no report, so the card says where you are, and there is nothing at the hearth.
    renderSaga(v);
    if (!r) {
      el.dialog.dataset.outcome = 'waiting';
      const w = waitingCard();
      el.title.textContent = w.title;
      if (el.kicker) el.kicker.textContent = w.kicker;
      if (el.arrivalVoice) el.arrivalVoice.textContent = '';
      if (el.arrivalLine) el.arrivalLine.textContent = w.line;
      el.arrivalTiles?.replaceChildren();
      if (el.arrivalReport) el.arrivalReport.hidden = true;
      renderAfterReport(v);
      return;
    }
    if (el.arrivalReport) el.arrivalReport.hidden = false;
    el.dialog.dataset.outcome = r.outcome;
    if (stage === 'arrival') {
      // The arrival card: which expedition and how it ended, the place's own line, one line of fact, and four tiles.
      el.title.textContent = reportKicker(r);
      if (el.kicker) el.kicker.textContent = reportTitle(r);
      if (el.arrivalVoice) el.arrivalVoice.textContent = arrivalVoice(r, { first: (v.earlier ?? []).length === 0, bests: reportBests(r, v.earlier ?? []) });
      if (el.arrivalLine) el.arrivalLine.textContent = arrivalLine(r);
      renderTiles(r, v.earlier ?? [], el.arrivalTiles, arrivalTiles);
    } else {
      // Home: the card is the place, with the expedition to come.
      const h = homeCard(v.next);
      el.title.textContent = h.title;
      if (el.kicker) el.kicker.textContent = h.kicker;
    }
    el.summary.textContent = reportSummary(r);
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
    el.insight.textContent = describeInsight(r.insight, r.homeYield?.insight);
    renderAfterReport(v);
  }

  /** Everything on the screen but the report: the stations' lists, the starts, Set out and the buttons. */
  function renderAfterReport(v) {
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
      name.append(rankMarks(u.level, u.max));
      text.append(headlineOf(t.headline, t.glyph), name);
      const budget = document.createElement('span');
      budget.className = 'upgrade-budget';
      budget.textContent = u.cost === null ? 'Fully learned'
        : u.cost > v.insight ? `${u.cost - v.insight} more insight needed`
          : `${v.insight - u.cost} insight left after learning`;
      li.dataset.state = u.cost === null ? 'complete' : u.check.ok ? 'ready' : 'short';
      text.append(budget);
      li.title = t.about;
      li.append(text);
      // (A price past what you have, and "Learned", are said by the button itself.)
      if (t.note && !['tooCostly', 'maxed'].includes(u.check.reason)) {
        const note = document.createElement('span');
        note.className = 'pack-row__note';
        note.textContent = t.note;
        li.append(note);
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hud-button hud-button--small pack-button';
      if (u.check.ok) btn.classList.add('hud-button--primary');
      btn.dataset.upgrade = u.id;
      // "Learn" and its price as a chip with insight's mark, like every other cost.
      const [verb, price] = t.button.split(' · ');
      btn.replaceChildren(verb, ...(price ? [priceOf(price, u.check.reason === 'tooCostly')] : []));
      btn.setAttribute('aria-label', t.label);
      btn.title = t.label;
      btn.disabled = !u.check.ok;
      li.append(btn);
      return li;
    }));
    renderRequisitions(v);
    // What insight holds, over the stone's lists (ui/sanctuaryText.js insightBought).
    if (el.bought) { const said = insightBought(v); el.bought.textContent = said; el.bought.hidden = !said; }
    renderResearch(v);
    renderPrepare(v);
    renderArmory(v);
    renderMastery(v);
    renderStarts(v);
    renderLeads(v);
    picker?.render();
    renderStations(v);
    renderSections(v.report);
    syncModel(v);
    // "Set out", and under it, small, which expedition and from where: one line for the deed, on any screen.
    const said = setOutText(v.next, from && v.starts.find((s) => s.at.q === from.q && s.at.r === from.r)?.name)
      + (v.carry.limit ? ` · Choose ${v.carry.limit === 1 ? 'a technique' : `up to ${v.carry.limit} techniques`}` : '');
    const [deed, ...rest] = said.split(' · ');
    const small = document.createElement('span');
    small.className = 'set-out__next';
    small.textContent = rest.join(' · ');
    el.setOut.replaceChildren(deed, ...(rest.length ? [small] : []));
    el.setOut.setAttribute('aria-label', said);
    for (const button of [el.setOut, el.gateSetOut].filter(Boolean)) {
      if (v.carry.limit) button.setAttribute('aria-haspopup', 'dialog');
      else button.removeAttribute('aria-haspopup');
    }
    if (el.gateSetOut) {
      el.gateSetOut.replaceChildren(deed, ...(rest.length ? [small.cloneNode(true)] : []));
      el.gateSetOut.setAttribute('aria-label', said);
    }
  }

  /**
   * The stations' buttons: what each says is ready (a count on it, as the tabs had), and which are open.
   * The workbench and the armoury wait until they are needed (the workbench once a project, study or card can
   * be done, the armoury once something can be tempered or there is gear or a relic to see to; either from the
   * third expedition on), and then are uncovered one a visit (`planVisit`, `uncoverNow`); one met for the first
   * time says "New", and is told once (`onNewTab`, with the old tab names the seen-store keeps: workshop,
   * prepare). While home, a light stands on the one thing to do next (`guide`).
   */
  function renderStations(v) {
    const { ready } = stationNeeds(v);
    // (Mastery is the stone's: what can be mastered or honed for insight counts there.)
    const counts = { stone: ready.learn + ready.hone, workbench: ready.build + ready.research + ready.craft, armoury: ready.temper };
    const shownIds = [];
    for (const b of buttons) {
      const id = b.dataset.station;
      const gated = Object.hasOwn(SEEN_KEY, id);
      // The hearth keeps the report, so a new game not yet set out has nothing there.
      const shown = id === 'hearth' ? !!v.report : !gated || !seen || uncovered(v, id);
      if (shown) shownIds.push(id);
      b.hidden = !shown;
      el.scene.querySelector(`.ss-station[data-station="${id}"]`)?.classList.toggle('is-closed', !shown);
      // Its shadow lifts with it (the rite lifts the shadow of the one being uncovered a moment before its button comes).
      if (gated && (shown || stage !== 'rite')) el.scene.querySelector(`.ss-shade[data-shade="${id}"]`)?.classList.toggle('is-down', !shown);
      const status = stationStatus(id, v, ready);
      b.querySelector('.station__status').textContent = status;
      const n = counts[id] ?? 0;
      if (n > 0) b.dataset.badge = String(n);
      else delete b.dataset.badge;
      b.setAttribute('aria-label', `${stationName(id)}: ${status}`);
      const link = shortcuts.get(id);
      b.title = `${stationName(id)} · ${status}`;
      link.hidden = !shown;
      link.setAttribute('aria-current', String(open === id));
      link.title = `${stationName(id)} · ${status}`;
    }
    // On a phone the stations are a grid two wide (css/sanctuary.css): the last of an odd number takes the row.
    el.dialog.toggleAttribute('data-odd', shownIds.length % 2 === 1);
    if (el.projects) {
      el.projects.hidden = !shownIds.includes('workbench') || stage !== 'home';
      if (!el.projects.hidden) {
        const sites = v.research.projects.filter((p) => p.def.building);
        const count = sites.filter((p) => p.level).length;
        const heading = document.createElement('span');
        heading.textContent = `Buildings · ${count} of ${sites.length}`;
        el.projects.replaceChildren(heading, ...sites.map((p) => projectButton(p, false)));
      }
    }
    if (open && buttons.find((b) => b.dataset.station === open)?.hidden) closeStation();
    // The one thing to do next, and the light on it.
    guide = stage === 'home' ? nextStep(ready, { shown: shownIds, fresh, next: v.next }) : null;
    for (const b of buttons) b.classList.toggle('is-next', !!guide && b.dataset.station === guide.station);
    el.setOut.classList.toggle('is-next', !!guide && guide.station === 'gate');
    if (el.go) {
      el.go.hidden = !guide;
      el.goText.textContent = guide?.text ?? '';
      el.go.setAttribute('aria-label', guide ? `${guide.text} Open ${stationName(guide.station)}.` : '');
    }
  }

  /** The stones of the ring: the strip on the card, the marks in the scene (those still waiting on the rite stay dark), and the gate's road ahead. */
  function renderSaga(v) {
    const stones = (v.saga ?? []).map((x) => ({ id: x.id, lit: x.lit && !pendingStones.includes(x.id) }));
    if (el.objective) {
      const next = stones.find((x) => !x.lit);
      const title = document.createElement('h3');
      title.textContent = next ? stoneName(next.id) : 'The ring is lit';
      el.objective.replaceChildren(title, next ? STONES[next.id].deed : 'Every stone remembers a deed.');
    }
    for (const x of stones) {
      const m = markOf(x.id);
      if (!m) continue;
      m.classList.toggle('is-lit', x.lit);
      const tip = m.querySelector('title');
      if (tip) tip.textContent = `${stoneName(x.id)}: ${x.lit ? 'lit' : STONES[x.id].deed.toLowerCase()}`;
    }
    // The lords' candles (those still waiting on the rite stay unlit), and what each says when pointed at.
    let fallen = 0;
    for (const c of v.candles ?? []) {
      const lit = c.lit && !pendingCandles.includes(c.country);
      if (lit) fallen += 1;
      const g = el.scene.querySelector(`.ss-candle[data-candle="${c.country}"]`);
      if (!g) continue;
      g.classList.toggle('is-lit', lit);
      const tip = g.querySelector('title');
      if (tip) tip.textContent = candleTip(c.lord, c.land);
    }
    if (el.saga) {
      el.saga.hidden = stones.length === 0;
      const strip = sagaStrip(stones);
      el.sagaText.textContent = [strip.text, candleCount(fallen)].filter(Boolean).join(' · ');
      el.sagaPips.replaceChildren(...strip.pips.map((p) => {
        const i = document.createElement('i');
        i.className = 'saga-pip';
        if (p.lit) i.dataset.lit = '';
        return i;
      }));
      el.saga.setAttribute('aria-label', `${strip.text}. ${strip.pips.map((p) => p.label).join('; ')}. Open the road ahead.`);
    }
    if (!el.road) return;
    const head = roadHeading(stones);
    el.roadNote.textContent = head.note;
    el.road.replaceChildren(...roadAhead(stones, { keeps: v.keeps ?? [], pass: v.pass ?? null }).map((row) => {
      const li = document.createElement('li');
      li.className = 'road-row';
      li.dataset.state = row.state;
      const pip = document.createElement('i');
      pip.className = 'saga-pip';
      if (row.state === 'lit') pip.dataset.lit = '';
      pip.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span');
      text.className = 'road-row__text';
      const name = document.createElement('span');
      name.className = 'road-row__name';
      name.textContent = row.name;
      const detail = document.createElement('span');
      detail.className = 'road-row__detail';
      detail.textContent = row.state === 'next' ? `${row.deed}. ${row.text}` : row.text;
      text.append(name, detail);
      for (const w of row.where) {
        const where = document.createElement('span');
        where.className = 'road-row__where';
        where.textContent = w;
        text.append(where);
      }
      li.append(pip, text);
      if (row.insight) {
        const pay = document.createElement('span');
        pay.className = 'road-row__pay';
        pay.append(glyphNode('insight', 'glyph'), `+${row.insight}`);
        pay.setAttribute('aria-label', `pays ${row.insight} insight`);
        li.append(pay);
      }
      const state = document.createElement('span');
      state.className = 'sr-only';
      state.textContent = row.state === 'lit' ? ' (lit)' : row.state === 'next' ? ' (next)' : '';
      name.append(state);
      return li;
    }));
  }

  function sceneProps(v) {
    return [...(v.tools ?? []).map(t => toolDef(t)?.name ?? t),
      ...(v.buildings ?? []).map(id => projectDef(id)?.name ?? id)];
  }

  /** The scene, drawn again only when the sky or what is built changes. */
  let sceneKey = '';
  function renderScene(v) {
    const band = v.banner?.band ?? 0;
    const tools = v.tools ?? [];
    const buildings = v.buildings ?? [];
    const saga = v.saga ?? [];
    const fire = Math.round((v.fire ?? 0) * 12) / 12;
    const key = `${band}|${tools.join(',')}|${buildings.join(',')}|${saga.map((x) => x.id).join(',')}|${fire}|${(v.candles ?? []).length}|${v.heart ?? ''}`;
    if (key !== sceneKey) {
      sceneKey = key;
      // (Which stones are lit and which stations lie in shadow are classes, set by `renderSaga` and `renderStations`,
      // so lighting one never draws the scene again.)
      el.scene.innerHTML = sanctuarySceneMarkup({ band, tools, buildings, idPrefix: 'sanctuary', saga: saga.map((x) => ({ id: x.id, lit: false })), fire,
        candles: (v.candles ?? []).map((c) => ({ country: c.country, lit: false })), heart: v.heart ?? null });
      el.scene.setAttribute('aria-label', sceneLabel(sceneProps(v)));
    }
    if (open) el.scene.querySelector(`.ss-station[data-station="${open}"]`)?.classList.add('is-open');
    for (const g of el.scene.querySelectorAll('.ss-station.is-open')) if (g.dataset.station !== open) g.classList.remove('is-open');
  }

  function renderBalance(n) {
    el.balance.replaceChildren(glyphNode('insight', 'glyph'), 'Insight ', Object.assign(document.createElement('b'), { textContent: String(n) }));
  }

  /** Insight, and the stores you have (materials and lore), over the scene and at the head of a station. */
  function renderStores(v) {
    renderBalance(shownInsight ?? v.insight);
    el.balance.setAttribute('aria-label', describeBalance(v.insight));
    const chips = () => storesOf(v).map((s) => {
      const c = chipNode({ icon: s.key === 'lore' ? undefined : itemIcon(s.key), glyph: s.key === 'lore' ? 'learn' : undefined, text: String(s.count), tone: 'plain' });
      c.querySelector('.chip__text').prepend(Object.assign(document.createElement('span'), { className: 'store-name', textContent: s.label + ' ' }));
      c.setAttribute('aria-label', `${s.label} ${s.count}`);
      c.title = `${s.label} ${s.count}`;
      c.dataset.key = s.key;
      return c;
    });
    el.stores?.replaceChildren(...chips());
    if (el.stationStores) {
      const show = open === 'workbench' || open === 'armoury' || open === 'stone';
      el.stationStores.hidden = !show;
      if (show) {
        const balance = el.balance.cloneNode(true);
        balance.removeAttribute('id');
        el.stationStores.replaceChildren(balance, ...(open === 'stone' ? [] : chips()));
      }
    }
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
    prepare() { cairn?.prepare(); },
    show() {
      armed = null;
      el.message.textContent = '';
      picker?.reset();
      const opening = !el.dialog.open;
      if (opening) {
        choices.clear();
        selectedPlot = null;
        selectedTool = null;
        pendingSalvage = null;
        // Every return arrives at the stones, with the arrival card up.
        open = null;
        el.station.hidden = true;
        for (const p of parts) p.hidden = true;
        el.dialog.dataset.view = 'stones';
        delete el.dialog.dataset.open;
        if (el.arrival) el.arrival.hidden = false;
        planVisit(handlers.view());
      }
      render();
      if (opening) {
        up = true;
        el.dialog.showModal();
        cairn?.show();
        arrive(el.arrivalTiles);
      }
      // Coming home, the way on is Continue; otherwise it is Set out. (Focused without scrolling to it.)
      (opening && stage === 'arrival' && el.arrivalDismiss ? el.arrivalDismiss : el.setOut).focus({ preventScroll: true });
    },
    close() {
      settleVisit();
      if (el.carry.open) el.carry.close();
      cancelAnimationFrame(counting);
      counting = 0;
      up = false;
      cairn?.hide();
      if (el.dialog.open) el.dialog.close();
    },
    get open() {
      return el.dialog.open;
    },
  };
}

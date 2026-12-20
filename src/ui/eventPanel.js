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
 * A scene arrives in order (with motion): the place's picture fills the
 * panel, then draws up to its place at the head of it; the title shows; the
 * scene's text comes in word by word at a reading pace; then the options.
 * A tap, a click or any key skips to the options at once, and takes nothing.
 * With reduced motion the scene is simply there.
 *
 * A reward pick (W04) is shown the same way: its choices as tiles (1–4),
 * then **Take nothing**. Taking one marks the tile for a moment and goes
 * straight on (to what follows, or back to the map): there is no screen
 * to say what the tile already said. Only when there is more to tell (a
 * fight starts, or the player fell) is it shown like an outcome.
 *
 * A pick that would take something away (the trade for a technique:
 * ui/eventText.js pickView `ask`) asks first: keep everything (focused), or
 * bring up the cards to cut one. The cards never come up unasked.
 *
 * A find is opened (ui/lootOpening.js, css/loot.css): a cache and a
 * reliquary come shut, as a box whose wax says how good the best thing
 * inside is (the dialog's `data-loot` is 'sealed'); **Break the seal** opens
 * it ('opening': the lid, a light in the rarity's colour, a word over it from
 * rare up), and then the choices come in, the best last (`data-reveal` on
 * the options). A tap or a key during a rare opening or better skips to the
 * choices and takes nothing. With reduced motion the seal is still broken,
 * and the choices are simply there.
 */
import { bindGlossary } from './cardGlossary.js';
import { sceneView, lineTone, placeKicker } from './eventText.js';
import { createCardFace } from './cardFace.js';
import { ensureCardArtDefs } from './cardArt.js';
import { iconSvg } from './iconArt.js';
import { chipRow, glyphNode } from './glyphs.js';
import { openingSounds } from './lootOpening.js';

/**
 * @param {{ dialog: HTMLDialogElement, title: HTMLElement, text: HTMLElement, options: HTMLElement,
 *   outcome: HTMLElement, outcomeText: HTMLElement, outcomeLines: HTMLElement, message: HTMLElement,
 *   next: HTMLButtonElement }} el
 * @param {{ scene: () => { event: object, options: object[] } | { pick: object } | null,
 *   onChoose: (index: number) => { refused: string } | { view: { text: string, lines: string[], next: { text: string, label: string } } | null, straightOn?: boolean },
 *   onPick?: (index: number | null) => { refused: string } | { view: object, straightOn?: boolean },
 *   onNext: () => void }} handlers
 *   `scene` is the event in front of the player and its options (systems/events.js optionsOf), or
 *   a reward pick (`{ pick }`: ui/eventText.js pickView), or null when there is none. `onChoose`
 *   takes an option and `onPick` a choice of a pick (null: nothing); each returns a refusal to show
 *   (the scene stays) or the outcome (ui/eventText.js outcomeView). `onNext` is called when the
 *   player goes on from an outcome; if `scene` then returns a scene (a chain or a pick), the panel
 *   shows it, else it closes.
 */
/** The mark on an option's button, by its nature (ui/eventText.js optionNature): 24-unit line drawings. */
const MARKS = Object.freeze({
  fight: 'M5 19 19 5M6.5 14.5l3 3M19 19 5 5M17.5 14.5l-3 3',
  risk: 'M12 3 21 12 12 21 3 12ZM12 8v5M12 16.2v.3',
  tool: 'M8 14a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM10.8 11H20M17 11v3M20 11v2',
  locked: 'M7.5 11V8a4.5 4.5 0 0 1 9 0v3M5.5 11h13v9h-13Z',
  leave: 'M19 12H7M11 8l-4 4 4 4M19.5 5v14',
  act: 'M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6ZM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
});
const SVG = 'http://www.w3.org/2000/svg';
const lootAsset = (file) => new URL(`../../assets/loot/${file}`, import.meta.url).href;
/** Painted low-poly chest sprites (assets/loot/*.webp) and the recessed lid-seam paths for each vessel. */
const LOOT_VESSELS = Object.freeze({
  strongbox: Object.freeze({
    shut: lootAsset('strongbox-shut.webp'),
    open: lootAsset('strongbox-open.webp'),
    seam: 'M27.8,44.4 L40.2,45.5 M48.8,46.0 L62.0,46.7 M66.8,45.6 L74.6,43.0',
    core: 'M28.4,44.4 L40.0,45.5 M49.0,46.0 L61.6,46.7 M67.2,45.5 L74.0,43.2',
    keyhole: false,
  }),
  reliquary: Object.freeze({
    shut: lootAsset('reliquary-shut.webp'),
    open: lootAsset('reliquary-open.webp'),
    seam: 'M25.6,42.0 L37.6,44.4 M47.2,46.0 L59.4,48.0 M65.2,46.3 L74.4,42.2',
    core: 'M26.2,42.1 L37.4,44.4 M47.4,46.0 L59.0,48.0 M65.6,46.1 L73.8,42.5',
    keyhole: true,
  }),
});
function lootBoxMarkup(kind) {
  const v = LOOT_VESSELS[kind] ?? LOOT_VESSELS.strongbox;
  const id = kind === 'reliquary' ? 'rl' : 'sb';
  const keyhole = v.keyhole
    ? `<circle class="lb-seam__keyhole" cx="42.2" cy="48.2" r="1.6" filter="url(#lb-soft-${id})"/><circle cx="42.2" cy="48.2" r="0.6" fill="#fff6de" opacity="0.85"/>`
    : '';
  return `<span class="loot-box__word"></span>`
    + `<span class="loot-box__art">`
    + `<img class="loot-box__img loot-box__img--shut" src="${v.shut}" alt="" decoding="async">`
    + `<img class="loot-box__img loot-box__img--open" src="${v.open}" alt="" decoding="async">`
    + `<svg class="loot-box__seam" viewBox="0 0 100 100" aria-hidden="true" focusable="false">`
    + `<defs>`
    + `<filter id="lb-blur-${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><feGaussianBlur stdDeviation="2.4"/></filter>`
    + `<filter id="lb-soft-${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><feGaussianBlur stdDeviation="0.65"/></filter>`
    + `</defs>`
    + `<path class="lb-seam__halo" d="${v.seam}" filter="url(#lb-blur-${id})"/>`
    + `<path class="lb-seam__mid" d="${v.seam}" filter="url(#lb-soft-${id})"/>`
    + `<path class="lb-seam__core" d="${v.core}"/>`
    + keyhole
    + `</svg></span>`
    + `<span class="loot-box__bloom"></span>`
    + `<span class="loot-box__motes"><i></i><i></i><i></i><i></i><i></i></span>`;
}
function markOf(nature) {
  const wrap = document.createElement('span');
  wrap.className = 'event-option__mark';
  wrap.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', MARKS[nature] ?? MARKS.act);
  svg.append(path);
  wrap.append(svg);
  return wrap;
}

export function createEventPanel(el, handlers) {
  /** 'choose' while the options are up, 'pick' while a reward pick is, 'outcome' after one is taken. */
  let stage = 'choose';

  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const optionButtons = () => [...el.options.querySelectorAll('button[data-option]')];
  const clearSizeLock = () => {
    el.dialog.style.removeProperty('--stage-h');
    el.dialog.style.removeProperty('--options-h');
  };

  /** The place the scene is at (`{ kind, typeName, name, terrain, band, seed }`, from the caller), or nothing. */
  function showPlace(place, eventId) {
    if (place) el.dialog.dataset.site = place.kind; else delete el.dialog.dataset.site;
    if (eventId) el.dialog.dataset.event = eventId; else delete el.dialog.dataset.event;
    if (el.kicker) setText(el.kicker, place ? placeKicker(place) : '');
    el.banner?.show(place ? (eventId ? { ...place, eventId } : place) : null);
  }

  /** Is the scene's text folded to its hint (a scene met before)? */
  let folded = false;
  /** The outcome carried onto the pick that follows it (no screen of its own): `{ text, lines }`, or null. */
  let carried = null;

  // ---------------------------------------------------------------- a find opened (ui/lootOpening.js)
  /** The find being opened: `{ phase: 'sealed' | 'opening', v, o, items, left, box, timers }`, or null once its choices are up. */
  let loot = null;
  /** Has the pick in front of the player been opened already? (A pick shown again is not sealed again.) */
  let lootOpened = false;
  /** Has the player asked for the choices of a pick that asks first (`ask`)? */
  let askedFor = false;
  /** The node that holds the pick's own line (the seal's line while it is shut). */
  let pickLine = null;
  /** Are the choices of a rare find or better still coming in? (A tap then skips, and takes nothing.) */
  let revealOn = false;
  let revealTimer = 0;
  const sound = (list) => handlers.onSound?.(list);
  const lootBusy = () => loot?.phase === 'opening' || revealOn;

  function lootBox(o) {
    const li = document.createElement('li');
    li.className = 'loot-box';
    // Always start sealed at neutral 'common' so the rarity isn't spoiled before clicking.
    li.dataset.tier = 'common';
    li.dataset.box = o.box;
    const stage = document.createElement('span');
    stage.className = 'loot-box__stage';
    stage.setAttribute('aria-hidden', 'true');
    stage.innerHTML = lootBoxMarkup(o.box);
    stage.querySelector('.loot-box__word').textContent = o.word;
    stage.addEventListener('click', (e) => {
      if (loot?.phase !== 'sealed') return;
      e.stopPropagation();
      breakSeal();
    });
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hud-button hud-button--primary loot-box__open';
    b.dataset.option = 'open';
    b.textContent = 'Open';
    b.setAttribute('aria-label', `Open. ${o.hint}`);
    li.append(stage, b);
    return li;
  }

  function showSealed(v, o, items) {
    loot = { phase: 'sealed', v, o, items, left: o.taps, box: lootBox(o), timers: [] };
    el.dialog.dataset.loot = 'sealed';
    el.options.prepend(loot.box);
  }

  /** The choices come in, the best last (css/loot.css reads `--reveal-at` and `data-best`). */
  function startReveal(o, items) {
    if (!MOTION) return;
    el.options.dataset.reveal = o.tier;
    for (const { index, at, best } of o.order) {
      const li = items[index];
      if (!li) continue;
      li.style.setProperty('--reveal-at', `${at}ms`);
      li.toggleAttribute('data-best', best);
    }
    revealOn = o.guarded;
    revealTimer = setTimeout(endReveal, o.total);
  }
  function endReveal() {
    clearTimeout(revealTimer);
    revealTimer = 0;
    revealOn = false;
    // 'done', not gone: without the mark the tiles' own entrance (css/motion.css deal-in) would play over again.
    // (The best tile keeps its mark, and so its glow, until the tiles are replaced.)
    if (el.options.dataset.reveal) el.options.dataset.reveal = 'done';
  }

  /** The box gives way to what was in it. */
  function toTiles() {
    const { v, o, items, box, timers } = loot;
    for (const t of timers) clearTimeout(t);
    loot = null;
    box.remove();
    delete el.dialog.dataset.loot;
    setText(el.title, v.title);
    if (pickLine) pickLine.textContent = v.text;
    startReveal(o, items);
    focusFirst();
  }

  /** Unlatch the box: flash the seam up the rarity ladder to `o.tier`, rattle, then open. */
  function breakSeal() {
    if (loot?.phase !== 'sealed') return;
    lootOpened = true;
    sound(openingSounds(loot.o));
    if (!MOTION) { toTiles(); return; }
    loot.phase = 'opening';
    el.dialog.dataset.loot = 'opening';
    const { o, box, timers } = loot;
    box.dataset.climbing = '';

    const flash = (tier) => {
      box.dataset.tier = tier;
      delete box.dataset.flash;
      delete box.dataset.knock;
      void box.offsetWidth;
      box.dataset.flash = '';
      box.dataset.knock = '';
    };

    for (const step of o.climb) {
      if (step.at === 0) flash(step.tier);
      else timers.push(setTimeout(() => flash(step.tier), step.at));
    }

    const openAt = o.climbMs + o.rattle;
    if (o.rattle > 0) {
      timers.push(setTimeout(() => {
        delete box.dataset.knock;
        box.dataset.rattle = '';
      }, o.climbMs));
    }
    timers.push(setTimeout(() => {
      delete box.dataset.climbing;
      delete box.dataset.rattle;
      delete box.dataset.knock;
      delete box.dataset.flash;
      box.dataset.tier = o.tier;
      box.dataset.open = '';
    }, openAt));
    timers.push(setTimeout(toTiles, openAt + o.hold));
  }

  /** Skip to the choices (a tap or a key while a find is opening or coming in). `byPointer`: as `skipIntro`. */
  function skipLoot(byPointer = false) {
    if (loot?.phase === 'opening') toTiles();
    if (revealOn) endReveal();
    if (byPointer) skippedAt = performance.now();
  }

  /** Put away whatever of an opening is still up (another scene is shown, or the panel closes). */
  function endLoot() {
    if (loot) {
      for (const t of loot.timers) clearTimeout(t);
      loot.box.remove();
      loot = null;
    }
    delete el.dialog.dataset.loot;
    endReveal();
    delete el.options.dataset.reveal;
  }

  /** The scene's text, or its hint with a "Read it all" link that unfolds `full`. */
  function showText(text, full) {
    el.text.replaceChildren(document.createTextNode(text));
    el.dialog.toggleAttribute('data-folded', !!full);
    if (!full) return;
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'event-more';
    more.textContent = 'Read it all';
    more.addEventListener('click', (e) => {
      e.stopPropagation();
      folded = false;
      showText(full, null);
    });
    el.text.append(' ', more);
  }

  /** What an outcome did, as big tokens (gains green, losses red, the Wake amber), before its words. */
  function outcomeTokens(lines) {
    const ul = document.createElement('ul');
    ul.className = 'event-outcome__lines';
    ul.replaceChildren(...lines.map((line) => {
      const li = document.createElement('li');
      li.textContent = line;
      li.dataset.tone = lineTone(line);
      return li;
    }));
    return ul;
  }

  /** What the choices are for (a found card, when the pouch is full: ui/eventText.js swapView), over them. */
  function foundRow(f) {
    const li = document.createElement('li');
    li.className = 'event-found';
    const face = createCardFace(f.card);
    if (face.dataset.glossary) li.tabIndex = 0;
    bindGlossary(li, face);
    face.setAttribute('aria-hidden', 'true');
    const words = document.createElement('span');
    words.className = 'event-found__words';
    for (const [cls, text] of [['event-pick__tag', f.tag], ['event-option__label', f.label], ['event-found__detail', f.detail]]) {
      const s = document.createElement('span');
      s.className = cls;
      s.textContent = text;
      words.append(s);
    }
    li.append(face, words);
    return li;
  }

  /** The question before a pick that would take something away: keep everything, or bring the choices up. */
  function renderAsk(ask) {
    el.dialog.dataset.asking = '';
    el.text.classList.remove('event-carried');
    setText(el.title, ask.title);
    setText(el.text, ask.text);
    delete el.options.dataset.pick;
    el.options.replaceChildren(...[['skip', ask.keep], ['ask', ask.open]].map(([option, said], i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `event-option event-option--${option === 'skip' ? 'keep' : 'skip'}`;
      b.dataset.option = option;
      b.setAttribute('aria-label', `${i + 1}. ${said.label}`);
      const key = document.createElement('span');
      key.className = 'event-option__key';
      key.setAttribute('aria-hidden', 'true');
      key.textContent = String(i + 1);
      const body = document.createElement('span');
      body.className = 'event-option__body';
      const label = document.createElement('span');
      label.className = 'event-option__label';
      label.textContent = said.text;
      body.append(label);
      b.append(key, body);
      li.append(b);
      return li;
    }));
    el.options.hidden = false;
    el.outcome.hidden = true;
    setText(el.message, '');
    return true;
  }

  /** The choices were asked for: bring them up, with keeping everything still the one focused. */
  function showAsked() {
    askedFor = true;
    renderScene();
    el.dialog.scrollTop = 0;
    el.options.querySelector('button[data-option="skip"]')?.focus({ preventScroll: true });
    skippedAt = performance.now(); // a double tap is not also a choice of the card that came up under it
  }

  function renderPick(v) {
    stage = 'pick';
    el.dialog.dataset.stage = stage;
    el.dialog.removeAttribute('data-folded');
    endLoot();
    if (v.ask && !askedFor) return renderAsk(v.ask);
    // A find that comes shut (ui/lootOpening.js) shows its box and the seal's line until it is opened.
    const o = v.opening ?? null;
    const shut = !!o?.sealed && !lootOpened;
    const line = shut ? o.hint : v.text;
    setText(el.title, shut ? o.title : v.title);
    if (carried) {
      // The option just taken led straight here: what it did heads the pick, then the pick's own line.
      const said = document.createElement('span');
      said.className = 'event-carried__text';
      said.textContent = carried.text;
      const intro = document.createElement('span');
      intro.className = 'event-carried__pick';
      intro.textContent = line;
      el.text.replaceChildren(...(carried.lines.length ? [outcomeTokens(carried.lines)] : []), said, intro);
      el.text.classList.add('event-carried');
      carried = null;
      pickLine = intro;
    } else {
      el.text.classList.remove('event-carried');
      setText(el.text, line);
      pickLine = el.text;
    }
    if (v.summary?.length) {
      const summary = document.createElement('span');
      summary.className = 'event-mastery';
      for (const text of v.summary) {
        const entry = document.createElement('span');
        entry.textContent = text;
        summary.append(entry);
      }
      pickLine.append(summary);
    }
    const items = v.choices.map((c) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'event-option event-option--pick event-pick';
      b.dataset.option = String(c.index);
      b.dataset.kind = c.face.kind;
      if (c.face.rankUp) b.dataset.rankUp = '';
      if (c.face.rarity) b.dataset.rarity = c.face.rarity;
      b.setAttribute('aria-label', c.label);
      const key = document.createElement('span');
      // Card picks keep the keyboard shortcut in the heading as plain text.
      key.className = c.face.card ? 'event-pick__shortcut' : 'event-option__key';
      key.setAttribute('aria-hidden', 'true');
      key.textContent = c.face.card ? `${c.key}.` : String(c.key);
      const tag = document.createElement('span');
      tag.className = 'event-pick__tag';
      tag.textContent = c.face.tag;
      const head = document.createElement('span');
      head.className = 'event-pick__head';
      head.append(key, tag);
      const body = document.createElement('span');
      body.className = 'event-option__body';
      if (c.status) {
        const status = document.createElement('span');
        status.className = 'event-pick__status';
        status.textContent = c.status;
        body.append(status);
      }
      const label = document.createElement('span');
      label.className = 'event-option__label';
      label.textContent = c.face.kind === 'master' ? c.face.card.title : c.text;
      body.append(label);
      if (c.detail) {
        // A detail of numbers ("Deck 12 → 11 · Brace 2 → 1 copy") is one line per change, never broken mid-change.
        const s = document.createElement('span');
        s.className = 'event-option__risk';
        const parts = /→/.test(c.detail) ? c.detail.split(' · ') : [c.detail];
        s.replaceChildren(...parts.map((p) => {
          const line = document.createElement('span');
          line.className = 'event-option__detail-line';
          line.textContent = p;
          return line;
        }));
        body.append(s);
      }
      b.append(head);
      // A card is shown as the card it is; its text is on its face, so the lines under it are for screen readers and small screens.
      if (c.face.card) {
        const face = createCardFace(c.face.card);
        face.setAttribute('aria-hidden', 'true');
        b.classList.add('event-pick--card');
        bindGlossary(b, face);
        b.append(face);
      } else if (c.face.image || c.face.icon || c.face.glyph) {
        // Anything else is shown by its picture (ui/iconArt.js): the supplies, the gear, the relic, the way on.
        const art = document.createElement('span');
        art.className = 'event-pick__art';
        if (c.face.glyph) art.append(glyphNode(c.face.glyph));
        else if (c.face.image) {
          const img = document.createElement('img');
          img.className = 'icon-art icon-art--img';
          img.src = c.face.image;
          img.alt = '';
          img.decoding = 'async';
          img.draggable = false;
          img.setAttribute('aria-hidden', 'true');
          art.append(img);
        } else {
          ensureCardArtDefs(document);
          art.innerHTML = iconSvg(c.face.icon);
        }
        b.classList.add('event-pick--art');
        b.append(art);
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
    el.options.replaceChildren(...(v.found ? [foundRow(v.found)] : []), ...items, li);
    el.options.dataset.pick = String(v.choices.length);
    el.options.hidden = false;
    el.outcome.hidden = true;
    setText(el.message, '');
    if (shut) showSealed(v, o, items);
    else if (o && !lootOpened) {
      // No box (a satchel with something better than plain in it): the choices come in, and are heard.
      lootOpened = true;
      sound(openingSounds(o));
      startReveal(o, items);
    }
    return true;
  }

  function renderScene() {
    const sc = handlers.scene();
    if (!sc) return false;
    clearSizeLock();
    delete el.dialog.dataset.asking;
    showPlace(sc.place, sc.event?.id);
    if (sc.pick) return renderPick(sc.pick);
    endLoot();
    const v = sceneView(sc.event, sc.options);
    el.text.classList.remove('event-carried');
    stage = 'choose';
    el.dialog.dataset.stage = stage;
    delete el.options.dataset.pick;
    setText(el.title, v.title);
    // Repeat scenes fold to their hint. Keep a one-time reward's story beside the action on reload.
    const met = !!(sc.event.id && el.seen?.has(`event:${sc.event.id}`));
    el.seen?.mark(`event:${sc.event.id}`);
    folded = met && !sc.event.noLeave && !!v.hint && v.hint !== v.text;
    showText(folded ? v.hint : v.text, folded ? v.text : null);
    el.options.replaceChildren(...v.options.map((o) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'event-option';
      b.dataset.option = String(o.index);
      b.setAttribute('aria-label', o.label);
      b.dataset.nature = o.nature;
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
      // What it will do, as chips (ui/eventText.js optionChips): what you get and what it costs, before any words.
      if (o.chips?.length && o.enabled) body.append(chipRow(o.chips, 'chips event-option__chips'));
      for (const [cls, line] of [['event-option__risk', o.risk], ['event-option__need', o.need]]) {
        if (!line) continue;
        const s = document.createElement('span');
        s.className = cls;
        s.textContent = line;
        body.append(s);
      }
      // The kind of choice in a word under its mark (Fight, Risky, Uses, Leave), read before the label.
      const side = document.createElement('span');
      side.className = 'event-option__side';
      side.append(markOf(o.nature));
      if (o.tag) {
        const tag = document.createElement('span');
        tag.className = 'event-option__tag';
        tag.setAttribute('aria-hidden', 'true');
        tag.textContent = o.tag;
        side.append(tag);
      }
      b.append(key, body, side);
      li.append(b);
      return li;
    }));
    el.options.hidden = false;
    el.outcome.hidden = true;
    setText(el.message, '');
    return true;
  }

  function renderOutcome(view) {
    // Hold the panel's rendered height and the options' vertical slot across the swap so
    // selecting a choice never shrinks the dialog or shifts the title/prose above it.
    const form = el.dialog.querySelector('.world-dialog__form');
    if (form?.offsetHeight) el.dialog.style.setProperty('--stage-h', `${form.offsetHeight}px`);
    if (el.options.offsetHeight) el.dialog.style.setProperty('--options-h', `${el.options.offsetHeight}px`);
    stage = 'outcome';
    el.dialog.dataset.stage = stage;
    el.options.hidden = true;
    el.outcome.hidden = false;
    setText(el.outcomeText, view.text);
    el.outcomeLines.replaceChildren(...view.lines.map((line) => {
      const li = document.createElement('li');
      li.textContent = line;
      li.dataset.tone = lineTone(line);
      return li;
    }));
    el.outcomeLines.hidden = view.lines.length === 0;
    // What changed comes first and big; the words after it (css: .event-outcome[data-told]).
    el.outcome.toggleAttribute('data-told', view.lines.length > 0);
    setText(el.next, view.next.text);
    el.next.setAttribute('aria-label', view.next.label);
    setText(el.message, '');
    el.next.focus({ preventScroll: true });
  }

  const focusFirst = () => {
    const bs = optionButtons();
    (bs.find((b) => !b.hasAttribute('aria-disabled')) ?? bs[0])?.focus({ preventScroll: true });
  };

  const MOTION = !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  /** How long a taken tile stays lit before the panel goes on (ms); nothing with reduced motion. */
  const TAKEN_HOLD = MOTION ? 480 : 0;

  // ---------------------------------------------------------------- a scene's arrival
  // The dialog's `data-intro` is the step it is at ('banner', 'title', 'text'; css/motion.css does
  // the rest), and is gone once the options are up.
  /** The picture's hold, its drawing up, and the title's moment before the text starts (ms). */
  const INTRO = Object.freeze({ hold: 420, rise: 520, title: 260, after: 220 });
  /** A word's turn in the text (ms), and the longer breath after the end of a sentence or a clause. */
  const WORD = Object.freeze({ step: 32, sentence: 130, clause: 60 });
  const skipCue = document.createElement('p');
  skipCue.className = 'event-intro-skip';
  skipCue.textContent = 'Tap or press any key to skip';
  skipCue.setAttribute('aria-hidden', 'true');
  el.message?.before(skipCue);
  let introTimers = [];
  let introOn = false;
  let skippedAt = -Infinity;

  /** Set `node`'s text as words that come in one after another; returns how long they take (ms). */
  function spreadWords(node, text) {
    let at = 0;
    node.replaceChildren(...text.split(/(\s+)/).filter(Boolean).map((part) => {
      if (!part.trim()) return document.createTextNode(part);
      const w = document.createElement('span');
      w.className = 'event-word';
      w.textContent = part;
      w.style.setProperty('--d', `${at}ms`);
      at += WORD.step + (/[.!?:…][”’"')]*$/.test(part) ? WORD.sentence : /[,;—]$/.test(part) ? WORD.clause : 0);
      return w;
    }));
    return at;
  }

  function endIntro() {
    for (const t of introTimers) clearTimeout(t);
    introTimers = [];
    if (!introOn) return;
    introOn = false;
    // The text has arrived: its plain entrance (css/motion.css) must not play over it again.
    el.dialog.dataset.arrived = '1';
    delete el.dialog.dataset.intro;
    el.dialog.style.removeProperty('--intro-h');
    el.dialog.style.removeProperty('--banner-h');
  }
  /**
   * Skip to the options (a tap or a key during the arrival). `byPointer`: the press that skipped
   * is followed by its own click, which must not also choose whatever has appeared under it.
   */
  function skipIntro(byPointer = false) {
    endIntro();
    if (byPointer) skippedAt = performance.now();
  }

  /**
   * Play the scene's arrival. `withPicture`: the panel has just opened, so the picture starts
   * large; a scene that follows another in the same panel starts at its title.
   */
  function playIntro(withPicture) {
    endIntro();
    if (!MOTION) return;
    const words = folded ? 0 : spreadWords(el.text, el.text.textContent);
    const later = (ms, fn) => introTimers.push(setTimeout(fn, ms));
    const step = (name) => { el.dialog.dataset.intro = name; };
    const toText = () => { step('text'); later(words + INTRO.after, endIntro); };
    const banner = el.dialog.querySelector('.event-banner');
    introOn = true;
    // The picture alone first only where it fills the panel: beside the words (a phone on its side) the
    // rest would be an empty column, so start at the title.
    if (withPicture && banner && banner.clientHeight > 40 && banner.clientWidth > el.dialog.clientWidth * 0.6) {
      el.dialog.style.setProperty('--banner-h', `${banner.clientHeight}px`);
      el.dialog.style.setProperty('--intro-h', `${Math.max(banner.clientHeight, el.dialog.clientHeight - 12)}px`);
      step('banner');
      later(INTRO.hold, () => { step('title'); later(INTRO.rise, toText); });
    } else {
      step('title');
      later(INTRO.title, toText);
    }
  }
  let leaving = 0;

  function choose(index) {
    if (stage !== 'choose' && stage !== 'pick') return;
    if (loot || revealOn) return; // a find still shut, or still coming in
    const picking = stage === 'pick';
    const r = picking ? handlers.onPick(index) : handlers.onChoose(index);
    if ('refused' in r) { setText(el.message, r.refused); return; }
    // The pick is done with: the next one is a new find.
    if (picking) { endReveal(); lootOpened = false; askedFor = false; }
    // A following pick carries the outcome. A relic reveal tells it in its own panel.
    if (!picking && r.straightOn) {
      carried = r.view ? { text: r.view.text, lines: r.view.lines } : null;
      advance();
      return;
    }
    if (!(picking && r.straightOn)) { renderOutcome(r.view); return; }
    // A pick taken: light the tile, let the others fall back, and go on.
    stage = 'taken';
    el.dialog.dataset.stage = stage;
    for (const b of optionButtons()) {
      const mine = b.dataset.option === (index === null ? 'skip' : String(index));
      b.classList.add(mine ? 'is-taken' : 'is-passed');
    }
    if (TAKEN_HOLD === 0) { advance(); return; }
    leaving = setTimeout(advance, TAKEN_HOLD);
  }

  /** On to whatever is in front of the player now: the next scene or pick, or back to the map. */
  function advance() {
    leaving = 0;
    handlers.onNext();
    if (renderScene()) {
      el.dialog.scrollTop = 0;
      focusFirst();
      if (stage === 'choose') playIntro(false);
    } else close();
  }

  function goOn() {
    if (stage !== 'outcome') return;
    advance();
  }

  /** The scene is wanted: from show() until it is done. */
  let up = false;
  const close = () => { up = false; if (el.dialog.open) el.dialog.close(); };

  el.dialog.addEventListener('pointerdown', () => { if (introOn) skipIntro(true); else if (lootBusy()) skipLoot(true); });
  el.options.addEventListener('click', (e) => {
    // The tap that skipped the arrival is not also a choice (nor is Enter on the focused option during it).
    if (introOn) { skipIntro(); return; }
    if (lootBusy()) { skipLoot(); return; }
    if (performance.now() - skippedAt < 350) return;
    const b = e.target.closest('button[data-option]');
    if (b?.dataset.option === 'open') { breakSeal(); return; }
    if (b?.dataset.option === 'ask') { showAsked(); return; }
    if (b) choose(b.dataset.option === 'skip' ? null : Number(b.dataset.option));
  });
  el.next.addEventListener('click', goOn);
  el.dialog.addEventListener('close', () => {
    // Chrome closes a dialog at the second `cancel` in a row, prevented or not: a scene still unanswered comes back.
    if (up && !el.dialog.open) { el.dialog.showModal(); focusFirst(); return; }
    el.banner?.stop(); endIntro(); endLoot(); clearSizeLock(); delete el.dialog.dataset.arrived; if (leaving) { clearTimeout(leaving); leaving = 0; }
  });
  el.dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    goOn(); // only on an outcome; a scene waits for a choice
  });
  el.dialog.addEventListener('keydown', (e) => {
    if (introOn && !['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) {
      e.preventDefault();
      skipIntro();
      return;
    }
    if (lootBusy() && !['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) {
      e.preventDefault();
      skipLoot();
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); goOn(); return; } // (before it is a `cancel`: see 'close')
    // A find still shut: Enter or Space on its button breaks the seal; the number keys have nothing to take yet.
    if (loot) return;
    if (e.altKey || e.ctrlKey || e.metaKey || (stage !== 'choose' && stage !== 'pick')) return;
    const bs = optionButtons();
    if (/^[1-9]$/.test(e.key)) {
      if (e.repeat) return; // (a key held down answers one question, not the next as well)
      const asking = bs.some((x) => x.dataset.option === 'ask');
      const b = (asking ? bs : bs.filter((x) => x.dataset.option !== 'skip'))[Number(e.key) - 1];
      if (!b) return;
      e.preventDefault();
      b.focus({ preventScroll: true });
      if (b.dataset.option === 'ask') showAsked();
      else choose(b.dataset.option === 'skip' ? null : Number(b.dataset.option));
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
      const opening = !el.dialog.open;
      up = true;
      if (opening) el.dialog.showModal();
      el.dialog.scrollTop = 0;
      focusFirst();
      if (opening && stage === 'choose') playIntro(true);
    },
    close,
    get open() { return el.dialog.open; },
    /** 'choose', 'pick', 'taken' (a pick's tile is lit, just before the panel goes on) or 'outcome'. */
    get stage() { return stage; },
    /** How far a find's opening has got: 'sealed', 'opening', 'reveal' (a rare find's choices coming in) or null. */
    get loot() { return loot?.phase ?? (revealOn ? 'reveal' : null); },
  };
}

/**
 * HTML overlay: the feedback readout, the player status line, the health
 * line, the expedition
 * and turn with the Wait button, the inventory line, the contextual action
 * buttons (Attack / Defend / Flee / Use in a fight, Search / Open / Read for
 * points of interest, Gather for resource nodes), the coordinate debug
 * toggle, and zoom / recentre buttons (an alternative to wheel and pinch).
 * Recentre centres on the player. The Wake and the Home estimate have their
 * own bar (W06, ui/wakeBar.js).
 */
import { hexDistance } from '../world/hex.js';
import { toolDef } from '../data/research.js';
import { ensureCardArtDefs } from './cardArt.js';
import { ICONS, iconMarkup, itemIcon } from './iconArt.js';

const fmt = (n) => (n < 0 ? `−${-n}` : String(n)); // proper minus sign

/** "q 3, r −2" */
export const coordText = (h) => `q ${fmt(h.q)}, r ${fmt(h.r)}`;

/**
 * Text for the selection readout. Pure; unit tested.
 * @param {{q:number,r:number} | null} selected
 * @param {{ name: string, walkable: boolean, moveCost: number } | null} terrain
 * @param {{q:number,r:number} | null} sanctuary
 * @param {{ coords?: boolean }} [opts] `coords`: name the hex by its coordinates too (the Menu’s "Hex coordinates" setting;
 *   a player reads where things are from the sanctuary, not in q and r).
 */
export function describeSelection(selected, terrain = null, sanctuary = null, { coords = false } = {}) {
  if (!selected) return 'Click or tap a hex to inspect it.';
  const parts = [terrain ? terrain.name : 'Hex', ...(coords ? [coordText(selected)] : [])];
  if (sanctuary && hexDistance(selected, sanctuary) === 0) {
    parts[0] = `Sanctuary (${terrain ? terrain.name.toLowerCase() : 'hex'})`;
    parts.push('safe start');
    return parts.join(' · ');
  }
  // W13: ground a tool opens says which (systems/tools.js terrainWith).
  if (terrain) parts.push(terrain.walkable ? `move cost ${terrain.moveCost}${terrain.tool ? ` with your ${toolDef(terrain.tool)?.short.toLowerCase() ?? terrain.tool}` : ''}` : 'impassable');
  if (sanctuary) {
    const d = hexDistance(selected, sanctuary);
    parts.push(`${d} ${d === 1 ? 'hex' : 'hexes'} from sanctuary`);
  }
  return parts.join(' · ');
}

/**
 * @param {{
 *   readout: HTMLElement, status: HTMLElement, coordsToggle: HTMLButtonElement,
 *   zoomIn: HTMLButtonElement, zoomOut: HTMLButtonElement, recenter: HTMLButtonElement,
 *   clock: HTMLElement, wait: HTMLButtonElement, health: HTMLElement,
 *   inventory: HTMLElement, actions: HTMLElement,
 * }} el
 * @param {{
 *   onToggleCoords: (on: boolean) => void,
 *   onZoomStep: (factor: number) => void,
 *   onRecenter: () => void,
 *   onWait: () => void,
 *   onAction: (index: number) => void,
 * }} handlers
 */
export function createHud(el, handlers) {
  // The status panel's foot, for the Pack and the heals to stay under (css/main.css .hud-pack).
  const infoPanel = globalThis.document?.querySelector?.('.hud-info');
  const appRoot = globalThis.document?.getElementById?.('app');
  if (infoPanel && appRoot && globalThis.ResizeObserver) {
    new ResizeObserver(() => appRoot.style.setProperty('--info-bottom', `${infoPanel.offsetTop + infoPanel.offsetHeight}px`)).observe(infoPanel);
  }
  el.coordsToggle.addEventListener('click', () => {
    const on = el.coordsToggle.getAttribute('aria-pressed') !== 'true';
    el.coordsToggle.setAttribute('aria-pressed', String(on));
    handlers.onToggleCoords(on);
  });
  el.zoomIn.addEventListener('click', () => handlers.onZoomStep(1.25));
  el.zoomOut.addEventListener('click', () => handlers.onZoomStep(1 / 1.25));
  el.recenter.addEventListener('click', () => handlers.onRecenter());
  el.wait.addEventListener('click', () => handlers.onWait());
  // The Pack button on the left edge is a drawn rucksack.
  if (el.packArt) {
    ensureCardArtDefs(document);
    el.packArt.innerHTML = iconMarkup('pack', ICONS.pack());
  }
  // What can be done here is shown in four places (showActions); a press in any of them is the same action.
  for (const box of [el.actions, el.heal, el.place, el.utility]) {
    box?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-index]');
      if (btn) handlers.onAction(Number(btn.dataset.index));
    });
  }
  let actionsSig = null;
  /** The carried Heart's card as last drawn (showCarried). */
  let carriedSig = '';
  // Its card opens on a hover or focus (css/main.css); a tap opens and shuts it, and a tap anywhere else shuts it.
  if (el.carried) {
    const c = el.carried;
    const setOpen = (on) => { c.box.toggleAttribute('data-open', on); c.button.setAttribute('aria-expanded', String(on)); };
    c.button.addEventListener('click', () => setOpen(!c.box.hasAttribute('data-open')));
    c.button.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
    globalThis.document?.addEventListener('pointerdown', (e) => { if (c.box.hasAttribute('data-open') && !c.box.contains(e.target)) setOpen(false); });
  }
  /** Previous carried resource counts, so newly increased counts pop briefly. */
  const prevInv = new Map();
  let invSeeded = false;
  /** When the readout last changed, and whether the player lets things move. */
  let readoutAt = 0;
  const motion = !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  /** The timer that fades the turn display (showTurnBanner), and how long it stays after the last move (ms). */
  let turnsTimer = null;
  const TURN_BANNER_HOLD = 1100;
  return {
    /** Main feedback line (selection, route, travel progress). */
    showReadout(text, { kept = false } = {}) {
      // Something kept for good: the line in gold (css/main.css .is-kept).
      el.readout.classList.toggle('is-kept', kept);
      if (el.readout.textContent === text) return;
      el.readout.textContent = text;
      // A new line settles in (css/motion.css has the rest of the motion). Not while lines follow
      // one another quickly, as on a walk, where it would only flicker.
      const now = Date.now();
      if (motion && now - readoutAt > 700) el.readout.animate?.([{ opacity: 0.3, transform: 'translateY(0.3rem)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'ease-out' });
      readoutAt = now;
    },
    /** Player position. */
    showStatus(text) {
      el.status.textContent = text;
    },
    /**
     * The expedition's insight (ui/expeditionText.js insightLine): what it has earned, what is safe, and
     * what a find is worth now; null hides the line. `data-boosted` while the Wake adds to finds,
     * `data-risk` while a fall would leave some with your remains.
     */
    showInsight(line) {
      if (!el.insight) return;
      const text = line?.text ?? '';
      if (el.insight.textContent !== text) el.insight.textContent = text;
      const title = line?.title ?? '';
      if (el.insight.title !== title) el.insight.title = title;
      el.insight.toggleAttribute('data-boosted', Boolean(line?.boosted));
      el.insight.toggleAttribute('data-risk', Boolean(line?.atRisk));
    },
    /** A warning while the game is not being saved (Task 13); hidden when empty. */
    showSaveWarning(text) {
      if (el.saveWarning && el.saveWarning.textContent !== text) el.saveWarning.textContent = text;
    },
    /** Health line ("Health 18/24") with a bar; `data-low` marks a third or less. */
    showHealth(text, health, max) {
      el.health.textContent = text;
      el.health.style.setProperty('--hp', String(max > 0 ? health / max : 0));
      el.health.toggleAttribute('data-low', health * 3 <= max);
      el.health.setAttribute('aria-valuenow', String(health));
      el.health.setAttribute('aria-valuemax', String(max));
      el.health.setAttribute('aria-valuetext', text);
    },
    /**
     * The turn, on its chip beside the Wake ("Turn 113"; nothing between expeditions, when `turn` is null).
     * The clock line keeps the whole text for screen readers; the panel shows only the expedition.
     */
    showTurn(turn) {
      const chip = document.getElementById('turn-chip');
      const count = document.getElementById('turn-count');
      if (!chip || !count) return;
      chip.hidden = turn === null;
      const t = turn === null ? '' : `Turn ${turn}`;
      if (count.textContent !== t) count.textContent = t;
    },
    /**
     * The turn in the middle of the screen, gold, as the player moves: it fades in with the first step,
     * counts up with each, says "+6 turns" under it once a walk is more than a step, and fades out a
     * moment after the last (css/polish.css .turn-banner). `view`: clockText.turnBannerText.
     */
    showTurnBanner(view) {
      const banner = document.getElementById('turn-banner');
      if (!banner) return;
      banner.querySelector('.turn-banner__n').textContent = view.turn;
      banner.querySelector('.turn-banner__passed').textContent = view.passed;
      banner.classList.add('is-shown');
      clearTimeout(turnsTimer);
      turnsTimer = setTimeout(() => banner.classList.remove('is-shown'), TURN_BANNER_HOLD);
    },
    /** Put the turn display away at once (a dialog opened over the map). */
    hideTurnBanner() {
      clearTimeout(turnsTimer);
      document.getElementById('turn-banner')?.classList.remove('is-shown');
    },
    /**
     * The expedition and turn ("Expedition 2 · turn 14"). Its two halves are their own spans; the panel
     * shows the expedition only (the turn is on its chip by the Wake: showTurn), and the whole is read out.
     */
    showClock(text) {
      if (el.clock.textContent === text) return;
      const [what, ...rest] = text.split(' · ');
      if (!rest.length || typeof document === 'undefined') { el.clock.textContent = text; return; }
      const span = (cls, t) => { const s = document.createElement('span'); s.className = cls; s.textContent = t; return s; };
      el.clock.replaceChildren(span('hud-clock__what', what), span('hud-clock__sep', ' · '), span('hud-clock__turn', rest.join(' · ')));
    },
    /**
     * Carried resources: `[{ id, name, count }]`, each its small drawing
     * (ui/iconArt.js) and its count; the name is in the title and read out
     * ("Wood 2"). Rebuilt only when a count changes.
     */
    showInventory(entries) {
      const sig = entries.map((e) => `${e.id}:${e.count}`).join();
      if (el.inventory.dataset.said === sig) return;
      el.inventory.dataset.said = sig;
      ensureCardArtDefs(document);
      el.inventory.replaceChildren(...entries.map((e) => {
        const span = document.createElement('span');
        const full = e.cap != null && e.count >= e.cap;
        const grew = invSeeded && e.count > (prevInv.get(e.id) ?? 0);
        span.className = `inv-item${e.count > 0 ? '' : ' inv-item--empty'}${full ? ' inv-item--full' : ''}${grew && motion ? ' is-bumped' : ''}`;
        span.dataset.resource = e.id;
        span.title = e.cap != null ? `${e.name} ${e.count} of ${e.cap}${full ? ' (pack full)' : ''}` : `${e.name} ${e.count}`;
        const art = itemIcon(e.id);
        span.innerHTML = `${art ? iconMarkup(e.id, art, 'icon-art inv-item__icon') : ''}<span class="sr-only">${e.name} </span>`;
        span.append(String(e.count));
        if (full) span.insertAdjacentHTML('beforeend', '<span class="sr-only"> (pack full)</span>');
        return span;
      }));
      for (const e of entries) prevInv.set(e.id, e.count);
      invSeeded = true;
    },
    /**
     * What can be done here (`[{ key, kind: 'use' | 'interact' | 'gather' |
     * 'return' | …, poi?, resource?, text, where, label, card? }]`, in the
     * order ui/contextActions.js gives them), each as one button, in the
     * place it belongs:
     *  - healing (`use`) in a column above the Pack on the left edge, each
     *    its drawing with the short form of its text under it ("Food +3");
     *  - making camp beside Wait: like waiting, it is always there to do;
     *  - the place in reach (the first button with a `card`: ui/poiText.js
     *    placeCard) on the **place card** at the bottom: what it is, who
     *    holds it and how that fight reads, its hint, and its one main
     *    button;
     *  - everything else (gathering, returning, a second place) in the row
     *    under the card.
     * `data-index` is the button's place in `buttons` wherever it is shown.
     * Each part is hidden when it has nothing. Buttons are rebuilt only
     * when the set changes, so focus survives a refresh.
     */
    showActions(buttons) {
      const sig = JSON.stringify(buttons);
      if (sig === actionsSig) return;
      actionsSig = sig;
      const make = (b, i, extra = '', { small = false } = {}) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `hud-button ${small ? 'hud-button--small' : 'hud-button--action'} hud-button--${b.kind}${extra}`;
        if (b.resource) btn.dataset.resource = b.resource;
        if (b.poi) btn.dataset.poi = b.poi;
        btn.dataset.index = String(i);
        btn.setAttribute('aria-label', b.label);
        btn.title = b.label;
        const where = document.createElement('span');
        where.className = 'hud-button__where';
        where.textContent = b.where;
        // A drawn icon (ui/iconArt.js) where the button names one: what a gathering spot gives, an item used.
        const draw = b.icon ? ICONS[b.icon] : null;
        if (draw) {
          ensureCardArtDefs(document);
          const icon = document.createElement('span');
          icon.className = 'hud-button__icon';
          icon.innerHTML = iconMarkup(b.icon, draw());
          btn.classList.add('has-icon');
          btn.append(icon);
        }
        const label = document.createElement('span');
        label.className = 'hud-button__label';
        label.textContent = `${small ? b.short ?? b.text : b.text} `;
        btn.append(label, where);
        return btn;
      };
      const all = buttons.map((b, i) => ({ b, i }));
      const place = el.place ? all.find((x) => x.b.card) ?? null : null;
      const heals = el.heal ? all.filter((x) => x.b.kind === 'use') : [];
      const utility = el.utility ? all.filter((x) => x.b.kind === 'camp') : [];
      const rest = all.filter((x) => x !== place && !heals.includes(x) && !utility.includes(x));
      if (el.utility) el.utility.replaceChildren(...utility.map((x) => make(x.b, x.i, '', { small: true })));
      if (el.heal) {
        el.heal.replaceChildren(...heals.map((x) => make(x.b, x.i, ' hud-button--heal', { small: true })));
        el.heal.hidden = heals.length === 0;
      }
      if (el.place) {
        el.place.hidden = !place;
        if (place) {
          const c = place.b.card;
          el.place.dataset.poi = place.b.poi ?? '';
          if (c.threat) el.place.dataset.threat = c.threat; else delete el.place.dataset.threat;
          el.placeKicker.textContent = c.kicker;
          el.placeTitle.textContent = c.title;
          el.placeLines.replaceChildren(...c.lines.map((line) => {
            const li = document.createElement('li');
            li.dataset.kind = line.kind;
            li.textContent = line.text;
            return li;
          }));
          el.placeAction.replaceChildren(make(place.b, place.i, ' hud-button--main'));
        } else el.placeAction.replaceChildren();
      }
      el.actions.replaceChildren(...rest.map((x) => make(x.b, x.i)));
      el.actions.hidden = rest.length === 0;
    },
    /**
     * The Heart carried (ui/anomalyText.js carriedHeartCard), or null to hide it: a chip at the foot of the
     * status panel naming it and what to do, and a card of what it is that a hover, a tap or focus opens.
     */
    showCarried(card) {
      const c = el.carried;
      if (!c) return;
      const sig = card ? JSON.stringify(card) : '';
      if (sig === carriedSig) return;
      carriedSig = sig;
      c.box.hidden = !card;
      if (!card) { delete c.box.dataset.open; c.button.setAttribute('aria-expanded', 'false'); return; }
      c.box.dataset.kind = card.kind;
      c.label.textContent = card.label;
      c.todo.textContent = card.todo;
      c.title.textContent = card.name;
      c.lines.replaceChildren(...card.lines.map((l) => {
        const li = document.createElement('li');
        li.dataset.kind = l.kind;
        li.textContent = l.text;
        return li;
      }));
    },
    /** Wait is unavailable while a route is being walked. */
    setWaitEnabled(on) {
      el.wait.disabled = !on;
    },
    /** Is Wait shown at all (held back while a new player has no use for it)? */
    showWait(on) {
      if (el.wait.hidden === on) el.wait.hidden = !on;
    },
    /** Disable zoom buttons at the zoom limits so they never do nothing silently. */
    showZoom(cam) {
      const eps = 1e-6;
      el.zoomIn.disabled = cam.zoom >= cam.maxZoom - eps;
      el.zoomOut.disabled = cam.zoom <= cam.minZoom + eps;
    },
  };
}

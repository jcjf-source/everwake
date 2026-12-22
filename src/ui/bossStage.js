/**
 * The fight with the Stair-warden, over the picture: its name and its phase's as the fight opens, each phase's as
 * it falls in on the last, its health in one bar across the head of the scene, and the moments themselves timed
 * (render/wardenStage.js says what each looks like; ui/battlePanel.js calls this at a few points and is otherwise
 * as it was). A keeper uses just the entrance and its skippable camera drop.
 *
 * - **Entrance** (`open`): only where the fight is new (the first turn, at the health it began with). The controls
 *   wait for it, so the first press or key only skips it.
 * - **A phase's change** (`act`): nothing waits: the title takes no taps, and whatever is done next puts it away.
 * - **Its end** (`act`): the panel holds the scene for as long as it runs; a press or a key lets it go at once.
 * - Reduced motion goes straight to the combat camera. Phase changes and the end use still pictures.
 *
 * A saved fight opened again mid-phase is shown in that phase: only events of this sitting start a moment.
 */
import { MOMENTS, SEALS, stageOf, WARDEN, wardenIn, wardenNow } from '../render/wardenStage.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { encounterArt } from '../render/enemyArt.js';
import { woundedHealth } from '../systems/keepers.js';
import { onFrame } from '../core/frameTurn.js';

/** How long a title stays (ms), and how long the end's still picture does where nothing may move. */
const TITLE_MS = Object.freeze({ intro: 3200, change: 2500 });
const STILL_END = 2200;
/** A press this soon after the blow that felled it is the blow's own (ms). */
const GRACE = 450;

/** The seals' marks, for the bar (as wardenModels.js `sealMark` cuts them), in a box 20 across. */
export const MARK_PATH = Object.freeze({
  stone: 'M6 15V5.5H14V15M3.5 15.5H16.5',
  thorn: 'M10 18V2.5M10 8L14.5 3.5M10 12L5.5 7.5M10 16L14.5 11.5',
  iron: 'M10 1.5V18.5M10 4.6A5.4 5.4 0 1 0 10 15.4A5.4 5.4 0 1 0 10 4.6',
});

/** Was this fight begun just now? (`e`: the warden as `battle.enemies()` has it.) */
export const isOpening = (turn, e) => turn <= 1 && (e.health === e.maxHealth
  || (e.type === WARDEN && e.cracked?.length === SEALS.length && e.health === woundedHealth(e.maxHealth)));

/**
 * The bar's numbers, as shares of the whole (0…100): `fill`, the `ticks` where each phase ends, and the part
 * (`losing`, from `losingFrom`) that what is shown would take. `show`: `{ damage, after, lethal }`, or null.
 */
export function bossBar(now, e, show = null) {
  const share = (v) => Math.max(0, Math.min(100, (100 * v) / e.maxHealth));
  const losing = show ? Math.max(0, Math.min(e.health, show.damage)) : 0;
  const phase = now.names[now.phase] ?? '';
  return {
    fill: share(e.health),
    ticks: now.thresholds.map((b) => Math.round(b * 10000) / 100),
    losingFrom: share(e.health - losing),
    losing: share(losing),
    reads: show && show.after !== null ? `→ ${show.after}` : `${e.health}/${e.maxHealth}`,
    lethal: !!show?.lethal,
    phase,
    label: `Stair-warden, ${e.health} of ${e.maxHealth} health. Phase ${now.phase + 1} of ${now.names.length}: ${phase}`
      + (now.aspect ? `. It wears the mark of ${now.aspect}${now.worn ? ', cracked' : ''}` : ''),
  };
}

/**
 * @param {{ dialog: HTMLElement, top: HTMLElement | null, repaint: () => void, now: () => number, motion?: boolean,
 *   sound?: (list: { at: number, name: string, variant?: number }[]) => void }} o
 */
export function createBossStage({ dialog, top, repaint, now, motion = true, sound = () => {} }) {
  let on = false;
  let keeper = false;
  let first = true; // the stage has not been painted yet this time
  let state = null; // the warden as last seen (wardenNow)
  /** The moment under way: `{ kind, t0, ms, from? }`. */
  let moment = null;
  let timer = null;
  let bar = null;
  let card = null;
  let onSkip = null;
  const def = () => ENEMY_TYPES[WARDEN];

  const node = (tag, cls, parent) => { const n = document.createElement(tag); if (cls) n.className = cls; parent?.append(n); return n; };

  /** A title over the scene, for a moment. */
  function title(kind, kicker, name, line = '') {
    if (!card) {
      card = node('div', 'moment boss-title', dialog);
      card.setAttribute('aria-hidden', 'true');
      for (const p of ['kicker', 'title', 'line']) node('p', `moment__${p}`, card);
    }
    [kicker, name, line].forEach((text, i) => { card.children[i].textContent = text; });
    card.dataset.kind = kind;
    dialog.classList.toggle('is-boss-turn', kind === 'change');
    card.hidden = false;
    card.removeAttribute('data-shown');
    void card.offsetWidth;
    card.setAttribute('data-shown', '');
    clearTimeout(timer);
    timer = setTimeout(untitle, TITLE_MS[kind]);
  }
  function untitle() {
    clearTimeout(timer);
    timer = null;
    if (card) { card.hidden = true; card.removeAttribute('data-shown'); }
    dialog.classList.remove('is-boss-turn');
  }

  /** A moment begins `wait` ms from now, and runs for `ms`. With nothing allowed to move it is only counted. */
  function begin(kind, ms, { wait = 0, from } = {}) {
    const m = { kind, t0: now() + wait, ms, from };
    moment = m;
    const step = () => {
      if (moment !== m) return;
      if (now() - m.t0 >= ms) { over(); return; }
      if (motion) { repaint(); onFrame(step); } else setTimeout(step, 60);
    };
    repaint();
    if (motion) onFrame(step); else setTimeout(step, 60);
  }
  /** The moment under way is over: the entrance gives the controls back. (The end stays as it ends, till the scene closes.) */
  function over() {
    if (moment?.kind === 'intro') { dialog.classList.remove('is-boss-intro'); untitle(); }
    if (moment?.kind !== 'end') moment = null;
    repaint();
  }

  // While it enters, the first press or key is spent on skipping it; once it has fallen, on going on.
  let spent = -Infinity;
  const skip = (e) => {
    if (!moment || moment.kind === 'change') return;
    if (e.type === 'keydown' && ['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat || (moment.kind === 'end' && now() - moment.t0 < GRACE)) return;
    spent = now();
    if (moment.kind === 'intro') over(); else { const go = onSkip; onSkip = null; go?.(); }
  };
  dialog.addEventListener('pointerdown', skip, true);
  window.addEventListener('keydown', skip, true); // (Nothing in the dialog need have the focus yet.)
  // (The click that follows the press that skipped.)
  dialog.addEventListener('click', (e) => { if ((on || keeper) && now() - spent < 500) { e.preventDefault(); e.stopPropagation(); } }, true);

  function makeBar() {
    bar = node('div', 'boss-bar', top);
    bar.setAttribute('role', 'img');
    const mark = (id) => `<svg viewBox="0 0 20 20" data-seal="${id}" aria-hidden="true"><path d="${MARK_PATH[id]}"/><path class="boss-bar__crack" d="M2 5L9 8.500L8.500 12L18 15.500"/></svg>`;
    bar.innerHTML = `<span class="boss-bar__head"><b class="boss-bar__name">Stair-warden</b><span class="boss-bar__now"><span class="boss-bar__seals">${SEALS.map(mark).join('')}</span><span class="boss-bar__phase"></span></span></span>`
      + '<span class="boss-bar__track"><s></s><i></i><u></u><b></b></span>';
  }

  return {
    /** Is this the fight at the stair? */
    get on() { return on; },
    /** Both the keepers and the Warden own the first press during the descent. */
    get entering() { return moment?.kind === 'intro'; },
    get drop() { return this.entering ? Math.min(1, Math.max(0, (now() - moment.t0) / moment.ms)) : 1; },

    /** The scene opens on `battle`. */
    open(battle, three = true) {
      const enemies = battle.enemies();
      const e = wardenIn(enemies);
      on = !!e;
      const guard = enemies.find(enemy => ENEMY_TYPES[enemy.type]?.keeper || encounterArt(enemy.type)?.captain);
      keeper = three && !!guard;
      spent = -Infinity;
      dialog.classList.toggle('is-keeper', keeper);
      dialog.classList.toggle('is-boss', on);
      dialog.classList.remove('is-boss-intro', 'is-boss-end');
      first = true;
      moment = null;
      onSkip = null;
      untitle();
      if (bar) bar.hidden = !on;
      state = e ? wardenNow(e, def()) : null;
      if (keeper && motion && battle.turn() <= 1) {
        dialog.classList.add('is-boss-intro');
        begin('intro', 2350);
        title('intro', encounterArt(guard.type)?.captain ?? 'Keeper of the seal', ENEMY_TYPES[guard.type].name);
        return;
      }
      if (!on || !isOpening(battle.turn(), e)) return;
      if (!motion) return;
      dialog.classList.add('is-boss-intro');
      begin('intro', MOMENTS.intro);
      title('intro', 'The cliff stair', def().name, state.names[0]);
      sound([...SEALS.map((_, i) => ({ at: 250 + i * 330, name: 'sealLit', variant: i })), { at: 1250, name: 'wardenRise' }]);
    },

    /** The stage for this repaint (wardenStage.js `stageOf`), or null. `battle` null: the fight is over, and its end is playing. */
    paint(battle) {
      if (!on) return null;
      const e = battle && wardenIn(battle.enemies());
      if (e && e.health > 0) state = wardenNow(e, def());
      if (!state) return null;
      // (With nothing allowed to move a moment is as it ends.)
      const run = moment && (motion ? { kind: moment.kind, from: moment.from, t: Math.max(0, now() - moment.t0) } : { kind: moment.kind, from: moment.from, t: Infinity });
      const out = stageOf(state, run);
      out.fresh = first;
      first = false;
      return out;
    },

    /**
     * What an action did (`events`, and its `timeline`: ui/battleFx.js), as the effects begin. Returns how long the
     * scene is to be held at the battle's end (ms), or null to leave that to the panel; `done` is called if that is skipped.
     */
    act(events, timeline, done) {
      if (!on) return null;
      untitle();
      const at = (kind) => (motion ? timeline.items.find((x) => x.kind === kind)?.at ?? 0 : 0);
      if (events.some((x) => x.type === 'battleEnemyDown' && x.enemy === WARDEN)) {
        const ms = motion ? MOMENTS.end : STILL_END;
        onSkip = done;
        dialog.classList.add('is-boss-end');
        begin('end', ms, { wait: at('end') });
        return at('end') + ms;
      }
      const turned = events.find((x) => x.type === 'battleEnemyPhase' && x.enemy === WARDEN);
      if (turned) {
        if (motion) begin('change', MOMENTS.change, { wait: at('phase'), from: turned.phase - 1 });
        const name = turned.name ?? def().staged?.[turned.phase] ?? state?.names[turned.phase] ?? '';
        timer = setTimeout(() => { if (on) title('change', def().name, name); }, motion ? at('phase') + 420 : 0);
        return null;
      }
      return null;
    },

    /** The bar (`battle`; `show`: what is shown would do to it). Says, in sound, when it takes up another seal. */
    bar(battle, show) {
      const e = on && wardenIn(battle.enemies());
      if (!e || !top) return;
      const was = state?.aspect ?? null;
      const n = state = wardenNow(e, def());
      if (n.aspect && n.aspect !== was && !first) sound([{ at: motion ? 450 : 0, name: n.worn ? 'sealCracked' : 'sealLit', variant: SEALS.indexOf(n.aspect) }]);
      if (!bar) makeBar();
      bar.hidden = false;
      const v = bossBar(n, e, show);
      const track = bar.querySelector('.boss-bar__track');
      const [s, i, u, b] = track.children;
      s.style.width = i.style.width = `${v.fill}%`;
      u.style.left = `${v.losingFrom}%`;
      u.style.width = `${v.losing}%`;
      if (b.textContent !== v.reads) b.textContent = v.reads;
      if (track.dataset.ticks !== v.ticks.join()) {
        track.dataset.ticks = v.ticks.join();
        track.querySelectorAll('em').forEach((x) => x.remove());
        for (const tick of v.ticks) node('em', '', track).style.left = `${tick}%`;
      }
      bar.dataset.phase = String(n.phase);
      bar.classList.toggle('is-lethal', v.lethal);
      bar.classList.toggle('is-shown', !!show);
      const ph = bar.querySelector('.boss-bar__phase');
      if (ph.textContent !== v.phase) ph.textContent = v.phase;
      for (const x of bar.querySelector('.boss-bar__seals').children) {
        x.classList.toggle('is-worn', n.aspect === x.dataset.seal);
        x.classList.toggle('is-cracked', n.cracked.includes(x.dataset.seal));
      }
      if (bar.getAttribute('aria-label') !== v.label) bar.setAttribute('aria-label', v.label);
    },

    /** How far down the bar reaches (a client y), or null. */
    foot: () => (on && bar && !bar.hidden ? bar.getBoundingClientRect().bottom : null),

    /** The scene is put away. (How it looks is left till the next `open`: it is still fading out, and nothing may come back into it.) */
    close() {
      on = false;
      keeper = false;
      moment = null;
      state = null;
      onSkip = null;
      untitle();
    },
  };
}

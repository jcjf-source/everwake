/**
 * The loot bench (tools/browser/loot.html): a dev page that opens finds with
 * the game's own code, at every place that gives one.
 *
 * One file, two halves:
 *  - **The stage** (`?stage`, in the bench's frame): the game's stylesheets and
 *    the event dialog's markup, taken from index.html as it is now, with the
 *    game's panel (ui/eventPanel.js), sounds (audio/sfx.js) and the title that
 *    gear with no pick gets (ui/momentCard.js). It draws real picks
 *    (systems/rewards.js drawPick) for a game made here, and shows them with
 *    ui/eventText.js pickView. It is driven through `window.lootStage`.
 *  - **The bench** (the page itself): the controls, and a readout of what the
 *    opening was planned to be (ui/lootOpening.js) and what then happened.
 *
 * What the bench adds that the game does not have:
 *  - **Best thing inside.** The game never asks for a rarity. The bench looks
 *    through the next rolls for a pick whose best is that; when the pool cannot
 *    roll it in play (a legendary in a strongbox, a plain reliquary), it puts a
 *    rolled piece of gear of that rarity in the pick and says so ("forged").
 *  - **Speed.** Slows the panel's timers, the page's animations and the gaps
 *    between sounds by the same factor (each sound itself plays as it is).
 *
 * The places and what each gives are read from the game's events
 * (data/events.js), so a new scene with a reward shows here by itself.
 */
import { createWorld } from '../../src/world/world.js';
import { createGame } from '../../src/core/game.js';
import { hashInts } from '../../src/core/rng.js';
import { drawPick, pickContextOf } from '../../src/systems/rewards.js';
import { pickView, choiceFace } from '../../src/ui/eventText.js';
import { openingOf, openingSounds, fanfareOf, stingOf, FANFARE } from '../../src/ui/lootOpening.js';
import { createEventPanel } from '../../src/ui/eventPanel.js';
import { createSceneBanner } from '../../src/ui/sceneBanner.js';
import { createMomentCard } from '../../src/ui/momentCard.js';
import { gearMoment } from '../../src/ui/worldFx.js';
import { createSfx } from '../../src/audio/sfx.js';
import { EVENTS } from '../../src/data/events.js';
import { REWARD_POOL_IDS, REWARD_TIERS } from '../../src/data/rewards.js';
import { POI_TYPES } from '../../src/data/pois.js';
import { RANKS } from '../../src/data/elites.js';
import { rollGear, rollLegendary, LEGENDARY_ODDS } from '../../src/data/gearLoot.js';
import { itemDef, rarityOf } from '../../src/data/items.js';

const params = new URLSearchParams(location.search);
const rank = (r) => Math.max(0, FANFARE.indexOf(r));
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** What a pool is called on the bench. */
const POOL_NAMES = Object.freeze({ satchel: 'Satchel', cache: 'Cache (strongbox)', reliquary: 'Reliquary', materials: 'Materials' });

/**
 * The places a find is opened at, and how often each loot pool is offered
 * there: every site kind with a `reward` effect in the game's events, then
 * the fight (systems/sites.js: a lone beast pays a satchel of supplies).
 * `[{ id, name, kind, pools: { pool: count }, unopened: string[], spoils? }]`
 */
function placesOf() {
  const bySite = new Map();
  for (const e of EVENTS.list) {
    for (const o of e.options) for (const out of o.outcomes) for (const f of out.effects) {
      if (!f.reward) continue;
      for (const site of e.sites) {
        const p = bySite.get(site) ?? { pools: {}, unopened: new Set() };
        if (REWARD_POOL_IDS.includes(f.reward)) p.pools[f.reward] = (p.pools[f.reward] ?? 0) + 1;
        else p.unopened.add(f.reward);
        bySite.set(site, p);
      }
    }
  }
  const named = { travel: 'On the way', lead: 'A lead followed' };
  const places = [...bySite].filter(([, p]) => Object.keys(p.pools).length).map(([id, p]) => ({
    id, kind: id, name: named[id] ?? POI_TYPES[id]?.name ?? cap(id), pools: p.pools, unopened: [...p.unopened],
  }));
  places.push({ id: 'fight', kind: 'spoils', name: 'After a fight', pools: { satchel: 1 }, unopened: ['technique', 'master'], spoils: true });
  return places;
}

// ============================================================ the stage
async function stage() {
  document.body.dataset.mode = 'stage';
  // The game's own page: its stylesheets, the event dialog and the moment's title, as they are now.
  const root = new URL('../../', import.meta.url);
  const doc = new DOMParser().parseFromString(await (await fetch(new URL('index.html', root))).text(), 'text/html');
  await Promise.all([...doc.querySelectorAll('link[rel="stylesheet"]')].map((l) => new Promise((done) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL(l.getAttribute('href'), root).href;
    link.onload = link.onerror = done;
    document.head.append(link);
  })));
  const map = document.getElementById('stage-map');
  map.hidden = false;
  const momentEl = document.importNode(doc.getElementById('moment'), true);
  map.append(momentEl);
  const dialogMarkup = doc.getElementById('event-dialog');

  // Speed: the panel's timers and the page's animations run `speed` times as fast (0.25: a quarter speed).
  let speed = 1;
  const realTimeout = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms = 0, ...rest) => realTimeout(fn, ms / speed, ...rest);
  (function pace() {
    for (const a of document.getAnimations()) if (a.playbackRate !== speed) a.playbackRate = speed;
    requestAnimationFrame(pace);
  })();

  const world = createWorld('loot-bench', 24);
  const game = createGame(world);
  const sfx = createSfx();
  const moment = createMomentCard(momentEl, { isBlocked: () => !!document.querySelector('dialog[open]'), setTimer: window.setTimeout });
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;

  let report = () => {};
  let t0 = 0;
  const say = (what) => report({ at: Math.round(performance.now() - t0), what });
  const play = (list) => {
    // An opening's times run from the seal's last tap, which is when its sounds are asked for.
    if (list.some((s) => s.name === 'sealBreak')) t0 = performance.now();
    for (const s of list) say(`sound: ${s.name}${s.at ? ` (+${s.at} ms)` : ''}`);
    sfx.playAll(list.map((s) => ({ ...s, at: s.at / speed })));
  };

  /** A rolled piece of gear of `rarity` (a legendary by rollLegendary), looking from roll `from`. */
  function forge(rarity, from = 0) {
    if (rarity === 'legendary') return rollLegendary(from);
    for (let u = from; u < from + 20000; u++) {
      for (const tier of REWARD_TIERS) {
        const piece = rollGear(hashInts(u, 0x10e7), tier);
        if (rarityOf(piece) === rarity) return piece;
      }
    }
    return null;
  }

  /**
   * The pick to show: `{ pick, seed, forged }`. As rolled from `seed`; or, with `want`, the first of
   * the next rolls whose best is that; or, when none is, the roll from `seed` with gear put in (see the header).
   */
  function pickFor({ pool, tier, seed, want, spoils }) {
    const ctx = pickContextOf(game);
    const draw = (s) => drawPick(game, pool, tier, (n) => hashInts(s, n, 0, 7));
    const facesOf = (choices) => choices.map((c) => choiceFace(c, ctx));
    const bestOf = (choices) => openingOf(pool, facesOf(choices))?.tier ?? 'common';
    const made = (choices, s, forged) => ({ pick: { pool, choices, ...(spoils ? { spoils: true } : {}) }, seed: s, forged });
    if (!want) return made(draw(seed), seed, false);
    for (let s = seed; s < seed + 600; s++) {
      const choices = draw(s);
      if (bestOf(choices) === want) return made(choices, s, false);
    }
    const choices = draw(seed);
    const rungs = facesOf(choices).map(fanfareOf);
    let n = 0;
    const piece = () => ({ items: { [forge(want, seed * 7 + n++ * 131)]: 1 } });
    const out = choices.map((c, i) => (rank(rungs[i]) > rank(want) ? piece() : c));
    if (bestOf(out) !== want) out[out.length - 1] = piece();
    return made(out, seed, true);
  }

  let dialog = null;
  let watch = 0;

  /** Open a find. A new dialog and panel each time, so nothing of the last one is left over. */
  function show(cfg) {
    cancelAnimationFrame(watch);
    moment.clear();
    if (dialog) { if (dialog.open) dialog.close(); dialog.remove(); }
    dialog = document.importNode(dialogMarkup, true);
    document.body.append(dialog);
    const by = (id) => dialog.querySelector(`#${id}`);
    const made = pickFor(cfg);
    let current = made.pick;
    const view = () => pickView(current, pickContextOf(game));
    const place = {
      kind: cfg.kind, typeName: POI_TYPES[cfg.kind]?.name ?? null, name: null,
      terrain: 'grassland', band: 0, seed: hashInts(made.seed, 0x91ace) >>> 0,
    };
    const panel = createEventPanel(
      {
        banner: createSceneBanner(by('event-banner'), { motion, isShown: () => dialog.open }),
        kicker: by('event-kicker'), dialog, title: by('event-title'), text: by('event-text'), options: by('event-options'),
        outcome: by('event-outcome'), outcomeText: by('event-outcome-text'), outcomeLines: by('event-outcome-lines'),
        message: by('event-message'), next: by('event-next'),
      },
      {
        scene: () => (current ? { pick: view(), place } : null),
        onPick(index) {
          const v = view();
          say(index === null ? 'took nothing' : `took ${index + 1}: ${v.choices[index].text}`);
          current = null;
          return { view: { text: '', lines: [] }, straightOn: true };
        },
        onChoose: () => ({ refused: '' }),
        onNext() {},
        onSound: play,
      },
    );
    const v = view();
    t0 = performance.now();
    panel.show();
    // What the panel says of itself, as it changes.
    let was = '';
    const look = () => {
      const now = !dialog.open ? 'closed' : panel.loot ?? (panel.stage === 'pick' ? 'choices up' : panel.stage);
      if (now !== was) {
        say(now);
        was = now;
      }
      if (dialog.open) watch = requestAnimationFrame(look);
    };
    look();
    return {
      seed: made.seed, forged: made.forged, motion,
      opening: v.opening ?? null,
      sounds: openingSounds(v.opening ?? null),
      choices: v.choices.map((c) => ({ text: c.text, tag: c.face.tag, rung: fanfareOf(c.face) })),
    };
  }

  /**
   * Gear that arrives with no pick, as ui/worldFx.js tells it: the `gear` sound, the rarity's sting,
   * and a title over the map from rare up. `from`: 'elite' or 'champion' (rolled as data/elites.js
   * says theirs is) or a rarity.
   */
  function drop({ from, seed }) {
    if (dialog?.open) dialog.close();
    let piece;
    if (RANKS[from]) {
      const g = RANKS[from].gear;
      const u = hashInts(seed, 0xd209) >>> 0;
      piece = g.legendary && hashInts(u, 0x1e6) % LEGENDARY_ODDS === 0 ? rollLegendary(u) : rollGear(u, g.tier, { atLeast: g.atLeast, grade: g.grade ?? 'plain' });
    } else piece = forge(from, seed);
    const gear = { id: piece, name: itemDef(piece).name, rarity: rarityOf(piece) };
    const m = gearMoment([gear]);
    t0 = performance.now();
    say(`${gear.rarity}: ${gear.name}`);
    const sting = stingOf(gear.rarity);
    play([{ at: 40, name: 'gear' }, ...(sting ? [{ at: 0, name: sting }] : [])]);
    moment.clear();
    moment.show(m);
    say(m ? 'title up' : 'no title (below rare)');
    return { gear, moment: m };
  }

  window.lootStage = {
    show, drop,
    setSpeed(x) { speed = x; },
    onReport(fn) { report = fn; },
  };
  document.body.dataset.ready = '1';
}

// ============================================================ the bench
function bench() {
  const places = placesOf();
  const SPEEDS = [['1', '1×'], ['0.5', '½'], ['0.25', '¼'], ['0.1', '⅒']];
  const SCREENS = { fit: ['Fit', 0, 0], phone: ['Phone', 390, 844], side: ['Phone on its side', 844, 390], small: ['Small phone', 360, 640] };
  const state = {
    place: places.some((p) => p.id === params.get('place')) ? params.get('place') : 'chest',
    pool: params.get('pool'),
    tier: REWARD_TIERS.includes(params.get('tier')) ? params.get('tier') : 'mid',
    want: FANFARE.includes(params.get('want')) ? params.get('want') : '',
    seed: Math.max(0, Number.parseInt(params.get('seed') ?? '1', 10) || 0),
    speed: SPEEDS.some(([v]) => v === params.get('speed')) ? params.get('speed') : '1',
    screen: Object.hasOwn(SCREENS, params.get('screen')) ? params.get('screen') : 'fit',
  };
  const placeNow = () => places.find((p) => p.id === state.place);
  const $ = (id) => document.getElementById(id);
  const frame = $('frame');
  let stageApi = null;

  /** A row of buttons, one pressed: `items` are `[value, label, small?, rarity?]`. */
  function choices(el, items, value, onPick) {
    el.replaceChildren(...items.map(([v, label, small, rarity]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-pressed', String(v === value));
      if (rarity) b.dataset.rarity = rarity;
      b.append(label);
      if (small) { const s = document.createElement('small'); s.textContent = small; b.append(s); }
      b.addEventListener('click', () => onPick(v));
      return b;
    }));
  }

  function log(text, at = null, first = false) {
    const li = document.createElement('li');
    const a = document.createElement('span');
    a.textContent = at === null ? '' : `${at} ms`;
    const b = document.createElement('span');
    b.textContent = text;
    li.append(a, b);
    if (first) $('log').prepend(li); else $('log').append(li);
    $('log').scrollTop = first ? 0 : $('log').scrollHeight;
  }

  function plan(r) {
    const o = r.opening;
    const rows = [
      ['Choices', r.choices.map((c, i) => `${i + 1}. ${c.text} (${c.tag}; ${c.rung})`).join('\n')],
      ...(o ? [
        ['Rung', o.tier + (r.forged ? ' (forged: this pool does not roll it in play)' : '')],
        ['Box', o.sealed ? `${o.box} (climbs ${o.climb.map((s) => s.tier).join(' → ')} in ${o.climbMs} ms)` : 'none: the choices come in alone'],
        ...(o.sealed ? [['Open for', `${o.hold} ms${o.rattle ? ` after ${o.rattle} ms of rattle` : ''}${o.word ? `, under “${o.word}”` : ''}`]] : []),
        ['Come in', o.order.map((c) => `${c.index + 1} at ${c.at} ms${c.best ? ' (best)' : ''}`).join(', ')],
        ['All in by', `${o.total} ms${o.guarded ? '; a tap meanwhile skips and takes nothing' : '; can be taken as they come'}`],
        ['Sounds', r.sounds.map((s) => `${s.name} at ${s.at} ms`).join(', ') || 'none'],
      ] : [['Opening', 'none: nothing here is better than plain, so the choices are simply there']]),
      ...(r.motion ? [] : [['Motion', 'reduced motion is set: nothing moves, the choices are simply there']]),
    ];
    $('plan').replaceChildren(...rows.map(([k, v]) => {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.textContent = k;
      const td = document.createElement('td');
      td.textContent = v;
      td.style.whiteSpace = 'pre-line';
      tr.append(th, td);
      return tr;
    }));
  }

  function address() {
    const q = new URLSearchParams({ place: state.place, pool: state.pool, tier: state.tier, seed: String(state.seed) });
    if (state.want) q.set('want', state.want);
    if (state.speed !== '1') q.set('speed', state.speed);
    if (state.screen !== 'fit') q.set('screen', state.screen);
    history.replaceState(null, '', `?${q}`);
  }

  /** Draw the controls for the state as it is, and open the find it describes. */
  function run() {
    const p = placeNow();
    if (!Object.hasOwn(p.pools, state.pool)) state.pool = Object.keys(p.pools).sort((a, b) => p.pools[b] - p.pools[a])[0];
    choices($('places'), places.map((x) => [x.id, x.name]), state.place, (v) => { state.place = v; run(); });
    // Each place's button also says what it gives.
    [...$('places').children].forEach((b, i) => {
      const name = document.createElement('span');
      name.textContent = b.textContent;
      const gives = document.createElement('span');
      gives.textContent = Object.keys(places[i].pools).join(' · ');
      b.replaceChildren(name, gives);
    });
    choices($('pools'), Object.entries(p.pools).map(([id, n]) => [id, POOL_NAMES[id], p.spoils ? 'a lone beast' : `×${n}`]), state.pool, (v) => { state.pool = v; run(); });
    const boxed = state.pool === 'cache' || state.pool === 'reliquary';
    $('note').replaceChildren(
      Object.assign(document.createElement('b'), { textContent: boxed ? 'Comes sealed. ' : 'No box. ' }),
      boxed ? 'Starts neutral grey; clicked, the lid seam climbs through the rarities to the best thing inside.' : 'The choices come in alone, and only when one is better than plain.',
      p.unopened.length ? ` Also here, never opened: ${p.unopened.join(', ')}.` : '',
    );
    choices($('tiers'), REWARD_TIERS.map((t) => [t, cap(t)]), state.tier, (v) => { state.tier = v; run(); });
    choices($('wants'), [['', 'As rolled'], ...FANFARE.map((r) => [r, cap(r), '', r])], state.want, (v) => { state.want = v; run(); });
    choices($('speeds'), SPEEDS, state.speed, (v) => { state.speed = v; run(); });
    choices($('screens'), Object.entries(SCREENS).map(([id, [label, w, h]]) => [id, label, w ? `${w}×${h}` : '']), state.screen, (v) => { state.screen = v; run(); });
    choices($('drops'), [...Object.keys(RANKS).map((id) => [id, `${RANKS[id].name}’s piece`]), ...FANFARE.map((r) => [r, cap(r), '', r])], null, (from) => {
      $('log').replaceChildren();
      $('plan').replaceChildren();
      stageApi.drop({ from, seed: state.seed });
    });
    $('seed').value = String(state.seed);
    const view = $('view');
    view.dataset.screen = state.screen;
    view.style.setProperty('--w', `${SCREENS[state.screen][1]}px`);
    view.style.setProperty('--h', `${SCREENS[state.screen][2]}px`);
    address();
    if (!stageApi) return;
    stageApi.setSpeed(Number(state.speed));
    $('log').replaceChildren();
    const r = stageApi.show({ pool: state.pool, tier: state.tier, seed: state.seed, want: state.want || null, kind: p.kind, spoils: !!p.spoils });
    // A roll looked for is the roll to go on from (Reroll then finds the next).
    if (r.seed !== state.seed) { state.seed = r.seed; $('seed').value = String(r.seed); address(); }
    log(`${p.name}: ${POOL_NAMES[state.pool]}, ${state.tier}, roll ${r.seed}${r.forged ? ' (forged)' : ''}`, null, true);
    plan(r);
  }

  $('seed').addEventListener('change', () => { state.seed = Math.max(0, Number.parseInt($('seed').value, 10) || 0); run(); });
  $('reroll').addEventListener('click', () => { state.seed += 1; run(); });
  $('replay').addEventListener('click', run);

  run();
  frame.addEventListener('load', async () => {
    const w = frame.contentWindow;
    while (w.document.body?.dataset.ready !== '1') await new Promise((r) => setTimeout(r, 30));
    stageApi = w.lootStage;
    stageApi.onReport(({ at, what }) => log(what, at));
    run();
    document.body.dataset.ready = '1';
  });
  frame.src = 'loot.html?stage';
}

if (params.has('stage')) stage(); else bench();

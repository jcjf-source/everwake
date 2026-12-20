/**
 * Browser check for the event panel (W02), on the debug preview
 * (`?debug=event`, data/debugEvents.js), across the standard viewports:
 *  - the scene opens with every option, the unmet one greyed with its need
 *    and focusable, and the first open option focused;
 *  - number keys take options (a greyed one only says what it needs);
 *    arrow keys move focus; Escape doesn't leave a scene unanswered;
 *  - a chain goes on to the follow-up; Enter, Escape and taps go on from
 *    an outcome, and the panel closes when the scene ends;
 *  - taps (touch on phones) take options; the panel fits the viewport
 *    with no sideways scroll; no console errors;
 *  - a real ruins scene (W03), from a game walked to its first room in
 *    Node (check:ruin covers walking there in a browser). The scene matches the site, a
 *    reload resumes it; an option's outcome lists what it did, and the
 *    readout tells it once the panel closes; a fight option's Continue is
 *    "Fight" and opens the battle scene;
 *  - a reward pick (W04) after an option that finds something: "Choose a
 *    find" leads to its choices and Take nothing; a number key or a tap
 *    takes one, and the outcome says what it gave.
 *  - a guard's technique and mastery picks distinguish copies, proofs and ranks;
 *  - a safe return lets you adjust starting copies and select two unmastered cards.
 *
 * Usage: node tools/browser/check-events.mjs [--shots <dir>]
 */
import { startSession, VIEWPORTS } from './cdp.mjs';
import { createWorld } from '../../src/world/world.js';
import { createGame, createTurnSystem } from '../../src/core/game.js';
import { serializeGame } from '../../src/systems/persistence.js';
import { SAVE_KEY } from '../../src/systems/saveSlot.js';
import { createCombatReactions } from '../../src/systems/battleFlow.js';
import { useSite } from '../../tests/helpers/interior.js';
import { siteEventOf, sceneEvent, offerSpoils } from '../../src/systems/sites.js';
import { sightRadiusOf } from '../../src/systems/expedition.js';
import { EVENTS } from '../../src/data/events.js';
import { tierOf } from '../../src/world/tiers.js';
import { hexDistance, hexNeighbors } from '../../src/world/hex.js';
import { WORLD } from '../../src/data/expeditionTuning.js';

const R = WORLD.radius; // as WORLD_RADIUS in src/main.js
const world = createWorld('everwake', R);
const fights = (o) => o.outcomes.some((x) => x.effects.some((e) => 'battle' in e));

/**
 * A game in the first wing of an Inner or Mid Wilds ruin, before choosing.
 * Walk there through the turn system so the scene and the save are genuine.
 */
function ruinsSave(want) {
  for (const poi of world.pois.filter((p) => p.type === 'ruins' && tierOf(world, p) !== 'deep')) {
    const game = createGame(world);
    const id = siteEventOf(game, poi);
    if (!id || !want(EVENTS.byId[id])) continue;
    const spot = hexNeighbors(poi).find((h) => world.isWalkable(h) && hexDistance(h, world.sanctuary) > 2);
    if (!spot) continue;
    for (const e of game.enemies.list) if (e.health > 0 && hexDistance(e.position, poi) <= 8) game.enemies.kill(e);
    game.player.position = spot;
    game.memory.observe(spot, sightRadiusOf(game));
    const turns = createTurnSystem({ reactions: createCombatReactions() });
    if (!useSite(turns, game, poi).ok || game.scene?.id !== id) throw new Error(`Can't walk to ${id}`);
    return { text: JSON.stringify(serializeGame(game)), event: sceneEvent(game) };
  }
  return null;
}

const shotsAt = process.argv.indexOf('--shots');
const shotsDir = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
const s = await startSession({ serverPort: 8139 });
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); };

const KEYS = { Enter: 13, Escape: 27, ArrowDown: 40, ArrowUp: 38 };
async function press(key) {
  const code = KEYS[key] ?? key.charCodeAt(0);
  const text = key === 'Enter' ? '\r' : key.length === 1 ? key : undefined;
  await s.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code: key.length === 1 ? `Digit${key}` : key, windowsVirtualKeyCode: code, text });
  await s.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key.length === 1 ? `Digit${key}` : key, windowsVirtualKeyCode: code });
  await s.frame();
}

const state = () => s.ev(`(() => {
  const d = document.getElementById('event-dialog');
  const opts = [...document.querySelectorAll('#event-options button[data-option]')];
  const r = d.getBoundingClientRect();
  return {
    open: d.open, stage: d.dataset.stage, loot: d.dataset.loot ?? null, title: document.getElementById('event-title').textContent,
    options: opts.map((b) => ({ label: b.getAttribute('aria-label'), greyed: b.getAttribute('aria-disabled') === 'true' })),
    optionsHidden: document.getElementById('event-options').hidden,
    focused: document.activeElement?.dataset?.option ?? document.activeElement?.id ?? null,
    message: document.getElementById('event-message').textContent,
    outcome: document.getElementById('event-outcome-text').textContent,
    carried: document.querySelector('#event-text.event-carried .event-carried__text')?.textContent ?? '',
    lines: [...document.querySelectorAll('#event-outcome-lines li')].map((li) => li.textContent),
    next: document.getElementById('event-next').textContent,
    fits: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
    sideways: document.documentElement.scrollWidth > innerWidth || d.scrollWidth > d.clientWidth,
  };
})()`);

/** Wait for `cond` (an expression) to hold, for up to `ms`; true if it did. */
async function until(cond, ms = 10000) {
  for (const end = Date.now() + ms; Date.now() < end;) {
    if (await s.ev(cond)) return true;
    await s.wait(100);
  }
  return false;
}

async function tapSelector(sel, isTouch) {
  const p = await s.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: 'nearest' });
    const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!p) throw new Error(`Missing ${sel}: ${JSON.stringify(await state())}`);
  await s.tap(p.x, p.y, isTouch);
}

try {
  for (const vp of VIEWPORTS) {
    const tag = (what) => `${vp.name}: ${what}`;
    await s.setViewport(vp);
    await s.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); // measured as it opens: no slide-in (css/motion.css)
    // Each viewport starts from the same save. The shared browser harness handles the main menu.
    await s.openSave(SAVE_KEY, serializeGame(createGame(world)), { url: `${s.appUrl}?seed=everwake&debug=event` });
    await until(`document.getElementById('event-dialog').open`);
    await s.frame();

    let st = await state();
    check(st.open && st.stage === 'choose', tag('panel opens on the scene'));
    check(st.title === 'A wired corpse', tag(`scene title (${st.title})`));
    check(st.options.length === 4, tag('four options'));
    check(st.options[0]?.greyed && /Needs 1 hunting knife/.test(st.options[0].label), tag('unmet option greyed with its need'));
    check(st.options.slice(1).every((o) => !o.greyed), tag('the other options open'));
    check(st.focused === '1', tag(`first open option focused (${st.focused})`));
    check(st.fits && !st.sideways, tag('panel fits, no sideways scroll'));
    if (shotsDir) await s.screenshot(`${shotsDir}/event-${vp.name}-scene.png`);

    await press('ArrowUp');
    check((await state()).focused === '0', tag('ArrowUp moves focus (greyed option is focusable)'));
    await press('ArrowDown');
    await press('ArrowDown');
    check((await state()).focused === '2', tag('ArrowDown moves focus'));

    await press('1');
    st = await state();
    check(st.stage === 'choose' && /^Needs 1 hunting knife/.test(st.message), tag(`greyed option only says its need (${st.message})`));
    await press('Escape');
    st = await state();
    check(st.open && st.stage === 'choose', tag('Escape does not leave a scene'));

    // Read the note (key 3): chains on.
    await press('3');
    st = await state();
    check(st.stage === 'outcome' && /Ashford cache/.test(st.outcome), tag('number key takes an option'));
    check(st.optionsHidden && st.next === 'Go on' && st.focused === 'event-next', tag('outcome shows Go on, focused'));
    if (shotsDir) await s.screenshot(`${shotsDir}/event-${vp.name}-outcome.png`);
    await press('Enter');
    st = await state();
    check(st.open && st.stage === 'choose' && st.title === 'The back of the note', tag(`Enter goes on to the follow-up (${st.title})`));
    check(st.options.length === 3 && st.options[0].greyed && /Needs Rope/.test(st.options[0].label), tag('follow-up: tool option greyed'));
    // (An outcome that listed what it did keeps `data-told` until the next outcome: it must stay hidden all the same.)
    const stale = await s.ev(`(() => { const o = document.getElementById('event-outcome'); const had = o.hasAttribute('data-told'); o.setAttribute('data-told', ''); const shown = getComputedStyle(o).display !== 'none'; if (!had) o.removeAttribute('data-told'); return o.hidden && shown; })()`);
    check(!stale, tag('the last outcome and its button are gone from the next scene'));
    check(st.fits && !st.sideways, tag('follow-up fits'));

    // Tap the last option (touch on phones): the scene ends.
    await tapSelector('#event-options button[data-option="2"]', vp.mobile);
    st = await state();
    check(st.stage === 'outcome' && st.next === 'Continue', tag('tap takes an option'));
    check(st.lines.length === 1 && /lead/.test(st.lines[0]), tag(`outcome lists its effect (${st.lines})`));
    if (vp.mobile) await tapSelector('#event-next', true);
    else await press('Escape');
    st = await state();
    check(!st.open, tag(vp.mobile ? 'tapping Continue closes the panel' : 'Escape goes on and closes the panel'));
  }

  // A real ruins scene (W03), on the first desktop and the first phone viewport.
  const calm = ruinsSave((d) => d.id === 'ruinsTowerStair');
  const fight = ruinsSave((d) => d.options.some((o) => !o.requires && fights(o) && o.outcomes.length === 1));
  check(calm && fight, 'this world has the patrol map and a fight');
  async function openSaved(saved) {
    await s.openSave(SAVE_KEY, saved.text);
    await until(`document.getElementById('event-dialog').open`);
  }
  // Take this trip's first copy of Rend. It is already proven, so it can earn insight.
  const guard = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  turns.perform(guard, { type: 'wait' });
  guard.progress.insight = 100;
  guard.progress.proven = ['rend'];
  guard.progress.mastered = ['findGap'];
  guard.player.deck.techniques = ['findGap', 'pressOn', 'trip', 'harry'];
  const midGuard = guard.enemies.list.find((e) => e.site && tierOf(world, e.site) === 'mid');
  guard.enemies.kill(midGuard);
  offerSpoils(guard, { guardId: midGuard.id });
  guard.scene.pick.choices = [{ technique: 'rend' }, { technique: 'findGap' }, { technique: 'flick' }];
  const guardSave = { text: JSON.stringify(serializeGame(guard)) };
  const readout = () => s.ev(`document.getElementById('selection-readout').textContent`);
  for (const vp of [VIEWPORTS.find((v) => !v.mobile), VIEWPORTS.find((v) => v.mobile)].filter(Boolean)) {
    if (!calm || !fight) break;
    const tag = (what) => `${vp.name} ruins: ${what}`;
    await s.setViewport(vp);
    await s.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); // measured as it opens: no slide-in (css/motion.css)
    await openSaved(calm);
    const event = calm.event;
    await s.frame();
    let st = await state();
    check(st.open && st.stage === 'choose' && st.title === event.title, tag(`the first wing shows the site's scene (${st.title})`));
    check(st.options.length === event.options.length && st.fits && !st.sideways, tag('every option shown; the panel fits'));
    // Reload mid-scene: it resumes.
    await s.send('Page.navigate', { url: s.appUrl });
    await s.passMenu();
    await until(`document.getElementById('event-dialog').open`);
    st = await state();
    check(st.open && st.title === event.title, tag('a reload resumes the scene'));
    const index = event.options.findIndex((o) => !o.requires && o.outcomes.every((out) => out.effects.some((e) => e.reward)));
    check(index >= 0, tag('the patrol map offers the satchel'));
    await tapSelector(`#event-options button[data-option="${index}"]`, vp.mobile);
    st = await state();
    // An option that leads to a find goes straight to the pick, what it did at its head (ui/eventPanel.js);
    // any other shows its outcome.
    const straight = st.stage === 'pick';
    // A find that comes shut (a cache, a reliquary) is opened first (ui/lootOpening.js).
    const unseal = async () => {
      if (st.stage !== 'pick' || st.loot !== 'sealed') return;
      check(st.focused === 'open' && /sealed$/.test(st.title) && st.fits, tag(`a sealed find shows its box, Break the seal focused (${st.title}, ${st.focused})`));
      if (shotsDir) await s.screenshot(`${shotsDir}/event-${vp.name}-sealed.png`);
      await tapSelector('#event-options button[data-option="open"]', vp.mobile);
      st = await state();
      check(st.loot === null, tag(`the seal broken, the choices are up (${st.loot})`));
    };
    await unseal();
    check(straight ? st.carried.length > 0 : st.stage === 'outcome' && st.outcome.length > 0,
      tag(`the option's outcome (${straight ? `on the pick: ${st.carried}` : st.outcome})`));
    if (shotsDir) await s.screenshot(`${shotsDir}/event-${vp.name}-ruins.png`);
    const followUp = !straight && /Go on/.test(st.next);
    const picks = straight ? st.title === 'Choose one' : /Choose a find/.test(st.next);
    if (!straight) {
      await tapSelector('#event-next', vp.mobile);
      st = await state();
      await unseal();
    }
    if (picks) {
      // W04: the pick, then what it gave.
      check(st.open && st.stage === 'pick' && st.title === 'Choose one', tag(`Choose a find opens the pick (${st.stage} ${st.title})`));
      check(st.options.length >= 4 && st.options.at(-1).label === 'Take nothing and go on', tag(`three choices and Take nothing (${st.options.length})`));
      check(st.fits && !st.sideways && st.focused === '0', tag('the pick fits, its first choice focused'));
      if (shotsDir) await s.screenshot(`${shotsDir}/event-${vp.name}-pick.png`);
      if (vp.mobile) await tapSelector('#event-options button[data-option="0"]', true);
      else await press('1');
      st = await state();
      // The closed dialog keeps the last stage it drew. A walked room returns to the floor.
      check(!st.open, tag('taking a find closes the panel immediately'));
    }
    if (!followUp) {
      if (!picks) check(!st.open, tag('the panel closes when the scene ends'));
      const said = await readout();
      check(picks ? said.length > 0 && !/^Welcome back/.test(said) : said.startsWith(event.options[index].label), tag(`the readout tells it (${said})`));
      const inside = await s.ev(`JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)})).interior`);
      check(inside?.opened.length === 1 && inside.opened[0][1] === event.id, tag('still inside, with just the patrol map resolved'));
    }

    await openSaved(fight);
    const fe = fight.event;
    await s.frame();
    const fi = fe.options.findIndex((o) => !o.requires && fights(o) && o.outcomes.length === 1);
    await tapSelector(`#event-options button[data-option="${fi}"]`, vp.mobile);
    st = await state();
    check(st.next === 'Fight', tag(`a fight's Continue says Fight (${st.next})`));
    await tapSelector('#event-next', vp.mobile);
    await s.frame();
    const battle = await s.ev(`document.getElementById('battle-dialog').open`);
    check(!(await state()).open && battle, tag('Fight closes the scene and opens the battle'));

    await openSaved(guardSave);
    st = await state();
    const tiles = () => s.ev(`[...document.querySelectorAll('#event-options .event-pick')].map(b => b.innerText)`);
    const copy = await tiles();
    check(st.title === 'Add a technique' && /Already proven/i.test(copy[0]) && /Mastered.*Copy 2\/3/i.test(copy[1]), tag('ordinary copies show proof status and the resulting mastered count'));
    if (vp.mobile) await tapSelector('#event-options button[data-option="0"]', true);
    else await press('1');
    await until(`document.getElementById('event-title').textContent === 'Choose a guard reward'`);
    st = await state();
    const mastery = await tiles();
    check(st.fits && !st.sideways && mastery.length === 4 && /Already proven · Rend/.test(await s.ev(`document.getElementById('event-text').innerText`)), tag('the guard identifies the existing proof'));
    check(/\+10 insight.*Rend is already proven/is.test(mastery[3]), tag('the bonus explains why it replaces a repeat proof'));
    const prove = mastery.findIndex((text) => /Press On.*Master later for 20 insight/is.test(text));
    check(prove >= 0 && /Rank up.*I → II/is.test(mastery[2]), tag('the cost and rank change are visible'));
    if (shotsDir) await s.screenshot(`${shotsDir}/event-${vp.name}-mastery.png`);
    const saved = `JSON.parse(localStorage.getItem('${SAVE_KEY}'))`;
    const offered = await s.ev(`localStorage.getItem('${SAVE_KEY}')`);
    await tapSelector('#event-options button[data-kind="proofInsight"]', vp.mobile);
    check(await until(`${saved}.expedition.tally.proofInsight === 10 && !${saved}.scene`), tag('taking insight ends the choice'));
    check(await s.ev(`${saved}.progress.proven.join() === 'rend' && ${saved}.progress.insight === 100`), tag('the field reward keeps the proof and waits to be banked'));
    await openSaved({ text: offered });
    await tapSelector(`#event-options button[data-option="${prove}"]`, vp.mobile);
    check(!(await state()).open && (await readout()).match(/is proven/g)?.length === 1, tag('one proof has one confirmation'));
    await until(`!!document.querySelector('#context-actions .hud-button--return')`);
    await tapSelector('#context-actions .hud-button--return', vp.mobile);
    await until(`document.getElementById('sanctuary-dialog').open`);
    await s.wait(500);
    await tapSelector('#station-stone', vp.mobile);
    await until(`!!document.querySelector('#mastery-list [data-key="master:rend"]')?.offsetWidth`);
    await tapSelector('#mastery-list [data-key="master:rend"]', vp.mobile);
    const copies = '#mastery-list input[data-copies="rend"]';
    check(await s.ev(`document.querySelector('${copies}:checked')?.value === '1'`), tag('mastery starts with one copy'));
    const balance = await s.ev(`${saved}.progress.insight`);
    await tapSelector(`${copies}[value="0"]`, vp.mobile);
    check(await s.ev(`${saved}.progress.masteryCopies?.rend === 0 && document.querySelector('${copies}:checked')?.value === '0'`), tag('zero copies saved and selected'));
    await tapSelector(`${copies}[value="3"]`, vp.mobile);
    check(await s.ev(`${saved}.progress.masteryCopies?.rend === 3 && ${saved}.progress.insight === ${balance}`), tag('three copies selected for free'));
    if (shotsDir) await s.screenshot(`${shotsDir}/event-${vp.name}-copies.png`);
    await tapSelector('#station-back', vp.mobile);
    await tapSelector('#set-out', vp.mobile);
    check(await until(`document.getElementById('return-choice').open`), tag('safe return offers a choice'));
    const pickCard = (id) => tapSelector(`#return-choice [data-carry="${id}"]`, vp.mobile);
    const picked = () => s.ev(`[...document.querySelectorAll('#return-choice [aria-pressed="true"]')].map(b => b.dataset.carry).join()`);
    check(await s.ev(`[...document.querySelectorAll('#return-choice [data-carry]')].map(b => b.dataset.carry).join() === 'pressOn,trip,harry'`), tag('only unmastered techniques are offered'));
    await pickCard('trip');
    check(await picked() === 'trip', tag('one choice does not leave the sanctuary'));
    if (vp.mobile) await tapSelector('#return-choice [data-back]', true);
    else await press('Escape');
    check(await s.ev(`${saved}.expedition.status === 'ended' && !document.getElementById('return-choice').open`), tag('back keeps the bonus and stays home'));
    await tapSelector('#set-out', vp.mobile);
    check(await picked() === '', tag('back discards the tentative selection'));
    await pickCard('pressOn');
    await pickCard('harry');
    check(await s.ev(`document.querySelector('#return-choice [data-carry="trip"]').disabled`), tag('two cards fill the allowance'));
    await pickCard('harry');
    await pickCard('trip');
    check(await picked() === 'pressOn,trip' && await s.ev(`${saved}.expedition.status === 'ended'`), tag('either choice can still be changed'));
    if (shotsDir) await s.screenshot(`${shotsDir}/event-${vp.name}-return.png`);
    await tapSelector('#return-choice [data-depart]', vp.mobile);
    check(await until(`${saved}.expedition.number === 2`), tag('the new expedition begins'));
    check(await s.ev(`${saved}.player.deck.techniques.join() === 'findGap,rend,rend,rend,pressOn,trip' && ${saved}.progress.proven.join() === 'pressOn'`), tag('the next deck has three mastered copies and both chosen cards'));
  }

  const errors = s.logs.filter((l) => /^(EXC|error|LOG error)/.test(l));
  check(errors.length === 0, `console errors: ${errors.join(' | ')}`);
} finally {
  await s.close();
}

if (failures.length) {
  console.log(`FAIL (${failures.length})\n  ${failures.join('\n  ')}`);
  process.exitCode = 1;
} else console.log(`ok: event panel on ${VIEWPORTS.length} viewports, ruins and guard rewards on 2`);

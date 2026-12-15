/**
 * Screenshot a battle against chosen enemies, for looking at how intents
 * read on screen.
 *
 *   node tools/browser/battle-shot.mjs out.png skeleton,boar,wolf
 *   VIEWPORT=phone-390 node tools/browser/battle-shot.mjs out.png wisp,bear
 *   node tools/browser/battle-shot.mjs out.png skeleton,boar --turns 1 --wait 1500
 *   node tools/browser/battle-shot.mjs out.png wolf --deck cinder,stoneSign,warCry
 *   node tools/browser/battle-shot.mjs out.png wolf,boar,crows --pouch       with the debug pouch on the belt (or --pouch a,b)
 *   node tools/browser/battle-shot.mjs out.png wolf --show attack     with the Attack button shown (the mouse on it; or: guard, skill, card, end)
 *   node tools/browser/battle-shot.mjs out.png wolf --bar guard --cards 2     the bar used (attack, guard or skill) and two cards played
 *   node tools/browser/battle-shot.mjs out.png wolf --at 32,-17 [--turn 38]   fought at that hex (of the country it is in), at that turn of the clock
 *   node tools/browser/battle-shot.mjs out.png wolf --weapon hatchet  with that weapon in hand (or: none, bare-handed)
 *   node tools/browser/battle-shot.mjs out.png --map --pack shortSword,spear   the Pack dialog on the map, with those carried spare
 *   node tools/browser/battle-shot.mjs out.png wolf --keep            Keep pressed and a card marked to keep (with --cards 2: keeping on by itself)
 *   node tools/browser/battle-shot.mjs out.png wolf --css look.css      a stylesheet laid over the page first (a mockup)
 *   node tools/browser/battle-shot.mjs out.png --elite warded     a fight with an elite of the world's (or: champion)
 *   node tools/browser/battle-shot.mjs out.png --elite any --map   that elite on the map, two hexes off
 *
 * The enemies are placed beside the player as transient ones and the
 * battle is started in Node, saved, and continued in the page. In a pack
 * each enemy starts a step further along its pattern, so the order given
 * decides which intents show. `--bar` and `--cards n` are done first, in Node (cards that count, block cards before
 * strikes, so the enemies stand); `--keep` is done in the page, by its buttons. `--elite affix|any|champion` fights an elite the world
 * placed instead (data/elites.js; they can't be added, only found), and
 * with `--map` shows it on the map with no fight begun. `--turns n` ends that many turns first (in
 * Node); `--wait ms` waits before the shot (default 1600: the hand is dealt
 * and the panel has settled); `--motion` leaves animations on.
 */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startSession, REPO, VIEWPORTS } from './cdp.mjs';

const args = process.argv.slice(2);
const flag = (name, d) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : d; };
const out = args[0];
const types = (args[1] && !args[1].startsWith('--') ? args[1] : 'skeleton,boar,wolf').split(',');
const turnsFirst = Number(flag('turns', 0));
const waitMs = Number(flag('wait', 1600));
if (!out) throw new Error('usage: battle-shot.mjs out.png [enemy,enemy] [--turns n] [--wait ms] [--motion]');

const imp = (p) => import(pathToFileURL(join(REPO, p)).href);
const { createWorld } = await imp('src/world/world.js');
const { hexNeighbors, hexDistance } = await imp('src/world/hex.js');
const { createGame, createTurnSystem } = await imp('src/core/game.js');
const { createCombatReactions, startBattle, fromBattleAction } = await imp('src/systems/battleFlow.js');
const { inSanctuaryWard } = await imp('src/systems/enemies.js');
const { SIGHT_RADIUS } = await imp('src/world/mapMemory.js');
const { serializeGame } = await imp('src/systems/persistence.js');
const SLOT = await imp('src/systems/saveSlot.js');
const { WORLD } = await imp('src/data/expeditionTuning.js');
const { fillDebugPouch } = await imp('src/systems/pouch.js');

const SEED = 'everwake';
const world = createWorld(SEED, WORLD.radius);
const game = createGame(world);
const turns = createTurnSystem({ reactions: createCombatReactions() });

// A walkable hex outside the ward with enough free neighbours for the pack.
const free = (h) => world.isWalkable(h) && !game.enemies.at(h) && !inSanctuaryWard(world, h);
const wantElite = flag('elite', null);
const mapOnly = args.includes('--map');
let at;
let foes;
if (wantElite) {
  // An elite is the world's: stand beside one (or, for the map, two hexes off with it in sight).
  const reach = (e) => (mapOnly
    ? [...world.cells].filter((h) => hexDistance(h, e.position) === 2 && free(h))
    : hexNeighbors(e.position).filter((h) => free(h) && !world.poiAt(h)));
  const wanted = (e) => (wantElite === 'any' ? true : wantElite === 'champion' ? e.elite.length === 2 : e.elite.includes(wantElite));
  const elite = game.enemies.list.find((e) => e.elite && wanted(e) && reach(e).length > 0);
  if (!elite) throw new Error(`no ${wantElite} elite with room beside it in this world`);
  at = reach(elite)[0];
  elite.mode = 'hunting';
  foes = [elite];
  console.log(`elite: ${elite.elite.join('+')} ${elite.type} at ${elite.position.q},${elite.position.r}`);
} else {
  const [q, r] = (flag('at', '') || '').split(',').map(Number);
  at = flag('at', null) ? { q, r } : [...world.cells].find((h) => free(h) && hexNeighbors(h).filter(free).length >= types.length);
}
if (game.enemies.at(at)) throw new Error(`--at ${at.q},${at.r}: a ${game.enemies.at(at).type} stands there`);
game.player.position = { q: at.q, r: at.r };
game.memory.observe(at, SIGHT_RADIUS);
game.memory.markWalked(at);
if (!wantElite) {
  const spots = hexNeighbors(at).filter(free);
  foes = types.map((type, i) => game.enemies.add(type, spots[i], undefined, { transient: true, mode: 'hunting' }));
}
// --weapon id|none: what is in hand (its Attack verb and its skill are the bar's).
const weapon = flag('weapon', null);
if (weapon) game.player.inventory.equipped.weapon = weapon === 'none' ? null : weapon;
// --gear a,b: those pieces worn, each in its own slot (riders, links, legendaries: step 4).
const gearFlag = flag('gear', null);
if (gearFlag) {
  const { slotOf } = await imp('src/data/items.js');
  for (const id of gearFlag.split(',')) { const slot = slotOf(id); if (!slot) throw new Error(`--gear ${id}: not gear`); game.player.inventory.equipped[slot] = id; }
}
// --pack a,b: those carried spare, and (after the page opens) the Pack dialog opened.
const packed = flag('pack', null);
if (packed && mapOnly) for (const id of packed.split(',')) game.player.inventory.items[id] = (game.player.inventory.items[id] ?? 0) + 1;
// --deck a,b,c: techniques in the run deck (and nothing else drawn first, as far as the shuffle allows).
const deck = flag('deck', '');
if (deck) game.player.deck = { techniques: deck.split(','), honed: [], cut: { slash: 3, brace: 3 } };
// --pouch [a,b]: charged cards on the belt (the debug pouch when none are named).
if (args.includes('--pouch') && !mapOnly) {
  const ids = flag('pouch', '');
  // More than two named: the Bandolier bought as far as it goes, so a full belt can be seen.
  if (ids && !ids.startsWith('--') && ids.split(',').length > 2) game.progress.upgrades = { ...game.progress.upgrades, bandolier: 2 };
  if (ids && !ids.startsWith('--')) fillDebugPouch(game, ids.split(',')); else fillDebugPouch(game);
}
if (flag('turn', null)) game.clock.turn = Number(flag('turn', 0));
if (!mapOnly) startBattle(game, foes);
for (let i = 0; i < turnsFirst && game.battle; i++) turns.perform(game, fromBattleAction({ type: 'endTurn' }));
// --bar attack|guard: the turn's bar action, taken. --cards n: that many cards that count, played.
const barFirst = flag('bar', null);
if (barFirst && game.battle) {
  const action = game.battle.options().find((o) => o.type === barFirst);
  if (!action || !turns.perform(game, fromBattleAction(action)).ok) throw new Error(`--bar ${barFirst}: refused`);
}
for (let i = 0; i < Number(flag('cards', 0)) && game.battle; i++) {
  const hand = game.battle.handCards();
  const plays = game.battle.options().filter((o) => o.type === 'card' && hand[o.index].counts);
  const action = plays.find((o) => o.target === undefined) ?? plays[0];
  if (!action || !turns.perform(game, fromBattleAction(action)).ok) throw new Error(`--cards: no card ${i + 1} to play`);
}

const s = await startSession();
try {
  const only = process.env.VIEWPORT ?? 'desktop-1280';
  await s.setViewport(VIEWPORTS.find((v) => v.name.includes(only)));
  if (!args.includes('--motion')) await s.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const until = async (f, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await f()) return true; await s.wait(100); } return false; };
  await s.openSave(SLOT.SAVE_KEY, serializeGame(game), { url: `${s.appUrl}?seed=${SEED}` });
  if (mapOnly) await until(() => s.ev(`!document.querySelector('dialog[open]')`));
  else {
    const open = await until(() => s.ev(`document.getElementById('battle-dialog').open`));
    if (!open) throw new Error('the battle scene did not open');
  }
  await s.wait(waitMs);
  // --keep: Keep is pressed (unless keeping is on already, two cards played), and the first card that can be kept is tapped.
  if (args.includes('--keep')) {
    if (!(await s.ev(`document.getElementById('battle-keep')?.getAttribute('aria-pressed') === 'true'`))) await s.click('#battle-keep');
    await s.wait(200);
    const card = await s.ev(`(() => { const b = document.querySelector('#battle-hand .battle-card[data-key]:not(.is-retain)'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width * 0.2, y: r.top + r.height * 0.4 }; })()`);
    if (!card) throw new Error('--keep: no card to keep');
    if (!args.includes('--keep-open')) await s.tap(card.x, card.y, false);
    await s.mouse('mouseMoved', 4, 4, { button: 'none' });
    await s.wait(500);
  }
  if (mapOnly && packed) { await s.click('#pack-button'); await s.wait(600); }
  // --show attack|guard|skill|card|end: the mouse rests on that bar button, on the first card, or on End turn, so its preview is on the plates.
  const show = flag('show', null);
  if (show) {
    const at = await s.ev(`(() => { const b = document.querySelector(${JSON.stringify(show === 'card' ? '#battle-hand .battle-card[data-key]' : show === 'guard' ? '#battle-bar .battle-act--guard' : show === 'skill' ? '#battle-bar .battle-act--skill' : show === 'end' ? '#battle-basics [data-kind="endTurn"]' : '#battle-bar .battle-act')});
      if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width * 0.25, y: r.top + r.height * 0.4 }; })()`);
    if (!at) throw new Error(`nothing to show for --show ${show}`);
    await s.mouse('mouseMoved', at.x, at.y, { button: 'none' });
    await s.wait(500);
  }
  // What the layout rules ask of the bar and the plates, measured.
  if (!mapOnly) console.log(await s.ev(`JSON.stringify((() => { const r = (q) => { const e = document.querySelector(q); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), h: Math.round(b.height) }; };
    const plates = [...document.querySelectorAll('.battle-plate:not([hidden])')].map((p) => p.getBoundingClientRect());
    // (Every control a finger may press: none should be under 44px either way. The pips reach up past their box: css/battle.css.)
    const small = [...document.querySelectorAll('#battle-bar button:not([hidden]), #battle-basics button, #battle-pouch button, .battle-pile')].map((b) => [b.id || b.dataset.key || b.className.split(' ')[0], b.getBoundingClientRect()])
      .filter(([, b]) => b.width > 0 && (b.width < 44 || b.height < 44)).map(([n, b]) => n + ' ' + Math.round(b.width) + 'x' + Math.round(b.height));
    return { attack: r('.battle-act--attack'), guard: r('.battle-act--guard'), skill: document.querySelector('.battle-act--skill').hidden ? null : { ...r('.battle-act--skill'), text: [...document.querySelector('.battle-act--skill').querySelectorAll('span')].map((n) => n.textContent).filter(Boolean).join(' / ') }, glow: { ...r('#battle-glow'), label: document.getElementById('battle-glow').getAttribute('aria-label'), pips: [...document.querySelectorAll('.battle-glow__pip')].map((p) => (p.classList.contains('is-going') ? 'x' : p.classList.contains('is-coming') ? '+' : p.classList.contains('is-lit') ? 'o' : '.')).join('') }, plays: r('#battle-plays'), keep: r('#battle-keep'), small, end: document.querySelector('#battle-basics [data-kind="endTurn"]')?.textContent, platesBottom: Math.round(Math.max(...plates.map((p) => p.bottom))), plateWidth: Math.round(plates[0]?.width ?? 0), barTop: r('#battle-bar')?.top, pouchTop: r('#battle-pouch')?.top ?? null, basics: r('#battle-basics') }; })())`));
  // --css file: a stylesheet laid over the page before the shot (a mockup of a look, tools/browser/mockups).
  const cssFile = flag('css', null);
  if (cssFile) { const { readFileSync } = await import('node:fs'); await s.ev(`(() => { const st = document.createElement('style'); st.textContent = ${JSON.stringify(readFileSync(cssFile, 'utf8'))}; document.head.append(st); })()`); await s.wait(500); }
  // --js file: a script run in the page before the shot (a mockup that needs more than a stylesheet).
  const jsFile = flag('js', null);
  if (jsFile) { const { readFileSync } = await import('node:fs'); await s.ev(`(() => { ${readFileSync(jsFile, 'utf8')} })()`); await s.wait(400); }
  // --drag-pouch: the belt's first charged card picked up and held over the first enemy for the shot; then let go,
  // and what it did said (its charges and the energy, before and after).
  let dropped = null;
  if (args.includes('--drag-pouch')) {
    const mobile = /phone/.test(only);
    const at = await s.ev(`(() => { const b = document.querySelector('#battle-pouch button[data-pouch]'); const e = document.querySelector('.battle-enemy');
      if (!b || !e) return null; const r = b.getBoundingClientRect(); const p = e.getBoundingClientRect();
      return { x: r.left + r.width * 0.3, y: r.top + 10, tx: p.left + p.width / 2, ty: p.top - 40 }; })()`);
    if (!at) throw new Error('--drag-pouch: no charged card or no enemy');
    const said = () => s.ev(`(() => ({ energy: (document.getElementById('battle-status').textContent.match(/Energy ([0-9]+)/) ?? [])[1], belt: [...document.querySelectorAll('#battle-pouch button')].map((b) => b.getAttribute('aria-label').split(',')[0]).join(' | ') }))()`);
    const before = await said();
    const press = (x, y) => (mobile ? s.touch('touchStart', [{ x, y }]) : s.mouse('mousePressed', x, y, { clickCount: 1 }));
    const move = (x, y) => (mobile ? s.touch('touchMove', [{ x, y }]) : s.mouse('mouseMoved', x, y, { buttons: 1 }));
    await press(at.x, at.y);
    for (let i = 1; i <= 12; i++) { await move(at.x + ((at.tx - at.x) * i) / 12, at.y + ((at.ty - at.y) * i) / 12); await s.frame(); }
    await s.wait(200);
    await s.screenshot(out);
    const ready = await s.ev(`[...document.querySelectorAll('#battle-hand .battle-card.is-held')].map((c) => (c.classList.contains('is-ready') ? 'ready' : c.classList.contains('is-bad') ? 'bad' : 'held')).join() || 'nothing held'`);
    if (mobile) await s.touch('touchEnd', []); else await s.mouse('mouseReleased', at.tx, at.ty, { clickCount: 1 });
    await s.wait(1500);
    dropped = { ready, before, after: await said() };
    console.log(JSON.stringify(dropped));
  }
  // --tap-pouch: the belt's first charged card tapped (clicked, on a wide screen), and what it did said.
  if (args.includes('--tap-pouch')) {
    const beltNow = () => s.ev(`[...document.querySelectorAll('#battle-pouch button')].map((b) => b.getAttribute('aria-label').split(',')[0]).join(' | ')`);
    const at = await s.ev(`(() => { const r = document.querySelector('#battle-pouch button[data-pouch]').getBoundingClientRect(); return { x: r.left + r.width * 0.3, y: r.top + 10 }; })()`);
    const before = await beltNow();
    await s.tap(at.x, at.y, /phone/.test(only));
    await s.wait(1500);
    console.log(JSON.stringify({ tapped: { before, after: await beltNow(), toast: await s.ev(`document.getElementById('battle-message')?.textContent ?? ''`) } }));
  }
  if (!dropped) await s.screenshot(out);
  const errs = s.logs.filter((l) => /EXC|error/i.test(l));
  console.log(errs.length ? `console: ${errs.join(' | ')}` : `wrote ${out}`);
} finally {
  await s.close();
}

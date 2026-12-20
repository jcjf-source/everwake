/**
 * Site guards and the threat word: enemies that hold a site and never
 * chase, the fight that starts when the site is used, and how an enemy
 * reads against the player now.
 */
import { test } from 'node:test';
import { useSite } from './helpers/interior.js';
import { SITE_TERMS, BATTLE_MODIFIERS, termText, termRules, termsInForce, validateBattleModifiers } from '../src/data/battleModifiers.js';
import { battleRulesOf, fightTermsOf } from '../src/systems/battleFlow.js';
import assert from 'node:assert/strict';
import { hexDistance, hexEquals, hexNeighbors } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { ENEMY_TYPES, ownNumbers } from '../src/data/enemies.js';
import { GUARD, GUARD_FROM, SITE_GUARDS, validateSiteGuards } from '../src/data/guards.js';
import { SEALED, WAKE } from '../src/data/expeditionTuning.js';
import { sealedFoe } from '../src/systems/keepers.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { enemyIntent, siteGuards } from '../src/systems/enemies.js';
import { enemyAttackOf, postOf } from '../src/systems/bands.js';
import { poiState, checkInteract, interactOptions } from '../src/systems/pois.js';
import { toolsOf } from '../src/systems/tools.js';
import { threatScore, threatWord, threatOf, THREATS, THREAT_BOUNDS } from '../src/systems/threat.js';
import { tierDefOf } from '../src/world/tiers.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import * as enemyText from '../src/ui/enemyText.js';
import * as poiText from '../src/ui/poiText.js';
import { describeEvent } from '../src/ui/clockText.js';
import { contextOptions, buttonFor } from '../src/ui/contextActions.js';
import { winBattle, fleeBattle } from './helpers/battle.js';

const R = 40;
const world = createWorld('everwake', R);
const roundTrip = (game) => restoreGame(JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' }))), { radius: R, makeWorld: () => world });

/**
 * A game with the player standing beside a held site (not on the guard's
 * hex), the guard in sight. `pick` chooses among the world's guards.
 */
function atHeldSite(pick = () => true) {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  // (On open ground where there is one, and not a keeper or a lord: sealed ground's guards are tests/sealedGround.test.js's.)
  const open = (e) => !sealedFoe(game, e) && !ownNumbers(e.type);
  const held = game.enemies.list.filter((e) => e.site && pick(e));
  for (const guard of [...held.filter(open), ...held.filter((e) => !open(e))]) {
    const stand = hexNeighbors(guard.site).find((h) => world.isWalkable(h) && !game.enemies.at(h) && !world.poiAt(h)
      && !['shallowWater', 'deepWater'].includes(world.tileAt(h).terrain) && hexDistance(h, world.sanctuary) >= 3);
    if (!stand) continue;
    game.player.position = { ...stand };
    game.memory.observe(stand, 4);
    return { game, turns, guard, site: world.poiAt(guard.site) };
  }
  throw new Error('no held site with room beside it');
}

// ---------------------------------------------------------------- data and placement

test('the guard tables are valid: five kinds of site, more of them held further out, each with someone to hold it', () => {
  assert.deepEqual(validateSiteGuards(), []);
  assert.deepEqual(Object.keys(SITE_GUARDS).sort(), ['camp', 'cave', 'chest', 'ruins', 'shrine']);
  for (const [site, t] of Object.entries(SITE_GUARDS)) {
    assert.ok(t.share[0] < t.share[1] && t.share[1] < t.share[2], `${site}: more are held further out`);
    assert.ok(t.share[0] > 0 && t.share[0] <= 0.5, `${site}: some near home are held, and most are free`);
  }
  assert.ok(GUARD.health > 1 && GUARD.attack > 0, 'a guard is more than a roaming one of its kind');
  assert.ok(validateSiteGuards({ ruins: { share: [0.5, 0.5], who: {} } }).length);
  // A warden husk keeps to the Mid Wilds and beyond: no table of the Inner Wilds names it, and one that did is refused.
  for (const [site, t] of Object.entries(SITE_GUARDS)) assert.ok(t.who.inner.every(([, { type }]) => type !== 'husk'), `${site}: no husk in the Inner Wilds`);
  const wolf = [[1, { type: 'wolf' }]];
  assert.deepEqual(validateSiteGuards({ ruins: { share: [0.1, 0.2, 0.3], who: { inner: [[1, { type: 'husk' }]], mid: wolf, deep: wolf } } }), ['ruins inner: husk lives further out']);
  assert.deepEqual(validateSiteGuards({ ruins: { share: [0.1, 0.2, 0.3], who: { inner: [[1, { type: 'bear' }]], mid: [[1, { type: 'husk' }]], deep: [[1, { type: 'husk' }]] } } }), [], 'a roaming type may hold a site nearer than it roams');
  assert.ok(validateSiteGuards({ ruins: { share: [0.1, 0.2, 0.3], who: { inner: [[1, { type: 'hound' }]], mid: [[1, { type: 'wolf' }]], deep: [[1, { type: 'dragon' }]] } } }).length >= 2);
});

test('guards are part of the world: beside their site, stronger than their kind, and present in every tier', () => {
  const big = createWorld('everwake', 85);
  const game = createGame(big);
  const guards = game.enemies.list.filter((e) => e.site);
  const tiers = new Set();
  for (const e of guards) {
    assert.equal(hexDistance(e.home, e.site), 1);
    assert.ok(hexDistance(e.home, big.sanctuary) >= GUARD_FROM);
    assert.deepEqual(siteGuards(game, e.site), [e], 'the site knows its guard');
    // (A keeper of the stair's seals holds its keep as a guard, and a lord its lair, with numbers of its own: tests/keepers.test.js.)
    if (ownNumbers(e.type)) continue;
    const t = tierDefOf(big, e.home);
    tiers.add(t.id);
    if (!e.elite) assert.equal(e.maxHealth, Math.round((ENEMY_TYPES[e.type].health + t.health) * GUARD.health));
    assert.equal(enemyAttackOf(game, e), ENEMY_TYPES[e.type].attack + t.damage + GUARD.attack + (sealedFoe(game, e) ? SEALED.damage : 0));
  }
  assert.deepEqual([...tiers].sort(), ['deep', 'inner', 'mid']);
  const roaming = game.enemies.list.filter((e) => !e.site);
  assert.ok(guards.length >= 60 && roaming.length >= 60, `${guards.length} guards, ${roaming.length} roaming`);
  assert.deepEqual(siteGuards(game, big.sanctuary), []);
});

// ---------------------------------------------------------------- holding

test('a guard holds its site: it never notices you, never moves, and says so', () => {
  const { game, turns, guard } = atHeldSite();
  assert.equal(enemyIntent(game, guard), 'hold');
  // (Nothing that roams is near: only the guard is on trial.)
  for (const e of game.enemies.list) if (!e.site) e.health = 0;
  const before = { ...guard.position };
  // Walk right up to it and wait: nothing happens.
  for (let i = 0; i < 6; i++) {
    const r = turns.perform(game, { type: 'wait' });
    assert.ok(r.ok);
    assert.ok(!r.events.some((e) => e.type === 'enemyDetected' || e.type === 'enemyEngaged'), 'it does not come for you');
    assert.ok(!r.interrupt, 'nothing stops you');
  }
  assert.equal(game.battle, null);
  assert.ok(hexEquals(guard.position, before));
  assert.equal(guard.mode, 'idle');
  // The Wake does not move it either (a skeleton that holds nothing would walk to another ruin).
  game.expedition.wake = 60;
  assert.ok(hexEquals(postOf(game, guard), guard.home));
  turns.perform(game, { type: 'wait' });
  assert.ok(hexEquals(guard.position, before));
  const threat = threatOf(game, guard);
  const text = enemyText.describeEnemyHex('Here', guard, 'hold', threat);
  assert.match(text, /holds its post/);
  assert.ok(text.includes(enemyText.THREAT_TEXT[threat]));
  assert.ok(text.includes(enemyText.GUARD_NOTE));
});

test('a held site says who holds it and how the fight reads, and its button starts the fight', () => {
  const { game, guard, site } = atHeldSite((e) => !e.elite);
  const s = poiState(game, site);
  assert.deepEqual(s.guard, { id: guard.id, type: guard.type, elite: null, health: guard.health, maxHealth: guard.maxHealth, threat: threatOf(game, guard), pouch: 0, masters: true, terms: [...SITE_TERMS[site.type]] });
  // The terms of the place are on its card as tags: each by name, with what it does behind it.
  assert.deepEqual(poiText.placeCard(interactOptions(game).find((x) => hexEquals(x.at, site))).lines.filter((l) => l.kind === 'terms').map((l) => `${l.text}: ${l.about}`), SITE_TERMS[site.type].map(termText));
  const name = ENEMY_TYPES[guard.type].name;
  // What beating it is worth, said wherever it is held: the readout, the button, the place card.
  assert.ok(poiText.describePoi(s).includes('beat it to prove a technique'));
  assert.ok(poiText.describePoi(s).includes(`held by ${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name} (${[enemyText.THREAT_TEXT[s.guard.threat], enemyText.pouchSaid(s.guard.threat, 0)].filter(Boolean).join(' · ')})`), poiText.describePoi(s));
  const o = interactOptions(game).find((x) => hexEquals(x.at, site));
  const button = poiText.interactButton(o);
  assert.equal(button.text, `Fight ${name.toLowerCase()}`);
  assert.match(button.label, new RegExp(`^Fight the ${name.toLowerCase()} that holds ${site.name} .*\\(${enemyText.THREAT_TEXT[s.guard.threat]}\\) to prove a technique$`));
  const proof = poiText.placeCard(o).lines.find((l) => l.kind === 'mastery');
  assert.equal(proof.text, 'Prove a technique');
  assert.match(proof.about, /master it at the Sanctuary’s Insight stone/);
  const rankOnly = { ...o, guard: { ...o.guard, rankOnly: true } };
  assert.equal(poiText.placeCard(rankOnly).lines.find((l) => l.kind === 'mastery').text, 'Rank up a technique');
  assert.match(poiText.interactButton(rankOnly).label, /to rank up a mastered technique/);
  // With no room to master another, nothing is promised.
  game.progress.mastered = Array.from({ length: 8 }, (_, i) => `t${i}`);
  const full = interactOptions(game).find((x) => hexEquals(x.at, site));
  assert.equal(full.guard.masters, false);
  assert.ok(!poiText.placeCard(full).lines.some((l) => l.kind === 'mastery') && !/master/.test(poiText.interactButton(full).label));
  game.progress.mastered[0] = 'rend';
  game.player.deck.techniques.push('rend');
  const rank = interactOptions(game).find((x) => hexEquals(x.at, site));
  assert.equal(rank.guard.masters, false, 'a Greenwood guard cannot rank up a mastered card');
  assert.ok(!poiText.placeCard(rank).lines.some((l) => l.kind === 'mastery'));
  assert.doesNotMatch(poiText.interactButton(rank).label, /rank up/);
  assert.doesNotMatch(poiText.describePoi(rank), /prove/);
  game.player.deck.techniques.pop();
  game.progress.mastered = [];
  game.progress.proven = ['rend'];
  game.player.deck.techniques.push('rend');
  const withProof = interactOptions(game).find((x) => hexEquals(x.at, site));
  assert.ok(poiText.placeCard(withProof).lines.some((l) => l.text === '+10 insight option' && l.about.includes('keep the proof')));
  // A guard standing on ground not yet on the map is not told.
  const fresh = createGame(world);
  assert.equal(poiState(fresh, site).guard, undefined);
  // Nobody holds a free site.
  const free = world.pois.find((p) => SITE_GUARDS[p.type] && siteGuards(game, p).length === 0);
  assert.equal(poiState(game, free).guard, undefined);
  assert.equal(poiText.guardText(poiState(game, free)), null);
});

// ---------------------------------------------------------------- the fight

test('using a held site starts the fight with its guard: nothing of the site is used, and no site Wake is paid', () => {
  const { game, turns, guard, site } = atHeldSite();
  assert.ok(checkInteract(game, site).ok);
  const r = turns.perform(game, { type: 'interact', at: { q: site.q, r: site.r } });
  assert.ok(r.ok, r.reason);
  const told = r.events.find((e) => e.type === 'guardChallenged');
  assert.deepEqual({ at: told.at, poi: told.poi, name: told.name, id: told.id, enemy: told.enemy }, { at: { q: site.q, r: site.r }, poi: site.type, name: site.name, id: guard.id, enemy: guard.type });
  assert.match(describeEvent(told), /^You go for the .* that holds this place$/);
  assert.ok(r.events.some((e) => e.type === 'battleStarted' && e.ids.includes(guard.id)));
  assert.ok(!r.events.some((e) => e.type === 'interacted'), 'the site itself is not used');
  assert.ok(game.battle);
  assert.equal(game.scene, null);
  assert.equal(game.changes.poiUsesTaken(site), 0);
  assert.equal(game.expedition.wake, 0, 'no site Wake for the challenge');
  const foe = game.battle.enemies()[0];
  assert.deepEqual({ id: foe.id, maxHealth: foe.maxHealth, attack: foe.attack }, { id: guard.id, maxHealth: guard.maxHealth, attack: enemyAttackOf(game, guard) });
  const saved = roundTrip(game);
  assert.ok(saved.ok, saved.error);
  assert.ok(saved.game.enemies.list.find((e) => e.id === guard.id).site, 'a loaded guard still holds its site');
});

test('flee, and the guard holds again, hurt; beat it, and the site is yours to use', () => {
  // (Not an elite: a warded one's block would take the one blow.)
  const { game, turns, guard, site } = atHeldSite((e) => !e.elite);
  const at = { q: site.q, r: site.r };
  turns.perform(game, { type: 'interact', at });
  assert.ok(turns.perform(game, { type: 'battleBasic', kind: 'attack', target: guard.id }).ok);
  const fled = fleeBattle(turns, game);
  assert.ok(fled.events.some((e) => e.type === 'battleEnded' && e.outcome === 'fled'));
  assert.equal(guard.mode, 'idle', 'straight back to holding');
  assert.equal(enemyIntent(game, guard), 'hold');
  assert.ok(guard.health < guard.maxHealth, 'it keeps its wounds for this expedition');
  assert.deepEqual(siteGuards(game, site), [guard]);
  for (let i = 0; i < 3; i++) assert.equal(turns.perform(game, { type: 'wait' }).interrupt, null, 'it does not come after you');
  assert.equal(game.changes.poiUsesTaken(site), 0);
  // Again, and win.
  const wakeBefore = game.expedition.wake;
  turns.perform(game, { type: 'interact', at });
  const won = winBattle(turns, game);
  assert.ok(won.events.some((e) => e.type === 'battleWon'));
  assert.equal(guard.health, 0);
  assert.deepEqual(siteGuards(game, site), []);
  assert.equal(game.expedition.wake, wakeBefore + WAKE.battleWon, 'only the fight’s own Wake');
  assert.equal(poiState(game, site).guard, undefined);
  assert.equal(game.changes.poiUsesTaken(site), 0, 'still unused: the fight was for the right to use it');
  // Now the site opens like any other, and pays its Wake.
  // (A site that is walked into, a cave or a ruin, opens in its first chamber: tests/helpers/interior.js.)
  const used = useSite(turns, game, at);
  assert.ok(used.ok, used.reason);
  assert.ok(used.events.some((e) => e.type === 'interacted'));
  assert.equal(game.expedition.wake, wakeBefore + WAKE.battleWon + WAKE.site);
  const saved = roundTrip(game);
  assert.ok(saved.ok, saved.error);
});

// ---------------------------------------------------------------- threat

test('the threat word: four readings, by what the fight would cost of the health you have now', () => {
  assert.deepEqual([...THREATS], ['beneath', 'fair', 'dangerous', 'beyond']);
  assert.deepEqual([0, THREAT_BOUNDS.beneath, THREAT_BOUNDS.fair, THREAT_BOUNDS.dangerous, Infinity].map(threatWord), ['beneath', 'fair', 'dangerous', 'beyond', 'beyond']);
  for (const id of THREATS) assert.ok(enemyText.THREAT_TEXT[id]);
  const you = { health: 24, attack: 4, defense: 1, techniques: 0 };
  const foe = (type, more = {}) => ({ type, health: ENEMY_TYPES[type].health, attack: ENEMY_TYPES[type].attack, ...more });
  const score = (y, f) => threatScore(y, f);
  // A new wanderer: a wolf is nothing much, a bear that holds a cave is out of reach.
  assert.ok(['beneath', 'fair'].includes(threatWord(score(you, foe('wolf')))));
  const bearGuard = foe('bear', { health: Math.round(ENEMY_TYPES.bear.health * GUARD.health), attack: ENEMY_TYPES.bear.attack + GUARD.attack });
  assert.equal(threatWord(score(you, bearGuard)), 'beyond');
  for (const type of ['wolf', 'boar', 'skeleton', 'adder', 'crows', 'bear', 'wisp', 'husk']) {
    const plain = score(you, foe(type));
    assert.ok(Number.isFinite(plain) && plain >= 0, `${type}: ${plain}`);
    // The same enemy reads harder as a guard, when you are hurt, and when it is stronger; easier with more health, armor or a deck.
    const guard = score(you, foe(type, { health: Math.round(ENEMY_TYPES[type].health * GUARD.health), attack: ENEMY_TYPES[type].attack + GUARD.attack }));
    assert.ok(guard >= plain, `${type}: a guard is no easier (${guard} against ${plain})`);
    assert.ok(score({ ...you, health: 8 }, foe(type)) > plain, `${type}: harder when you are hurt`);
    assert.ok(score({ ...you, health: 36 }, foe(type)) < plain, `${type}: easier with more health`);
    assert.ok(score({ ...you, attack: 7, defense: 3, techniques: 6 }, foe(type)) <= plain, `${type}: no harder with better gear and a deck`);
    assert.ok(score(you, foe(type, { affixes: ['enraged'] })) >= plain, `${type}: an enraged one is no easier`);
    assert.ok(score(you, foe(type, { affixes: ['warded'] })) >= plain, `${type}: a warded one is no easier`);
  }
  // What can't be brought down at all is beyond you.
  assert.equal(threatWord(score({ ...you, attack: 1 }, foe('husk', { health: 400, affixes: ['warded'] }))), 'beyond');
});

test('threat in a game: read from the player as they are, and it changes as they do', () => {
  const { game, guard } = atHeldSite((e) => !e.elite);
  const now = threatOf(game, guard);
  assert.ok(THREATS.includes(now));
  const rank = (w) => THREATS.indexOf(w);
  game.player.health = 3;
  assert.ok(rank(threatOf(game, guard)) >= rank(now), 'no easier when you are nearly dead');
  assert.equal(threatOf(game, guard), 'beyond');
  game.player.maxHealth = 400;
  game.player.health = 400;
  assert.ok(rank(threatOf(game, guard)) <= rank(now), 'no harder with health to spare');
  assert.equal(threatOf(game, guard), 'beneath');
  // The word is in the readout for any enemy, roaming ones too.
  const roamer = game.enemies.list.find((e) => !e.site);
  assert.ok(enemyText.describeEnemy(roamer, 'idle', threatOf(game, roamer)).endsWith(enemyText.THREAT_TEXT[threatOf(game, roamer)]));
  assert.ok(!/undefined/.test(enemyText.describeEnemy(roamer, 'idle')), 'and left out when not given');
});

// ---------------------------------------------------------------- the place card

test('the place card: a held site says what it is, who holds it and how that reads, with one main button', () => {
  const { game, guard, site } = atHeldSite((e) => !e.elite);
  const o = interactOptions(game).find((x) => hexEquals(x.at, site));
  const card = poiText.placeCard(o);
  const name = ENEMY_TYPES[guard.type].name;
  assert.equal(card.title, site.name);
  assert.match(card.kicker, new RegExp(`^${o.def.name} · (here|to the [a-z-]+)$`));
  assert.equal(card.threat, o.guard.threat);
  assert.deepEqual(card.lines[0], { kind: 'guard', text: `${name} · ${enemyText.THREAT_TEXT[o.guard.threat]}` });
  // The rest is short: tags for the terms and the mastery (their rules behind them), and no hint.
  assert.ok(card.lines.slice(1).every((l) => (l.kind === 'terms' || l.kind === 'mastery') ? l.about : l.kind === 'prize'), JSON.stringify(card.lines));
  assert.ok(!card.lines.some((l) => l.kind === 'hint'));
  assert.ok(!card.lines.some((l) => l.kind === 'state'), 'what is left of the site waits until it is yours');
  assert.ok(card.lines.every((l) => l.text && !/undefined/.test(l.text)));
  // The HUD's buttons: the place carries its card, and healing and camping say their short forms.
  game.player.health = 5;
  const buttons = contextOptions(game).map(buttonFor);
  const place = buttons.find((b) => b.kind === 'interact');
  assert.deepEqual(place.card, poiText.placeCard(interactOptions(game).find((x) => hexEquals(x.at, site))));
  assert.match(place.text, /^Fight /);
  const heals = buttons.filter((b) => b.kind === 'use');
  assert.ok(heals.length >= 1 && heals.every((b) => b.short && !/^(Use|Eat|Drink) /.test(b.short) && /^\+\d+$/.test(b.where)), 'heal buttons have a short form: "Rations +4"');
  assert.equal(buttons.find((b) => b.kind === 'camp')?.short, 'Camp');
});

test('the place card: a free site says what is left of it and its hint, and reads no threat', () => {
  const game = createGame(world);
  const free = world.pois.find((p) => SITE_GUARDS[p.type] && siteGuards(game, p).length === 0
    && hexNeighbors(p).some((h) => world.isWalkable(h) && !game.enemies.at(h) && !world.poiAt(h)));
  const stand = hexNeighbors(free).find((h) => world.isWalkable(h) && !game.enemies.at(h) && !world.poiAt(h));
  game.player.position = { ...stand };
  game.memory.observe(stand, 4);
  const o = interactOptions(game).find((x) => hexEquals(x.at, free));
  const card = poiText.placeCard(o);
  assert.equal(card.threat, null);
  assert.equal(card.title, free.name);
  assert.equal(card.lines[0].kind, 'state');
  assert.match(card.lines[0].text, /^(Not yet |\d+ )/);
  assert.ok(card.lines.length <= 2 && card.lines.slice(1).every((l) => l.kind === 'hint'));
  assert.equal(poiText.placeCard({ ...o, direction: null }).kicker, `${o.def.name} · here`);
});

// ---------------------------------------------------------------- the terms of the place

test('the place sets the terms of the fight with its guard, and a restored battle reads the same', () => {
  assert.deepEqual(validateBattleModifiers(), []);
  for (const kind of Object.keys(SITE_TERMS)) {
    if (!createGame(world).enemies.list.some((e) => e.site && world.poiAt(e.site).type === kind && !e.elite)) continue;
    const { game, turns, guard, site } = atHeldSite((e) => world.poiAt(e.site).type === kind && !e.elite);
    const plain = battleRulesOf(game, []);
    assert.deepEqual(fightTermsOf(game, [guard]), [...SITE_TERMS[kind]], kind);
    const r = turns.perform(game, { type: 'interact', at: { q: site.q, r: site.r } });
    assert.ok(r.ok, r.reason);
    const started = r.events.find((e) => e.type === 'battleStarted');
    assert.deepEqual(started.terms, [...SITE_TERMS[kind]]);
    assert.ok(describeEvent(started).includes(BATTLE_MODIFIERS[SITE_TERMS[kind][0]].name));
    // Its rules are the usual ones plus the terms'.
    const rules = game.battle.rules();
    for (const [k, v] of Object.entries(termRules(SITE_TERMS[kind]))) assert.equal(rules[k], typeof v === 'number' ? Math.min(9, plain[k] + v) : true, `${kind} ${k}`);
    // Caught sleeping: it does nothing on the first turn.
    if (SITE_TERMS[kind].includes('asleep')) assert.equal(game.battle.enemies()[0].intent.name, 'asleep');
    // Saved mid-fight and restored, the battle still fits the game.
    const back = roundTrip(game);
    assert.equal(back.ok, true, back.error);
    assert.deepEqual(back.game.battle.rules(), rules);
  }
});

test('a researched Lantern undoes the dark', () => {
  assert.deepEqual(termsInForce(['dark', 'cornered', 'dark'], []), ['dark', 'cornered'], 'each once');
  assert.deepEqual(termsInForce(['dark', 'cornered'], ['lantern']), ['cornered']);
  assert.deepEqual(termsInForce(['nonsense'], []), []);
  // In a game: the place card of a held site and the fight itself both go by the tools researched.
  const { game, guard, site } = atHeldSite((e) => !e.elite);
  const before = poiState(game, site).guard.terms;
  game.progress.research = { ...(game.progress.research ?? {}), lantern: 1 };
  assert.ok(toolsOf(game).includes('lantern'));
  assert.deepEqual(poiState(game, site).guard.terms, before.filter((id) => id !== 'dark'));
  assert.deepEqual(fightTermsOf(game, [guard]), before.filter((id) => id !== 'dark'));
});

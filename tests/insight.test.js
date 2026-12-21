/**
 * Insight out in the wild (playtest, 2026-12-12): the Wake boost on what is
 * found, insight made safe at an attuned waystone, and what a fall and a
 * return each bank. (Every set of remains being kept: tests/leads.test.js.)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asciiGame } from './helpers/asciiMap.js';
import { hex, hexNeighbor } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { INSIGHT_RULES, WAKE_BANDS, WORLD } from '../src/data/expeditionTuning.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { INSIGHT, insightFor } from '../src/systems/progression.js';
import { recordTurn, finishExpedition, summarize } from '../src/systems/expedition.js';
import { defeat } from '../src/systems/combat.js';
import { insightNow, checkSecure, secureOptions, isAttuned } from '../src/systems/waystones.js';
import { remainsOf } from '../src/systems/leads.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { contextOptions, buttonFor, actionFor } from '../src/ui/contextActions.js';
import { describeEvents } from '../src/ui/clockText.js';
import { insightLine, describeInsight, describeSecureRefused, reportSummary } from '../src/ui/expeditionText.js';
import { placeCard } from '../src/ui/poiText.js';
import { interactOptions } from '../src/systems/pois.js';

const MAP = [
  'S . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
];
const STONE = hex(8, 4);

function setup({ wake = 0, attuned = true } = {}) {
  const { game, world } = asciiGame(MAP);
  world.setPoi(STONE, 'waystone', 1, 'Old waystone');
  if (attuned) game.zoneProgress.attuned = [hex(STONE.q, STONE.r)];
  game.player.position = hex(7, 4);
  game.memory.observe(game.player.position, 8);
  game.expedition.wake = wake;
  game.clock.turn = 5;
  return { game, world, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}

/** A turn's worth of events through the tally, as the pipeline would file them. */
const note = (game, ...events) => recordTurn(game, { action: { type: 'wait' }, events });

test('the Wake boost: a find is worth more the more awake the land is when it is made', () => {
  assert.equal(INSIGHT_RULES.boostByBand.length, WAKE_BANDS.length, 'a boost for every band');
  assert.equal(INSIGHT_RULES.boostByBand[0], 0, 'none in the Quiet');
  for (let i = 1; i < WAKE_BANDS.length; i++) assert.ok(INSIGHT_RULES.boostByBand[i] > INSIGHT_RULES.boostByBand[i - 1], 'more in every band');

  // In the Quiet a place is worth its plain insight.
  const quiet = setup({ wake: 0 });
  note(quiet.game, { type: 'discovered' });
  assert.deepEqual([quiet.game.expedition.tally.boost, insightFor(quiet.game.expedition.tally).total], [0, INSIGHT.place]);

  // Each kind of find, in each band: the boost is the band's percent of what the find is worth.
  for (let band = 1; band < WAKE_BANDS.length; band++) {
    const pct = INSIGHT_RULES.boostByBand[band];
    const { game } = setup({ wake: WAKE_BANDS[band].from });
    note(game, { type: 'discovered' }, { type: 'interacted', found: {} }, { type: 'loreFound' }, { type: 'anomalyStudied' },
      { type: 'tierEntered', tier: 'deep', name: 'Deep Frontier', index: 2 });
    const plain = INSIGHT.place + INSIGHT.explored + INSIGHT.lore + INSIGHT.studied + 2 * INSIGHT.tier;
    assert.equal(game.expedition.tally.boost, plain * pct, `${WAKE_BANDS[band].id}: in hundredths`);
    const i = insightFor(game.expedition.tally);
    assert.deepEqual([i.wake, i.total], [Math.floor((plain * pct) / 100), plain + Math.floor((plain * pct) / 100)]);
    // A place come back to (`again`) is not explored again, and earns no boost either.
    const before = game.expedition.tally.boost;
    note(game, { type: 'interacted', found: {}, again: true });
    assert.equal(game.expedition.tally.boost, before);
  }

  // It is counted when the find is made: the land quieting later takes nothing back, and waking adds nothing to old finds.
  const { game } = setup({ wake: WAKE_BANDS[2].from });
  note(game, { type: 'discovered' });
  const then = insightFor(game.expedition.tally).total;
  game.expedition.wake = 0;
  assert.equal(insightFor(game.expedition.tally).total, then);
  game.expedition.wake = WAKE_BANDS[4].from;
  assert.equal(insightFor(game.expedition.tally).total, then);
  // The report carries it, and a return banks it with the rest.
  assert.equal(summarize(game).insight.wake, Math.floor((INSIGHT.place * INSIGHT_RULES.boostByBand[2]) / 100));
  const rep = finishExpedition(game, { type: 'returned', number: 1 });
  assert.equal(rep.insight.banked, then);
  assert.equal(game.progress.insight, then);
  assert.match(describeInsight(rep.insight), /, the Wake \d+$/);
  // The next expedition starts with no boost.
  setOut(game);
  assert.deepEqual([game.expedition.tally.boost, game.expedition.tally.secured, game.expedition.tally.securedOf], [0, 0, 0]);
});

test('an attuned waystone makes insight safe: a fall banks it, and leaves only the rest with the remains', () => {
  const { game, turns } = setup();
  game.expedition.tally.places = 4; // 20 insight
  assert.deepEqual(insightNow(game), { earned: 20, secured: 0, atRisk: 20, fresh: 20 });
  const option = contextOptions(game).find((o) => o.kind === 'secureInsight');
  assert.ok(option, 'offered beside an attuned waystone');
  const button = buttonFor(option);
  assert.deepEqual([button.text, button.where, button.poi], ['Secure insight', '+20 safe', 'waystone']);
  assert.deepEqual(actionFor(option), { type: 'secureInsight', at: STONE });
  const wake = game.expedition.wake;
  const turn = game.clock.turn;
  const res = turns.perform(game, actionFor(option));
  assert.equal(res.ok, true, res.reason);
  assert.deepEqual(res.events.find((e) => e.type === 'insightSecured'), { type: 'insightSecured', at: STONE, name: 'Old waystone', insight: 20, secured: 20, earned: 20 });
  assert.deepEqual([game.clock.turn, game.expedition.wake], [turn + 1, wake], 'a turn, no Wake');
  assert.match(describeEvents(res.events), /20 insight is safe from a fall/);
  assert.deepEqual(insightNow(game), { earned: 20, secured: 20, atRisk: 0, fresh: 0 });
  // Nothing new: not offered, and refused without a turn.
  assert.equal(contextOptions(game).some((o) => o.kind === 'secureInsight'), false);
  assert.equal(turns.perform(game, { type: 'secureInsight', at: STONE }).reason, 'nothing');
  assert.equal(game.clock.turn, turn + 1);

  // More is earned, then a fall: what was safe is banked, the rest lies with the remains.
  game.expedition.tally.places = 6; // 30
  assert.deepEqual(insightNow(game), { earned: 30, secured: 20, atRisk: 10, fresh: 10 });
  game.player.position = hex(12, 6);
  const rep = finishExpedition(game, defeat(game, null));
  assert.deepEqual([rep.insight.total, rep.insight.secured, rep.insight.banked, rep.insight.left], [30, 20, 20, 10]);
  assert.equal(game.progress.insight, 20);
  assert.equal(remainsOf(game)[0].insight, 10);
  assert.ok(reportSummary(rep).includes('The rest of your insight lies with your remains (10); reach them and it comes home. The 20 a waystone kept safe is banked.'), reportSummary(rep));
  assert.match(describeInsight(rep.insight), /^\+20 insight \(20 safe of 30 earned, 10 with your remains\)/);
});

test('a return banks everything, secured or not; securing is refused away from an attuned stone', () => {
  const { game, turns } = setup();
  game.expedition.tally.places = 3;
  assert.equal(turns.perform(game, { type: 'secureInsight', at: STONE }).ok, true);
  game.expedition.tally.places = 5;
  const rep = finishExpedition(game, { type: 'returned', number: 1 });
  assert.deepEqual([rep.insight.total, rep.insight.secured, rep.insight.banked, rep.insight.left, rep.insight.lost], [25, 15, 25, 0, 0]);

  const far = setup();
  far.game.expedition.tally.places = 1;
  far.game.player.position = hex(2, 2);
  assert.equal(checkSecure(far.game, STONE).reason, 'tooFar');
  assert.deepEqual(secureOptions(far.game), []);
  assert.equal(checkSecure(far.game, hex(3, 3)).reason, 'notWaystone');
  assert.equal(checkSecure(far.game, null).reason, 'badTarget');
  const raw = setup({ attuned: false });
  raw.game.expedition.tally.places = 1;
  assert.equal(checkSecure(raw.game, STONE).reason, 'notAttuned');
  assert.equal(contextOptions(raw.game).some((o) => o.kind === 'secureInsight'), false);
  for (const reason of ['nothing', 'notAttuned', 'tooFar', 'notActive', 'notWaystone']) assert.match(describeSecureRefused(reason), /^Secure insight · /);
  // Between expeditions there is nothing to secure.
  finishExpedition(raw.game, { type: 'returned', number: 1 });
  assert.deepEqual(insightNow(raw.game), { earned: 0, secured: 0, atRisk: 0, fresh: 0 });
  assert.equal(checkSecure(raw.game, STONE).reason, 'notActive');
});

test('attuning a waystone, and starting its hold, make the insight earned so far safe as part of the touch', () => {
  const { game, turns } = setup({ attuned: false });
  game.expedition.tally.places = 2;
  const res = turns.perform(game, { type: 'interact', at: STONE });
  assert.equal(res.ok, true, res.reason);
  assert.equal(isAttuned(game, STONE), true);
  // (The touch itself is a site used: 3 more insight, made safe with the rest.)
  const safe = res.events.find((e) => e.type === 'insightSecured');
  assert.ok(safe, 'secured by the attuning touch');
  assert.equal(safe.insight, 10);
  // The touch's own insight (a place used) is counted after it, so it is not yet safe.
  assert.deepEqual([insightNow(game).secured, insightNow(game).atRisk], [10, INSIGHT.explored]);
  assert.match(describeEvents(res.events), /is attuned .* 10 insight is safe from a fall/);

  // Holding the stone secures what was earned since, before the fight.
  game.expedition.tally.places = 4;
  const hold = turns.perform(game, { type: 'interact', at: STONE });
  assert.equal(hold.ok, true, hold.reason);
  assert.ok(game.battle, 'the hold began');
  assert.equal(hold.events.find((e) => e.type === 'insightSecured').insight, 10 + INSIGHT.explored);
  assert.equal(game.expedition.tally.secured, 20 + INSIGHT.explored);

  // The place card says so, attuned or not.
  const fresh = setup({ attuned: false });
  assert.match(placeCard(interactOptions(fresh.game)[0]).lines.find((l) => l.kind === 'hold').text, /insight you have earned is made safe from a fall/);
  const known = setup();
  assert.match(placeCard(interactOptions(known.game)[0]).lines.find((l) => l.kind === 'hold').text, /keeps your insight safe from a fall/);
});

test('the status panel’s insight line: what is earned, what is safe, and what a find is worth now', () => {
  assert.equal(insightLine({ earned: 0, secured: 0, atRisk: 0 }, 0, 'Quiet'), null, 'nothing to say before anything is earned in the Quiet');
  assert.equal(insightLine(null, 0, 'Quiet'), null);
  assert.deepEqual(insightLine({ earned: 0, secured: 0, atRisk: 0 }, 25, 'Stirring').text, 'Insight 0 · finds +25%');
  const risk = insightLine({ earned: 23, secured: 0, atRisk: 23 }, 50, 'Restless');
  assert.deepEqual([risk.text, risk.boosted, risk.atRisk], ['Insight 23 · none safe · finds +50%', true, true]);
  assert.match(risk.title, /While the land is Restless, each find is worth 50% more\..*23 of it is not safe: a fall leaves it with your remains/);
  const part = insightLine({ earned: 23, secured: 10, atRisk: 13 }, 0, 'Quiet');
  assert.deepEqual([part.text, part.boosted, part.atRisk], ['Insight 23 · 10 safe', false, true]);
  const safe = insightLine({ earned: 23, secured: 23, atRisk: 0 }, 100, 'Surging');
  assert.deepEqual([safe.text, safe.atRisk], ['Insight 23 · all safe · finds +100%', false]);
  assert.match(safe.title, /All of it is safe from a fall\.$/);
});

test('saves keep the Wake boost and the insight made safe, and refuse damaged ones', () => {
  const world = createWorld('everwake', WORLD.radius);
  const game = createGame(world);
  const stone = world.pois.find((p) => p.type === 'waystone');
  game.zoneProgress.attuned = [hex(stone.q, stone.r)];
  game.player.position = [0, 1, 2, 3, 4, 5].map((d) => hexNeighbor(stone, d)).find((h) => world.isWalkable(h) && !world.poiAt(h));
  game.memory.observe(game.player.position, 3);
  game.expedition.wake = WAKE_BANDS[2].from;
  game.clock.turn = 5;
  note(game, { type: 'discovered' }, { type: 'discovered' });
  const turns = createTurnSystem({ reactions: [] });
  const res = turns.perform(game, { type: 'secureInsight', at: hex(stone.q, stone.r) });
  assert.equal(res.ok, true, res.reason);
  const now = insightNow(game);
  assert.ok(now.secured > 2 * INSIGHT.place, 'the boost is made safe with the rest');
  const good = serializeGame(game);
  const back = restoreGame(good, { radius: WORLD.radius });
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(insightNow(back.game), now);
  const t = back.game.expedition.tally;
  assert.deepEqual([t.boost, t.secured, t.securedOf], [game.expedition.tally.boost, game.expedition.tally.secured, game.expedition.tally.securedOf]);
  for (const key of ['boost', 'secured', 'securedOf']) {
    for (const value of [-1, 1.5, '3', null]) {
      const data = JSON.parse(JSON.stringify(good));
      data.expedition.tally[key] = value;
      assert.equal(restoreGame(data, { radius: WORLD.radius }).ok, false, `${key} ${value}`);
    }
  }
});

test('insight is told as it is earned: on each find with the Wake’s part named, and on a band crossing', () => {
  // A site used at Restless: the turn's events end with what it earned.
  const { game, turns } = setup({ attuned: false, wake: WAKE_BANDS[2].from });
  const res = turns.perform(game, { type: 'interact', at: STONE });
  assert.equal(res.ok, true, res.reason);
  const earned = res.events.at(-1);
  const boost = Math.floor((INSIGHT.explored * INSIGHT_RULES.boostByBand[2]) / 100);
  assert.deepEqual(earned, { type: 'insightEarned', insight: INSIGHT.explored + boost, wake: boost, total: INSIGHT.explored + boost });
  assert.match(describeEvents(res.events), new RegExp(`\\+${INSIGHT.explored + boost} insight \\(${boost} for the Wake\\)$`));
  assert.equal(game.log.some((e) => e.type === 'insightEarned'), false, 'told, not logged');
  // A turn that earns nothing says nothing; in the Quiet the Wake is not named.
  assert.equal(turns.perform(game, { type: 'wait' }).events.some((e) => e.type === 'insightEarned'), false);
  assert.equal(describeEvents([{ type: 'insightEarned', insight: 5, wake: 0, total: 5 }]), '+5 insight');
  // Crossing into a band says what finds are worth from then on.
  for (let i = 1; i < WAKE_BANDS.length; i++) {
    const line = describeEvents([{ type: 'wakeBand', band: WAKE_BANDS[i].id, name: WAKE_BANDS[i].name, index: i, wake: WAKE_BANDS[i].from }]);
    assert.ok(line.endsWith(`. Finds are now worth +${INSIGHT_RULES.boostByBand[i]}% insight`), line);
  }
});

// The clarity pass: what a choice does is shown before it is read, and the game teaches one thing at a time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EVENTS } from '../src/data/events.js';
import { optionChips, sceneView, honeDiff, choiceText, choiceFace } from '../src/ui/eventText.js';
import { createSeen } from '../src/ui/firstTime.js';
import { hintsFor, affixHint, HINTS } from '../src/ui/hintText.js';
import { tagAffix, tagGlyph, tagNote, battleTermPills, glossaryOf } from '../src/ui/battleText.js';
import { aboutLines, energyText, faceText, KEYWORDS } from '../src/ui/cardFace.js';
import { upgradeHeadline } from '../src/ui/expeditionText.js';
import { projectHeadline, needChips, projectRow } from '../src/ui/researchText.js';
import { GLYPHS, glyphSvg } from '../src/ui/glyphs.js';
import { AFFIX_IDS } from '../src/data/elites.js';
import { BATTLE_CARDS } from '../src/data/battleCards.js';
import { PROJECTS } from '../src/data/research.js';
import { LEAVE_OPTION } from '../src/systems/sites.js';

const words = (chips) => chips.map((c) => `${c.maybe ? '?' : ''}${c.text}`);

test('an option shows what it gives and costs as chips: sure ones solid, a gamble’s as maybe', () => {
  const lid = EVENTS.byId.chestWiredLid;
  // Lift the lid: a find for sure, a wound maybe.
  assert.deepEqual(words(optionChips(lid.options[0])), ['Supplies', '?−4 health']);
  // Follow the wire: a Fire Flask and a find, for some Wake. The Wake in words, never a number.
  const wire = optionChips(lid.options[1]);
  assert.deepEqual(words(wire), ['Fire Flask', 'Supplies', 'Some Wake']);
  assert.deepEqual(wire.map((c) => c.tone), ['gain', 'gain', 'wake']);
  assert.ok(wire.every((c) => !/\d/.test(c.tone === 'wake' ? c.text : '')));
  // Leaving a site be settles the land.
  assert.deepEqual(optionChips(LEAVE_OPTION).map((c) => [c.text, c.tone]), [['The land settles', 'settle']]);
});

test('every option that does something has a chip, and no chip gives away a follow-up scene', () => {
  for (const e of EVENTS.list) {
    for (const o of e.options) {
      const does = o.outcomes.some((out) => out.effects.length > 0);
      const chips = optionChips(o);
      if (does) assert.ok(chips.length > 0, `${e.id}: ${o.label}`);
      assert.ok(chips.length <= 4, `${e.id}: at most four chips`);
      const chains = o.outcomes.some((out) => out.effects.some((x) => 'chain' in x));
      if (chains) assert.ok(!chips.some((c) => /chain|follow/i.test(c.text)));
    }
  }
});

test('the scene view tags each option and puts its chips in its spoken label', () => {
  const lid = EVENTS.byId.chestWiredLid;
  const options = lid.options.map((o, index) => ({ index, label: o.label, risk: o.risk ?? null, available: true, missing: [] }));
  const v = sceneView(lid, options);
  assert.equal(v.hint, lid.hint);
  assert.equal(v.options[0].tag, 'Risky');
  assert.match(v.options[0].label, /maybe −4 health/);
  assert.equal(v.options[1].tag, null);
});

test('what this player has seen is kept in the browser, and “show everything” turns teaching off', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  const seen = createSeen(storage);
  assert.equal(seen.first('hint:fight'), true);
  assert.equal(seen.first('hint:fight'), false);
  assert.equal(createSeen(storage).has('hint:fight'), true, 'it lasts beyond the page');
  seen.setShowAll(true);
  assert.equal(seen.has('anything'), true);
  assert.equal(seen.first('hint:new'), false, 'no hint while everything is shown');
  seen.reset();
  seen.setShowAll(false);
  assert.equal(seen.has('hint:fight'), false);
  // A forced session (the browser checks) shows everything and writes nothing.
  const forced = createSeen(storage, { all: true });
  forced.mark('x');
  assert.equal(createSeen(storage).has('x'), false);
  // No storage (private mode): it works for the session.
  const none = createSeen(null);
  assert.equal(none.first('a'), true);
  assert.equal(none.first('a'), false);
});

test('a turn calls for the hints its events need: the first fight, each affix met, the Wake’s first rise', () => {
  const battle = { enemies: () => [{ affixes: ['vengeful'] }, { affixes: [] }] };
  const keys = hintsFor([{ type: 'battleStarted', enemies: ['wolf'] }, { type: 'wakeBand' }], battle).map((h) => h.key);
  assert.deepEqual(keys, ['fight', 'affix:vengeful', 'wake']);
  assert.deepEqual(hintsFor([{ type: 'battleEnemyAttack', bleed: 2 }]).map((h) => h.key), ['bleedYou']);
  for (const id of AFFIX_IDS) {
    const h = affixHint(id);
    assert.ok(h.title && h.text && GLYPHS[h.glyph], id);
  }
  for (const [key, h] of Object.entries(HINTS)) {
    assert.ok(GLYPHS[h.glyph], `${key} has a glyph`);
    assert.ok(h.text.split(/[.!?]\s/).length <= 3, `${key} is short`);
  }
});

test('an affix badge says what it does, stands for its affix, and its note says how to fight it', () => {
  assert.equal(tagAffix('Hits back 3'), 'vengeful');
  assert.equal(tagAffix('Loud ×2'), 'hushed');
  assert.equal(tagAffix('Grows +1'), 'enraged');
  assert.equal(tagAffix('Vengeful ↩3'), 'vengeful', 'the older wording still reads');
  assert.equal(tagAffix('Bleed 2'), null);
  assert.equal(tagGlyph('Bleed 2'), 'bleed');
  assert.equal(tagGlyph('Re-blocks 5'), 'warded');
  assert.equal(tagGlyph('Scatter'), 'scatter', 'a trait has its own glyph');
  assert.equal(tagGlyph('Thick hide'), 'thickHide');
  assert.equal(tagGlyph('Dodging'), 'dodge');
  assert.equal(tagGlyph('Some words'), null);
  assert.match(tagNote('Hits back 3'), /^Vengeful: .*Block first/);
});

test('the place’s terms are shown for the whole fight, good ones apart from bad', () => {
  const pills = battleTermPills(['dark', 'readied'], { startWard: 2, firstQuick: 1 });
  assert.deepEqual(pills.map((p) => [p.text, p.good]), [['In the dark', false], ['Ready for it · +1 play', true], ['Cover · Ward 2', true], ['High ground · +1 play', true]]);
  assert.ok(pills.every((p) => p.note.startsWith(p.text.split(' ·')[0])));
  for (const pill of [pills[1], pills[3]]) assert.match(pill.note, /energy cost/);
  const oneLeft = battleTermPills(['readied'], { firstQuick: 1 }, 1);
  assert.deepEqual(oneLeft.map(p => p.text), ['Ready for it · +1 play', 'High ground · Used']);
  const spent = battleTermPills(['readied', 'dark'], { firstQuick: 1 }, 0);
  assert.deepEqual(spent.map(p => p.text), ['Ready for it · Used', 'In the dark', 'High ground · Used']);
  for (const pill of [spent[0], spent[2]]) assert.match(pill.note, /usual energy.*didn’t count/);
  assert.deepEqual(battleTermPills(), []);
});

test('a card’s keywords keep their word on its face and their meaning in the glossary', () => {
  assert.equal(faceText(BATTLE_CARDS.thrust.about), 'Strike. Reach.');
  assert.equal(faceText(BATTLE_CARDS.veil.about), 'Ward 3.');
  assert.equal(faceText(BATTLE_CARDS.riposte.about), '5 block. Retain.');
  assert.equal(faceText(BATTLE_CARDS.warCry.about), 'Gain 1 Might. Exhaust. Loud.');
  assert.equal(faceText(BATTLE_CARDS.letBlood.about), 'Lose 2 health. Gain 2 Focus. Exhaust.');
  assert.equal(glossaryOf(BATTLE_CARDS.thrust.about), KEYWORDS.Reach);
  assert.equal(glossaryOf('5 block.'), '');
});

test('a hone says only what changes, in numbers', () => {
  assert.equal(honeDiff('brace'), 'Block 5 → 8');
  assert.equal(honeDiff('lunge'), 'Attack +0 → +1 · Block 3 → 5');
  assert.equal(honeDiff('holdFast'), 'Energy 2 → 1');
  assert.equal(honeDiff('spark'), 'Spell damage 4 → 6');
});

test('a cut and a mastery say what they do to the deck; a technique says the build it fits', () => {
  const ctx = {
    known: () => false, charges: () => 1, pouchFull: false, honed: () => false, mastered: () => false, rank: () => 0,
    deckSize: () => 12, copies: () => 2, builds: () => ({ bleed: 2 }), masteryLeft: () => 5, carried: () => 4,
  };
  assert.equal(choiceText({ cut: 'brace' }, ctx).detail, 'Deck 12 → 11 · Brace 2 → 1 copy');
  assert.match(choiceText({ master: 'rend' }, ctx).detail, /Mastery slots used 3 → 4 of 8\.$/);
  assert.equal(choiceFace({ technique: 'rend' }, ctx).tag, 'Technique · Bleed ×2');
  assert.match(choiceText({ items: { herbs: 3 } }, ctx).detail, /^Herbs 4 → 7 · for /);
  // A weapon in a find says its Attack and its skill, with the Glow that costs.
  assert.equal(choiceText({ items: { hatchet: 1 } }, ctx).detail, '+2 attack · Attack: Chop · Skill: Fell (3 Glow): Strike, +5 attack.');
});

test('an upgrade leads with what it does now and next; a Workshop row with what it opens and its costs', () => {
  const u = (level, now, next) => ({ id: 'survivor', level, now, next, max: 3 });
  assert.equal(upgradeHeadline(u(0, 0, 4)), '+4 max health');
  assert.equal(upgradeHeadline(u(1, 4, 8)), '+4 → +8 max health');
  assert.equal(upgradeHeadline(u(3, 12, null)), '+12 max health');
  assert.equal(upgradeHeadline({ ...u(1, 1, 2), id: 'bandolier' }), '+1 → +2 cards in the pouch');
  assert.equal(projectHeadline(PROJECTS.lantern), 'Fight in the dark with your full hand, and light dark places.');
  const chips = needChips([{ kind: 'item', id: 'stone', need: 4, have: 9 }, { kind: 'item', id: 'hollowLightSample', need: 1, have: 0 }]);
  assert.deepEqual(chips.map((c) => [c.text, c.tone]), [['4 stone', 'gain'], ['1 hollow light sample · 1 short', 'loss']]);
  assert.deepEqual(needChips([{ kind: 'lore', need: 3, have: 1 }, { kind: 'research', id: 'rope', need: 1, have: 0 }]), [
    { glyph: 'learn', text: '3 lore · 2 short', tone: 'loss' },
    { glyph: 'tool', text: 'Research Climbing rope', tone: 'loss' },
  ]);
  const row = projectRow({ def: PROJECTS.rope, level: 0, max: 1, needs: [{ kind: 'item', id: 'wood', need: 6, have: 13 }], check: { ok: true } });
  assert.equal(row.chips.length, 1);
  assert.match(row.headline, /^Climb/);
});

test('every glyph is a drawable path', () => {
  for (const [name, d] of Object.entries(GLYPHS)) {
    assert.match(d, /^M[\d.\s\-,MLHVCSQTAZmlhvcsqtaz]+$/, name);
    assert.match(glyphSvg(name), /^<svg /);
  }
  assert.equal(glyphSvg('nothing'), '');
});

test('a card in hand says what it comes to on the selected enemy: armour off a strike, none off a spell, block as you would take it up', async () => {
  const { createBattle, restoreBattle } = await import('../src/systems/battle.js');
  const { battleHandButtons } = await import('../src/ui/battleText.js');
  const { ENEMY_TYPES } = await import('../src/data/enemies.js');
  const hex = (q, r) => ({ q, r });
  const b = createBattle({
    seedNumber: 4242, origin: hex(3, 3),
    player: { health: 40, maxHealth: 40, attack: 4, defense: 1, cards: { slash: 4, brace: 2, spark: 2, flurry: 2 }, pack: {} },
    enemies: [{ id: 1, type: 'wolf', home: hex(5, 3), affixes: [] }, { id: 2, type: 'boar', home: hex(6, 3), affixes: [] }],
  });
  const data = b.serialize();
  data.hand = ['slash', 'brace', 'spark', 'flurry'];
  for (const e of data.enemies) e.intent = { kind: 'attack' };
  const r = restoreBattle(data, 4242);
  assert.ok(r.ok, r.error);
  const battle = r.battle;
  const focus = battle.player().focus;
  const armour = ENEMY_TYPES.wolf.defense;
  const [slash, brace, spark, flurry] = battleHandButtons(battle, 1).map((c) => c.numbers);
  assert.deepEqual(slash, { damage: 4 + BATTLE_CARDS.slash.attack.bonus - armour });
  assert.deepEqual(brace, { block: BATTLE_CARDS.brace.block });
  assert.deepEqual(spark, { damage: BATTLE_CARDS.spark.attack.bonus + focus, spell: true });
  assert.deepEqual(flurry, { damage: (4 + BATTLE_CARDS.flurry.attack.bonus - armour) * BATTLE_CARDS.flurry.attack.hits }, 'every hit of it, in one number');
  // The same card on the boar: its thick hide is in the number too.
  const onBoar = battleHandButtons(battle, 2)[0].numbers.damage;
  assert.equal(onBoar, battle.preview({ type: 'card', index: 0, target: 2 }).foes[2].damage);
  assert.ok(onBoar < slash.damage);
});

test('polish: the turn in the middle of the screen, and how far this walk has come once past a step', async () => {
  const { turnBannerText } = await import('../src/ui/clockText.js');
  assert.deepEqual(turnBannerText(395, 1), { turn: '395', passed: '' }, 'a step by hand: the turn alone');
  assert.deepEqual(turnBannerText(400, 6), { turn: '400', passed: '+6 turns' });
});

test('polish: a battle\'s turns are told across the scene, the enemies\' then yours', async () => {
  const { battleFx, ribbonsOf } = await import('../src/ui/battleFx.js');
  const fx = battleFx([
    { type: 'battleEnemyAttack', id: 1, name: 'bite', damage: 3, blocked: 0 },
    { type: 'battleTurn', turn: 2, hand: [], energy: 3 },
  ]);
  const r = ribbonsOf(fx);
  assert.deepEqual(r.map((x) => x.side), ['enemy', 'player']);
  assert.ok(r[0].at <= r[1].at);
  assert.deepEqual(ribbonsOf(battleFx([{ type: 'battleStrike', id: 1, damage: 4, blocked: 0 }])), [], 'a card played is no turn passing');
});

test('polish: the welcome back names the world and doesn\'t repeat the Wake\'s band', async () => {
  const { describeContinued } = await import('../src/ui/saveText.js');
  assert.equal(describeContinued({ seed: 'misty-tarn-417', expedition: 3, status: 'active', wake: 32 }), 'Welcome back to Misty-tarn-417 · expedition 3 under way');
  assert.equal(describeContinued({ seed: 'everwake', expedition: 2, status: 'ended', wake: 0 }), 'Welcome back to Everwake · expedition 2 over · at the sanctuary');
  const { describeWorldLine } = await import('../src/ui/saveText.js');
  assert.equal(describeWorldLine({ seed: 'misty-tarn-417', expedition: 3, status: 'active', wake: 32 }), 'Misty-tarn-417 · expedition 3 under way', 'the main menu\'s line under Continue');
});

test('a card gives its current price, bonus or refusal in words', () => {
  assert.deepEqual(energyText({ cost: 1 }), { label: '1 energy', detail: '' });
  assert.deepEqual(energyText({ cost: 0 }), { label: 'Free', detail: '' });
  assert.deepEqual(energyText({ cost: 0, tag: '−1 cost' }), { label: 'Free', detail: ' · −1 cost' });
  assert.deepEqual(energyText({ cost: 2, tag: '−1 Glow' }), { label: '2 energy', detail: ' · −1 Glow' });
  assert.deepEqual(energyText({ cost: 2, reason: 'noEnergy', brief: 'needs 2' }), { label: 'Needs 2', detail: ' energy' });
  assert.deepEqual(energyText({ cost: 1, reason: 'cardLimit', brief: '2 of 2 played', tag: '+2' }), { label: '1 energy', detail: ' · 2 of 2 played' });
});

test('in a fight a card says what it comes to, a line for each number, and only the words those lines leave', () => {
  const said = (about, numbers) => { const r = aboutLines(about, numbers); return [r.lines.map((l) => `${l.before}${l.value}${l.after}`).join(' / '), r.rest]; };
  assert.deepEqual(said('Strike, +1 attack.', null), ['', 'Strike, +1 attack.'], 'outside a fight, as written');
  assert.deepEqual(said('Strike, +1 attack.', { damage: 6 }), ['Deal 6', '']);
  assert.deepEqual(said('Strike, and Bleed 3.', { damage: 4, status: { bleed: 3 } }), ['Deal 4 / Bleed 3', '']);
  assert.deepEqual(said('Strike, 6 block, and Stagger for 1 turn.', { damage: 3, block: 6, status: { staggered: 1 } }), ['Deal 3 / Block 6 / Stagger 1 turn', '']);
  assert.deepEqual(said('Strike every enemy, +2 attack.', { damage: 7 }), ['Deal 7 to all', '']);
  assert.deepEqual(said('A spell: 3 damage, and Burn 3. Loud. Kindled (1 Glow): Burn 5.', { damage: 4, spell: true, status: { burn: 3 } }), ['Deal 4 / Burn 3', 'Loud. Kindled (1 Glow): Burn 5.'], 'a maybe is never taken for said');
  assert.deepEqual(said('Strike; +2 attack for each Bleed on the enemy.', { damage: 4 }), ['Deal 4', '+2 attack for each Bleed on the enemy.']);
  assert.deepEqual(said('A spell: 6 damage, you heal what it takes, and Expose for 2 turns. Very loud.', { damage: 6, spell: true, status: { exposed: 2 } }), ['Deal 6 / Expose 2 turns', 'You heal what it takes. Very loud.']);
  assert.deepEqual(said('Strike an enemy, +2 attack, and every other, −1 attack.', { damage: 8 }), ['Deal 8', 'Strike an enemy, +2 attack, and every other, −1 attack.'], 'a sentence it can’t read stays whole');
  assert.deepEqual(said('Heal 4, and 4 block.', { block: 4 }), ['Block 4', 'Heal 4.']);
  // Every line is word first, so two side by side read apart (Lunge: "Deal 4" and "Block 4", never "Deal 44 block").
  assert.deepEqual(said('Strike, and 3 block.', { damage: 4, block: 4 }), ['Deal 4 / Block 4', '']);
  assert.ok(aboutLines('Strike, and 3 block.', { damage: 4, block: 4 }).lines.every((l) => l.before.trim()), 'each line starts with its word');
  assert.deepEqual(said('Strike. Reach: a countering enemy can’t answer it.', { damage: 5, lethal: true }), ['Deal 5', 'Reach.']);
  assert.equal(aboutLines('Strike.', { damage: 5, lethal: true }).lines[0].lethal, true);
});

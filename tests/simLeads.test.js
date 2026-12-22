import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { hexDistance } from '../src/world/hex.js';
import { giveLead, leadsOf, knowsLore } from '../src/systems/leads.js';
import { STRATEGIES, createExplorer, battleChoice, sceneChoice } from '../tools/sim/policy.mjs';

const world = createWorld('everwake', 85);

test('the expedition bot follows a lead\'s trail signs to its hidden site and searches it', () => {
  const g = createGame(world);
  // A lead found at the sanctuary: its site lies 6 to 16 hexes off, hidden inside the circle marked on the map.
  const given = giveLead(g, 'tornPage', { at: world.sanctuary, poi: 'test', name: 'test' });
  assert.ok(given.placed);
  const lead = leadsOf(g)[0];
  for (const e of g.enemies.list) if (hexDistance(e.position, lead.at) <= 20) g.enemies.kill(e);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const explorer = createExplorer(STRATEGIES.greedy);
  let searched = false;
  for (let i = 0; i < 600 && !searched && g.expedition.status === 'active'; i++) {
    const action = g.battle ? battleChoice(g) : g.scene ? sceneChoice(g, { strategy: STRATEGIES.greedy }) : explorer.next(g);
    const r = turns.perform(g, action);
    assert.ok(r.ok, `refused: ${r.reason}`);
    if (r.events.some((e) => e.type === 'leadSearched')) searched = true;
    if (!g.battle && !g.scene) explorer.note(g, action, r);
  }
  assert.ok(searched, 'the site was found and searched');
  assert.ok(lead.done);
  // Its scene is played like any other: the page is read (a lore fragment, kept for good).
  for (let i = 0; i < 10 && g.scene; i++) turns.perform(g, sceneChoice(g, { strategy: STRATEGIES.greedy }));
  assert.ok(knowsLore(g, 'tornPage'));
});

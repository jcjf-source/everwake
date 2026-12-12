/**
 * The pass, once opened, stays open: the land turning over (systems/landShift.js) never brings its warden back.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame } from '../src/core/game.js';
import { WORLD } from '../src/data/expeditionTuning.js';
import { POI_TYPES } from '../src/data/pois.js';
import { turnLand, turnsOver } from '../src/systems/landShift.js';
import { isPassOpen } from '../src/systems/relics.js';

test('an opened pass never turns over, whichever of its scenes the site holds', () => {
  const game = createGame(createWorld('sim-5', WORLD.radius));
  const poi = game.world.poiAt(game.world.pass.at);
  for (const id of [POI_TYPES.pass.event, 'stairOpen']) {
    game.changes.resetPoi(poi);
    // As systems/sites.js leaves it: the scene noted when first looked at, the site spent when the warden fell.
    game.changes.recordSiteEvent(poi, id, 1);
    game.changes.recordPoiUse(poi, poi.uses);
    assert.ok(isPassOpen(game));
    for (let number = 2; number <= 200; number++) {
      assert.equal(turnsOver(game, poi, id, number), false, `${id}, expedition ${number}`);
      assert.deepEqual(turnLand(game, number), []);
      assert.ok(isPassOpen(game), `still open on expedition ${number}`);
    }
  }
});

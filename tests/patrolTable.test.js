import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENTS } from '../src/data/events.js';
import { tellOfEvent } from '../src/systems/interior.js';
import { threatOfScene } from '../src/systems/interiorThreats.js';
import { buildModel, INTERIOR_MODEL_KEYS } from '../src/render/figureModels.js';
import { interiorFigures } from '../src/render/figurePlace.js';
import { ROOM_KINDS } from '../src/render/interiorRuins.js';
import { ruinInterior } from '../src/world/interiorGen.js';
import { FOG } from '../src/world/mapMemory.js';

test('the map in the guardroom is a table and never a beast, even with “guard” in its hint', () => {
  const id = 'ruinsTowerStair';
  const event = EVENTS.byId[id];
  const tell = tellOfEvent(id, { kind: 'ruin' });
  assert.match(event.hint, /guardroom/);
  assert.equal(ROOM_KINDS[tell].name, 'guardroom');
  assert.equal(threatOfScene(id, { kind: 'ruin' }), null);
  const site = { q: -41, r: 17 };
  const layout = ruinInterior(12, site, 2, { ring: [1, 3], great: false });
  const seen = (opened, state) => interiorFigures({
    layout, site, chambers: [{ ...layout.chambers[0], opened, tell }],
  }, { groundY: () => 0, stateAt: () => state }).filter((f) => f.key === 'patrolTable');
  assert.equal(seen(false, FOG.UNKNOWN).length, 0);
  const [ready] = seen(false, FOG.VISIBLE);
  assert.ok(ready?.light);
  assert.ok(seen(true, FOG.VISIBLE)[0].lit < ready.lit);
  assert.ok(INTERIOR_MODEL_KEYS.includes(ready.key));
  const table = buildModel(ready.key);
  table.computeBoundingBox();
  assert.ok(table.boundingBox.min.y > -0.0001);
  assert.ok(table.attributes.position.array.every(Number.isFinite));
});

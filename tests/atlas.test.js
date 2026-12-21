import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame } from '../src/core/game.js';
import { DIRECTIONS, hexKey, hexesInRange } from '../src/world/hex.js';
import { keepersOf, isSealedAt, sealsRemaining } from '../src/systems/keepers.js';
import { atlasBrief, atlasLands, atlasPlaces, createTrail, placesIn, sealGuide } from '../src/ui/atlas.js';
import { chartHit, chartMarks, chartView } from '../src/render/atlasChart.js';
import { clearOf, layoutLabels, linesCross, markText } from '../src/render/mapMarks.js';
import { hexToScreen } from '../src/render/gridView.js';

const world = createWorld('everwake', 85);
const storage = () => {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  };
};

test('the atlas knows about public journeys and keeps undiscovered countries and sites hidden', () => {
  const game = createGame(world);
  const before = game.memory.serialize();
  const places = atlasPlaces(game);
  const lands = atlasLands(game);
  assert.equal(lands.length, 7);
  assert.deepEqual(lands.filter(Boolean).map((c) => c.id), ['greenwood']);
  assert.equal(lands.find((c) => c?.here).mapped, game.memory.knownCount);
  assert.deepEqual(places.filter((p) => p.kind === 'lair').map((p) => p.label), ['Greymane']);
  assert.equal(places.filter((p) => p.kind === 'keep').length, 3);
  assert.equal(places[0].kind, 'sanctuary');
  assert.ok(places.some((p) => p.kind === 'pass' && !p.mapped));
  assert.ok(places.every((p, i) => !i || p.distance >= places[i - 1].distance));
  assert.equal(new Set(places.map((p) => hexKey(p.at))).size, places.length);
  assert.ok(places.every((p) => game.memory.isKnown(p.at) || game.memory.isSighted(p.at)));
  assert.deepEqual(game.memory.serialize(), before);
});

test('a lead points to the search circle until the site is revealed', () => {
  const game = createGame(world);
  const lead = { id: 'tornPage', centre: { q: 3, r: 4 }, at: { q: 4, r: 4 }, revealed: false };
  game.zoneProgress.leads = [lead];
  const entry = () => atlasPlaces(game).find((p) => p.kind === 'lead');
  assert.deepEqual(entry().at, lead.centre);
  assert.ok(!entry().id.includes(hexKey(lead.at)));
  const trail = createTrail();
  trail.set(game, entry());
  lead.revealed = true;
  assert.deepEqual(trail.resolve(game).at, lead.at);
  lead.done = true;
  assert.equal(entry(), undefined);
  assert.equal(trail.resolve(game), null);
});

test('an attuned waystone is in the journey and among the sites; one only found is a site', () => {
  const game = createGame(world);
  const [near, far, hidden] = world.pois.filter((p) => p.type === 'waystone');
  game.memory.reveal(near, 1);
  game.memory.reveal(far, 1);
  const named = (tab, p) => placesIn(atlasPlaces(game), tab).find((x) => hexKey(x.at) === hexKey(p));
  assert.equal(named('journey', near), undefined);
  assert.equal(named('sites', near).type, 'Waystone');
  game.zoneProgress.attuned = [{ q: near.q, r: near.r }];
  for (const tab of ['journey', 'sites']) {
    assert.equal(named(tab, near).label, near.name);
    assert.equal(named(tab, near).type, 'Attuned');
    assert.equal(named(tab, hidden), undefined);
  }
  assert.equal(named('journey', far), undefined);
  assert.equal(new Set(placesIn(atlasPlaces(game), 'sites').map((p) => p.id)).size, placesIn(atlasPlaces(game), 'sites').length);
  // Tracked from either tab it is one place.
  const trail = createTrail();
  trail.set(game, named('sites', near));
  assert.equal(trail.resolve(game).id, named('journey', near).id);
});

test('the journey has every landmark, even under remains left on the same hex', () => {
  const game = createGame(world);
  const stone = world.pois.find((p) => p.type === 'waystone');
  const at = { q: stone.q, r: stone.r };
  game.memory.reveal(at, 1);
  game.zoneProgress.attuned = [at];
  game.zoneProgress.remains = [{ at, expedition: 1 }, { at: world.pass.at, expedition: 2 }];
  const journey = placesIn(atlasPlaces(game), 'journey');
  const kinds = (h) => journey.filter((p) => hexKey(p.at) === hexKey(h)).map((p) => p.kind).sort();
  assert.deepEqual(kinds(at), ['remains', 'waystone']);
  assert.deepEqual(kinds(world.pass.at), ['pass', 'remains']);
  for (const kind of ['sanctuary', 'pass', 'lair', 'waystone']) assert.ok(journey.some((p) => p.kind === kind), kind);
  assert.equal(journey.filter((p) => p.kind === 'keep').length, 3);
});

test('sealed countries point to living keepers and update after each victory', () => {
  const game = createGame(world);
  const needed = sealsRemaining(game);
  game.player.position = hexesInRange({ q: 0, r: 0 }, world.radius)
    .find((h) => needed.get(world.countryAt(h)) === 2 && world.isWalkable(h));
  const guide = () => sealGuide(game, atlasPlaces(game), atlasLands(game));
  const first = guide();
  assert.match(first.text, /Defeat 2 keepers/);
  assert.equal(isSealedAt(game, first.next.at), false);
  const trail = createTrail();
  trail.set(game, first.next);
  assert.equal(trail.resolve(game).id, first.next.id);
  const defeat = (p) => { keepersOf(game).find((k) => hexKey(k.site) === hexKey(p.at)).health = 0; };
  defeat(first.next);
  const second = guide();
  assert.match(second.text, /Defeat 1 keeper/);
  assert.notEqual(second.next.id, first.next.id);
  defeat(second.next);
  assert.equal(guide(), null);
  assert.equal(isSealedAt(game, game.player.position), false);
});

test('the journey responds to the seals actually broken', () => {
  const game = createGame(world);
  assert.match(atlasBrief(game), /Break 2 seals/);
  const [first, second, third] = keepersOf(game);
  first.health = second.health = 0;
  assert.match(atlasBrief(game), /last keeper/);
  assert.equal(atlasPlaces(game).filter((p) => p.kind === 'keep').length, 1);
  third.health = 0;
  assert.match(atlasBrief(game), /weakened/);
  assert.ok(!atlasPlaces(game).some((p) => p.kind === 'keep'));
});

test('the pass bearing reveals the Drowned Reach after victory and still leads to the stair', () => {
  const game = createGame(world);
  const trail = createTrail();
  const stair = atlasPlaces(game).find((p) => p.kind === 'pass');
  assert.equal(stair.label, 'The pass');
  assert.doesNotMatch(atlasBrief(game), /Drowned Reach/);
  trail.set(game, stair);
  game.changes.recordPoiUse(world.pass.at, 1);
  const destination = trail.resolve(game);
  assert.equal(destination.label, 'The Drowned Reach');
  assert.equal(destination.id, stair.id);
  assert.deepEqual(destination.at, world.pass.at);
  assert.match(atlasBrief(game), /Descend the cliff stair/);
});

test('the remaining keeper stays trackable after opening the pass', () => {
  const game = createGame(world);
  const [first, second, last] = keepersOf(game);
  first.health = second.health = 0;
  game.changes.recordPoiUse(world.pass.at, 1);
  assert.deepEqual(atlasPlaces(game).find((p) => p.kind === 'keep').at, last.site);
});

test('a bearing survives reload, takes no turn and clears on arrival', () => {
  const game = createGame(world);
  const saved = storage();
  const place = atlasPlaces(game).find((p) => p.kind === 'pass');
  createTrail(saved).set(game, place);
  const restored = createTrail(saved);
  assert.deepEqual(restored.resolve(game), place);
  assert.equal(restored.resolve({ world: { seed: 'another' } }), null);
  assert.equal(game.clock.turn, 0);
  assert.equal(game.memory.isKnown(place.at), false);
  game.player.position = place.at;
  assert.equal(restored.resolve(game), null);
  game.player.position = world.sanctuary;
  assert.equal(createTrail(saved).resolve(game), null);
});

test('a stored key cannot reveal a hidden, spent or otherwise invalid site', () => {
  const game = createGame(world);
  const saved = storage();
  const chest = world.pois.find((p) => p.type === 'chest' && !game.memory.isKnown(p) && !game.memory.isSighted(p));
  const id = 'chest/' + hexKey(chest);
  saved.setItem('everwake.bearing', JSON.stringify({ seed: world.seed, id }));
  assert.equal(createTrail(saved).resolve(game), null);
  assert.equal(saved.getItem('everwake.bearing'), null);
  game.memory.markSighted(chest);
  const place = atlasPlaces(game).find((p) => p.id === id);
  assert.equal(place.mapped, false);
  const trail = createTrail(saved);
  trail.set(game, place);
  game.changes.recordPoiUse(chest, chest.uses);
  assert.equal(trail.resolve(game), null);
  saved.setItem('everwake.bearing', '{');
  assert.equal(createTrail(saved).resolve(game), null);
});

test('a blocked storage area still allows in-session bearings', () => {
  const game = createGame(world);
  const blocked = () => { throw Error('unavailable'); };
  const trail = createTrail({ getItem: blocked, setItem: blocked, removeItem: blocked });
  const place = atlasPlaces(game).find((p) => p.kind === 'keep');
  trail.set(game, place);
  assert.deepEqual(trail.resolve(game), place);
  trail.set(game, null);
  assert.equal(trail.resolve(game), null);
});

test('the whole chart fits the six extreme hexes and the close chart fits search circles', () => {
  for (const [width, height] of [[295, 139], [372, 332], [516, 222], [815, 620]]) {
    const centre = { q: 13, r: -14 };
    const full = chartView({ realm: true, radius: 85 }, width, height);
    const close = chartView({ realm: false, known: [world.sanctuary], circles: [{ centre, radius: 3 }] }, width, height);
    assert.ok(close.size > full.size);
    for (const d of DIRECTIONS) {
      for (const p of [
        hexToScreen(full, { q: d.q * 85, r: d.r * 85 }),
        hexToScreen(close, { q: centre.q + d.q * 3, r: centre.r + d.r * 3 }),
      ]) assert.ok(p.x >= 20 && p.y >= 20 && p.x <= width - 20 && p.y <= height - 20);
    }
  }
});

test('touches prefer the nearest pin and can also select its caption', () => {
  const marks = [
    { x: 40, y: 60, place: 'first', caption: { x: 50, y: 90, w: 40 } },
    { x: 60, y: 60, place: 'second', caption: null },
  ];
  assert.equal(chartHit({ x: 55, y: 60 }, marks), 'second');
  assert.equal(chartHit({ x: 66, y: 91 }, marks), 'first');
  assert.equal(chartHit({ x: 100, y: 60 }, marks), null);
});

test('a small chart keeps place names, country names and the scale apart', () => {
  const rule = { x: 150, y: 160, w: 80, h: 24 };
  const [caption] = layoutLabels([{ x: 82, y: 160, inside: true }], [100], 300, 180, rule);
  assert.ok(caption && Math.abs(caption.y - rule.y) >= 23);
  const boxes = [rule, { ...caption, w: 108, h: 20 }];
  const name = { x: 150, y: 160 };
  const y = clearOf(boxes, name, 110, 16, 300, 180);
  assert.ok(y !== null && y < caption.y - 20);
  assert.equal(clearOf(boxes, name, 310, 16, 300, 180), null);
});

test('on a phone every landmark beyond the chart is named, with no name over another or over a mark', () => {
  const game = createGame(world);
  game.memory.reveal(world.sanctuary, 14);
  const stones = world.pois.filter((p) => p.type === 'waystone');
  game.zoneProgress.attuned = stones.slice(0, 3).map(({ q, r }) => ({ q, r }));
  const places = placesIn(atlasPlaces(game), 'journey');
  const known = game.memory.knownHexes();
  for (const [width, height] of [[330, 270], [358, 320], [450, 172], [800, 450]]) {
    const view = chartView({ realm: false, known, circles: [] }, width, height);
    for (const target of [null, ...places.filter((p) => p.distance)]) {
      const marks = chartMarks(view, width, height, { places, target, position: game.player.position });
      const widths = marks.map((m) => markText(m).length * 6.6);
      const labels = layoutLabels(marks, widths, width, height);
      const size = `${width}x${height}`;
      if (target) assert.equal(marks[0].place.id, target.id);
      assert.ok(marks.some((m) => !m.inside), size);
      marks.forEach((m, i) => {
        const a = labels[i];
        assert.ok(a, `${m.label} has a name at ${size}`);
        if (!m.inside) assert.match(markText(m), / · \d+$/);
        assert.ok(a.x - widths[i] / 2 >= 0 && a.x + widths[i] / 2 <= width && a.y >= 8 && a.y <= height - 8);
        marks.forEach((n, j) => {
          assert.ok(Math.abs(n.x - a.x) >= widths[i] / 2 + 12 || Math.abs(n.y - a.y) >= 18, `${m.label} is clear of ${n.label} at ${size}`);
          if (j <= i) return;
          assert.ok(Math.abs(labels[j].x - a.x) > (widths[i] + widths[j]) / 2 || Math.abs(labels[j].y - a.y) >= 16);
          if (!m.inside || !n.inside) assert.ok(Math.hypot(n.x - m.x, n.y - m.y) >= 24, `${m.label} and ${n.label} stand apart at ${size}`);
        });
      });
    }
  }
});

test('where a chart has no room for every name, the tracked, the pass and the sanctuary keep theirs', () => {
  const at = (q, r) => ({ q, r });
  const place = (kind, q, distance) => ({ id: kind + q, at: at(q, 0), kind, label: 'A landmark', group: 'journey', distance });
  const places = [place('lair', 70, 70), place('lair', 71, 71), place('sanctuary', 72, 72), place('pass', 73, 73), place('keep', 74, 74)];
  const view = { originX: 30, originY: 60, size: 4 };
  const marks = chartMarks(view, 180, 110, { places, target: places[4], position: at(0, 0) });
  assert.deepEqual(marks.map((m) => m.kind), ['keep', 'player', 'pass', 'sanctuary', 'lair', 'lair']);
  const named = layoutLabels(marks, marks.map(() => 90), 180, 110).map(Boolean);
  assert.deepEqual(named, [true, true, true, true, false, false]);
});

test('where sites crowd, the nearest is a pin and the rest are dots; a landmark is always a pin', () => {
  const at = (q, r) => ({ q, r });
  const site = (id, q, r) => ({ id, at: at(q, r), kind: 'chest', label: id, group: 'sites', distance: Math.max(Math.abs(q), Math.abs(r)) });
  const places = [site('near', 8, 0), site('beside', 9, 0), site('far', 0, 12), { ...site('stone', 8, 1), kind: 'waystone', group: 'journey' }];
  const view = { width: 400, height: 300, size: 4, originX: 200, originY: 150 };
  const marks = chartMarks(view, 400, 300, { places, target: null, position: at(0, 0) });
  const dots = marks.filter((m) => m.dot).map((m) => m.place.id);
  assert.deepEqual(dots, ['near', 'beside'], 'both stand on the waystone’s pin');
  const tracked = chartMarks(view, 400, 300, { places, target: places[1], position: at(0, 0) });
  assert.equal(tracked.find((m) => m.place.id === 'beside').dot, false, 'what is tracked is never a dot');
  assert.ok(layoutLabels(marks, marks.map(() => 40), 400, 300).every((p, i) => !marks[i].dot || p === null), 'a dot has no name');
});

test('the lines that tie names to their pins are told apart: crossing or not', () => {
  const line = (x1, y1, x2, y2) => ({ x1, y1, x2, y2 });
  assert.equal(linesCross(line(0, 0, 10, 10), line(0, 10, 10, 0)), true);
  assert.equal(linesCross(line(0, 0, 10, 10), line(20, 0, 30, 10)), false);
  assert.equal(linesCross(line(0, 0, 10, 0), line(0, 5, 10, 5)), false);
});

test('an arrow with no room for its name says its distance alone', () => {
  const marks = [{ x: 24, y: 40, inside: false, label: 'A long name', distance: 143 }];
  const [at] = layoutLabels(marks, [300], 120, 80, null, [20]);
  assert.equal(at?.short, true);
  assert.equal(layoutLabels(marks, [300], 120, 80)[0], null);
});

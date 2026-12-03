/**
 * The journal's agenda (ui/journalAgenda.js): the places known and not yet done with, nearest first.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agendaOf, agendaHeading, agendaMore, AGENDA_LIMIT } from '../src/ui/journalAgenda.js';

const place = (q, r, type, name, more = {}) => ({ at: { q, r }, poi: { q, r, type, name }, left: 1, ...more });
const here = { q: 0, r: 0 };

test('places with something left are listed nearest first, with the way to each', () => {
  const a = agendaOf([
    place(10, 0, 'ruins', 'Broken chapel'),
    place(0, 3, 'cave', 'Mountain cleft'),
    place(-2, 0, 'chest', 'Mossy strongbox'),
  ], here);
  assert.deepEqual(a.rows.map((r) => r.name), ['Mossy strongbox (chest)', 'Mountain cleft (cave)', 'Broken chapel (ruins)']);
  assert.equal(a.rows[0].where, '2 hexes to the west');
  assert.equal(a.rows[1].where, '3 hexes to the south-east');
  assert.equal(a.rows[0].distance, 2);
  assert.deepEqual(a.rows[0].at, { q: -2, r: 0 });
  assert.equal(a.more, 0);
});

test('a place with nothing left, an attuned waystone and a hex with no place are left out', () => {
  const a = agendaOf([
    place(1, 0, 'ruins', 'Old waystation', { left: 0 }),
    place(2, 0, 'waystone', 'Old waystone', { attuned: true }),
    place(3, 0, 'waystone', 'Far waystone', { attuned: false }),
    null,
  ], here);
  assert.deepEqual(a.rows.map((r) => r.name), ['Far waystone (waystone)']);
});

test('a held place says so', () => {
  const a = agendaOf([
    place(1, 0, 'ruins', 'Old waystation', { guard: { type: 'skeleton' } }),
    place(4, 0, 'pass', 'The cliff stair', { held: true }),
    place(2, 0, 'camp', 'Abandoned camp', { held: false }),
  ], here);
  assert.deepEqual(a.rows.map((r) => r.note), ['guarded', '', 'guarded']);
});

test('only the nearest few are shown; the rest are counted', () => {
  const many = Array.from({ length: AGENDA_LIMIT + 3 }, (_, i) => place(i + 1, 0, 'ruins', `Ruin ${i + 1}`));
  const a = agendaOf(many.reverse(), here);
  assert.equal(a.rows.length, AGENDA_LIMIT);
  assert.equal(a.rows[0].distance, 1);
  assert.equal(a.more, 3);
  assert.equal(agendaHeading(a), `Still to search · ${AGENDA_LIMIT + 3}`);
  assert.equal(agendaMore(a), 'and 3 more, farther off');
  assert.equal(agendaMore({ rows: [], more: 0 }), '');
  assert.deepEqual(agendaOf([], here), { rows: [], more: 0 });
});

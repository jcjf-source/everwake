import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { EVENTS } from '../src/data/events.js';
import { COUNTRY_EVENTS } from '../src/data/events/countries.js';
import { LAIR_EVENTS } from '../src/data/events/lairs.js';
import { LOOKOUT_EVENTS } from '../src/data/events/lookouts.js';
import { COUNTRIES, COUNTRY_IDS } from '../src/data/countries.js';
import { WORLD } from '../src/data/expeditionTuning.js';
import { eventCandidates } from '../src/systems/events.js';
import { canLeaveBe, siteEventOf, unappliedEffects } from '../src/systems/sites.js';
import { COUNTRY_AIR, SKIES, skyOf } from '../src/render/sceneArt.js';
import { EVENT_BANNER_IMAGES, SHARED_BANNERS, eventBannerImage, siteBannerImage } from '../src/ui/sceneBanner.js';
import { createGame } from '../src/core/game.js';
import { createWorld } from '../src/world/world.js';

const ALL = [...COUNTRY_EVENTS, ...LAIR_EVENTS, ...LOOKOUT_EVENTS];
const effects = (d) => d.options.flatMap((o) => o.outcomes.flatMap((out) => out.effects));
const fightsWith = (d, type) => effects(d).some((e) => e.battle?.enemies.includes(type));

test('the countries’ scenes use playable effects, offer choices outside the Wolf Stones, and fit a phone', () => {
  for (const d of ALL) {
    assert.deepEqual(unappliedEffects(d), [], d.id);
    if (d.id === 'lairWolfStones') assert.equal(d.options.length, 1);
    else assert.ok(d.options.length >= 2 && d.options.length <= 4, `${d.id}: two to four options`);
    assert.ok(d.text.length <= 270, `${d.id}: text of ${d.text.length}`);
    assert.ok(!/['"]/.test([d.title, d.hint, d.text].join('')), `${d.id}: curly quotes`);
    for (const o of d.options) {
      assert.ok(o.label.length <= 36, `${d.id}: “${o.label}” is ${o.label.length} long`);
      for (const out of o.outcomes) assert.ok((out.text ?? '').length <= 215 && !/['"]/.test(out.text ?? ''), `${d.id}: ${o.label}: ${out.text?.length}`);
    }
  }
});

test('each country tells its own stories, on the way and at its sites, and only there', () => {
  for (const c of COUNTRIES) {
    const own = COUNTRY_EVENTS.filter((d) => d.countries.includes(c.id));
    const travel = own.filter((d) => d.sites[0] === 'travel');
    const sites = own.filter((d) => d.sites[0] !== 'travel');
    if (c.tier === 'inner') assert.ok(own.length >= 2, c.id);
    else {
      assert.ok(travel.length >= 4, `${c.id}: ${travel.length} on the way`);
      assert.ok(sites.length >= 2, `${c.id}: ${sites.length} at sites`);
      assert.ok(own.filter((d) => fightsWith(d, c.beast)).length >= 3, `${c.id}: its beast can be fought`);
    }
    for (const d of own) {
      assert.ok(d.tiers.includes(c.tier), d.id);
      const at = (country) => eventCandidates(EVENTS, { site: d.sites[0], tier: c.tier, wake: d.minWake ?? 0, expedition: 9, country }).some((x) => x.id === d.id);
      assert.deepEqual(COUNTRY_IDS.filter(at), [c.id], d.id);
    }
  }
});

test('every lair has its own country’s scene, whatever its tier and the Wake, and every lookout can be climbed', () => {
  for (const c of COUNTRIES) for (const tier of ['inner', 'mid', 'deep']) for (const wake of [0, 130]) {
    const fits = eventCandidates(EVENTS, { site: 'lair', tier, wake, country: c.id });
    assert.ok(fits.length >= 1 && fits.every((d) => d.countries.join() === c.id), `${c.id} ${tier}`);
  }
  assert.ok(LOOKOUT_EVENTS.length >= 4);
  for (const d of LOOKOUT_EVENTS) assert.ok(d.options.some((o) => !o.requires && o.outcomes.every((out) => out.effects.some((e) => e.reveal >= 10))), d.id);
  const world = createWorld('everwake', WORLD.radius);
  const game = createGame(world);
  assert.equal(world.lairs.length, COUNTRIES.length);
  for (const p of world.lairs) {
    const id = siteEventOf(game, p);
    assert.deepEqual(EVENTS.byId[id].countries, [p.country]);
    assert.equal(canLeaveBe(game, { id, at: p, step: 0 }), p.country !== 'greenwood', id);
  }
  for (const d of LAIR_EVENTS) {
    const img = eventBannerImage(d.id);
    assert.ok(img && existsSync(new URL(img)), `${d.id} has its own illustration`);
  }
  const lairFallback = siteBannerImage('lair');
  assert.ok(lairFallback && existsSync(new URL(lairFallback)), 'generic lair fallback banner exists');
});

test('a scene’s sky leans to its country, and still shows the Wake', () => {
  assert.deepEqual(Object.keys(COUNTRY_AIR).sort(), COUNTRIES.filter((c) => c.tier !== 'inner').map((c) => c.id).sort());
  assert.equal(skyOf({ band: 1, country: 'greenwood' }), SKIES[1]);
  assert.equal(skyOf({ band: 1 }), SKIES[1]);
  for (const country of Object.keys(COUNTRY_AIR)) {
    assert.notDeepEqual(skyOf({ band: 0, country }).low, SKIES[0].low);
    assert.notDeepEqual(skyOf({ band: 4, country }).low, skyOf({ band: 0, country }).low);
  }
});

test('a picture shared with another event is a real one, for a real event with none of its own', () => {
  for (const [id, other] of Object.entries(SHARED_BANNERS)) {
    assert.ok(EVENTS.byId[id] && !EVENT_BANNER_IMAGES[id], id);
    assert.ok(EVENT_BANNER_IMAGES[other] && eventBannerImage(id).endsWith(EVENT_BANNER_IMAGES[other]), other);
  }
  assert.equal(eventBannerImage('ashWarmGround'), null);
});

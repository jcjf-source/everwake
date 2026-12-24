/** Exercise the open stair using an old unlock and a real, isolated browser
 * save. node tools/browser/check-descent.mjs [screenshotDirectory] */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { createGame, createTurnSystem } from '../../src/core/game.js';
import { WORLD } from '../../src/data/expeditionTuning.js';
import { createWorld } from '../../src/world/world.js';
import { createCombatReactions } from '../../src/systems/battleFlow.js';
import { keepersOf } from '../../src/systems/keepers.js';
import { SAVE_VERSION, serializeGame } from '../../src/systems/persistence.js';
import { SAVE_KEY } from '../../src/systems/saveSlot.js';
import { patchHealth } from '../../tests/helpers/battle.js';
import { singleWorldSave } from '../../tests/helpers/saves.js';

const game = createGame(createWorld('everwake', WORLD.radius));
const pass = game.world.pass;
game.player.position = { ...pass.foot };
game.memory.observe(pass.foot, 4);
game.changes.recordPoiUse(pass.at, 1);

// Enter through the real site and leave the last blow for the browser.
// A fabricated stairOpen save would miss the reward panels entirely.
function lastBlow() {
  const fight = createGame(game.world);
  fight.player.position = { ...pass.foot };
  fight.memory.observe(pass.foot, 4);
  for (const keeper of keepersOf(fight)) fight.enemies.kill(keeper);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  assert.ok(turns.perform(fight, { type: 'interact', at: pass.at }).ok);
  assert.ok(turns.perform(fight, { type: 'eventChoose', option: 0 }).ok);
  patchHealth(fight, data => { data.enemies[0].health = 1; });
  return serializeGame(fight);
}

const s = await startSession({ reach: true });
const { ev, click, until, frame, send } = s;
const shot = async (name) => {
  if (process.argv[2]) await s.screenshot(join(process.argv[2], 'descent-' + name + '.png'));
};
const open = () => ev('!!document.querySelector("#descent[open] #descent-walk:enabled")');
const shown = async selector => {
  assert.ok(await until(() => ev(`!!document.querySelector(${JSON.stringify(selector)})?.offsetWidth`), 15000), selector);
};
const clear = () => ev('!!document.querySelector("#descent[data-clear]")');
const song = () => ev(`document.querySelector('#music-list [data-playing] .music-list__text')?.firstChild.textContent`);
const key = key => send('Input.dispatchKeyEvent', { type: 'keyDown', key });
const currentSave = () => ev(`JSON.parse(localStorage.getItem('${SAVE_KEY}'))`);
const url = s.appUrl + '?seed=everwake&all=1';
const landing = () => ev(`JSON.parse(localStorage.getItem('${SAVE_KEY}')).scene?.landing`);

async function visitHarbour(name) {
  const before = await currentSave();
  await shown('#descent-harbour');
  await click('#descent-harbour');
  const crossed = async zone => (await currentSave()).activeZone === zone && await ev('!document.querySelector("#crossing-veil[open]")');
  assert.ok(await until(() => crossed('drownedReach'), 18000), 'arrived at the harbour');
  await shown('#home-estimate:enabled');
  assert.equal(await ev('document.querySelector("#home-estimate").textContent'), 'Back to the pass');
  assert.ok(!(await open()));
  const saved = await currentSave();
  assert.equal(saved.scene, null);
  assert.equal(saved.clock.turn, before.clock.turn);
  assert.deepEqual(saved.zones.firstLand.position, before.zones.firstLand.position);
  await frame();
  await shot(name + '-harbour');
  await click('#map-button');
  await shown('#atlas-list .journal-agenda__name');
  await s.settleDialog('#map-dialog');
  assert.match(await ev('document.querySelector("#atlas-list").textContent'), /Harbour/);
  assert.equal(await ev('document.querySelector("#atlas-country").textContent'), 'The Drowned Reach');
  await click('#atlas-tab-lands');
  await shown('#atlas-list .atlas__land');
  assert.match(await ev('document.querySelector("#atlas-list").textContent'), /Lantern Isle/);
  await shot(name + '-chart');
  await click('#map-close');
  await s.settleDialog('#map-dialog');
  await click('.hud-button--gather');
  const gathered = await currentSave();
  assert.equal(gathered.zones.drownedReach.changes.gathered.length, 1);
  assert.ok(gathered.player.inventory.items.wood > 0);
  await s.openSave(SAVE_KEY, gathered, { url });
  await shown('#home-estimate:enabled');
  await click('#home-estimate');
  assert.ok(await until(() => crossed('firstLand'), 18000), 'back at the pass after reload');
  const returned = await currentSave();
  assert.deepEqual(returned.zones.drownedReach, gathered.zones.drownedReach);
  assert.equal(returned.player.inventory.items.wood, gathered.player.inventory.items.wood);
  assert.deepEqual(returned.zones.firstLand.position, before.zones.firstLand.position);
  assert.equal(returned.expedition.status, 'active');
  await s.openSave(SAVE_KEY, returned, { url });
  assert.match(await ev('document.querySelector("#place-action").textContent'), /Descend stair/);
}

try {
  await s.setViewport(VIEWPORTS[0]);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await s.openSave(SAVE_KEY, singleWorldSave(serializeGame(game)), { url });
  await shot('outside');
  await click('#map-button');
  await shown('#atlas-list [data-track^="pass/"]');
  assert.match(await ev(`document.querySelector('#atlas-list [data-track^="pass/"]').textContent`), /The Drowned Reach/);
  await click('#map-close');
  assert.match(await ev('document.querySelector("#place-action").textContent'), /Descend stair/);
  await click('#place-action button');
  assert.ok(await until(open), 'the old pass opens straight onto the walk');
  for (let i = 0; i <= 4; ++i) {
    if (i) {
      await click('#descent-walk');
      assert.equal(await landing(), i);
    }
    assert.equal(await ev('document.querySelector("#descent-harbour").hidden'), i < 4);
    if (i === 2) {
      const saved = await currentSave();
      assert.equal(saved.version, SAVE_VERSION);
      assert.deepEqual(saved.zones.firstLand.position, pass.foot);
      await s.openSave(SAVE_KEY, saved, { url });
      assert.ok(await until(open), 'reload midway resumes inside the stair');
      assert.equal(await landing(), i);
    }
    await frame();
    await shot(String(i));
  }
  assert.equal(await ev('document.querySelector("#descent-title").textContent'), 'The Drowned Reach');
  await key('h');
  assert.ok(await clear(), 'H hides the interface at the overlook');
  await frame();
  await shot('overlook');
  await s.mouse('mousePressed', 730, 360, { clickCount: 1 });
  await s.mouse('mouseMoved', 340, 360, { buttons: 1 });
  await s.mouse('mouseReleased', 340, 360, { clickCount: 1 });
  assert.ok(await clear(), 'a drag leaves the interface alone');
  await key('Home');
  await key('Tab');
  assert.ok(!(await clear()), 'Tab restores the exits');
  assert.equal(await ev('document.activeElement.id'), 'descent-back');
  await s.setViewport(VIEWPORTS[2]);
  await frame();
  await shot('portrait');
  await s.tap(188, 374, true);
  assert.ok(await clear(), 'tapping the view hides the interface');
  await s.tap(188, 374, true);
  assert.ok(!(await clear()), 'tapping again restores it');
  await key('ArrowLeft');
  await frame();
  await shot('look');
  await visitHarbour('cleared');
  assert.ok(!(await open()));
  await click('#place-action button');
  assert.ok(await until(open));
  await shot('portrait-start');
  await click('#descent-back');
  assert.ok(!(await open()));
  await click('#place-action button');
  assert.ok(await until(open));
  for (let i=0; i<4; ++i) await click('#descent-walk');
  await click('#descent-home');
  assert.ok(await until(() => ev(`JSON.parse(localStorage.getItem('${SAVE_KEY}')).expedition.status === 'ended'`)), 'safe return');

  // Win the battle using the normal game settings, with first-time hints on.
  await s.setViewport(VIEWPORTS[0]);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await s.openSave(SAVE_KEY, singleWorldSave(lastBlow()));
  await shown('#battle-dialog[open]:not(.is-boss-intro) .battle-enemy');
  await click('#battle-bar .battle-act--attack');
  await shown('#spoils-dialog[open][data-kind="gear"][data-state="ready"]');
  await click('#spoils-take');
  await shown('#event-dialog[open][data-stage="pick"] #event-options [data-option="0"]');
  await click('#event-options [data-option="0"]');
  await shown('#spoils-dialog[open][data-kind="relic"][data-state="ready"]');
  assert.match(await ev('document.querySelector("#spoils-title").textContent'), /Warden.s Seal/);
  await click('#spoils-take');
  await shown('#event-dialog[open][data-stage="choose"]:not([data-intro])');
  assert.equal((await currentSave()).scene.id, 'stairOpen');
  assert.equal(await song(), "The Bell’s Last Chime", 'the victory music lasts through the rewards');
  assert.equal(await ev('!!document.querySelector("#event-dialog .hint")?.offsetWidth'), false);
  await s.wait(350);
  await shot('choice');
  await click('#event-options [data-option="0"]');
  assert.ok(await until(open), 'the Warden follow-up hands off to the walk');
  assert.equal(await song(), 'Awakening of the Deep', 'the main menu theme starts on the stair');
  assert.equal(await ev('!!document.querySelector("#descent .hint")?.offsetWidth'), false);
  await click('#descent-walk');
  await s.wait(1000);
  await click('#descent-walk');
  assert.equal(await ev('document.querySelector("#descent-walk").textContent'), 'Walk on');
  await click('#descent-walk');
  assert.ok(await until(() => ev('document.querySelector("#descent").hasAttribute("data-end")'), 200000, 500), 'continuous walk reaches the cliff');
  assert.equal(await landing(), 4);
  assert.equal(await ev('document.querySelector("#descent canvas").style.opacity'), '', 'live WebGL reaches the overlook');
  await s.wait(2500);
  assert.equal(await song(), 'Awakening of the Deep', 'the theme continues at the overlook');
  await shot('motion');
  assert.deepEqual(s.logs.filter(l => /EXC |LOG error|Using still views|THREE.WebGLProgram/.test(l)), []);
  // A lost GPU context should leave the landing, its illustration and the exits usable.
  await ev('document.querySelector("#descent canvas").dispatchEvent(new Event("webglcontextlost", {cancelable:true}))');
  assert.match(await ev('document.querySelector("#descent").style.backgroundImage'), /descent\/4\.webp/);
  await s.setViewport(VIEWPORTS[2]);
  await frame();
  assert.match(await ev('document.querySelector("#descent").style.backgroundImage'), /descent\/4-portrait\.webp/);
  assert.ok(await ev(`(async () => {
    const img = new Image();
    img.src = document.querySelector('#descent').style.backgroundImage.slice(5,-2);
    await img.decode();
    return img.naturalHeight > img.naturalWidth;
  })()`));
  await shot('fallback');
  await s.setViewport(VIEWPORTS[0]);
  await visitHarbour('victory');
  await s.setViewport(VIEWPORTS[2]);
  assert.ok(!(await open()));
  assert.notEqual(await song(), 'Awakening of the Deep', 'leaving restores the map music');

  // Reopen the same WebGL canvas at every tier. The first frame must be
  // usable on its own (reduced motion), even after a reflection pass.
  const water = await ev(`(async () => {
    const { createStairView } = await import('/src/render/stairView.js');
    const { qualityProfile } = await import('/src/core/quality.js');
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;inset:0;width:640px;height:360px';
    document.body.append(canvas);
    const difference = (a,b) => {
      let sum = 0;
      for (let i=0; i<a.length; ++i) sum += Math.abs(a[i]-b[i]);
      return sum/a.length;
    };
    const results = [];
    for (const tier of ['high', 'low', 'balanced']) {
      const view = createStairView(canvas, { ...qualityProfile(tier), glMaxDpr: 1 });
      const gl = canvas.getContext('webgl2');
      const sample = time => {
        view.draw(1,time,false);
        const pixels = new Uint8Array(640*95*4);
        gl.readPixels(0,75,640,95,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return pixels;
      };
      const first = sample(0);
      results.push({ tier, repeat: difference(first,sample(0)), motion: difference(first,sample(2)), error: gl.getError() });
      view.dispose();
    }
    canvas.remove();
    return results;
  })()`);
  for (const { tier, repeat, motion, error } of water) {
    assert.equal(error, 0, tier + ' water renders without WebGL errors');
    assert.ok(repeat < 1, tier + ' preserves the still view on re-entry');
    assert.ok(motion > 2, tier + ' animates the surface');
  }

  // A direct preview should fill the screen, even on a device without WebGL.
  const before = await currentSave();
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `const originalContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : originalContext.call(this, type, ...args);
      };`,
  });
  await send('Page.navigate', { url: s.appUrl + 'tools/descent.html#overlook' });
  assert.ok(await until(open));
  assert.ok(await clear());
  assert.match(await ev('document.querySelector("#descent").style.backgroundImage'), /descent\/4-portrait\.webp/);
  const escape = () => send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await escape();
  await frame();
  assert.ok(await open(), 'the first Escape restores the controls');
  assert.ok(await ev('document.querySelector("#descent-harbour").hidden'), 'the scenery preview stays separate from the campaign');
  assert.ok(!(await clear()));
  await escape();
  assert.ok(await until(async () => !(await open())), 'the second Escape leaves the preview');
  assert.deepEqual(await currentSave(), before, 'the preview leaves the save intact');
  assert.deepEqual(s.logs.filter(l => /EXC |LOG error|THREE.WebGLProgram/.test(l)), []);
  console.log('The stair, harbour, reloads, both return routes and preview passed.');
} finally {
  if (s.logs.length) console.log(s.logs.slice(-12));
  await s.close();
}

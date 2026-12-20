import assert from 'node:assert/strict';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { createGame } from '../../src/core/game.js';
import { createWorld } from '../../src/world/world.js';
import { WORLD } from '../../src/data/expeditionTuning.js';
import { gearKey } from '../../src/data/items.js';
import { serializeGame } from '../../src/systems/persistence.js';
import { SAVE_KEY } from '../../src/systems/saveSlot.js';

const game = createGame(createWorld('everwake', WORLD.radius));
const shield = gearKey('kiteShield', ['ashen', 'lamplit']);
const stone = gearKey('emberStone', ['hallowed', 'wick']);
game.player.inventory.equipped.offhand = stone;
Object.assign(game.player.inventory.items, { [shield]: 1, [stone]: 1, ringMail: 1, haresFoot: 1, torch: 1 });
const s = await startSession({ serverPort: 8198 });
const { ev, until } = s;
try {
  for (const viewport of [VIEWPORTS[0], VIEWPORTS[2]]) {
    await s.setViewport(viewport);
    await s.openSave(SAVE_KEY, serializeGame(game));
    const press = async (sel) => {
      const xy = await ev(`(() => {
        const el = document.querySelector(${JSON.stringify(sel)});
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      })()`);
      assert.ok(xy, sel);
      await s.tap(...xy, viewport.mobile);
    };
    const pick = id => press(`[data-preview="${id}"]`);
    const shown = () => ev('!!document.querySelector(".pack-compare:not([hidden])")');
    const turn = () => ev(`JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)})).clock.turn`);
    const start = await turn();
    await press('#pack-button');
    assert.ok(await until(() => ev('document.querySelector("#pack-dialog").open'), 3000));
    await s.wait(350);
    await pick(shield);
    assert.ok(await shown());
    await s.wait(250);
    assert.ok(await ev(`(() => {
      const matches = (tile, rarity) => {
        const style = getComputedStyle(tile);
        const colour = style.getPropertyValue('--rarity-' + rarity).trim();
        const rgb = colour.slice(1).match(/../g).map(hex => parseInt(hex, 16)).join(', ');
        return tile.dataset.rarity === rarity && style.borderColor === 'rgb(' + rgb + ')' &&
          style.borderStyle === 'solid' && parseFloat(style.borderWidth) > 0;
      };
      const [worn, spare] = document.querySelectorAll('.pack-compare__pair > div');
      const equipped = document.querySelector('#pack-slots [data-slot="offhand"]');
      const stripe = tile => getComputedStyle(tile, '::before');
      return worn.dataset.rarity === 'epic' && spare.dataset.rarity === 'rare' &&
        [worn, spare].every(tile => stripe(tile).width === stripe(equipped).width &&
          stripe(tile).backgroundColor === getComputedStyle(tile.querySelector('.pack-plate__name')).color &&
          getComputedStyle(tile).borderStyle === 'none') &&
        stripe(worn).backgroundColor === stripe(equipped).backgroundColor &&
        getComputedStyle(worn).boxShadow === getComputedStyle(equipped).boxShadow &&
        matches(document.querySelector('#pack-spare .is-selected'), 'rare') &&
        matches(document.querySelector('#pack-spare [data-slot="armor"]'), 'common');
    })()`), 'Satchel icons and both comparison panels show their own rarity');
    if (process.argv.includes('--shots')) await s.screenshot('shots/satchel-' + viewport.w + '.png');
    assert.match(await ev('document.querySelector(".pack-compare").innerText'), /Hold Fast/);
    assert.ok(await ev(`[...document.querySelectorAll('.pack-compare button')].every(b=>{
      const r=b.getBoundingClientRect();return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight;
    })`));
    if (viewport.mobile) {
      await s.setViewport(VIEWPORTS[3]);
      await s.wait(350);
      assert.ok(await ev(`(() => {
        const b = document.querySelector('.pack-compare [data-index]');
        const r = b.getBoundingClientRect();
        return r.bottom <= innerHeight && b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      })()`), 'Equip is reachable after rotating to landscape');
      await s.setViewport(viewport);
      await s.wait(350);
    }
    await press('.pack-compare summary');
    await s.frame();
    assert.ok(await ev('document.querySelector(".pack-compare details").open'));
    await press('[data-cancel-preview]');
    assert.ok(!await shown());
    await pick('ringMail');
    await s.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await s.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    assert.ok(await until(async () => !await shown(), 1000));
    assert.ok(await ev('document.querySelector("#pack-dialog").open'));
    await pick(stone);
    assert.ok(await ev('document.querySelector(".pack-compare [data-index]").disabled'));
    await press('[data-cancel-preview]');
    await pick('haresFoot');
    assert.ok(await ev('!document.querySelector(".pack-compare__pair > div").hasAttribute("data-rarity")'));
    assert.match(await ev('document.querySelector(".pack-compare").innerText'), /Empty/);
    await press('[data-cancel-preview]');
    await pick(shield);
    assert.equal(await turn(), start);
    await press('.pack-compare [data-index]');
    assert.ok(await until(() => ev('document.querySelector("#pack-slots").innerText.includes("kite shield")'), 2500));
    assert.ok(!await shown());
    assert.match(await ev('document.querySelector("#pack-deck").innerText'), /Hold Fast/);
    assert.ok(await until(async () => await turn() === start + 1, 3000), 'Only equipping takes a turn');
    assert.deepEqual(s.logs.filter(line => line.startsWith('EXC')), []);
    console.log(viewport.name, 'passed');
  }
} finally {
  for (const line of s.logs.filter(line => line.startsWith('EXC'))) console.error(line);
  await s.close();
}

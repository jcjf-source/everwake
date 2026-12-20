/** Exercise the shared card controls inside a modal, including real touch events. */
import assert from 'node:assert/strict';
import { startSession, VIEWPORTS } from './cdp.mjs';

const session = await startSession({ serverPort: 8193 });
const { ev, send, tap, mouse, until, frame, setViewport } = session;
try {
  await setViewport(VIEWPORTS[0]);
  await send('Page.navigate', { url: session.appUrl });
  assert.ok(await until(() => ev('!!document.querySelector("#start-dialog")?.open'), 15000));
  assert.equal(await ev(`(async () => {
    const { createCardFace, markCardKeywords } = await import('/src/ui/cardFace.js');
    const { bindGlossary } = await import('/src/ui/cardGlossary.js');
    const dialog = document.createElement('dialog');
    document.body.append(dialog);
    const reward = document.createElement('button');
    reward.className = 'event-pick event-pick--card';
    const face = createCardFace({id:'attune', title:'Attune', cost:1, about:'Gain 1 Focus. Exhaust.', art:'trick'});
    reward.append(face);
    bindGlossary(reward, face);
    const row = document.createElement('div');
    row.innerHTML = '<span class="pack-row__headline">Burn 3. Exhaust.</span>';
    markCardKeywords(row);
    window.actions = 0;
    dialog.onpointerdown = dialog.onclick = () => window.actions++;
    dialog.append(reward);
    dialog.showModal();
    window.reward = reward;
    return row.querySelectorAll('.battle-card__kw').length;
  })()`), 2);
  const terms = () => ev(`[...document.querySelectorAll('.card-glossary strong')].map(s => s.textContent)`);
  const centre = (selector) => ev(`(() => {
    const r = reward.querySelector('${selector}').getBoundingClientRect();
    return [r.left + r.width/2, r.top + r.height/2];
  })()`);
  await ev('reward.before(document.createElement("button")); reward.previousSibling.focus()');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', windowsVirtualKeyCode: 9 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', windowsVirtualKeyCode: 9 });
  await frame();
  assert.equal(await ev('document.activeElement === reward'), true);
  assert.deepEqual(await terms(), ['Focus', 'Exhaust'], 'keyboard focus');
  await mouse('mouseMoved', ...await centre('.battle-card'));
  await mouse('mouseMoved', 1, 1);
  assert.deepEqual(await terms(), []);
  await mouse('mouseMoved', ...await centre('.battle-card'));
  assert.deepEqual(await terms(), ['Focus', 'Exhaust'], 'hover');
  await mouse('mouseMoved', 1, 1);
  await setViewport(VIEWPORTS[2]);
  await frame();
  const point = await centre('.card-info');
  await tap(...point, true);
  assert.ok(await until(async () => (await terms()).length === 2, 1500), 'touch opens glossary');
  assert.equal(await ev('window.actions'), 0);
  await tap(...point, true);
  assert.ok(await until(async () => !(await terms()).length, 1500), 'second tap closes glossary');
  assert.equal(await ev('window.actions'), 0);
  assert.ok(await ev(`(async () => {
    const { createBattleHand } = await import('/src/ui/battleHand.js');
    const dialog = reward.closest('dialog');
    dialog.onpointerdown = dialog.onclick = null;
    dialog.innerHTML = '<div class="battle-controls"></div><div class="battle-hand"></div>';
    dialog.style.cssText = 'width:95vw;height:90vh;padding:0';
    const layer = dialog.lastElementChild;
    const corner = dialog.firstElementChild;
    const hand = createBattleHand({ stage:dialog, layer, cornerL:corner, cornerR:corner, drawPile:corner },
      { canUse: () => true, onTap: () => window.actions++ }, { motion:false });
    hand.start();
    hand.sync([{index:0,card:'dodge',title:'Dodge',art:'trick',about:'Exhaust.',cost:2,enabled:true}]);
    window.reward = layer;
    return true;
  })()`));
  await frame();
  await tap(...await centre('.card-info'), true);
  assert.ok(await until(async () => (await terms())[0] === 'Exhaust', 1500), 'hand inspection');
  assert.equal(await ev('window.actions'), 0);
  await tap(...await centre('.battle-card'), true);
  assert.ok(await until(() => ev('window.actions === 1'), 1500), 'ordinary tap still plays');
  console.log('ok  keyboard, hover, touch, reward and hand action isolation and sanctuary text');
} finally {
  await session.close();
}

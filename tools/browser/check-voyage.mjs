import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';

const s = await startSession();
const { server, url } = await startReachPreview();
const shot = async name => {
  await s.wait(450);
  if (process.argv[2]) await s.screenshot(process.argv[2]+'/'+name+'.png');
};
const wait = expr => s.until(()=>s.ev(expr),25000);
const click = async id => assert.ok(await s.click('[data-order="'+id+'"]:enabled'),id);
async function open() {
  await s.send('Page.navigate',{url});
  assert.ok(await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')"));
  await s.settleDialog('#start-dialog');
  await shot('harbour');
  assert.ok(await s.click('.hud-button--sail'));
  assert.ok(await wait("!!document.querySelector('#voyage[open] [data-order]')"));
}
try {
  await s.setViewport(VIEWPORTS[0]);
  await open();
  await shot('dock');
  await click('oak');
  await shot('plot');
  await click('gulls');
  await shot('passage');
  await click('quiet');
  await shot('fight');
  await click('end');
  await shot('leak');
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await shot('phone');
  await click('repair');
  await click('guns');
  await shot('fire');
  await s.setViewport({...VIEWPORTS[3],dpr:1});
  await shot('side');
  console.log(await s.ev("document.querySelector('#voyage').innerText"));
} finally {
  console.log(s.logs.slice(-12));
  await s.close();
  server.close();
}

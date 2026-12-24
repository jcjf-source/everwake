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
async function tap(id) {
  const p = await s.ev(`(() => {
    const r = document.querySelector('[data-order="${id}"]:enabled')?.getBoundingClientRect();
    return r && [r.x+r.width/2,r.y+r.height/2];
  })()`);
  assert.ok(p,id);
  await s.tap(...p,true);
  await s.frame();
}
const phase = () => s.ev("document.querySelector('#voyage').dataset.phase");
const status = () => s.ev("document.querySelector('#voyage').innerText");
async function open() {
  await s.send('Page.navigate',{url});
  assert.ok(await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')"));
  await s.settleDialog('#start-dialog');
  await shot('harbour');
  assert.ok(await s.click('.hud-button--sail'));
  assert.ok(await wait("!!document.querySelector('#voyage[open].fleet [data-order]')"));
  assert.ok(await s.click('#voyage [data-tab=log]'));
  assert.ok(await s.click('#voyage [data-tab=record]'));
  assert.ok(await s.click('#voyage [data-trial]'));
  assert.ok(await wait("!!document.querySelector('#voyage[open]:not(.fleet) [data-order]')"));
}
try {
  await s.setViewport(VIEWPORTS[0]);
  await open();
  await shot('dock');
  await click('oak');
  await shot('plot');
  await click('gulls');
  await shot('course');
  await click('direct');
  await shot('passage');
  await click('quiet');
  await shot('fight');
  assert.ok(await s.click('#voyage header [data-help]'));
  assert.equal(await s.ev("document.querySelectorAll('#voyage [data-topic]').length"),3);
  assert.ok(await s.click('#voyage [data-practice=turn]'));
  assert.ok(await s.click('#voyage section [data-help]'));
  await click('end');
  await shot('leak');
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await shot('phone');
  assert.match(await status(),/Flooding/);
  await tap('repair');
  await tap('guns');
  await shot('fire');
  await s.setViewport({...VIEWPORTS[3],dpr:1});
  await shot('side');
  const mid = await status();
  assert.match(mid,/8 \/ 18/);
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await open();
  assert.equal(await status(),mid);
  await s.setViewport(VIEWPORTS[0]);
  for (const id of ['end','repair','left','guard','end','repair','guard','end',
    'turn','spear','guard','end','repair','spear']) await click(id);
  assert.equal(await phase(),'shore');
  await click('land');
  await shot('ashore');
  for (const id of ['walk','take','walk','harbour']) await click(id);
  assert.equal(await phase(),'report');
  assert.match(await status(),/Banked 6/);
  await click('again');
  await s.setViewport({...VIEWPORTS[2],dpr:2});
  for (const id of ['barb','crown']) await tap(id);
  await shot('phone-chart');
  for (const id of ['flank','wreck']) await tap(id);
  await shot('kraken');
  assert.equal(await phase(),'battle');
  await tap('guns');
  assert.match(await status(),/Powder risks a breach/);
  await shot('close');
  await tap('end');
  await tap('guns');
  assert.match(await status(),/Leviathan/);
  await shot('breach');
  await tap('cut');
  assert.equal(await phase(),'report');
  assert.match(await status(),/Banked 0/);
  assert.ok(await s.click('#voyage [data-close]'));
  await s.ev(`(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(name,...args) {
      if (name === 'webgl2' && this.closest('#voyage')) return null;
      return original.call(this,name,...args);
    };
  })()`);
  assert.ok(await s.click('.hud-button--sail'));
  assert.ok(await wait("!!document.querySelector('#voyage[open].fleet [data-order]')"));
  assert.ok(await s.click('#voyage [data-tab=log]'));
  assert.ok(await s.click('#voyage [data-tab=record]'));
  assert.ok(await s.click('#voyage [data-trial]'));
  assert.ok(await wait("!!document.querySelector('#voyage[open]:not(.fleet) [data-order]')"));
  await tap('again');
  await shot('canvas-sea');
  assert.equal(await phase(),'dock');
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Desktop, touch, saved combat, landfall, banking and a second voyage passed.');
} finally {
  console.log(s.logs.slice(-12));
  await s.close();
  server.close();
}

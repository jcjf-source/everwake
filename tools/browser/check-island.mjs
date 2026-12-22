/** Look across the beach, call for another landing party and walk to the sentry. */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { launchFixture } from '../sim/shoreFixtures.mjs';
import { serializeGame, parseSave } from '../../src/systems/persistence.js';

import { port } from '../../src/world/seaChart.js';
const {shore}=launchFixture();
const snapshot=g=>{
  const bytes=JSON.stringify(serializeGame(g));
  const res=parseSave(bytes);
  assert.ok(res.ok,res.error);
  return bytes;
};

const s=await startSession();
const {server,url}=await startReachPreview();
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),24000),expr);
const ship=()=>s.ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship");
const element=sel=>'document.querySelector('+JSON.stringify(sel)+')';
const shot=async label=>{
  await s.wait(340);
  if(process.argv[2]) await s.screenshot(process.argv[2]+'/island-'+label+'.png');
};
async function tap(sel,touch=false) {
  await s.ev(`${element(sel)}?.scrollIntoView({block:'nearest'})`);
  await s.frame();
  const point=await s.ev(`(()=>{
    const e=${element(sel)};
    if(!e || e.disabled) return null;
    const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    return [x,y,e.contains(document.elementFromPoint(x,y)),r.width,r.height];
  })()`);
  assert.ok(point?.[2] && point[3]>=34 && point[4]>=34,sel+' '+JSON.stringify(point));
  await s.tap(point[0],point[1],touch);
  await s.frame();
}
async function enter(save,touch=false) {
  if(save) await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(save)+")");
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail,#app[data-at-sea] [data-helm=deck]') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  await tap(await s.ev("!!document.querySelector('.hud-button--sail')")?'.hud-button--sail':'[data-helm=deck]',touch);
  await wait("!!document.querySelector('#voyage[open].fleet [data-order]')");
  await s.settleDialog('#voyage');
}
async function fit() {
  assert.ok(await s.ev("document.querySelector('#voyage').scrollWidth<=innerWidth+1"));
  assert.ok(await s.ev("!Array.from(document.querySelectorAll('.fleet-pages,.shore-guard,.shore-tactics')).some(e=>e.scrollWidth>e.clientWidth+1)"));
}

function beach(sea,level) {
  const g=shore(sea,1,level);
  g.player.position={...port(g.world,g.ship.shore).landing.land};
  g.memory.observe(g.player.position,g.memory.sight);
  return snapshot(g);
}
try {
  await s.setViewport(VIEWPORTS[0]);
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await enter(beach(5,4));
  await wait("!!document.querySelector('.shore-guard')");
  const saved=await ship();
  const name=()=>s.ev("document.querySelector('.shore-guard h2').textContent");
  assert.equal(await name(),'Bone marine');
  await fit();
  await shot('watch');
  for(const n of ['Grave pilot','Last Pallbearer']) {
    await tap('.shore-guard [data-step="1"]');
    assert.equal(await name(),n);
  }
  assert.deepEqual(await ship(),saved);
  await shot('chief');
  await tap('.shore-tactics summary');
  await shot('tactics');
  await tap('[data-order="party.hooks"]');
  assert.equal((await ship()).party,'hooks');
  assert.equal((await ship()).bank,saved.bank);
  assert.equal(await name(),'Last Pallbearer');
  assert.ok(await s.ev("document.querySelector('.shore-tactics').open"));
  await s.setViewport({...VIEWPORTS[2],w:320,h:640,dpr:1});
  await enter(null,true);
  await fit();
  await shot('phone');
  await tap('.shore-guard [data-step="-1"]',true);
  assert.equal(await name(),'Last Pallbearer');
  await tap('.shore-tactics summary',true);
  await fit();
  await tap('[data-order="party.lamps"]',true);
  assert.equal((await ship()).party,'lamps');
  await s.setViewport({...VIEWPORTS[3],dpr:1});
  await fit();
  await shot('side');
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await tap('[data-walk="1"]',true);
  await wait(`!!document.querySelector('#voyage[open] [data-order="site.1"]')`);
  assert.equal(await name(),'Bone marine');
  assert.ok(await s.ev(`!document.querySelector('.shore-tactics [data-order^="party."]')`));
  await shot('ready');
  await tap('[data-order="site.1"]',true);
  await wait("!!document.querySelector('#battle-dialog[open] [data-enemy=boneMarine]')");
  assert.equal((await ship()).party,'lamps');
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Inspected the Mourning Sea defenders, changed party at the beach and carried it into battle.');
} catch(e) {
  await shot('error');
  throw e;
} finally {
  console.log(s.logs.slice(-7));
  await s.close();
  server.close();
}

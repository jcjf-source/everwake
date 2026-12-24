/** Use saved campaigns for repeatable turns at the yard and on the islands. */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { launchFixture } from '../sim/shoreFixtures.mjs';
import { serializeGame, parseSave } from '../../src/systems/persistence.js';

const {shipyard}=launchFixture();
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
  if(process.argv[2]) await s.screenshot(process.argv[2]+'/landing-'+label+'.png');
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
  assert.ok(await s.ev("!Array.from(document.querySelectorAll('.fleet-pages,.launch-plan,.landing-role')).some(e=>e.scrollWidth>e.clientWidth+1)"));
}
try {
  await s.setViewport(VIEWPORTS[0]);
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await enter(snapshot(shipyard()));
  await tap('[data-tab=crew]');
  await tap('[data-tab=launch]');
  assert.ok(await s.ev("document.querySelector('.launch-book').getBoundingClientRect().left>innerWidth/2"));
  await shot('plan');
  await fit();
  const starting=(await ship()).bank;
  for(let i=1;i<=6;i++) {
    await tap('[data-order=launch]');
    assert.equal((await ship()).launch,i);
    if (i===3) await shot('benches');
  }
  assert.equal(starting-(await ship()).bank,228);
  await tap('[data-order="party.hooks"]');
  assert.equal((await ship()).party,'hooks');
  await s.setViewport({...VIEWPORTS[2],w:320,h:640,dpr:1});
  await enter(null,true);
  await tap('[data-tab=crew]',true);
  await tap('[data-tab=launch]',true);
  await wait("!!document.querySelector('.launch-book')");
  assert.equal((await ship()).shore,'harbour');
  assert.equal((await ship()).party,'hooks');
  await fit();
  assert.ok(await s.ev("document.querySelector('.fleet-pages').clientHeight>=225"));
  await shot('full');
  await tap('[data-order="party.lamps"]',true);
  assert.equal((await ship()).party,'lamps');
  await s.ev("document.querySelector('.landing-role.selected').scrollIntoView({block:'start'})");
  await shot('lamps');
  await fit();
  await tap('[data-order="party.shields"]',true);
  assert.equal((await ship()).party,'shields');
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Boarding launch, bench costs, reload and all three parties passed.');
} catch(e) {
  await shot('error');
  throw e;
} finally {
  console.log(s.logs.slice(-8));
  await s.close();
  server.close();
}

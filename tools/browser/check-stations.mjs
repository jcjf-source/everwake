/** Train a watch through the live yard, then call and resume orders
 * against an Eel in a disposable campaign. */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { openPage } from './shipPages.mjs';
import { startAtHarbour } from '../previewReach.js';
import { createTurnSystem } from '../../src/core/game.js';
import { serializeGame, parseSave } from '../../src/systems/persistence.js';
import { mastSight } from '../../src/world/campaign.js';
import { engageFleet, lanes } from '../../src/systems/naval.js';

function prepare(fight) {
  const g=startAtHarbour('red sail');
  const turns=createTurnSystem();
  const doIt=id=>assert.ok(turns.perform(g,{type:'fleet',id}).ok,id);
  doIt('commission');
  const ship=g.ship;
  ship.bank=400;
  for(const k of ['silks','point','point','felt','felt']) doIt('raise.'+k);
  if(fight) {
    for(const k of ['wheel','lines','felt']) doIt('train.'+k);
    doIt('cast');
    Object.assign(ship,{quarry:'pursuit',wake:78,storm:true});
    g.memory.observe(g.player.position,mastSight(ship));
    for(let i=1;i<100;i++) {
      const b=engageFleet(ship,'eel',i,0);
      if(b.enemy===b.pos && b.weak!==lanes(b)[2]) break;
    }
    ship.note='A Stormcaller closes in. Red lanes strike at round end.';
  }
  const save=serializeGame(g);
  const res=parseSave(JSON.stringify(save));
  assert.ok(res.ok,res.error);
  return JSON.stringify(save);
}

const port=prepare(false),atSea=prepare(true);
const s=await startSession();
const {server,url}=await startReachPreview();
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),24000),expr);
const ship=()=>s.ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship");
const element=sel=>'document.querySelector('+JSON.stringify(sel)+')';
const shot=async label=>{
  await s.wait(340);
  if(process.argv[2]) await s.screenshot(process.argv[2]+'/posts-'+label+'.png');
};
async function tap(sel,touch=false) {
  const point=await s.ev(`(()=>{
    const e=${element(sel)};
    if(!e || e.disabled) return null;
    e.scrollIntoView({block:'nearest'});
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
  assert.ok(await s.ev("!Array.from(document.querySelectorAll('.fleet-pages,.station-brief,.on-duty')).some(e=>e.scrollWidth>e.clientWidth+1)"));
}
try {
  await s.setViewport(VIEWPORTS[0]);
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await enter(port);
  await openPage(s,'systems',tap);
  await tap('.stations-link');
  await shot('train');
  await fit();
  const bank=(await ship()).bank;
  await tap('[data-order="train.wheel"]');
  await tap('[data-order="train.felt"]');
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await tap('[data-order="train.lines"]',true);
  const hired=await ship();
  assert.deepEqual(hired.stations.berths[0],['wheel','felt','lines']);
  assert.equal(hired.bank,bank-36-64-54);
  await shot('assigned');
  await fit();
  await s.setViewport(VIEWPORTS[0]);
  await enter(atSea);
  const start=await ship();
  await shot('sea');
  await tap('[data-post="station.wheel"]');
  await wait("!!document.querySelector('.station-brief[open]')");
  assert.match(await s.ev(element('.station-brief')+'.innerText'),/Bow to lane/);
  await shot('aim');
  for(const type of ['keyDown','keyUp'])
    await s.send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await wait("!document.querySelector('.station-brief')");
  assert.equal(await s.ev("document.activeElement.dataset.post"),'station.wheel');
  assert.deepEqual((await ship()).battle,start.battle);
  for (const [i,viewport] of [VIEWPORTS[2],VIEWPORTS[3],VIEWPORTS[4],{...VIEWPORTS[2],w:320,h:640}].entries()) {
    await s.setViewport({...viewport,dpr:1});
    await shot('size-'+i);
    await fit();
    await tap('[data-post="station.felt"]',true);
    await fit();
    await tap('[data-dismiss-post]',true);
    assert.deepEqual((await ship()).battle,start.battle);
  }
  await tap('[data-post="station.felt"]',true);
  await shot('hush');
  await tap('.station-brief [data-order="station.felt"]',true);
  const muffled=await ship();
  assert.ok(muffled.battle.muffled);
  assert.deepEqual(muffled.battle.called,['felt']);
  await enter(null,true);
  assert.deepEqual((await ship()).battle,muffled.battle);
  assert.match(await s.ev(element('[data-order="guns"]')+'.textContent'),/Quiet/);
  assert.equal(await s.ev("document.querySelectorAll('[data-post]:enabled').length"),0);
  await shot('quiet');
  await tap('[data-order="guns"]',true);
  const fired=await ship();
  assert.equal(fired.wake,start.wake);
  assert.equal(fired.battle.muffled,false);
  assert.ok(fired.battle.hp<start.battle.hp);
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Passed watch training, keyboard cancel, four touch layouts, quiet broadside and reload.');
} catch(e) {
  await shot('error');
  throw e;
} finally {
  console.log(s.logs.slice(-5));
  await s.close();
  server.close();
}

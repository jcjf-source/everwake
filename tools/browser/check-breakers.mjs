/** An approaching whitecap on the helm, a broken bow and Close Wake.
 * Use a disposable campaign and the game's save and order paths. */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { startAtHarbour } from '../previewReach.js';
import { createTurnSystem } from '../../src/core/game.js';
import { serializeGame, parseSave } from '../../src/systems/persistence.js';
import { mastSight } from '../../src/world/campaign.js';
import { engageFleet, incoming, lanes } from '../../src/systems/naval.js';

function squall(lethal=false) {
  const g=startAtHarbour('whitewater');
  const turns=createTurnSystem();
  for(const id of ['commission','cast']) assert.ok(turns.perform(g,{type:'fleet',id}).ok);
  const s=g.ship;
  Object.assign(s,{quarry:'pursuit',wake:78,storm:true,damage:[false,false,true]});
  if(lethal) {
    const m=g.world.chart.marks.find(m=>m.type==='hunt' && !m.sea);
    s.at=g.player.position=m.at;
    s.hull=3;
    s.cargo=9;
  }
  g.memory.observe(g.player.position,mastSight(s));
  for(let i=1;i<100;i++) {
    const b=engageFleet(s,'eel',i,0);
    if(b.breaker.lane===lanes(b)[0] && b.mark!==b.breaker.lane) break;
  }
  s.note='A Stormcaller closes in. Red lanes strike at round end.';
  return serializeGame(g);
}

const saved=squall();
const parsed=parseSave(JSON.stringify(saved));
assert.ok(parsed.ok,parsed.error);
const s=await startSession();
const {server,url}=await startReachPreview();
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),24000),expr);
const state=()=>s.ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship");
const shot=async label=>{
  await s.wait(380);
  if(process.argv[2]) await s.screenshot(process.argv[2]+'/wave-'+label+'.png');
};
async function tap(sel,touch=false) {
  const p=await s.ev(`(()=>{
    const e=document.querySelector(${JSON.stringify(sel)});
    if(!e || e.disabled) return null;
    e.scrollIntoView({block:'nearest'});
    const r=e.getBoundingClientRect();
    const x=r.left+r.width*.5,y=r.top+r.height*.5;
    return [x,y,e.contains(document.elementFromPoint(x,y)),r.width,r.height];
  })()`);
  assert.ok(p?.[2] && p[3]>=34 && p[4]>=34,sel+' '+JSON.stringify(p));
  await s.tap(p[0],p[1],touch);
  await s.frame();
}
async function enter(touch,section='.sea-breaker') {
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail,#app[data-at-sea] [data-helm=deck]') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  await tap(await s.ev("!!document.querySelector('.hud-button--sail')")?'.hud-button--sail':'[data-helm=deck]',touch);
  await wait("!!document.querySelector('#voyage[open].fleet "+section+"')");
  await s.settleDialog('#voyage');
}
async function read() {
  const ship=await state();
  const {loss,wave}=incoming(ship);
  assert.equal(await s.ev("document.querySelector('.sea-deck .crest')?.matches('.riding')"),wave.riding);
  const status=await s.ev("document.querySelector('.sea-context').innerText");
  assert.ok(status.includes(loss?'−'+loss+' hull':'Hull safe'),status);
  return ship;
}

async function layout() {
  const result=await s.ev(`(()=>{
    const covers=[...document.querySelectorAll('#voyage header button,.watch-commit button,.sea-orders > button,.sea-cards button,.sea-deck button')];
    return covers.filter(button=>{
      const r=button.getBoundingClientRect();
      const p=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      return r.x<0 || r.y<0 || r.right>innerWidth+.5 || r.bottom>innerHeight+.5 || !button.contains(p);
    }).map(e=>e.outerHTML.slice(0,130));
  })()`);
  assert.deepEqual(result,[]);
  assert.ok(await s.ev("document.querySelector('#voyage').scrollWidth<=innerWidth+1"));
}
async function practice(label,touch=false) {
  const before=await state();
  await tap('#voyage header [data-help]',touch);
  const guide='#voyage .captains-guide';
  assert.ok(await s.ev("!!document.querySelector('[data-topic=fight][aria-pressed=true]')"));
  assert.ok(await s.ev("document.querySelector('#voyage footer').inert"));
  const board=()=>s.ev("document.querySelector('.practice-sea').innerText");
  const lanes=await board();
  await tap('[data-practice=left]',touch);
  assert.notEqual(await board(),lanes);
  await tap('[data-practice=undo]',touch);
  assert.equal(await board(),lanes);
  await tap('[data-practice=guard]',touch);
  await shot('practice-'+label);
  for(const id of ['danger','helm','yard','fight']) {
    await tap(guide+' [data-topic='+id+']',touch);
    const bad=await s.ev(`Array.from(document.querySelectorAll('.captains-guide,.captains-guide article,.practice-keys,.practice-sea,.captains-guide nav')).filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.tagName+e.className)`);
    assert.deepEqual(bad,[]);
  }
  assert.equal(await board(),lanes);
  if(!touch) {
    for(const type of ['keyDown','keyUp']) await s.send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await s.frame();
  } else await tap(guide+' [data-help]',true);
  assert.ok(await s.ev("document.querySelector('#voyage').open && !document.querySelector('#voyage footer').inert"));
  assert.deepEqual((await state()).battle,before.battle);
}
try {
  await s.setViewport(VIEWPORTS[0]);
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(JSON.stringify(saved))+")");
  await enter(false);
  const start=await read();
  await shot('squall');
  await practice('wide');
  await layout();
  await tap('[data-order=mist]');
  const mist=await read();
  assert.equal(mist.battle.targets.length,0);
  assert.deepEqual(mist.battle.breaker,start.battle.breaker);
  await tap('[data-order=turn]');
  const turned=await read();
  assert.equal(incoming(turned).wave.riding,false);
  await shot('turn');
  await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await enter(true);
  assert.deepEqual((await read()).battle,turned.battle);
  await shot('phone');
  await layout();
  await tap('[data-order=fix2]',true);
  const repaired=await read();
  assert.equal(incoming(repaired).wave.riding,true);
  await shot('riding');
  for(const [i,v] of [VIEWPORTS[3],{...VIEWPORTS[2],w:320,h:640},VIEWPORTS[4]].entries()) {
    await s.setViewport({...v,dpr:1});
    await shot('touch-'+i);
    await practice('touch-'+i,true);
    await layout();
  }
  await tap('[data-order=end]',true);
  const next=await state();
  assert.equal(next.hull,repaired.hull-incoming(repaired).loss);
  assert.equal(next.battle.round,2);
  const lethal=squall(true);
  assert.ok(parseSave(JSON.stringify(lethal)).ok);
  await s.setViewport({...VIEWPORTS[2],w:320,h:640,dpr:1});
  await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(JSON.stringify(lethal))+")");
  await enter(true);
  const wounded=await read();
  const fatal=incoming(wounded);
  assert.ok(fatal.loss>=wounded.hull);
  await tap('[data-order=end]',true);
  await wait("!!document.querySelector('#voyage .last-watch[open]')");
  const docked=await state();
  assert.equal(docked.lastWatch.hull,3);
  assert.ok(docked.hull>wounded.hull);
  assert.equal(docked.flotsam.cargo,5);
  await enter(true,'.last-watch');
  assert.deepEqual((await state()).lastWatch,docked.lastWatch);
  assert.ok(await s.ev("document.querySelector('.last-watch').innerText.includes('"+fatal.loss+" damage against 3 hull')"));
  await s.ev("document.querySelector('.last-watch').scrollIntoView({block:'start'})");
  assert.ok(await s.ev("document.querySelector('.last-watch').innerText.includes('Mend the broken bow')"));
  await shot('report');
  assert.ok(await s.ev("document.querySelector('.fleet-pages').scrollWidth<=innerWidth+1"));
  await tap('#voyage .last-watch [data-wreck]',true);
  const cast=await state();
  assert.equal(cast.shore,null);
  assert.deepEqual(cast.at,docked.at);
  assert.ok(await s.ev("document.querySelector('#voyage .sail-leg').getBoundingClientRect().top<innerHeight"));
  await shot('wreck');
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Squall, forecast, mist, turn, reload, mend, surf, hull loss, rescue and wreck route passed.');
} catch(e) {
  await shot('error');
  throw e;
} finally {
  console.log(s.logs.slice(-5));
  await s.close();
  server.close();
}

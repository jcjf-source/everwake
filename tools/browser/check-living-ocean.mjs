/** Run a real passage from the first broken chain. All saved scenarios
 * are obtained from normal turns on this isolated preview origin. */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import '../previewReach.js?orders';
import { restoreGame, serializeGame } from '../../src/systems/persistence.js';
import { createTurnSystem } from '../../src/core/game.js';
import { plan, changeCourse, plotIntercept } from '../../src/ui/sailing.js';
import { mooring } from '../../src/world/seaChart.js';

const shots=process.argv.includes('--shots');
const s=await startSession();
const {ev,send,frame}=s;
const {server,url}=await startReachPreview({ocean:true});
const wait=async expr=>assert.ok(await s.until(()=>ev(expr),150000),expr);
const has=sel=>wait('!!document.querySelector('+JSON.stringify(sel)+')');
const save=()=>ev("JSON.parse(sessionStorage.getItem('everwake.save'))");
const ship=async()=>(await save()).zones.drownedReach.ship;
const deck='#reach-passage[open]';
const visible=key=>deck+' [data-'+key+']:not([hidden])';
let touch=false,flat=false;
async function shot(name) {
  if(!shots) return;
  mkdirSync('shots/bells',{recursive:true});
  await s.wait(430);
  await s.screenshot('shots/bells/ocean-'+name+'.png');
}
async function size(v) {
  touch=v.mobile;
  await s.setViewport({...v,dpr:1});
  await frame();
}
async function tap(sel) {
  await has(sel);
  const point=await ev(`(()=>{
    const b=document.querySelector(${JSON.stringify(sel)});
    b.scrollIntoView({block:'nearest'});
    const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    return {x,y,w:r.width,h:r.height,clear:b.contains(document.elementFromPoint(x,y))};
  })()`);
  assert.ok(point.clear && point.w>=34 && point.h>=33,sel+' '+JSON.stringify(point));
  await s.tap(point.x,point.y,touch);
  await frame();
}
const press=key=>tap(visible(key));
async function navigate(slot,duel=false) {
  if(slot) await ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(JSON.stringify(slot))+")");
  await send('Page.navigate',{url:'about:blank'});
  await send('Page.navigate',{url:url+(flat?'?view=flat':'')});
  await has(duel?'.hud-button--sail':'.hud-button--sail-route');
  await wait(duel?"!document.querySelector('#start-dialog[open]')":"!document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  await s.wait(360);
}
async function enter() {
  await tap('.hud-button--waterline');
  await has(visible('go'));
  await s.wait(390);
  const canvas=await ev("!!document.querySelector('#reach-passage [data-lens]').getContext('2d')");
  assert.equal(canvas,flat);
}
async function halt() {
  await press('go');
  await has(deck+'[data-risk]:not([data-moving])');
  await s.wait(460);
  return ship();
}
async function settled() {
  await has(deck+':not([data-moving])');
  await s.wait(580);
  return ship();
}
const button=key=>ev('document.querySelector('+JSON.stringify(visible(key))+').textContent');
const shown=sel=>ev('document.querySelector('+JSON.stringify(sel)+')?.innerText');
const game=data=>{
  const loaded=restoreGame(data);
  assert.ok(loaded.ok,loaded.error);
  return loaded.game;
};

async function bypass(first) {
  const {ship:a,world:w}=first;
  const direct=plan(first,a.course),other=changeCourse(first,direct);
  assert.equal(direct.water.harm,14);
  assert.equal(other.water.harm,0);
  assert.deepEqual(direct.destination,mooring(w,'bell'));
  await shot('helm');
  await tap('[data-helm=deck]');
  await has('#voyage[open] [data-bypass]');
  await shot('chart');
  await tap('#voyage [data-bypass]');
  assert.match(await shown('#voyage [data-sail]'),/Sail bypass/);
  await tap('#voyage header [data-close]');
  await has('.hud-button--detour');
  await tap('.hud-button--detour');
  await enter();
  await shot('horizon');
  await press('hide');
  await shot('eclipse');
  await press('restore');
  await press('angle="3"');
  await s.wait(1970);
  await shot('watch');
  assert.equal((await ship()).miles,a.miles);
  const halted=await halt();
  assert.equal(halted.hull,a.hull);
  assert.equal(halted.miles,a.miles+direct.water.hazards[0].in-1);
  assert.equal(await button('go'),'Risk −6 hull');
  await shot('throat');
  await press('rig');
  assert.equal(await button('go'),'Risk −3 hull');
  await press('rig');
  await press('detour');
  assert.equal(await button('go'),'Sail bypass');
  await press('go');
  await has(deck+'[data-moving]');
  await press('go');
  const mid=await settled();
  assert.ok(mid.course.skirt && mid.miles>halted.miles);
  await navigate();
  const resumed=await ship();
  assert.deepEqual(resumed.course,mid.course);
  assert.equal(resumed.miles,mid.miles);
  await tap('.hud-button--sail-route');
  await has('.hud-button--land');
  const dock=await ship();
  assert.equal(dock.hull,a.hull);
  assert.deepEqual(dock.at,direct.destination);
  assert.equal(dock.course,null);
  console.log('Chart, automatic stop, quiet forecast and reloaded bypass reached Bell Shoal without a hit.');
}

async function risk(first) {
  await navigate(first);
  await enter();
  const before=await halt(),next=await halt();
  assert.equal(next.hull,before.hull-6);
  assert.equal(await button('go'),'Risk −8 hull');
  await shot('wake');
  await press('rig');
  assert.equal(await button('go'),'Sail');
  await press('go');
  await has(deck+':not([data-moving])');
  const dock=await settled();
  assert.deepEqual(dock.at,before.course);
  assert.equal(dock.hull,next.hull);
  console.log('A deliberate hit charged once. Running quiet avoided the Leviathan.');
}

function lightning(data) {
  const g=game(data),a=g.ship,turns=createTurnSystem();
  const order=(id,to,destination)=>assert.ok(turns.perform(g,{type:'fleet',id,to,destination}).ok);
  for(const at of plan(g,a.course).path) order('sailStep',at,a.course);
  assert.equal(a.hull,4);
  const to={q:a.at.q-3,r:a.at.r+4};
  const p=plan(g,to);
  assert.ok(p.foundered && p.water.hazards[0].kind==='storm');
  order('course',to);
  return serializeGame(g);
}

async function storm(first) {
  const stormSave=lightning(first);
  await navigate(stormSave);
  await enter();
  const a=await halt();
  assert.equal(await button('go'),'Risk sinking');
  assert.match(await button('detour'),/Break away/);
  await shot('lightning');
  await press('angle="3"');
  await s.wait(1920);
  await shot('storm');
  await press('detour');
  assert.equal(await button('go'),'Sail clear');
  await press('go');
  const b=await settled();
  assert.deepEqual(a.course,b.course);
  assert.ok(b.miles>a.miles && a.hull===b.hull);
  await press('repair');
  await s.wait(440);
  const fixed=await ship();
  assert.equal(fixed.hull,b.hull+10);
  assert.equal(fixed.miles,b.miles);
  assert.equal(fixed.repairs,b.repairs-1);
  assert.doesNotMatch(await shown(deck+' [data-outlook]'),/Will sink/);
  await navigate(stormSave);
  await enter();
  await halt();
  await press('go');
  await has('.hud-button--cast');
  const wreck=await ship();
  assert.equal(wreck.shore,'harbour');
  assert.equal(wreck.losses,a.losses+1);
  assert.equal(wreck.course,null);
  assert.ok(await ev("!document.querySelector('dialog[open]')"));
  console.log('Broke away from lightning without losing the original course. Repaired in place. Confirmed a lethal crossing and returned to port.');
}

async function rescue(first) {
  const g=game(first);
  const predicted=plotIntercept(g,'roam-0');
  flat=true;
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  const phone={...VIEWPORTS[2],w:320,h:640};
  await size(phone);
  await navigate(first);
  await ev(`(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args) {
      return kind==='webgl2' && this.closest('#reach-passage')?null:get.call(this,kind,...args);
    };
  })()`);
  await shot('phone-helm');
  await enter();
  await press('steer');
  for(const v of [phone,VIEWPORTS[3],VIEWPORTS[4],VIEWPORTS[2]]) {
    await size(v);
    await shot('dial-'+v.w);
    assert.ok(await ev(`(()=>{
      const d=document.getElementById('reach-passage');
      return d.scrollWidth<=d.clientWidth+1 && d.scrollHeight<=d.clientHeight+1;
    })()`),'The dial must fit at '+v.w+' × '+v.h);
  }
  await press('steer');
  await press('intercept');
  await press('angle="3"');
  assert.equal((await ship()).miles,g.ship.miles);
  assert.match(await shown(deck+' [data-outlook]'),/Little Tern/);
  await shot('rescue');
  await press('go');
  await has(deck+'[data-moving]');
  await press('go');
  const paused=await settled();
  assert.equal(paused.course.track,'roam-0');
  assert.ok(paused.miles>g.ship.miles && paused.miles<g.ship.miles+predicted.stopIn);
  await navigate();
  assert.deepEqual((await ship()).course,paused.course);
  await tap('.hud-button--sail-route');
  const crew="!!document.querySelector('#crew-orders')?.contentDocument?.querySelector('#loading[hidden]')";
  await wait(crew);
  const found=await ship();
  assert.equal(found.quarry,'roam-0');
  assert.equal(found.course,null);
  assert.deepEqual(found.at,predicted.intercept);
  assert.equal(found.miles,g.ship.miles+predicted.stopIn);
  assert.ok(!await ev("document.querySelector('#reach-passage').open"));
  await navigate(null,true);
  // A live crew fight reopens automatically when the preview resumes.
  await wait(crew);
  assert.deepEqual((await ship()).battle,found.battle);
  await shot('interception');
  console.log('Touch and painted helm resumed the chase after reload. Intercepted the hunter and restored its exact Four Bells hand.');
}
try {
  await size(VIEWPORTS[0]);
  await navigate();
  const first=await save();
  await bypass(game(first));
  await risk(first);
  await storm(first);
  await rescue(first);
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
} finally {
  if(shots) await shot('last').catch(()=>{});
  console.log(s.logs.slice(-4));
  await s.close();
  server.close();
}

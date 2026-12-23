/** Play through Lowtide and an interrupted dungeon with real pointer input.
 * --gallery visits the other coasts and floors on separate disposable saves.
 * --shots keeps the captures under shots/bells. */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { QUESTS } from '../../src/data/islandQuests.js';
import { WALKS } from '../sim/vaultRoutes.mjs';
import { launchFixture, issueOrder } from '../sim/shoreFixtures.mjs';
import { mooring } from '../../src/world/seaChart.js';
import { serializeGame, restoreGame } from '../../src/systems/persistence.js';

const shots=process.argv.includes('--shots');
const gallery=process.argv.includes('--gallery');
const fixture=launchFixture('everwake');
const s=await startSession();
const {ev,send,frame}=s;
const {server,url}=await startReachPreview({islands:true});
const deck='#voyage[open]',lens='#reach-passage[open]';
const find=sel=>'document.querySelector('+JSON.stringify(sel)+')';
const wait=async expr=>assert.ok(await s.until(()=>ev(expr),36000),expr);
const has=sel=>wait('!!'+find(sel));
const save=()=>ev("JSON.parse(sessionStorage.getItem('everwake.save'))");
const ship=async()=>(await save()).zones.drownedReach.ship;
let touch=false;
async function shot(name) {
  if(!shots) return;
  mkdirSync('shots/bells',{recursive:true});
  await s.wait(370);
  await s.screenshot('shots/bells/isles-'+name+'.png');
}
async function size(view) {
  touch=view.mobile;
  await s.setViewport({...view,dpr:1});
  await frame();
}
async function tap(sel) {
  await has(sel);
  await ev(find(sel)+".scrollIntoView({block:'center',behavior:'instant'})");
  await frame();
  const p=await ev(`(()=>{
    const e=${find(sel)},r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    return [x,y,r.width,r.height,!e.disabled && e.contains(document.elementFromPoint(x,y))];
  })()`);
  assert.ok(p[4] && p[2]>=34 && p[3]>=33,sel+' '+JSON.stringify(p));
  await s.tap(p[0],p[1],touch);
  await frame();
}
const action=id=>tap(deck+' button[data-order="'+id+'"]');
const fit=async sel=>assert.ok(await ev(`(()=>{
  const el=${find(sel)},r=el.getBoundingClientRect();
  return r.left>=-1 && r.right<=innerWidth+1 && r.top>=-1 && r.bottom<=innerHeight+1 &&
    el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1;
})()`),sel+' should fit');
async function navigate(data,flat=false) {
  if(data) await ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(JSON.stringify(data))+")");
  await send('Page.navigate',{url:'about:blank'});
  await send('Page.navigate',{url:url+(flat?'?view=flat':'')});
  await has('#app .hud-button--sail,#app .hud-button--waterline');
  await wait("!document.querySelector('#start-dialog[open]')");
  await s.settleDialog('#start-dialog');
  await s.wait(320);
}
async function panel(selector) {
  await has(deck+' '+selector);
  await s.settleDialog('#voyage');
  await fit(deck);
}
async function coast(q,where,flat=false) {
  if(flat) await ev(`(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args) {
      return kind==='webgl2' && this.closest('#reach-passage')?null:get.call(this,kind,...args);
    };
  })()`);
  const miles=(await ship()).miles;
  await tap('.hud-button--waterline');
  await has(lens+' [data-angle="3"]:not([hidden])');
  await s.settleDialog('#reach-passage');
  assert.equal(await ev("!!document.querySelector('#reach-passage [data-lens]').getContext('2d')"),flat);
  const title=await ev(find(lens+' [data-angle="3"]')+'.title');
  assert.equal(title,'Watch '+(where===q.ruin?q.landmark:q.dungeon));
  await tap(lens+' [data-angle="3"]');
  await s.wait(flat?300:2000);
  await fit(lens);
  await shot(where+(flat?'-painted':'-approach'));
  assert.equal((await ship()).miles,miles);
  await tap(lens+' [data-map]');
  await wait("!document.querySelector('#reach-passage[open]')");
}
async function story() {
  await tap('.hud-button--land');
  await has('.hud-button--sail');
  await s.wait(540);
  await shot('tide-roads');
  await tap('.hud-button--sail');
  await panel('[data-walk=task]');
  await tap(deck+' [data-walk=task]');
  await panel('[data-order="quest.land"]');
  assert.ok(await ev(find(deck+' .isle-job')+'.textContent.includes("lantern lost its glow")'));
  await shot('tide-choice');
  const choice=await save();
  await action('quest.land');
  for(let i=0;i<2;i++) {
    await tap(deck+' [data-walk=task]');
    await panel('[data-order="quest.step"]');
    await action('quest.step');
    assert.equal((await ship()).isles.tide.step,i+1);
    if(!i) {
      await size(VIEWPORTS[2]);
      await navigate();
      await tap('.hud-button--sail');
      await panel('[data-walk=task]');
    }
  }
  const end=await ship();
  assert.ok(end.sites.includes('tide.2') && !end.sites.includes('tide.1'));
  await tap(deck+' [data-tab=log]');
  await tap(deck+' .lantern-log summary');
  assert.ok(await ev(find(deck+' .lantern-log[open]')+'.textContent.includes("Nell")'));
  await shot('lantern-log');
  await tap(deck+' [data-tab=stories]');
  await shot('tide-log');
  await tap(deck+' [data-lead="pines.0"]');
  assert.equal((await ship()).shore,null);
  await navigate(choice);
  await tap('.hud-button--sail');
  await panel('[data-order="quest.sea"]');
  await action('quest.sea');
  const kits=(await ship()).repairs;
  await tap(deck+' [data-walk=task]');
  await panel('[data-order="quest.step"]');
  await action('quest.step');
  assert.equal((await ship()).repairs,kits-1);
  await tap(deck+' [data-walk=task]');
  await panel('[data-order="quest.step"]');
  await action('quest.step');
  assert.ok((await ship()).sites.includes('tide.1'));
  await tap(deck+' [data-tab=log]');
  await has(deck+' .lantern-log');
  console.log('Both Lowtide promises, walking, reload, kit cost, alternate sentries and plot from the log passed.');
}
function shore(q,id,atSea=false) {
  const g=fixture.shipyard(q.region),s=g.ship;
  issueOrder(g,'bells.join');
  s.at=mooring(g.world,id);
  s.taken.push(id);
  s.shore=atSea?null:id;
  if(!atSea) s.visits.push(id);
  g.player.position={...(atSea?s.at:g.world.chart.inland[id].at)};
  g.memory.observe(g.player.position,g.memory.sight);
  const data=serializeGame(g);
  const r=restoreGame(data,{makeWorld:()=>g.world,inactiveZone:g.inactiveZone});
  assert.ok(r.ok,r.error);
  return data;
}
async function floor(q,first=false) {
  const path=WALKS[q.deep];
  await navigate(shore(q,q.deep));
  await tap('.hud-button--sail');
  await panel('[data-order="quest.enter"]');
  await action('quest.enter');
  await has('.vault-layout');
  await fit('.vault-layout');
  if(first) {
    const before=await ship();
    await tap('.vault-hit[data-order="below.'+path.both[0]+'"]');
    await action('below.'+path.both[1]);
    const mid=await ship();
    await action('below.leave');
    await tap('.vault-screen [data-cancel]');
    assert.deepEqual(await ship(),mid);
    await navigate();
    await panel('.vault-layout');
    assert.deepEqual((await ship()).below,mid.below);
    await action('below.restart');
    await tap('.vault-screen [data-confirm]');
    assert.deepEqual((await ship()).below,[]);
    await size(VIEWPORTS[3]);
    await fit('.vault-layout');
    await shot('pines-wide');
    for(const id of path.direct) await action('below.'+id);
    assert.equal((await ship()).bank,before.bank);
    assert.equal((await ship()).isles[q.ruin].haul,4);
    await action('quest.enter');
    await size(VIEWPORTS[2]);
  }
  await shot(q.deep+'-floor');
  await fit('.vault-layout');
  for(const id of path.both) await action('below.'+id);
  const result=await ship();
  assert.equal(result.isles[q.ruin].haul,7);
  assert.equal(result.pearls,2);
  assert.ok(result.sites.includes(q.deep+'.1') && result.sites.includes(q.deep+'.2'));
  assert.equal(result.below,undefined);
  await shot(q.deep+'-relic');
  console.log(q.dungeon,'passed with both caches.');
}

try {
  await size(VIEWPORTS[0]);
  await navigate();
  const first=await save();
  await shot('span');
  await coast(QUESTS[0],'tide');
  await story();
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await size({...VIEWPORTS[2],w:320,h:640});
  await navigate(first,true);
  await coast(QUESTS[0],'tide',true);
  await floor(QUESTS[0],true);
  if(gallery) for(const q of QUESTS) {
    await size(VIEWPORTS[0]);
    for(const id of [q.ruin,q.deep]) {
      if(id==='tide') continue;
      await navigate(shore(q,id,true));
      await coast(q,id);
    }
    if(q.region) await floor(q);
  }
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
} catch(e) {
  await shot('error').catch(()=>{});
  console.log(s.logs.slice(-4));
  throw e;
} finally {
  await s.close();server.close();
}

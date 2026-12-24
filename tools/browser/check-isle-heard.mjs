/** Lantern Isle's sound in the real dialog: which one bed is on at every turn, which cues are played and how often,
 * and that nothing is left running. Nothing goes to a device: the page's audio nodes are watched, and its output is
 * tapped. `check-isle-audio.mjs` measures how it all sounds.
 *   node tools/browser/check-isle-heard.mjs [cpu slowdown, for the time the first opening takes] */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { startAtHarbour } from '../previewReach.js';
import { createTurnSystem } from '../../src/core/game.js';
import { serializeGame } from '../../src/systems/persistence.js';
import { doneBy } from '../../src/systems/homecoming.js';
import { REGIONS } from '../../src/data/archipelago.js';
import { SEA_BEDS } from '../../src/audio/seaBed.js';
import { ISLE_AIR } from '../../src/audio/isleBed.js';

const turns=createTurnSystem();
function captain(chains,more={}) {
  const g=startAtHarbour('everwake');
  for(const id of ['commission','bells.join']) { const r=turns.perform(g,{type:'fleet',id});assert.ok(r.ok,r.reason); }
  const s=g.ship;
  for(const id of REGIONS.slice(0,chains).flat()) {s.taken.push(id);s.visits.push(id);s.sites.push(id+'.1',id+'.2',id+'.3');}
  Object.assign(s,{chains,surfaced:'dived',kills:chains*20,miles:chains*90},more);
  g.progress.reach=doneBy(s);
  return g;
}
// Every bed tells its rain a cut-off of its own, so the last one told says whose air it is.
const beds={[ISLE_AIR.washCut]:'isle',...Object.fromEntries(Object.entries(SEA_BEDS).map(([k,v])=>[v.washCut,k]))};
assert.equal(Object.keys(beds).length,Object.keys(SEA_BEDS).length+1);
const watch=`(()=>{
  if(window!==window.top || location.protocol==='about:') return;
  const beds=${JSON.stringify(beds)};
  const h=window.__heard={cues:[],air:null,on:new Set(),ctx:null,long:[]};
  h.gate=new Promise(r=>h.go=r);
  sessionStorage.setItem('everwake-volume','0');
  for(const k of ['sound','ambience']) sessionStorage.setItem('everwake-'+k+'-volume','1');
  const Context=window.AudioContext;
  window.AudioContext=new Proxy(Context,{construct(T,a){
    const ctx=h.ctx=new T(...a);
    h.tap=ctx.createAnalyser();
    h.tap.fftSize=32768;
    return ctx;
  }});
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(to,...a){
    if(to===h.ctx?.destination) connect.call(this,h.tap);
    return connect.call(this,to,...a);
  };
  const told=AudioParam.prototype.setTargetAtTime;
  AudioParam.prototype.setTargetAtTime=function(v,...a){ if(beds[v]) h.air=beds[v];return told.call(this,v,...a); };
  for(const T of [OscillatorNode,AudioBufferSourceNode]) {
    const start=T.prototype.start;
    T.prototype.start=function(...a){ h.on.add(this);this.addEventListener('ended',()=>h.on.delete(this));return start.apply(this,a); };
  }
  // Every cue that is really played looks its name up in the table of synths first (audio/sfx.js).
  const has=Object.hasOwn;
  Object.hasOwn=(o,k)=>{ if(typeof o?.stoneLit==='function') h.cues.push(k);return has(o,k); };
  const get=window.fetch;
  window.fetch=async(url,...a)=>{ if(/isle\\.glb/.test(url)) await h.gate;return get(url,...a); };
  // The island's own loops are the only sounds made at these rates.
  h.voices=()=>[...h.on].filter(n=>n.buffer && n.loop && n.buffer.sampleRate<=16000).length;
  h.level=()=>{ const d=new Float32Array(32768);h.tap.getFloatTimeDomainData(d);return Math.sqrt(d.reduce((n,v)=>n+v*v,0)/d.length); };
  new PerformanceObserver(l=>h.long.push(...l.getEntries().map(e=>[Math.round(e.startTime),Math.round(e.duration)]))).observe({entryTypes:['longtask']});
})()`;

const s=await startSession();
const {server,url}=await startReachPreview();
const slow=Number(process.argv[2])||1;
const {ev}=s;
const wait=async(expr,why=expr)=>assert.ok(await s.until(()=>ev(expr),40000),why);
const heard=()=>ev('({air:__heard.air,voices:__heard.voices(),all:__heard.on.size,state:__heard.ctx?.state})');
const press=async sel=>{
  await wait(`!!document.querySelector(${JSON.stringify(sel)}+':not(:disabled)')`);
  assert.ok(await s.click(sel),sel);
  await s.wait(250);
};
/** The cues of one deed, after its delays. */
async function cues(act) {
  await ev('__heard.cues.length=0');
  await act();
  await s.wait(700);
  return ev('[...__heard.cues]');
}
/** One bed, and with the sea's none of the island's loops once they have faded. */
async function bed(name,why) {
  await wait(`__heard.air===${JSON.stringify(name)}`,why+': '+JSON.stringify(await heard()));
  if(name!=='isle') await wait('__heard.voices()===0',why+' leaves the island’s loops: '+JSON.stringify(await heard()));
  else await wait('__heard.voices()>=3',why);
  console.log('ok',why.padEnd(48),name,JSON.stringify(await heard()));
}
const ISLAND="document.querySelector('#voyage')?.hasAttribute('data-isle')";
const place=id=>press(`.isle-place[data-place=${id}]`);
const open=async()=>{ await press('.hud-button--sail');await wait("!!document.querySelector('#voyage[open] .fleet-pages > *')"); };
const island=async()=>{ await open();await wait(ISLAND);await wait("__heard.air==='isle'"); };
const close=async()=>{ await ev("document.querySelector('#voyage [data-close]').click()");await wait("!document.querySelector('#voyage')"); };
async function load(game,go=true) {
  await ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(JSON.stringify(serializeGame(game)))+")");
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.wait(700);
  if(go) await ev('__heard.go()');
}
/** Tap the island where it answers with `name`. */
async function tapIsland(name) {
  const r=await ev("(()=>{const r=document.querySelector('.isle-model').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};})()"),hits=[];
  for(let j=2;j<13;j++) for(let i=1;i<16;i++) {
    const x=r.x+r.w*i/16,y=r.y+r.h*j/14;
    await s.mouse('mouseMoved',x,y,{button:'none'});
    await s.frame();await s.frame();
    if(await ev("(()=>{const t=document.querySelector('.isle-tip');return t.hidden?'':t.textContent;})()")===name) hits.push([x,y]);
  }
  assert.ok(hits.length,name+' can be pointed at');
  const mid=hits.reduce((a,p)=>[a[0]+p[0]/hits.length,a[1]+p[1]/hits.length],[0,0]);
  hits.sort((a,b)=>Math.hypot(a[0]-mid[0],a[1]-mid[1])-Math.hypot(b[0]-mid[0],b[1]-mid[1]));
  await s.tap(...hits[0],false);
}
const mine=list=>list.filter(c=>c!=='choose');
const STEPS=/^step/;

try {
  await s.setViewport({...VIEWPORTS[0],w:1280,h:800});
  await s.send('Page.addScriptToEvaluateOnNewDocument',{source:watch});
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail')");
  const part={bank:900,pearls:80,harbour:{refuge:1,beacon:1,forge:1}};

  // Before the picture has come the dock sounds as it always has. Then the island, without a step or a cue.
  await load(captain(3,part),false);
  if(slow>1) await s.send('Emulation.setCPUThrottlingRate',{rate:slow});
  let list=await cues(open);
  await bed('coast','the picture still on its way');
  assert.ok(!list.some(c=>STEPS.test(c)),'no steps on opening: '+list);
  assert.equal((await heard()).state,'running');
  const from=await ev('__heard.long.length=0,performance.now()');
  list=await cues(async()=>{ await ev('__heard.go()');await wait(ISLAND);await wait("__heard.air==='isle'"); });
  await bed('isle','the picture there');
  assert.deepEqual(list,[],'and none when it appears');
  await s.wait(2500);
  console.log('   long tasks from the picture on, ms after it and length:',JSON.stringify((await ev('__heard.long')).map(([t,n])=>[Math.round(t-from),n])));
  if(slow>1) await s.send('Emulation.setCPUThrottlingRate',{rate:1});

  // Places by their buttons, by tapping the island, and back out.
  for(const id of ['yard','forge','fire','refuge']) assert.equal(mine(await cues(()=>place(id))).filter(c=>STEPS.test(c)).length,2,'two steps to '+id);
  const tabs=await ev("[...document.querySelectorAll('.page-tabs [data-tab]')].map(b=>b.dataset.tab)");
  assert.ok(tabs.length>1,'the cottages have pages');
  for(const tab of [...tabs.slice(1),tabs[0]]) assert.deepEqual(mine(await cues(()=>press(`.page-tabs [data-tab="${tab}"]`))),[],'none between the pages of one place: '+tab);
  assert.deepEqual(mine(await cues(()=>place('refuge'))),[],'nor for the place the camera is at');
  assert.deepEqual(mine(await cues(()=>press('.isle-reset'))),[],'nor on the way out to the whole island');
  await s.wait(900);
  assert.deepEqual(mine(await cues(()=>tapIsland('Shipyard'))),['stepHard','stepHard'],'a tap on the island is the same');
  assert.equal(await ev("document.querySelector('.isle-place[aria-current]').dataset.place"),'yard');
  await bed('isle','going about');

  // A repair, once. Not on coming back to it, and not for an order that is refused.
  await place('forge');
  assert.deepEqual(await cues(()=>press('[data-order="build.forge"]')),['upgrade','kindle'],'a repair is heard once');
  assert.deepEqual(mine(await cues(async()=>{ await press('.isle-reset');await place('forge'); })),['stepHard','stepHard']);
  assert.ok(await ev(`(()=>{const b=document.createElement('button');b.dataset.order='build.forge';
    document.querySelector('.fleet-pages').append(b);b.click();
    return JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship.harbour.forge===2;})()`),'there is no third step');
  await s.wait(700);
  assert.deepEqual(mine(await ev('__heard.cues')).slice(2),[],'a refused order is not heard');

  // Pages with a picture of their own have the sea's bed.
  await place('yard');
  await press('.page-tabs [data-tab=ships]');
  await bed('coast','Hulls');
  list=await cues(()=>place('fire'));
  await wait(ISLAND);
  await bed('isle','back from Hulls');
  assert.ok(!list.includes('kindle'));
  await place('chart');
  await ev("document.querySelector('[data-tab=leads]')?.click()");
  await press('.lookout-call');
  await bed('coast','the lookout');
  await place('boat');
  await bed('isle','back from the lookout');

  // Closed and opened again: no steps, no repair, no second bed.
  await close();
  await bed('coast','the map');
  const map=(await heard()).all;
  assert.deepEqual(mine(await cues(island)),[],'opened again without a cue');
  await bed('isle','opened again');
  await s.wait(3000);
  const home=(await heard()).all;
  for(let i=0;i<10;i++) { await close();await island(); }
  await s.wait(4500);
  assert.equal((await heard()).all,home,'ten openings leave no more running than one');

  // The switch, and a page out of sight.
  const level=async()=>{ let n=0;for(let i=0;i<5;i++) { n=Math.max(n,await ev('__heard.level()'));await s.wait(300); } return n; };
  assert.ok(await level()>.0005,'it reaches the output');
  await ev("document.getElementById('music-toggle').click()");
  await s.wait(1200);
  assert.ok(await level()<1e-6,'and not with the sound off: '+await level());
  assert.deepEqual(await cues(()=>place('forge')),[],'nor any steps');
  // (Its clock stands still then, music.js, so what was playing is let go once it is on again.)
  await wait("__heard.ctx.state==='suspended'",'switched off, the sound is at rest');
  const held=(await heard()).all;
  for(let i=0;i<3;i++) { await close();await island(); }
  assert.equal((await heard()).all,held,'nothing is started with the sound off');
  await ev("document.getElementById('music-toggle').click()");
  await bed('isle','switched on again');
  await wait(`__heard.on.size===${home}`,'and only one island: '+JSON.stringify([home,await heard()]));
  const hide=on=>ev(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>${on}});document.dispatchEvent(new Event('visibilitychange'))`);
  await s.wait(3000);
  const seen=(await heard()).all;
  await hide(true);
  await wait("__heard.ctx.state==='suspended'",'a hidden page is silent');
  await hide(false);
  await wait("__heard.ctx.state==='running'",'and is heard again');
  await s.wait(500);
  assert.equal((await heard()).all,seen,'with the same sounds');
  // Closed while hidden: it goes as soon as the page is back.
  await hide(true);
  await close();
  await hide(false);
  await bed('coast','closed while out of sight');
  await s.wait(1000);
  assert.equal((await heard()).all,map,'the map has only its own');

  // The picture lost for good, and then the dialog closed.
  await island();
  await ev("document.querySelector('.isle-model').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()");
  await wait("!document.querySelector('.isle-place')");
  await bed('coast','the picture lost');
  await close();
  await bed('coast','the map again');
  // Closed before the picture ever came.
  await load(captain(3,part),false);
  await open();
  await close();
  await ev('__heard.go()');
  await s.wait(2500);
  await bed('coast','closed before the picture came');

  // The Leviathan off the pier.
  await load(captain(3,{...part,surfaced:undefined}));
  await island();
  await bed('isle','before casting off');
  await press('#voyage [data-order=cast]');
  await wait("!!document.querySelector('#crew-orders')");
  await bed('abyss','a sea battle');

  // The great lamp, a tide after the Leviathan was first sunk.
  const whole={refuge:2,forge:2,beacon:2,chart:2,yard:2};
  await load(captain(6,{bank:900,pearls:200,kills:160,season:1,victories:1,harbour:whole}));
  await island();
  await place('beacon');
  await ev("document.querySelector('[data-tab=isle-beacon]')?.click()");
  await s.wait(700);
  assert.deepEqual(await cues(()=>press('[data-order="build.lamp"]')),['upgrade','kindle','stoneLit'],'the lamp is heard once');
  await wait('__heard.voices()===8','every loop of a whole island');
  assert.deepEqual(mine(await cues(async()=>{ await close();await island(); })),[],'and not on coming back');
  console.log('ok the great lamp');
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
} catch(e) {
  console.error(await heard(),await ev('__heard.cues'),s.logs.slice(-6));
  throw e;
} finally {
  await s.close();
  server.close();
}

// node tools/browser/check-voyage-sound.mjs [folder for screenshots]
/** What is heard on a voyage, from the quay to a broken chain: which recording streams at each stage, that the battle's
 * frame plays through the game and never opens audio of its own, and that the dock's 3D ship is made and let go each
 * time its screen opens. Nothing goes to a device: the page's audio elements and WebGL contexts are watched. */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { launchFixture } from '../sim/shoreFixtures.mjs';
import { REGIONS } from '../../src/data/archipelago.js';
import { TRACKS } from '../../src/audio/tracks.js';
import { createTurnSystem } from '../../src/core/game.js';
import { serializeGame } from '../../src/systems/persistence.js';
import { fleetOrders } from '../../src/systems/fleet.js';
import { maxHull } from '../../src/systems/naval.js';
import { mooring, port } from '../../src/world/seaChart.js';
import { resume } from '../../src/bells/encounter.js';
import { example } from '../../src/bells/example.js';
import { plot } from '../../src/bells/battle.js';

const CYCLES=10;
const shots=process.argv[2];
if(shots) mkdirSync(shots,{recursive:true});

/** The first guardian, on the turn that opens the fight and on the one that wins it. */
function guardianFight() {
  const turns=createTurnSystem();
  const g=launchFixture('everwake').shipyard(0),s=g.ship;
  const act=(id,detail)=>assert.ok(turns.perform(g,{type:'fleet',id,detail}).ok,id);
  s.bank=900;
  act('bells.join');
  const row=REGIONS[0];
  for(const id of row) {
    s.taken.push(id);
    s.visits.push(id);
    s.sites.push(...[1,2,3].map(i=>id+'.'+i));
  }
  s.shore=row.at(-1);
  s.at=mooring(g.world,s.shore);
  g.player.position={...port(g.world,s.shore).landing.land};
  g.memory.observe(g.player.position,g.memory.sight);
  for(let i=0;i<4;i++) for(const o of fleetOrders(g)) if(/^raise\.(guns|point|keel)/.test(o.id) && !o.disabled) act(o.id);
  s.hull=maxHull(s);
  act('boss');
  const saves=[];
  while(s.battle.hp) {
    const {state,rig}=resume(s);
    const order=example(state,rig);
    const slots=order.slots.map(c=>c?.card??c?.ship??null);
    saves.push({save:JSON.stringify(serializeGame(g)),slots,won:plot(state,order,rig).next.outcome==='won'});
    act('bells.play',{seed:s.battle.seed,round:s.battle.round,slots,keep:order.keep});
    assert.ok(s.battle,'the fixture lost its fight');
  }
  assert.ok(saves.at(-1).won);
  return [saves[0],saves.at(-1)];
}

const [first,last]=guardianFight();
const s=await startSession();
const {server,url}=await startReachPreview();
const {ev,send}=s;
const page=url+'?view=flat';
const wait=async(expr,ms=60000)=>assert.ok(await s.until(()=>ev(expr),ms,150),expr);
const shot=async name=>{if(shots) await s.screenshot(shots+'/'+name+'.png');};
const board="document.querySelector('#crew-orders').contentDocument";

// Counts the streams, the contexts and the notes each window starts.
const watch=`(()=>{
  const top=(()=>{try{return window.top.__heard??={streams:[],audio:[],notes:{page:0,frame:0},gl:[]};}catch{return null;}})();
  if(!top) return;
  const here=window===window.top?'page':'frame';
  const Stream=window.Audio;
  window.Audio=function(...a){const el=new Stream(...a);top.streams.push(el);return el;};
  const Context=window.AudioContext;
  window.AudioContext=new Proxy(Context,{construct(T,a){top.audio.push(here);return new T(...a);}});
  for(const T of [OscillatorNode,AudioBufferSourceNode]) {
    const start=T.prototype.start;
    T.prototype.start=function(...a){top.notes[here]++;return start.apply(this,a);};
  }
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...a){
    const gl=get.call(this,type,...a);
    if(gl && /^webgl/.test(type) && !top.gl.some(r=>r.gl===gl)) {
      const r={gl,here,detached:!this.isConnected,draws:0};
      top.gl.push(r);
      for(const f of ['drawElements','drawArrays']) {const draw=gl[f];gl[f]=(...b)=>{r.draws++;return draw.apply(gl,b);};}
    }
    return gl;
  };
})()`;
const playing=()=>ev("__heard.streams.filter(e=>!e.paused).map(e=>decodeURIComponent(e.src.split('/').pop()).replace('.mp3',''))");
const live=()=>ev("__heard.gl.filter(r=>!r.gl.isContextLost()).length");
/** The dock's ship and the visitors' stage are drawn off the page, and laid on its painted layer. */
const stages="__heard.gl.filter(r=>r.here==='page' && r.detached && !r.gl.isContextLost() && r.draws)";
async function song(name,why) {
  const only=JSON.stringify(name?[name]:[]);
  const ok=await s.until(async()=>JSON.stringify(await playing())===only,40000,300);
  assert.ok(ok,why+': '+await playing()+', not '+only);
  console.log('ok',why.padEnd(44),name??'(the sea alone)');
}
const NAME=key=>TRACKS[key].name;
// A save made in a battle shows the map only for a moment, too short to wait for: wait for what it opens on.
async function open(save,up="!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')") {
  if(save) {
    await ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(save)+")");
    await send('Page.navigate',{url:'about:blank'});
  }
  await send('Page.navigate',{url:page});
  await wait(up,150000);
  await s.settleDialog('#start-dialog');
}
async function battle({save}) {
  // The game opens on the battle that was left. The player's first tap is then inside its frame.
  await open(save,"!!document.querySelector('#crew-orders')");
  await wait("!!document.querySelector('#crew-orders')?.contentDocument?.querySelector('#loading[hidden]') && !document.querySelector('#orders-shell > button')");
  assert.deepEqual(await playing(),[],'nothing before a gesture');
  const notes=await ev('__heard.notes.page');
  const at=await ev(`(()=>{const f=document.querySelector('#crew-orders').getBoundingClientRect(),r=${board}.querySelector('#sea').getBoundingClientRect();
    return {x:f.left+r.left+r.width/2,y:f.top+r.top+r.height/2};})()`);
  await s.tap(at.x,at.y,true);
  return notes;
}

try {
  await s.setViewport({...VIEWPORTS.find(v=>v.w===390),dpr:1});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:watch});
  await open();
  assert.deepEqual(await playing(),[],'nothing before a gesture');
  const base=await live();
  let slowest=0;
  const strays=()=>s.logs.filter(l=>/WebGL: INVALID/.test(l)).length;
  for(let i=0;i<CYCLES;i++) {
    assert.ok(await s.click('.hud-button--sail'));
    await wait("!!document.querySelector('#voyage[open]')");
    const from=Date.now(),warned=strays();
    await wait(stages+'.length>0');
    slowest=Math.max(slowest,Date.now()-from);
    if(i===0) await song(NAME('lute'),'the quay and its dock');
    if(i===4 || i===6) {
      // A phone takes a context back. It is painted meanwhile, and drawn again once it is restored.
      await ev(`(()=>{const r=${stages}[0];window.__taken=r.gl.getExtension('WEBGL_lose_context');window.__row=r;__taken.loseContext();})()`);
      await wait('__row.gl.isContextLost()');
      await s.wait(900);
      if(i===4) {
        await ev('__taken.restoreContext()');
        await wait('!__row.gl.isContextLost()');
        await ev('__row.draws=0');
        await wait('__row.draws>0');
      }
    }
    if(i===CYCLES-1) await shot('dock-'+CYCLES);
    await ev("document.querySelector('#voyage [data-close]').click()");
    await wait("!document.querySelector('#voyage')");
    assert.equal(await live(),base,'cycle '+(i+1)+' left a context');
    // (Only what was made before a context was lost and restored can't be deleted: it went with it.)
    if(i!==4) assert.equal(strays(),warned,'cycle '+(i+1)+' freed something twice');
  }
  console.log('ok',CYCLES+' visits to the dock, none left behind. Slowest first picture '+slowest+' ms');

  assert.ok(await s.click('.hud-button--cast'));
  await wait("!!document.querySelector('#app[data-at-sea]') && !document.querySelector('dialog[open]')");
  await song(NAME('title'),'the Shattered Coast');
  const streams=await ev('__heard.streams.length');
  const at=()=>ev('__heard.streams.find(e=>!e.paused).currentTime');
  const before=await at();
  await ev("[...document.querySelectorAll('button')].find(b=>/^Waterline/.test(b.textContent.trim())).click()");
  await wait("document.querySelector('#reach-passage')?.open");
  await s.wait(1500);
  await ev("document.querySelector('#reach-passage [data-map]').click()");
  await ev("document.querySelector('[data-helm=log]').click()");
  await wait("!!document.querySelector('#voyage[open]')");
  await ev("document.querySelector('#voyage [data-close]').click()");
  await wait("!document.querySelector('#voyage')");
  await song(NAME('title'),'map, Waterline, log and back');
  assert.ok(await at()>before && await ev('__heard.streams.length')===streams,'it plays straight through');

  const silent=await battle(first);
  await song(NAME('presence'),'a guardian');
  assert.deepEqual(await ev('__heard.audio'),['page'],'one audio context, the game’s');
  assert.equal(await ev(board+".querySelector('#sound').getBoundingClientRect().width"),0,'no switch of its own');
  assert.ok(await ev('__heard.notes.page')>silent+10,'it breaks the surface');
  await shot('battle');

  await battle(last);
  await song(NAME('presence'),'the guardian’s last turn');
  for(const id of last.slots.filter(Boolean)) {
    await ev(`(()=>{const b=${board}.querySelector('[data-card="${id}"],[data-ship="${id}"]');b.click();})()`);
    await s.wait(200);
  }
  const notes=await ev('__heard.notes.page');
  await ev(board+".querySelector('#commit').click()");
  await wait(board+".querySelector('#game').dataset.phase==='movie'");
  await s.wait(2500);
  assert.equal(await ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship.battle.hp"),0,'already won in the save');
  assert.deepEqual(await playing(),[NAME('presence')],'the music does not tell');
  await wait(board+".querySelector('#game').dataset.phase!=='movie'",240000);
  assert.ok(await ev('__heard.notes.page')>notes+20,'the turn was heard');
  await song(null,'won, before the chain breaks');
  await shot('victory');
  await ev(board+".querySelector('#claim').click()");
  await wait('!!'+board+".querySelector('#silver')");
  await ev(board+".querySelector('#silver').click()");
  await wait("!!document.querySelector('.reach-dawn')");
  assert.deepEqual(await playing(),[],'silence');
  await shot('chain');
  await song(NAME('bell'),'the chain, once it is down');
  assert.equal(await ev('__heard.streams.find(e=>!e.paused).loop'),false);
  await ev("document.querySelector('.reach-dawn [data-tab=deck]').click()");
  await wait("!document.querySelector('.reach-dawn')");
  await wait(stages+'.length>0');
  await song(NAME('bell'),'back at the dock');
  await shot('dock-after');
  assert.deepEqual(await ev('[__heard.notes.frame,__heard.audio.length]'),[0,1],'the frame made no sound itself');
  assert.deepEqual(s.logs.filter(l=>/EXC|^error|LOG error/.test(l)),[]);
} catch(error) {
  await shot('failed');
  console.log(await playing(),s.logs.slice(-8));
  throw error;
} finally {
  await s.close();
  server.close();
}

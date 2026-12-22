/** Open a full hand on the Ark. Inspection and cancellation must
 * leave the entire ship intact. The selected order must use one charge. */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { launchFixture, issueOrder } from '../sim/shoreFixtures.mjs';
import { serializeGame, parseSave } from '../../src/systems/persistence.js';
import { fittingPreview } from '../../src/systems/naval.js';

function outfitted() {
  const {world,shipyard}=launchFixture('show the cards');
  const g=shipyard(6);
  const s=g.ship;
  s.bank=1500;
  issueOrder(g,'hull.6');
  for(const key of ['lens','ink','patch','ward','mortar','sun','spark']) {
    if(!s.parts.includes(key)) issueOrder(g,'part.'+key);
    issueOrder(g,(key==='lens'?'swap.oak.':'part.')+key);
  }
  assert.equal(s.slots.length,8);
  issueOrder(g,'cast');
  const mark=world.chart.marks.find(m=>m.id==='abyss');
  s.at=g.player.position=mark.at;
  g.memory.reveal(mark.at,4);
  s.wake=68;
  issueOrder(g,'mark.abyss');
  const save=JSON.stringify(serializeGame(g));
  const parsed=parseSave(save);
  assert.ok(parsed.ok,parsed.error);
  return save;
}
const s=await startSession();
const {server,url}=await startReachPreview();
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),24000),expr);
const ship=()=>s.ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship");
const element=sel=>'document.querySelector('+JSON.stringify(sel)+')';
const shot=async label=>{
  await s.wait(340);
  if(process.argv[2]) await s.screenshot(process.argv[2]+'/hand-'+label+'.png');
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
const open=async touch=>{
  await tap('#voyage [data-hand]',touch);
  await wait("!!document.querySelector('.fitting-hand[open]')");
  await s.settleDialog('.fitting-hand');
};
async function bounds() {
  return s.ev(`(()=>{
    const panel=document.querySelector('.fitting-hand');
    const cards=Array.from(panel.querySelectorAll('[data-fit]'));
    const r=cards[0].getBoundingClientRect();
    const play=panel.querySelector('[data-details]:not([inert]) button')?.getBoundingClientRect();
    return [cards.length,r.left,r.top,panel.scrollWidth-panel.clientWidth,
      play?play.bottom-innerHeight:0,cards.some(b=>b.scrollWidth>b.clientWidth+1)];
  })()`);
}
const choose=(key,touch)=>tap('.fitting-hand [data-fit="'+key+'"]',touch);
const read=()=>s.ev("document.querySelector('.fitting-hand [data-details]:not([inert])').innerText");
try {
  await s.setViewport(VIEWPORTS[0]);
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  await enter(outfitted());
  const before=await ship();
  await shot('battle');
  await open(false);
  const screens=[VIEWPORTS[0],VIEWPORTS[2],{...VIEWPORTS[2],w:320,h:640},VIEWPORTS[3],
    {...VIEWPORTS[3],w:640,h:320},VIEWPORTS[4]];
  for(const [i,screen] of screens.entries()) {
    await s.setViewport({...screen,dpr:1});
    await s.wait(180);
    const start=await bounds();
    assert.equal(start[0],8);
    await choose('lens',screen.mobile);
    assert.match(await read(),/Always active/);
    await choose('mortar',screen.mobile);
    assert.match(await read(),/Undertow may take 10 hull/);
    const after=await bounds();
    assert.deepEqual(after.slice(0,3),start.slice(0,3));
    assert.ok(after[3]<=1 && after[4]<=1 && !after[5],screen.name+' '+JSON.stringify(after));
    await shot('cards-'+i);
    assert.deepEqual(await ship(),before);
  }
  await tap('.fitting-hand [data-dismiss-post]',true);
  assert.deepEqual(await ship(),before);
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await open(true);
  const projection=fittingPreview(before,'mist').quiet;
  await choose('mist',true);
  await shot('preview');
  await tap('.fitting-hand [data-order=mist]',true);
  const first=await ship();
  assert.equal(first.battle.crew,projection.crew);
  assert.equal(first.battle.charges.mist,0);
  assert.equal(first.battle.targets.length,0);
  await open(true);
  await choose('mist',true);
  assert.match(await read(),/No charges left/);
  await choose('ink',true);
  assert.match(await read(),/◆ to lane|Bow on ◆/);
  await choose('ward',true);
  await tap('.fitting-hand [data-order=ward]',true);
  await open(true);
  await choose('sun',true);
  assert.match(await read(),/Two cards played/);
  await shot('limit');
  assert.equal((await ship()).battle.charges.sun,1);
  await s.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await wait("!document.querySelector('.fitting-hand[open]') && !!document.querySelector('#voyage[open]')");
  const saved=await ship();
  await enter(null,true);
  assert.deepEqual(await ship(),saved);
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('All eight fittings in six layouts, Wake forecast, passive, cancellation, two plays, Escape and reload passed.');
} catch (err) {
  await shot('error');
  throw err;
} finally {
  console.log(s.logs.slice(-5));
  await s.close();
  server.close();
}

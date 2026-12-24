/** Earn the last shot, then replay the scene without touching the campaign. */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { launchFixture, issueOrder } from '../sim/shoreFixtures.mjs';
import { serializeGame } from '../../src/systems/persistence.js';

function finalRound() {
  const {world,shipyard,resume}=launchFixture('iron');
  const g=shipyard(6),s=g.ship;
  s.bank=2000;
  issueOrder(g,'hull.6');
  issueOrder(g,'cast');
  s.at=g.player.position=world.chart.marks.find(m=>m.id==='abyss').at;
  g.memory.reveal(s.at,4);
  issueOrder(g,'mark.abyss');
  const b=s.battle;
  b.hp=1;
  b.phase=3;
  b.enemy=b.pos;
  b.weak=b.pos+b.facing;
  s.wake=93;
  const data=serializeGame(g);
  assert.equal(resume(data).ship.battle.hp,1);
  return JSON.stringify(data);
}

const last=finalRound();
const s=await startSession();
const {server,url}=await startReachPreview();
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),24000),expr);
const saved=()=>s.ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship");
const shot=async label=>{
  await s.frame();
  if(process.argv[2]) await s.screenshot(process.argv[2]+'/dawn-'+label+'.png');
};
async function tap(sel,touch=false) {
  const point=await s.ev(`(()=>{
    const e=document.querySelector(${JSON.stringify(sel)});
    if(!e || e.disabled) return null;
    e.scrollIntoView({block:'nearest'});
    const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    return [x,y,e.contains(document.elementFromPoint(x,y)),r.width,r.height];
  })()`);
  assert.ok(point?.[2] && point[3]>=34 && point[4]>=34,sel+' '+JSON.stringify(point));
  await s.tap(point[0],point[1],touch);
  await s.frame();
}
const reopen=async()=>{
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('#app[data-at-sea]') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
};
try {
  await s.setViewport(VIEWPORTS[0]);
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(last)+")");
  await reopen();
  await tap('.hud-button--sail');
  await wait("!!document.querySelector('#voyage[open] [data-order=spear]:enabled')");
  await s.settleDialog('#voyage');
  const before=await saved();
  await tap('#voyage [data-order=spear]');
  await wait("!!document.querySelector('.reach-dawn canvas')?.clientWidth");
  await shot('fall');
  const after=await saved();
  assert.ok(after.finished && !after.battle && !after.storm && !after.wake);
  assert.equal(after.bank,before.bank+250);
  assert.equal(after.victories,before.victories+1);
  assert.equal(await s.ev("!!document.querySelector('.reach-dawn canvas').getContext('2d')"),false);
  const start=Date.now();
  await tap('.reach-dawn [data-hide]');
  assert.equal(await s.ev("getComputedStyle(document.querySelector('.reach-dawn [data-restore]')).backgroundColor"),'rgba(0, 0, 0, 0)');
  await s.wait(4100);
  await shot('surface');
  await s.wait(Math.max(0,10900-(Date.now()-start)));
  await shot('clear');
  await s.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await wait("!!document.querySelector('.reach-dawn:not([data-scenery])')");
  await shot('sunrise');
  for(const [i,v] of [VIEWPORTS[2],{...VIEWPORTS[2],w:320,h:640},VIEWPORTS[3],{...VIEWPORTS[2],w:640,h:320}].entries()) {
    await s.setViewport({...v,dpr:1});
    await s.wait(370);
    await shot('size-'+i);
    assert.ok(await s.ev(`Array.from(document.querySelectorAll('.reach-dawn button:not([hidden])')).every(e=>{
      const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      return r.height>=36 && r.bottom<=innerHeight+1 && r.right<=innerWidth+1 && e.contains(document.elementFromPoint(x,y));
    })`),'All controls fit '+v.w+' x '+v.h);
  }
  await tap('.reach-dawn [data-tab=log]',true);
  await wait("!document.querySelector('.reach-dawn')");
  assert.deepEqual(await saved(),after);
  await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await reopen();
  await tap('[data-helm=log]',true);
  await wait("!!document.querySelector('#voyage[open] nav [data-tab=record]')");
  await s.settleDialog('#voyage');
  await tap('#voyage nav [data-tab=record]',true);
  await wait("!!document.querySelector('[data-tab=dawn]')");
  await s.ev(`(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args) {
      return kind==='webgl2' && this.closest('.reach-dawn')?null:get.call(this,kind,...args);
    };
  })()`);
  await tap('[data-tab=dawn]',true);
  await wait("!!document.querySelector('.reach-dawn canvas')?.getContext('2d')");
  await shot('painted');
  await tap('.reach-dawn [data-hide]',true);
  await tap('.reach-dawn [data-restore]',true);
  await tap('.reach-dawn [data-close]',true);
  await wait("!document.querySelector('#voyage')");
  assert.deepEqual(await saved(),after);
  await s.setViewport(VIEWPORTS[0]);
  await s.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:705,y:351,deltaX:0,deltaY:740});
  await s.wait(880);
  await shot('abyss');
  await tap('#reach-watch');
  await s.wait(610);
  await shot('gate');
  await tap('#reach-glass [data-return]');
  assert.deepEqual(await saved(),after);
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Final shot, dawn, storm, four touch layouts, log replay, reduced-motion painting and a return to the gate passed.');
} finally {
  console.log(s.logs.slice(-5));
  await s.close();
  server.close();
}

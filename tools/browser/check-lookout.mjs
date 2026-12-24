import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { openPage } from './shipPages.mjs';
import { FOES } from '../../src/systems/naval.js';

const s=await startSession();
const {server,url}=await startReachPreview({ stations: true });
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),24000),expr);
const view=sel=>'document.querySelector('+JSON.stringify(sel)+')';
const shot=async label=>{
  await s.wait(480);
  if(process.argv[2]) await s.screenshot(process.argv[2]+'/lookout-'+label+'.png');
};
const command=()=>s.ev(`(()=>{
  const {playtime,...ship}=JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship;
  return ship;
})()`);
async function tap(sel,touch=false) {
  const p=await s.ev(`(()=>{
    const el=${view(sel)};
    if(!el) return null;
    el.scrollIntoView({block:'nearest'});
    const r=el.getBoundingClientRect(), x=r.left+r.width/2, y=r.top+r.height/2;
    return [x,y,el.contains(document.elementFromPoint(x,y)),r.width,r.height];
  })()`);
  assert.ok(p?.[2]&&p[3]>=36&&p[4]>=36,sel+': '+JSON.stringify(p));
  await s.tap(p[0],p[1],touch);
  await s.frame();
}

const dial='#trail[data-kind="sail"] .trail__target';
const title=()=>s.ev("document.querySelector('.lookout h3').textContent");
const open=()=>wait("!!document.querySelector('#voyage[open][data-page=lookout] .lookout')");
async function lanes() {
  const ok=await s.ev(`[...document.querySelectorAll('.lookout-fire > div')].every(row=>{
    const box=row.getBoundingClientRect();
    const cells=[...row.querySelectorAll('i')].map(c=>c.getBoundingClientRect());
    return cells.length===7 && cells.every((c,i)=>c.top>=box.top-1 && c.bottom<=box.bottom+1 &&
      c.width>10 && c.left>=box.left && c.right<=box.right+1 && (!i || c.left>cells[i-1].right));
  })`);
  assert.ok(ok,'The seven fire lanes must fit inside their row');
}
const ready=()=>wait("!!document.querySelector('#app[data-at-sea] [data-helm=deck]') && !document.querySelector('dialog[open]')");
try {
  await s.setViewport(VIEWPORTS[0]);
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  await tap('.hud-button--sail');
  await wait("!!document.querySelector('#voyage[open] nav [data-tab]')");
  await s.settleDialog('#voyage');
  await openPage(s,'leads',tap);
  await wait("!!document.querySelector('#voyage .lookout-call')");
  const dock=await command();
  await shot('quay');
  await tap('.lookout-call');
  await open();
  assert.equal(await title(),'Keeper of the Shoals');
  await shot('kraken');
  await lanes();
  await tap('[data-look="0"]');
  await shot('right');
  await tap('[data-cycle="-1"]');
  assert.equal(await title(),'Stormcaller');
  assert.equal(await s.ev("document.activeElement.dataset.cycle"),'-1');
  await shot('eel');
  await tap('[data-cycle="-1"]');
  await shot('corsair');
  assert.deepEqual(await command(),dock);
  await openPage(s,'deck',tap);
  await tap('[data-order=cast]');
  await ready();
  const sailing=await command();
  await tap(dial);
  await wait("!!document.querySelector('.hud-button--contact')");
  await shot('course');
  await tap('.hud-button--contact');
  await open();
  const sight=await title();
  assert.ok(Object.values(FOES).some(v=>v.name===sight));
  assert.ok((await s.ev("document.querySelector('.foe-signals').innerText")).includes(String(Object.values(FOES).find(v=>v.name===sight).hp)));
  await shot('contact');
  await tap('[data-close]');
  await ready();
  await wait("!!document.querySelector('.hud-button--sail-route')");
  await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  for(const [i,screen] of [VIEWPORTS[2],{...VIEWPORTS[2],w:320,h:640},VIEWPORTS[3]].entries()) {
    await s.setViewport({...screen,dpr:1});
    await s.wait(410);
    await shot('helm-'+i);
    await tap('.hud-button--contact',true);
    await open();
    assert.equal(await title(),sight);
    await tap('[data-look="1"]',true);
    await shot('touch-'+i);
    await lanes();
    assert.ok(await s.ev("document.querySelector('.fleet-pages').scrollWidth<=document.querySelector('.fleet-pages').clientWidth+1"));
    await tap('#voyage [data-close]',true);
    await ready();
    assert.deepEqual(await command(),sailing);
  }
  await tap('.hud-button--sail-route',true);
  await wait("!!document.querySelector('#voyage[open][data-contact]')");
  assert.equal(FOES[(await command()).battle.kind].name,sight);
  await shot('arrived');
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Harbour scouting, three viewing angles, route persistence and the actual enemy matched.');
} catch (e) {
  await shot('error');
  throw e;
} finally {
  console.log(s.logs.slice(-5));
  await s.close();
  server.close();
}

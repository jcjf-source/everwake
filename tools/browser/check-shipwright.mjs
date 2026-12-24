import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { HULLS } from '../../src/data/shipyard.js';

const stations=process.argv.includes('--stations');
const shots=process.argv.slice(2).find(arg=>!arg.startsWith('--'));
const s=await startSession();
const {server,url}=await startReachPreview({stations});
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),24000),expr);
const view=sel=>'document.querySelector('+JSON.stringify(sel)+')';
const shot=async label=>{
  await s.wait(480);
  if(shots) await s.screenshot(shots+'/yard-'+label+'.png');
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
async function enter(touch,previous) {
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  await tap('.hud-button--sail',touch);
  await wait("!!document.querySelector('#voyage[open].fleet [data-order]')");
  await s.settleDialog('#voyage');
  assert.equal(await s.ev("document.querySelectorAll('.yard-pick button').length"),2);
  const initial=await command();
  if (previous) assert.deepEqual(initial,previous);
  await shot(touch?'starter-touch':'starter');
  await tap('.yard-pick [data-order="hull.1"]',touch);
  assert.equal((await command()).hullId,1);
  assert.equal((await command()).bank,initial.bank);
  await shot(touch?'cutter-touch':'starter-cutter');
  await tap('.yard-pick [data-order="hull.0"]',touch);
  assert.equal((await command()).hullId,0);
  await tap('#voyage nav [data-tab="locker"]',touch);
  await tap('#voyage nav [data-tab="ships"]',touch);
  await wait("!!document.querySelector('#voyage .yard-list')");
}
async function inspect(i) {
  const title=JSON.stringify(HULLS[i].name);
  await wait(view('.yard-heading h3')+'?.textContent==='+title);
  assert.equal(await s.ev(view('.sea-sky h2')+'.textContent'),HULLS[i].name);
  assert.ok(await s.ev("document.querySelectorAll('.yard-list canvas').length===7"));
  assert.ok(await s.ev("document.querySelector('.fleet-pages').scrollWidth<=document.querySelector('.fleet-pages').clientWidth+1"));
}
try {
  await s.setViewport(VIEWPORTS[0]);
  await enter(false);
  const before=await command();
  await shot('command');
  await tap('.yard-tiers [data-tier="2"]');
  await inspect(2);
  await tap('.yard-tiers [data-tier="3"]');
  await inspect(4);
  if(!stations) {
    await tap('.hull-roles summary');
    assert.match(await s.ev(view('.hull-roles')+'.innerText'),/Iron Ram/);
    assert.equal(await s.ev(view('.hull-roles [data-crew-deck]')),null);
    await shot('roles');
    await tap('.hull-roles summary');
  }
  await tap('.yard-tiers [data-tier="1"]');
  await inspect(0);
  assert.deepEqual(await command(),before);
  await tap('[data-cycle="1"]');
  await inspect(1);
  await shot('cutter');
  // Activating a cycle button from the keyboard must retain focus.
  assert.equal(await s.ev('document.activeElement.dataset.cycle'),'1');
  await s.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});
  await s.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  await inspect(2);
  await tap('.yard-list [data-inspect="6"]');
  await inspect(6);
  assert.ok(await s.ev("document.querySelector('[data-order=\"hull.6\"]').disabled"));
  await shot('ark');
  await tap('[data-aspect="0.5"]');
  await s.wait(520);
  await shot('bow');
  await tap('[data-aspect="1"]');
  await s.wait(520);
  await shot('port');
  await tap('#voyage nav [data-tab="deck"]');
  assert.equal(await s.ev(view('.yard-turn')+'===null'),true);
  assert.deepEqual(await command(),before);
  await tap('#voyage nav [data-tab="locker"]');
  await tap('#voyage nav [data-tab="systems"]');
  await shot('upgrades');
  // The card deck quotes one Broadside. The older station view shows
  // three lanes hitting together and the bonus for the weak point.
  assert.equal(!!before.bells,!stations);
  const reading=(id,part='value')=>s.ev(view('[data-order="raise.'+id+'"] .system-'+part)+'.textContent');
  assert.equal(await reading('guns','reading'),stations?'Three-lane hit':'Broadside damage');
  assert.equal(await reading('guns'),stations?'10 → 13':'9 → 11');
  assert.equal(await reading('point'),stations?'8 → 9':'5 → 6');
  assert.equal(await reading('point','price'),'12 silver');
  assert.ok(await s.ev(view('[data-order="raise.guns"]')+'.disabled'));
  await tap('[data-order="raise.point"]');
  const upgraded=await command();
  assert.equal(upgraded.ranks.point,1);
  assert.equal(await reading('point'),stations?'9 → 10':'6 → 7');
  assert.equal(upgraded.bank,before.bank-12);
  await shot('installed');
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await enter(true,upgraded);
  const returned=await command();
  for(const [i,screen] of [VIEWPORTS[2],VIEWPORTS[3],{...VIEWPORTS[2],w:320,h:640},VIEWPORTS[4]].entries()) {
    await s.setViewport({...screen,dpr:1});
    await s.wait(430);
    await tap('.yard-list [data-inspect="'+(i+3)+'"]',true);
    await inspect(i+3);
    await tap('[data-aspect="1"]',true);
    await shot('phone-'+i);
    await tap('[data-cycle="-1"]',true);
    await inspect(i+2);
    await tap('[data-aspect="0"]',true);
  }
  assert.deepEqual(await command(),returned);
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log(stations?'Stations':'Four Bells','· Ship inspection, changing aspect, keyboard, four touch layouts and command preservation passed.');
} catch(e) {
  await shot('error');
  throw e;
} finally {
  console.log(s.logs.slice(-5));
  await s.close();
  server.close();
}

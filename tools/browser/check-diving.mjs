/** Test a real descent across a mid-dive reload, then the two exits,
 * the lost-fitting safety net at the yard, a swap and a pearl inlay. */
import assert from 'node:assert/strict';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { startReachPreview } from '../serve.mjs';
import { issueOrder } from '../sim/shoreFixtures.mjs';
import { diveFixture } from '../sim/diveFixtures.mjs';
import { liftOrder } from '../sim/fleetPilot.mjs';
import { bellStatus } from '../../src/systems/diving.js';
import { SUNKEN, REBUILD_PEARLS } from '../../src/data/sunkenGear.js';
import { serializeGame, parseSave } from '../../src/systems/persistence.js';

const {lower,world,wrecks,shipyard}=diveFixture();
const s=await startSession();
const {server,url}=await startReachPreview();
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),18000),expr);
const shot=async name=>{
  await s.frame();
  if(process.argv[2]) await s.screenshot(process.argv[2]+'/bell-'+name+'.png');
};
const saved=()=>s.ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship");
const button=id=>'#voyage button[data-order="'+id+'"]';
let touch=false;
async function resize(screen) {
  touch=screen.mobile;
  await s.setViewport({...screen,dpr:1});
  await s.wait(220);
}
async function tap(sel) {
  const p=await s.ev(`(()=>{
    const item=document.querySelector(${JSON.stringify(sel)});
    if(!item) return null;
    if(!item.matches('.dive-hit')) item.scrollIntoView({block:'nearest'});
    const rect=item.getBoundingClientRect();
    const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
    return [x,y,rect.width,rect.height,item.contains(document.elementFromPoint(x,y))];
  })()`);
  assert.ok(p?.[4],sel+' unobstructed at '+JSON.stringify(p));
  if(sel.includes('.dive-hit')) assert.ok(p[2]>=40 && p[3]>=40,sel+' large enough');
  await s.tap(p[0],p[1],touch);
  await s.frame();
}
async function boot(game) {
  if(game) {
    const raw=JSON.stringify(serializeGame(game));
    const check=parseSave(raw);
    assert.ok(check.ok,check.error);
    await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(raw)+")");
  }
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  await tap('.hud-button--sail');
  await wait("!!document.querySelector('#voyage[open].fleet [data-order]')");
  await s.settleDialog('#voyage');
}
async function fits() {
  assert.ok(await s.ev(`(()=>{
    const view=document.querySelector('#voyage .fleet-pages');
    return view.scrollWidth<=view.clientWidth && view.clientHeight>180;
  })()`));
}
try {
  await resize(VIEWPORTS[0]);
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  for(const sea of [0,5]) {
    const mark=wrecks.find(m=>m.sea===sea);
    const part=SUNKEN[sea];
    const g=lower(mark,part.bell);
    if(sea) await resize({...VIEWPORTS[2],w:320,h:640});
    await boot(g);
    await fits();
    await shot('lower-'+sea);
    while(g.ship.dive) {
      const stats=bellStatus(world,g.ship);
      const order=liftOrder(g.ship,stats);
      assert.ok(order);
      if(order==='dive.lift') await shot('bottom-'+sea);
      const pick=/^dive\.[012]$/.test(order);
      const direct=pick && (stats.level%2===0 || sea);
      await tap(direct?'.dive-hit[data-order="'+order+'"]':button(order));
      issueOrder(g,order);
      assert.deepEqual((await saved()).dive,g.ship.dive,order);
      if(pick && stats.level===2) {
        const before=await saved();
        await tap('#voyage [data-close]');
        await wait("!document.querySelector('#voyage[open]')");
        await boot();
        assert.deepEqual(await saved(),before);
        await fits();
        await shot('depth-'+sea);
        if(sea) await resize(VIEWPORTS[3]);
      }
    }
    assert.ok((await saved()).parts.includes(part.id));
    assert.equal((await saved()).wake,g.ship.wake);
    await wait("!!document.querySelector('#voyage[data-page=view]')");
  }

  const g=lower(wrecks[0]);
  issueOrder(g,'dive.1');
  await resize(VIEWPORTS[2]);
  await boot(g);
  const before=await saved();
  await tap(button('dive.cut'));
  await shot('abandon');
  await tap('#voyage header [data-help]');
  assert.ok(await s.ev("!!document.querySelector('[data-topic=wrecks][aria-pressed=true]')"));
  await tap('#voyage section [data-help]');
  assert.ok(await s.ev("!!document.querySelector('.bell-map[data-paused]')"));
  await tap('#voyage [data-cancel]');
  assert.deepEqual(await saved(),before);
  await tap(button('dive.cut'));
  await tap('#voyage [data-confirm]');
  const cut=await saved();
  assert.equal(cut.dive,null);
  assert.deepEqual(cut.taken,before.taken);
  await tap(button('mark.'+wrecks[0].id));
  await tap(button('dive.1'));
  await tap(button('dive.rise'));
  const ordinary=await saved();
  assert.equal(ordinary.dive,null);
  assert.ok(ordinary.taken.includes(wrecks[0].id));
  assert.deepEqual(ordinary.parts,before.parts);

  const dock=shipyard(6);
  dock.ship.pearls=REBUILD_PEARLS+8;
  dock.ship.taken.push(...wrecks.filter(m=>m.sea===0).map(m=>m.id));
  await resize(VIEWPORTS[0]);
  await boot(dock);
  await tap('#voyage nav [data-tab=log]');
  await tap('#voyage [data-tab=dives]');
  await fits();
  await shot('ledger');
  await tap(button('rebuild.leadline'));
  await tap(button('etch.leadline'));
  assert.equal((await saved()).pearls,0);
  await tap('#voyage [data-tab=locker]');
  await tap('#voyage [data-slot=mist]');
  await tap(button('swap.mist.leadline'));
  assert.ok((await saved()).slots.includes('leadline'));
  assert.ok((await saved()).etched.includes('leadline'));
  await resize(VIEWPORTS[2]);
  await tap('#voyage nav [data-tab=log]');
  await tap('#voyage [data-tab=dives]');
  await fits();
  await shot('list');
  await tap('#voyage .bell-ledger [open] [data-lead]');
  await wait("!!document.querySelector('#voyage.chart-open [data-sail]')");
  await tap('#voyage header [data-close]');
  await wait("!!document.querySelector('.hud-button--sail-route') && !document.querySelector('#voyage[open]')");
  const cast=await saved();
  assert.equal(cast.shore,null);
  assert.equal(cast.miles,dock.ship.miles);
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Dive taps, both seals, pump, in-progress reload, all three exits, rebuilding, inlay, swap and plotting passed.');
} finally {
  console.log(s.logs.slice(-5));
  await s.close();
  server.close();
}

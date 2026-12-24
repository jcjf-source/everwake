/** The Harbour page and the services it buys, by tapping, on three phone shapes: at the ordinary dock
 * (?view=flat), and at the building itself where Lantern Isle is drawn in 3D.
 *   node tools/browser/check-harbour.mjs [folder for screenshots] */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { openPage } from './shipPages.mjs';
import { startAtHarbour } from '../previewReach.js';
import { createTurnSystem } from '../../src/core/game.js';
import { serializeGame } from '../../src/systems/persistence.js';
import { doneBy } from '../../src/systems/homecoming.js';
import { REGIONS } from '../../src/data/archipelago.js';
import { mooring } from '../../src/world/seaChart.js';

const turns=createTurnSystem();
const order=(g,id)=>{const r=turns.perform(g,{type:'fleet',id});assert.ok(r.ok,id+' '+r.reason);};
/** Three chains broken, at Lantern Isle, with the homecoming already paid. */
function captain(harbour,more) {
  const g=startAtHarbour('everwake');
  for(const id of ['commission','bells.join']) order(g,id);
  const s=g.ship;
  for(const id of REGIONS.slice(0,3).flat()) {s.taken.push(id);s.visits.push(id);s.sites.push(id+'.1',id+'.2',id+'.3');}
  Object.assign(s,{chains:3,surfaced:'dived',kills:80,harbour,...more});
  s.hullWins[0]=20;
  g.progress.reach=doneBy(s);
  return g;
}
function atSea(g) {
  const s=g.ship;
  order(g,'cast');
  const near=mooring(g.world,REGIONS[2][0]);
  s.at={q:near.q+8,r:near.r};
  while(!g.world.isSailable(s.at)) s.at={q:s.at.q+1,r:s.at.r};
  g.player.position={...s.at};
  Object.assign(s,{cargo:7,hull:s.hull-5});
  return g;
}
const shots=process.argv[2];
const s=await startSession();
const {server,url}=await startReachPreview();
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),40000),expr);
const load=async (game,flat=false)=>{
  await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(JSON.stringify(serializeGame(game)))+")");
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url:url+(flat?'?view=flat':'')});
  await wait("!!document.querySelector('.hud-button--sail, #app[data-at-sea] [data-helm=view]')");
  await s.wait(1200);
};
const tap=async sel=>{
  await wait(`!!document.querySelector('${sel}:not(:disabled)')`);
  const at=await s.ev(`(()=>{const e=document.querySelector('${sel}');e.scrollIntoView({block:'center'});
    const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    return {x,y,top:e.contains(document.elementFromPoint(x,y))};})()`);
  assert.ok(at.top,sel+' is covered');
  await s.tap(at.x,at.y,true);
  await s.wait(500);
};
const saved=()=>s.ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship");
const card=id=>s.ev(`(()=>{const c=document.querySelector('[data-building=${id}]');
  return {still:c.querySelector('.harbour-still').dataset.still,done:c.querySelectorAll('.done').length,text:c.textContent};})()`);
/** Everything on the page fits, can be read and can be pressed, and nothing outshines the task card. */
const faults=()=>s.ev(`(()=>{const page=document.querySelector('#voyage .fleet-pages'),out=[];
  if(page.scrollWidth>page.clientWidth+1) out.push('wide');
  for(const b of page.querySelectorAll('button')) {
    const r=b.getBoundingClientRect(),name=b.textContent.trim().slice(0,30);
    if(r.height<44 || r.width<44) out.push('small '+name);
    if(b.scrollWidth>b.clientWidth+2) out.push('cut '+name);
    if(/btn-beacon/.test(getComputedStyle(b).borderImageSource)) out.push('lit '+name);
  }
  for(const e of page.querySelectorAll('.harbour-book *')) if(e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize)<12) out.push('text '+e.textContent.trim().slice(0,30));
  return out;})()`);
const phone=VIEWPORTS[2];
try {
  await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  for(const size of [phone,{...phone,w:320,h:640},VIEWPORTS[3]]) {
    const label=size.w+'x'+size.h,shot=async name=>shots && s.screenshot(`${shots}/harbour-${label}-${name}.png`);
    await s.setViewport(size);
    await s.send('Page.navigate',{url});
    await wait("!!document.querySelector('.hud-button--sail')");

    for(const flat of [true,false]) {
      const name=label+(flat?' ordinary dock':' on the island');
      await load(captain({refuge:1,chart:1},{bank:900,pearls:80}),flat);
      await tap('.hud-button--sail');
      if(flat) {
        assert.equal(await s.ev("document.querySelectorAll('#voyage [data-tab]')[1].dataset.tab"),'harbour',name);
        await tap('#voyage [data-tab=harbour]');
      } else {
        // The cottages can be mended, so their button is marked and opens their own page.
        await tap('#voyage .isle-place.ready[data-place=refuge]');
        assert.equal(await s.ev("document.querySelector('#voyage').dataset.page"),'isle-refuge',name);
      }
      assert.deepEqual(await faults(),[],name);
      assert.equal(await s.ev("document.querySelectorAll('.harbour-card').length"),flat?6:1);
      const missing=await s.ev(`(async()=>{const bad=[];for(const e of document.querySelectorAll('.harbour-still')) {
        const at=getComputedStyle(e).backgroundImage.match(/url\\("(.+?)"\\)/)?.[1];
        if(!at || !(await fetch(at)).ok) bad.push(e.dataset.still);} return bad;})()`);
      assert.deepEqual(missing,[],'pictures');
      const before=await card('refuge'),purse=(await saved()).bank;
      assert.equal(before.still,'refuge-ruin');
      await shot((flat?'':'isle-')+'ruin');
      await tap('[data-order="build.refuge"]');
      const after=await card('refuge');
      assert.deepEqual([after.still,after.done],['refuge-whole',2],name);
      assert.match(after.text,/Restored/);
      const ship=await saved();
      assert.equal(ship.harbour.refuge,2);
      assert.ok(ship.bank<purse,'paid');
      assert.deepEqual(await faults(),[],name+' after a repair');
      await shot((flat?'':'isle-')+'whole');
      // Two officers now, one for each job.
      await openPage(s,'crew',tap);
      await tap('[data-order="ashore.edda"]');
      assert.equal((await saved()).shoreMate,'edda');
      await shot((flat?'':'isle-')+'officers');
    }

    // Pilots stay in at high Wake. With calm water they bring the hold in too.
    const loud=atSea(captain({chart:1},{}));
    loud.ship.wake=75;
    await load(loud);
    await tap('[data-helm=view]');
    assert.match(await s.ev("document.querySelector('.harbour-order:disabled').textContent"),/Call a pilot.*70 Wake/s);
    await shot('refused');
    await load(atSea(captain({chart:1},{})));
    await tap('[data-helm=view]');
    await shot('pilot');
    const purseAtSea=(await saved()).bank;
    await tap('.harbour-order[data-order^="pilot."]');
    await wait("!!JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship.shore");
    const home=await saved();
    assert.deepEqual([home.cargo,home.bank],[0,purseAtSea+7],'the cargo is banked');
  }
  assert.deepEqual(s.logs.filter(line=>/^(EXC|error|LOG error)/.test(line)),[]);
  console.log('Harbour: a repair, two officers and a pilot passed at 390x844, 320x640 and 844x390');
} finally {
  server.close?.();
  server.kill?.();
  await s.close();
}
process.exit(0);

/** Run after npm run sim:fleet -- everwake all --samples. These are real
 * save files from the turn system, including all previous rewards. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { watch, unnecessaryRepair } from '../sim/fleetPilot.mjs';
import { submerged } from '../../src/systems/navalIntents.js';
const s=await startSession();
const {server,url}=await startReachPreview();
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),24000),expr);
const click=async sel=>assert.ok(await s.click(sel),sel);
const shot=async name=>{
  await s.wait(350);
  if (process.argv[2]) await s.screenshot(process.argv[2]+'/late-'+name+'.png');
};
const state=()=>s.ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship");
async function reopen() {
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail, #app[data-at-sea] [data-helm=deck]') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  await click(await s.ev("!!document.querySelector('.hud-button--sail')")?'.hud-button--sail':'[data-helm=deck]');
  await wait("!!document.querySelector('#voyage[open].fleet [data-order]')");
}
async function resume(name) {
  const raw=readFileSync('shots/crew/'+name+'.json','utf8');
  await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(raw)+")");
  await reopen();
  assert.deepEqual(await state(),JSON.parse(raw).zones.drownedReach.ship);
}
async function importCampaign(name,enemy) {
  const file=resolve('shots/crew/'+name+'.json');
  await s.settleDialog('#start-dialog');
  await click('#seed-button');
  await wait("document.querySelector('#world-dialog').open");
  await s.settleDialog('#world-dialog');
  await s.send('Page.setInterceptFileChooserDialog',{enabled:true});
  await click('#save-import');
  const {root}= (await s.send('DOM.getDocument')).result;
  const {nodeId}= (await s.send('DOM.querySelector',{nodeId:root.nodeId,selector:'#import-file'})).result;
  await s.send('DOM.setFileInputFiles',{nodeId,files:[file]});
  await s.send('Page.setInterceptFileChooserDialog',{enabled:false});
  await wait("document.querySelector('#confirm-dialog').open");
  await s.settleDialog('#confirm-dialog');
  await click('#confirm-ok');
  if (enemy) {
    await wait(`!!document.querySelector('#battle-dialog[open] [data-enemy="${enemy}"]')`);
    await s.settleDialog('#battle-dialog');
  } else await wait("!document.querySelector('dialog[open]')");
  assert.deepEqual(await state(),JSON.parse(readFileSync(file,'utf8')).zones.drownedReach.ship);
  if (enemy) return;
  await click('.hud-button--sail');
  await wait("!!document.querySelector('#voyage[open].fleet [data-order]')");
}
try {
  await s.setViewport(VIEWPORTS[0]);
  await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await importCampaign('final-dock');
  await shot('ark');
  await click('nav [data-tab=crew]');
  await click('nav [data-tab=banners]');
  await click('[data-tab=prows]');
  await shot('prows');
  await click('[data-order="prow.0"]');
  assert.equal((await state()).prow,0);
  await click('[data-tab=locker]');
  await shot('locker');
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await click('[data-slot]');
  await shot('slots');
  await click('[data-clear-slot]');
  await s.setViewport(VIEWPORTS[0]);
  await click('nav [data-tab=log]');
  await click('[data-tab=dives]');
  await shot('pearls');
  await click('#voyage header [data-close]');
  await wait("!document.querySelector('dialog[open]')");
  await importCampaign('captain-6','pallbearer');
  await shot('captain');
  await resume('escort');
  await shot('escort');
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await shot('escort-phone');
  await click('[data-order=signal]');
  assert.match(await s.ev("document.querySelector('.sea-tender').innerText"),/safe/);
  await click('[data-order=end]');
  assert.equal((await state()).convoy.hp,15);
  await s.setViewport(VIEWPORTS[0]);
  await resume('diving');
  await shot('dive');
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await shot('phone-dive');
  await click('[data-order="dive.rise"]');
  assert.equal((await state()).dive,null);
  assert.ok((await state()).playtime.diving>0);
  await s.setViewport(VIEWPORTS[0]);
  await resume('legend-1');
  await click('nav [data-tab=leads]');
  await click('[data-tab=legends]');
  await shot('story');
  await click('[data-lead="legend-0"]');
  await click('[data-order="mark.legend-0"]');
  assert.equal((await state()).quarry,'legend-0');
  await shot('ghost');
  await resume('guardian-4');
  await shot('guardian');
  await s.setViewport({...VIEWPORTS[3],dpr:1});
  await shot('wide');
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await resume('leviathan');
  await shot('sea');
  assert.ok((await state()).slots.length>=6);
  const stages=new Set();
  let reloaded=false;
  for(let turn=0;turn<45;turn++) {
    const ship=await state();
    if (!ship.battle) break;
    if (!stages.has(ship.battle.phase)) await shot('stage-'+ship.battle.phase);
    stages.add(ship.battle.phase);
    if (turn===1) {
      await s.setViewport(VIEWPORTS[0]);
      await shot('monster');
    }
    for(const id of watch(ship)) {
      if (unnecessaryRepair(await state(),id)) continue;
      if (id.startsWith('station.')) await click('#voyage [data-post="'+id+'"]:enabled');
      await click('#voyage [data-order="'+id+'"]:enabled');
      const current=await state();
      if (!current.battle) break;
      if (!reloaded && submerged(current.battle)) {
        await reopen();
        assert.deepEqual(await state(),current);
        assert.match(await s.ev("document.querySelector('.sea-intent').innerText"),/Driven under/);
        reloaded=true;
      }
    }
  }
  await shot('win');
  assert.equal((await state()).finished,true);
  assert.equal(stages.size,4);
  assert.ok(reloaded);
  await click('[data-tab=log]');
  const time=(await state()).playtime;
  assert.ok(time.partial && time.splits[7]>0);
  await click('nav [data-tab=record]');
  await click('.voyage-time summary');
  assert.match(await s.ev("document.querySelector('.voyage-time').innerText"),/Leviathan/);
  await shot('time');
  await click('nav [data-tab=deck]');
  await click('[data-order=tow]');
  await click('[data-confirm]');
  await click('[data-order=season]');
  await click('[data-confirm]');
  const next=await state();
  assert.equal(next.season,1);
  assert.equal(next.chains,0);
  assert.equal(next.playtime.splits[7],null);
  assert.equal(next.playtime.naval,0);
  assert.equal(next.playtime.partial,false);
  assert.equal(next.hullId,6);
  assert.ok(next.slots.length>=6);
  await shot('return');
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Late docks, captain import, saved guardian, final encounter, tow and next tide passed.');
} catch(e) {
  await shot('error');
  console.log(await s.ev("document.body.innerText.slice(-950)"));
  throw e;
} finally {
  console.log(s.logs.slice(-8));
  await s.close();
  server.close();
}

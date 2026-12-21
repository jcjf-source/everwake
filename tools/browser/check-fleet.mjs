import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { plan } from '../sim/naval.mjs';

const s = await startSession();
const { server, url } = await startReachPreview();
const shot = async name => {
  await s.wait(510);
  if (process.argv[2]) await s.screenshot(process.argv[2]+'/fleet-'+name+'.png');
};
const wait = async expr => assert.ok(await s.until(()=>s.ev(expr),18000),expr);
const click = async sel => assert.ok(await s.click(sel),sel);
const tab = id => click('#voyage [data-tab="'+id+'"]');
const order = id => click('#voyage [data-order="'+id+'"]:enabled');
const data = () => s.ev("JSON.parse(sessionStorage.getItem('everwake.save'))?.zones.drownedReach");
async function open() {
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  await click('.hud-button--sail');
  await wait("!!document.querySelector('#voyage[open].fleet [data-order]')");
}
async function reload() {
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url});
}
try {
  await s.setViewport(VIEWPORTS[0]);
  await reload();
  await open();
  await shot('quay');
  await tab('locker');
  await order('part.mist');
  await order('part.barb');
  await shot('fittings');
  assert.deepEqual((await data()).ship.slots,['oak','barb']);
  await order('part.barb');
  await order('part.mist');
  await tab('ships');
  await shot('hulls');
  await tab('systems');
  await shot('systems');
  await tab('crew');
  await order('mate.edda');
  assert.equal((await data()).ship.mate,'edda');
  await shot('crew');
  await order('mate.bryn');
  await tab('hone');
  await shot('drill');
  await tab('legends');
  await shot('legends');
  await tab('deck');
  await order('cast');
  await shot('chart');
  await tab('ports');
  await shot('ports');
  await click('[data-dest=gulls]');
  await shot('course');
  await order('rig');
  assert.equal((await data()).ship.quiet,true);
  await shot('quiet');
  await order('rig');
  await tab('view');
  await shot('sail');
  await click('[data-sail]');
  await tab('deck');
  assert.ok((await data()).ship.course);
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await shot('phone');
  for(let i=0;i<12 && !(await data()).ship.battle;i++) await click('[data-sail]');
  await shot('fight');
  const saved=(await data()).ship;
  assert.ok(saved.battle);
  await reload();
  await open();
  assert.deepEqual((await data()).ship,saved);
  await s.setViewport(VIEWPORTS[0]);
  await shot('resumed');
  for(let i=0;i<30 && (await data()).ship.battle;i++) {
    for(const id of plan((await data()).ship,'mixed')) {
      await order(id);
      if (!(await data()).ship.battle) break;
    }
  }
  await shot('victory');
  await tab('prizes');
  await shot('prize');
  await click('[data-pick="double"]');
  await order('claim.0.double.oak');
  assert.deepEqual((await data()).ship.slots,['double','mist']);
  assert.equal((await data()).ship.hull,20);
  await order('land');
  await shot('beach');
  await open();
  await shot('island');
  await click('[data-walk="0"]');
  await wait("!!document.querySelector('#voyage[open] [data-order=swear]')");
  await shot('oath');
  await order('swear');
  assert.deepEqual((await data()).ship.sworn,['gulls']);
  await order('withdraw');
  await click('[data-confirm]');
  assert.deepEqual((await data()).ship.sworn,[]);
  await click('[data-walk="1"]');
  await s.wait(1600);
  await wait("!!document.querySelector('#voyage[open] [data-order=\"site.1\"]')");
  await shot('site');
  await order('site.1');
  await shot('battle');
  assert.equal((await data()).ship.raid,'gulls.1');
  await reload();
  await wait("!!document.querySelector('#battle-dialog[open] [data-kind=endTurn]')");
  await s.settleDialog('#start-dialog');
  await shot('restored');
  assert.equal((await data()).ship.raid,'gulls.1');
  await click('#battle-dialog [data-kind=endTurn]');
  await shot('second-round');
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Shipyard, sailing, blockade, landing, walking, battle and both reloads passed.');
} catch(e) {
  console.log(await s.ev("document.body.innerText.slice(-1100)"));
  await shot('error');
  throw e;
} finally {
  console.log(s.logs.slice(-12));
  await s.close();
  server.close();
}

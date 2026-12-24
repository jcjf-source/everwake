/** Cast off after the third chain, meet the Leviathan, and be left afloat outside the dock.
 * node tools/browser/check-surfacing.mjs [shots folder] [--small | --wide] [--stations] */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { launchFixture, issueOrder } from '../sim/shoreFixtures.mjs';
import { serializeGame } from '../../src/systems/persistence.js';
import { equipCrew } from '../sim/crewOrders.mjs';
import { createTurnSystem } from '../../src/core/game.js';

const args=process.argv.slice(2),shots=args.find(a=>!a.startsWith('--'));
const stations=args.includes('--stations'),wide=args.includes('--wide');
const view={...VIEWPORTS[2],dpr:1,...(args.includes('--small')?{w:320,h:640}:wide?{w:844,h:390}:{w:390,h:844})};
const label=(stations?'stations-':'')+view.w;

function dock() {
  const g=launchFixture('everwake').shipyard(3),s=g.ship,turns=createTurnSystem();
  delete s.surfaced;
  s.bank=6000;
  if(!stations) {
    issueOrder(g,'bells.join');
    issueOrder(g,'hull.3');
    for(const key of ['point','struts','guns','keel']) s.ranks[key]=3;
    equipCrew(s,a=>assert.ok(turns.perform(g,a).ok),false,1);
    issueOrder(g,'rest');
  } else s.hull=12;
  return JSON.stringify(serializeGame(g));
}

const s=await startSession();
const {server,url}=await startReachPreview({stations});
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),24000),expr);
const saved=()=>s.ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship");
const board="document.querySelector('#crew-orders')?.contentDocument";
const shot=async name=>{
  await s.wait(350);
  if(shots) await s.screenshot(shots+'/surfacing-'+label+'-'+name+'.png');
};
async function tap(sel,doc='document') {
  const p=await s.ev(`(()=>{
    const e=${doc}?.querySelector(${JSON.stringify(sel)});
    if(!e || e.disabled) return null;
    e.scrollIntoView({block:'nearest'});
    const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    const frame=e.ownerDocument.defaultView.frameElement?.getBoundingClientRect();
    return {x:x+(frame?.left??0),y:y+(frame?.top??0),free:e.contains(e.ownerDocument.elementFromPoint(x,y))};
  })()`);
  assert.ok(p?.free,sel+' '+JSON.stringify(p));
  await s.tap(p.x,p.y,true);
  await s.wait(90);
}
const has=(sel,doc=board)=>`!!${doc}?.querySelector(${JSON.stringify(sel)})`;
async function text(sel,doc=board) { return (await s.ev(`${doc}.querySelector(${JSON.stringify(sel)}).textContent`)).replace(/\s+/g,' '); }
const fits=async()=>assert.ok(await s.ev(`(()=>{
  const e=${board}.querySelector('#surfacing'),r=e.getBoundingClientRect(),w=e.ownerDocument.defaultView;
  return r.width>0 && r.left>=0 && r.right<=w.innerWidth+1 && r.top>=0 && e.scrollWidth<=e.clientWidth+1 && parseFloat(w.getComputedStyle(e).fontSize)>=12;
})()`),'The strip fits');
async function reopen() {
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
}

try {
  await s.setViewport(view);
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(dock())+")");
  await reopen();
  await tap('.hud-button--sail');
  await wait("!!document.querySelector('#voyage[open] [data-order=cast]:enabled')");
  await s.settleDialog('#voyage');
  await tap('#voyage [data-order=cast]');
  if(stations) {
    await wait("!!document.querySelector('#voyage[open] [data-order=end]')");
    assert.match(await text('#voyage','document'),/dives after round 6 · It can’t sink you/);
    await shot('open');
    for(let round=1;round<=6;round++) {
      assert.equal((await saved()).battle.round,round);
      await tap('#voyage [data-order=end]');
      if(round===5) await shot('last');
    }
  } else {
    await wait(has('#done'));
    assert.match(await text('#sheet,dialog[open]'),/can’t win this fight or lose it/);
    await shot('greeting');
    await tap('#done',board);
    for(let turn=1;turn<=4;turn++) {
      assert.match(await text('#surfacing'),new RegExp('Turn '+turn+' of 4'));
      await fits();
      if(turn===1) await shot('board');
      if(turn===2) {
        // Left and come back to: the same turn, and the rules are not read out again.
        await s.send('Page.navigate',{url:'about:blank'});
        await s.send('Page.navigate',{url});
        await wait(has('#game:not([data-phase=movie]) #commit'));
        await wait(`/Turn 2 of 4/.test(${board}?.querySelector('#surfacing')?.textContent)`);
        await s.wait(500);
        assert.ok(!await s.ev(has('dialog[open]')));
      }
      await tap('#example',board);
      if(turn===4) await shot('last');
      await wait(`${board}.querySelector('#commit').disabled===false`);
      await tap('#commit',board);
      await wait(has('#game:not([data-phase=movie])'));
    }
    await wait(has('#end:not([hidden])'));
    assert.match(await text('#result'),/The Leviathan dives/);
    await shot('end');
    await tap('#again',board);
  }
  await wait("!document.querySelector('#voyage #crew-orders') && !document.querySelector('#voyage [data-order=end]')");
  const after=await saved();
  assert.ok(!after.battle && after.hull>=1 && after.losses===0 && ['dived','scarred'].includes(after.surfaced));
  assert.equal(after.shore,null);
  await shot('after');
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Surfaced, stayed its turns and dived at '+view.w+'x'+view.h+(stations?' under the station rules':'')+'. Hull '+after.hull+', '+after.surfaced+'.');
} finally {
  console.log(s.logs.slice(-5));
  if(shots) await shot('final').catch(()=>{});
  await s.close();
  server.close();
}

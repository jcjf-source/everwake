/** Inspect the actual guardian victory, close it and replay with the same save. */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { launchFixture, issueOrder } from '../sim/shoreFixtures.mjs';
import { SEA_RULES } from '../../src/data/seaRules.js';
import { TIERS } from '../../src/data/hulls.js';
import { serializeGame } from '../../src/systems/persistence.js';


const {world,shore,resume}=launchFixture('great-links');
function guardian(sea) {
  const g=shore(sea,3,0),s=g.ship;
  s.sites.push(s.shore+'.3');
  g.player.position={...world.islands.find(p=>p.id===s.shore).landing.land};
  g.memory.observe(g.player.position,g.memory.sight);
  issueOrder(g,'boss');
  const b=s.battle;
  b.hp=1;
  b.phase=2;
  b.enemy=b.pos;
  b.weak=b.pos+b.facing;
  const data=serializeGame(g);
  assert.equal(resume(data).ship.battle.hp,1);
  return JSON.stringify(data);
}
const s=await startSession();
const {server,url}=await startReachPreview();
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),24000),expr);
const saved=()=>s.ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship");
const shot=async label=>{
  await s.frame();
  if(process.argv[2]) await s.screenshot(process.argv[2]+'/chain-'+label+'.png');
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
  for(const chain of [1,4,6,3,5,2]) {
    const phone=[3,5,6].includes(chain),flat=chain===2;
    const view=phone?{...VIEWPORTS[2],w:320,h:640,dpr:1}:VIEWPORTS[0];
    if(flat) await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await s.setViewport(view);
    await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(guardian(chain-1))+")");
    await reopen();
    await tap('.hud-button--sail',phone);
    await wait("!!document.querySelector('#voyage[open] [data-order=spear]:enabled')");
    await s.settleDialog('#voyage');
    if(flat) await s.ev(`(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,...args) {
        return kind==='webgl2' && this.closest('.reach-dawn')?null:get.call(this,kind,...args);
      };
    })()`);
    const before=await saved();
    assert.equal(before.battle.sea,chain-1);
    const rule=SEA_RULES[chain-1];
    assert.ok((await s.ev("document.querySelector('.sea-law').textContent")).includes(rule.name));
    assert.ok(await s.ev(`(()=>{
      const dialog=document.querySelector('#voyage'), status=dialog.querySelector('.sea-law');
      const box=status.getBoundingClientRect();
      return dialog.scrollWidth<=dialog.clientWidth+1 && box.left>=0 && box.right<=innerWidth+1 &&
        box.height>0 && box.top>=0 && box.bottom<=innerHeight+1;
    })()`),'Unreadable sea condition for '+rule.name);
    await shot(chain+'-battle');
    await tap('#voyage [data-order=spear]',phone);
    await wait("!!document.querySelector('#voyage[data-page=sever] .reach-dawn canvas')?.clientWidth");
    const after=await saved();
    assert.equal(after.chains,chain);
    const tier=TIERS.find(t=>t.chains===chain);
    if(tier) assert.ok((await s.ev("document.querySelector('.dawn-story').textContent")).includes(tier.label));
    assert.ok(!after.battle && !after.finished);
    assert.equal(after.bank,before.bank+35+(chain-1)*20);
    assert.equal(await s.ev("!!document.querySelector('.reach-dawn canvas').getContext('2d')"),flat);
    await shot(chain+'-snap');
    if(!flat) {
      await tap('.reach-dawn [data-hide]',phone);
      await s.wait(870);
      await shot(chain+'-fall');
      await s.wait(3550);
      await tap('.reach-dawn [data-restore]',phone);
    }
    await shot(chain+'-open');
    await tap('.reach-dawn [data-tab=log]',phone);
    await wait("!document.querySelector('.reach-dawn')");
    await tap('#voyage nav [data-tab=record]',phone);
    await tap('[data-tab=sever]',phone);
    await wait("!!document.querySelector('.reach-dawn canvas')");
    await tap('.reach-dawn [data-tab=deck]',phone);
    await wait("!!document.querySelector('#voyage[data-page=deck]')");
    assert.deepEqual(await saved(),after);
    console.log('Chain '+chain+' awarded once. Log replay and dock return passed.');
  }
  // A replay can also begin while the player is standing at an enemy fortress.
  const landing=serializeGame(shore(3,3));
  await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(JSON.stringify(landing))+")");
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  const ashore=await saved();
  await tap('.hud-button--sail');
  await wait("!!document.querySelector('#voyage[open] nav [data-tab=log]')");
  await s.settleDialog('#voyage');
  await tap('#voyage nav [data-tab=log]');
  await tap('#voyage nav [data-tab=record]');
  await tap('[data-tab=sever]');
  await wait("!!document.querySelector('.reach-dawn [data-close]')");
  await tap('.reach-dawn [data-close]');
  await wait("!document.querySelector('dialog[open]')");
  assert.deepEqual(await saved(),ashore);
  console.log('Away from a dock the replay returns to the island without advancing play.');
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
} finally {
  console.log(s.logs.slice(-4));
  await s.close();
  server.close();
}

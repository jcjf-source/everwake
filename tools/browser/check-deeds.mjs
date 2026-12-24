/** Do an island's deed and take a sentry's swap, on two phones. */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { launchFixture, issueOrder } from '../sim/shoreFixtures.mjs';
import { battleChoice } from '../sim/policy.mjs';
import { createTurnSystem } from '../../src/core/game.js';
import { createCombatReactions } from '../../src/systems/battleFlow.js';
import { serializeGame } from '../../src/systems/persistence.js';
import { TECHNIQUE_IDS } from '../../src/data/battleCards.js';
import { FULL_DECK, deckSize } from '../../src/systems/deck.js';
import { REGIONS } from '../../src/data/archipelago.js';
import { mooring } from '../../src/world/seaChart.js';

const {shipyard,world}=launchFixture();
const turns=createTurnSystem({reactions:createCombatReactions()});

/** Landed on Slag Beach, with one dock of the sea already won. */
function landed(at) {
  const g=shipyard(3),s=g.ship,[slag,other]=['slag',REGIONS[3].find(id=>id!=='slag')];
  for(const id of [other,slag]) { s.taken.push(id);s.visits.push(id); }
  s.sites.push(other+'.1',other+'.3');
  s.shore=slag;
  s.at=mooring(world,slag);
  g.player.position={...at};
  g.memory.observe(g.player.position,g.memory.sight);
  return g;
}
function swap() {
  const g=landed(world.chart.sites.slag[1].at);
  g.progress.techniques=[...new Set([...g.progress.techniques,...TECHNIQUE_IDS.slice(0,30)])];
  g.player.deck.techniques=TECHNIQUE_IDS.slice(0,FULL_DECK-deckSize(g));
  g.player.maxHealth=g.player.health=200;
  issueOrder(g,'site.1');
  while(g.battle) assert.ok(turns.perform(g,battleChoice(g,{spend:'free'})).ok);
  assert.equal(g.scene?.pick.pool,'sentry');
  return g;
}

const s=await startSession();
const {server,url}=await startReachPreview();
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),24000),expr);
const zone=()=>s.ev("JSON.parse(sessionStorage.getItem('everwake.save'))");
const ship=async()=>(await zone()).zones.drownedReach.ship;
const shot=async label=>{
  await s.wait(340);
  if(process.argv[2]) await s.screenshot(process.argv[2]+'/deeds-'+label+'.png');
};
async function tap(sel) {
  await s.ev(`document.querySelector(${JSON.stringify(sel)})?.scrollIntoView({block:'center'})`);
  await s.frame();
  const p=await s.ev(`(()=>{
    const e=document.querySelector(${JSON.stringify(sel)});
    if(!e || e.disabled) return null;
    const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    return [x,y,e.contains(document.elementFromPoint(x,y)),r.width,r.height];
  })()`);
  assert.ok(p?.[2] && p[3]>=38 && p[4]>=38,sel+' '+JSON.stringify(p));
  await s.tap(p[0],p[1],true);
  await s.frame();
}
async function load(game) {
  await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(JSON.stringify(serializeGame(game)))+")");
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url});
}
const fits=()=>s.ev("[...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=innerWidth+1)");
// Every line of the deed can be read at arm's length.
const small=()=>s.ev("[...document.querySelectorAll('.isle-job *')].filter(e=>e.childElementCount===0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.textContent)");

try {
  for(const [w,h] of [[390,844],[320,640]]) {
    await s.setViewport({...VIEWPORTS[2],w,h});
    await s.send('Page.navigate',{url});
    await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");

    await load(landed(world.chart.sites.slag[1].at));
    await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
    await s.settleDialog('#start-dialog');
    await tap('.hud-button--sail');
    await wait("!!document.querySelector('#voyage[open] [data-order=deed]')");
    await s.settleDialog('#voyage');
    assert.ok(await fits());
    assert.deepEqual(await small(),[]);
    // The lit order is whole and in sight as the page opens. The deed stands under it and the fight.
    assert.ok(await s.ev(`(()=>{
      const lit=document.querySelector('#voyage .shore-plans .coast-course'),r=lit.getBoundingClientRect(),
        fight=document.querySelector('[data-order="site.1"]').getBoundingClientRect(),
        deed=document.querySelector('.isle-job').getBoundingClientRect();
      return [r.top+4,r.bottom-4].every(y=>lit.contains(document.elementFromPoint(r.left+r.width/2,y))) && deed.top>=Math.max(r.bottom,fight.bottom);
    })()`),'the lit order is in sight, above the deed');
    await shot('page-'+w);
    await s.ev("document.querySelector('[data-order=deed]').scrollIntoView({block:'end'})");
    await shot('terms-'+w);
    const before=await ship();
    await tap('[data-order=deed]');
    await wait("!document.querySelector('[data-order=deed]')");
    const after=await ship();
    assert.deepEqual(after.deeds,['slag']);
    assert.equal(after.bank,before.bank+18);
    assert.ok(await s.ev("document.querySelector('#voyage').textContent.includes('Deed done')"));
    assert.ok(await fits());
    await shot('done-'+w);

    await load(swap());
    await wait("document.querySelectorAll('.event-pick').length===3");
    await s.wait(900);
    assert.ok(await fits());
    await shot('swap-'+w);
    const deck=(await zone()).player.deck;
    await tap('.event-pick[data-option="0"]');
    await wait("!document.querySelector('dialog[open] .event-pick')");
    assert.equal((await zone()).player.deck.techniques.length,deck.techniques.length+1);
    assert.equal(Object.values((await zone()).player.deck.cut).reduce((a,b)=>a+b,0),1);
  }
  console.log('A deed and a swap: ok');
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
} catch(e) {
  await shot('error');
  throw e;
} finally {
  await s.close();
  server.close();
}

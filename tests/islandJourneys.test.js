import test from 'node:test';
import assert from 'node:assert/strict';
import { launchFixture, issueOrder as order } from '../tools/sim/shoreFixtures.mjs';
import { WALKS } from '../tools/sim/vaultRoutes.mjs';
import { serializeGame } from '../src/systems/persistence.js';
import { createTurnSystem } from '../src/core/game.js';
import { port, landPath, mooring } from '../src/world/seaChart.js';
import { QUESTS, earned, progressAt, cacheSilver } from '../src/data/islandQuests.js';
import { VAULTS } from '../src/data/islandVaults.js';
import { islandTask, nextIsland } from '../src/systems/islandJourneys.js';
import { sentriesToGo } from '../src/systems/firstChain.js';
import { fleetOrders, siteOrders } from '../src/systems/fleet.js';
import { walkVault, vaultMoves } from '../src/systems/vaultWalk.js';
import { landingRules, OFFICERS } from '../src/data/company.js';
import { REGIONS, regionOf } from '../src/data/archipelago.js';
import { islandLine, nellAboard, lanternNotes } from '../src/data/wanderers.js';
import { capacity } from '../src/data/shipyard.js';
import { maxHull, engageFleet } from '../src/systems/naval.js';
import { shipFit } from '../src/bells/shipFit.js';
import { islandJob, islandLog, lanternLog } from '../src/ui/islandJobs.js';
import { vaultView } from '../src/ui/vaultView.js';
import { tap } from '../src/ui/shore.js';

const {shipyard,resume,world:w}=launchFixture('headland');
const turns=createTurnSystem();
const can=(g,id)=>fleetOrders(g).some(o=>o.id===id && !o.disabled);
const save=g=>serializeGame(g,{savedAt:'2026-12-23T00:00:00.000Z'});
const load=g=>resume(save(g));
const move=(g,to)=>turns.perform(g,{type:'move',to});
function walk(g,at) {
  for(const h of landPath(g,at).slice(1)) assert.ok(move(g,h).ok);
}
// These unit fixtures stand in for the crossing and blockade. The fleet
// simulation plays the same jobs in an unedited run from Lantern Isle.
function visit(g,id) {
  const s=g.ship;
  if(!s.taken.includes(id)) s.taken.push(id);
  if(!s.visits.includes(id)) s.visits.push(id);
  s.shore=id;s.at=mooring(w,id);
  g.player.position={...port(w,id).landing.land};
  g.memory.observe(g.player.position,g.memory.sight);
  return g;
}
function enter(g,id) {
  visit(g,id);
  assert.ok(tap(g,w.chart.inland[id].at).path.length);
  walk(g,w.chart.inland[id].at);
  assert.ok(islandJob(g).includes('data-order="quest.enter"'));
  order(g,'quest.enter');
  return g;
}
function descend(g,id,route='both') {
  enter(g,id);
  for(const i of WALKS[id][route]) order(g,'below.'+i);
  assert.equal(g.ship.below,undefined);
}
function job(g,q,choice) {
  visit(g,q.ruin);
  walk(g,w.chart.inland[q.ruin].at);
  assert.ok(islandJob(g).includes(q.trace));
  assert.ok(islandJob(g).includes('data-order="quest.'+choice+'"'));
  order(g,'quest.'+choice);
  assert.ok(!can(g,'quest.land') && !can(g,'quest.sea'));
  for(const step of q[choice].route) {
    const t=islandTask(g);
    assert.equal(t.stop,step);
    assert.ok(islandJob(g).includes(t.stop.action));
    assert.ok(islandLog(g).includes(t.stop.action));
    walk(g,t.at);
    assert.equal(tap(g,t.at)?.page,'island');
    if(t.test==='guard') {
      assert.ok(!can(g,'quest.step'));
      g.ship.sites.push(t.site.id);
    }
    const kits=g.ship.repairs,hp=g.player.health;
    assert.ok(islandJob(g).includes('data-order="quest.step"'));
    order(g,'quest.step');
    assert.equal(g.ship.repairs,kits-Number(t.test==='kit'));
    assert.equal(g.player.health,hp-(t.test==='health'?6:0));
  }
  assert.ok(!can(g,'quest.step'));
  assert.ok(sentriesToGo(g.ship,q.ruin)===0);
  const beaten=q[choice].route.some(r=>r.test==='guard') || g.ship.sites.includes(q.ruin+'.3');
  if(!beaten) assert.ok(g.ship.sites.includes(q.ruin+'.'+q[choice].pass));
}

test('each floor has a short route and a harder walk through two distinct caches',()=>{
  for(const [id,map] of Object.entries(VAULTS)) {
    const {direct,both}=WALKS[id];
    assert.ok(direct.length<both.length);
    for(const route of [direct,both]) {
      const v=walkVault(id,route);
      assert.equal(map.rooms[v.at].mark,'V');
      assert.equal(v.loot,route===both?3:0);
      assert.equal(walkVault(id,[...route,0]),null);
      assert.deepEqual(vaultMoves(v),[]);
      assert.ok(map.rooms.every(r=>r.name && r.next.length));
    }
    if(id==='anvil') assert.equal(walkVault(id,direct).found,'q');
    if(id==='copper') assert.equal(walkVault(id,direct).rust,false);
  }
});

test('gas, saw cuts, thin ice, overheating, shutters and empty bowls all change legal moves',()=>{
  const at=(id,path,mark)=>vaultMoves(walkVault(id,path)).find(t=>t.room.mark===mark);
  assert.equal(at('pines',[5],'x').cost,3);
  assert.equal(at('pines',[5,1,5],'x').cost,1);
  assert.match(at('log',[3,0,1],'x').why,/lift/);
  assert.match(at('rink',[5],'S').why,/Broken/);
  assert.ok(vaultMoves(walkVault('anvil',[10,9,10,9])).some(m=>m.why.includes('hot')));
  assert.match(at('copper',[5,0,1,2,3],'b').why,/knot/);
  assert.match(at('keel',[4,0,1],'b').why,/bowl/);
});

test('a lamp can run out without stranding a captain, storing free treasure or moving on the beach',()=>{
  const q=QUESTS[0],g=enter(shipyard(0),q.deep);
  for(const i of [5,0,5,0,5,0,5,0,5,0]) order(g,'below.'+i);
  const s=g.ship,at=g.player.position,before=save(g);
  assert.equal(walkVault('pines',s.below).light,0);
  for(const id of ['quest.enter','tow','site.2','below.5','below.4','cast','bells.join']) {
    assert.equal(turns.perform(g,{type:'fleet',id}).ok,false,id);
  }
  assert.ok(!move(g,landPath(g,port(w,q.deep).landing.land)[1]).ok);
  assert.deepEqual(save(g),before);
  assert.deepEqual(load(g).ship.below,s.below);
  order(g,'below.restart');
  assert.deepEqual(s.below,[]);
  order(g,'below.leave');
  assert.equal(s.isles,undefined);
  assert.equal(s.bank,520);
  assert.deepEqual(g.player.position,at);
  assert.ok(can(g,'quest.enter'));
});

test('every descent can be reloaded mid-step and revisited for missing secrets, without duplicate payment',()=>{
  for(const q of QUESTS) {
    let g=shipyard(q.region);
    descend(g,q.deep,'direct');
    assert.equal(g.ship.bank,520);
    assert.ok(siteOrders(g)[1].done && !siteOrders(g)[2].done);
    assert.equal(nextIsland(g.ship,q),q.ruin);
    enter(g,q.deep);
    for(const i of WALKS[q.deep].both) {
      const state=g.ship.below;
      const back=load(g);
      assert.deepEqual(back.ship.below,state);
      g=back;
      const page=vaultView(g.ship,fleetOrders(g));
      assert.ok(!page.includes('undefined') && !page.includes('NaN'));
      assert.ok(page.includes('data-order="below.'+i+'"'));
      order(g,'below.'+i);
    }
    assert.equal(earned(g.ship,q),null);
    assert.equal(progressAt(g.ship,q).haul,7);
    assert.equal(siteOrders(g)[3].needs,false);
    assert.equal(siteOrders(g)[3].done,false);
    const sites=g.ship.sites.slice();
    descend(g,q.deep);
    assert.deepEqual(g.ship.sites,sites);
    assert.equal(g.ship.pearls,2);
    assert.equal(load(g).ship.bank,520+cacheSilver(q));
  }
});

test('an oath still needs both sentries, while a job can finish after the dock opens',()=>{
  const q=QUESTS[0],g=visit(shipyard(0),q.deep);
  walk(g,siteOrders(g)[0].at);
  order(g,'swear');
  descend(g,q.deep);
  assert.deepEqual(g.ship.sites,['pines.0']);
  assert.ok(siteOrders(g)[3].needs);
  assert.equal(progressAt(g.ship,q).haul,7);
  visit(g,q.ruin);
  g.ship.sites.push('tide.1','tide.2','tide.3');
  job(g,q,'land');
  assert.equal(earned(load(g).ship,q),'land');
});

test('the promise shows its full cost before committing and always leaves the option to fight',()=>{
  for(const [ruin,choice,price,index] of [['tide','sea','1 repair kit',1],['flint','land','6 health',2]]) {
    const q=QUESTS.find(q=>q.ruin===ruin),g=visit(shipyard(q.region),ruin);
    g.ship.repairs=0;
    g.player.health=6;
    walk(g,w.chart.inland[ruin].at);
    const sign=islandJob(g),cost='Spend '+price+' or defeat the sentry';
    assert.ok(sign.includes(cost));
    order(g,'quest.'+choice);
    for(const step of q[choice].route) {
      const t=islandTask(g);
      walk(g,t.at);
      if(step.at!==index) { order(g,'quest.step');continue; }
      assert.equal(t.cost,cost);
      assert.ok(can(g,'site.'+index));
      assert.ok(!can(g,'quest.step'));
      assert.ok(!islandJob(g).includes('data-order="quest.step"'));
      const before=save(g);
      assert.equal(turns.perform(g,{type:'fleet',id:'quest.step'}).ok,false);
      assert.deepEqual(save(g),before);
      g.ship.sites.push(t.site.id);
      assert.equal(islandTask(g).cost,'');
      order(g,'quest.step');
      assert.equal(g.player.health,6);
      assert.equal(g.ship.repairs,0);
      break;
    }
  }
});

test('oath and previously cleared stops do not ask for a redundant sacrifice',()=>{
  const g=visit(shipyard(0),'tide');
  walk(g,siteOrders(g)[0].at);
  order(g,'swear');
  walk(g,w.chart.inland.tide.at);
  const page=islandJob(g);
  assert.match(page,/Oath active/);
  assert.match(page,/Eel pens · Defeat the sentry/);
  assert.doesNotMatch(page,/Spend 1 repair kit|Bypass Eel pens/);
  order(g,'quest.sea');
  walk(g,islandTask(g).at);
  assert.ok(!can(g,'quest.step') && can(g,'site.1'));
  order(g,'withdraw');
  assert.ok(can(g,'quest.step'));
  const cleared=visit(shipyard(0),'tide');
  cleared.ship.sites.push('tide.1');
  walk(cleared,w.chart.inland.tide.at);
  assert.doesNotMatch(islandJob(cleared),/Spend 1 repair kit|Bypass Eel pens/);
  assert.doesNotMatch(islandJob(cleared),/Bypass/,'one sentry down is enough: the other is left for its loot');
});

test('all twelve promises work in either order, survive a reload and affect the chosen side alone',()=>{
  for(const q of QUESTS) for(const choice of ['land','sea']) {
    let g=shipyard(q.region);
    order(g,'bells.join');
    assert.equal(nextIsland(g.ship,q),q.ruin);
    if(choice==='land') {
      descend(g,q.deep);
      assert.equal(earned(g.ship,q),null);
      job(g,q,choice);
    } else {
      job(g,q,choice);
      assert.equal(nextIsland(g.ship,q),q.deep);
      assert.equal(earned(g.ship,q),null);
      descend(g,q.deep);
    }
    g=load(g);
    const s=g.ship;
    assert.equal(nextIsland(s,q),null);
    assert.equal(earned(s,q),choice);
    assert.ok(islandJob(g).includes(q[choice].perk));
    assert.ok(islandLog(g).includes('Active · '+q[choice].favour));
    assert.match(s.note,new RegExp(q[choice].favour));
    const bare={...s,isles:undefined};
    if(choice==='land') {
      for(const [key,n] of Object.entries(q.land.rules)) {
        assert.equal(landingRules(s)[key],(landingRules(bare)[key]??0)+n);
      }
    } else {
      assert.deepEqual(landingRules(s),landingRules(bare));
      if(q.ruin==='rafts') assert.equal(capacity(s),capacity(bare)+5);
      if(q.ruin==='flint') assert.equal(maxHull(s),maxHull(bare)+4);
      if(q.ruin==='brass') {
        assert.equal(shipFit(s).guard,shipFit(bare).guard+4);
        engageFleet(bare,'reef',0,0);engageFleet(s,'reef',0,0);
        assert.equal(s.battle.guard,bare.battle.guard+4);
      }
      if(q.ruin==='tide') {
        order(g,'tow');
        assert.equal(s.repairs,3);
      }
    }
  }
});

test('either Lowtide rescue brings the wanderer aboard, even before the relic, and the knocking stops',()=>{
  for(const choice of ['land','sea']) {
    const q=QUESTS[0],g=visit(shipyard(0),'tide');
    assert.doesNotMatch(lanternLog(g.ship),/Nell/);
    assert.match(islandLine(g.ship),/knocks/);
    assert.match(islandJob(g),/unlit lantern/);
    job(g,q,choice);
    const {ship:s}=load(g);
    assert.equal(earned(s,q),null);
    assert.ok(nellAboard(s));
    assert.match(islandLine(s),/no answering knock/);
    assert.match(lanternLog(s),/Nell · Lowtide/);
    assert.doesNotMatch(islandJob(g),/swings under/);
    const ashore={...s,isles:{tide:{choice,step:1,haul:7}}};
    assert.equal(nellAboard(ashore),false);
    assert.ok(!lanternNotes(ashore).some(n=>n.name==='Nell'));
    descend(g,'pines');
    assert.deepEqual(lanternNotes(load(g).ship),lanternNotes(s));
    assert.notEqual(lanternNotes({...s,chains:1})[0].words,lanternNotes(s)[0].words);
  }
});

test('each sea has one stranded officer whose account changes after the local chain falls',()=>{
  const found=new Set();
  for(const [key,{name,port}] of Object.entries(OFFICERS)) {
    if(!port) continue;
    const sea=regionOf(port),g=visit(shipyard(sea),port);
    found.add(sea);
    const opening=islandLine(g.ship);
    assert.match(opening,/lantern/);
    const memory=s=>lanternNotes(s).find(n=>n.name===name);
    assert.equal(memory(g.ship),undefined);
    g.ship.sites.push(port+'.1',port+'.2',port+'.3');
    const {ship:s}=load(g);
    assert.notEqual(islandLine(s),opening);
    assert.equal(memory(s).port,port);
    assert.notEqual(memory({...s,chains:sea+1}).words,memory(s).words);
    const next={...s,season:1,sites:[],chains:0,recruits:[key]};
    assert.notEqual(islandLine(next),opening);
    assert.equal(memory(next).name,name);
  }
  assert.equal(found.size,6);
});

test('malformed journeys, extra gifts, non-neighbours and an impossible descent cannot be imported',()=>{
  const g=enter(shipyard(0),'pines');
  order(g,'below.5');
  function reject(edit) {
    const data=save(g),z=data.zones.drownedReach;
    edit(z.ship,z);
    assert.throws(()=>resume(data),/invalid ship/);
  }
  for(const path of [[99],[1],['5'],[5,5],WALKS.pines.direct,'a',null,new Array(20).fill(0)]) reject(s=>s.below=path);
  reject((s,z)=>z.position={...port(w,'pines').landing.land});
  for(const isles of [[],null,{fleet:{}},{tide:{choice:'sea',step:2,haul:7}},{tide:{choice:null,step:0,haul:3}}]) {
    reject(s=>s.isles=isles);
  }
  order(g,'below.leave');
  job(g,QUESTS[0],'land');
  for(const r of [{choice:'profit'},{choice:'sea',step:42},{step:-2},{haul:8},{gift:1}]) {
    reject(s=>Object.assign(s.isles.tide,r));
  }
});

test('a sea won with three docks and one sentry each is a save that loads; Lowtide still needs four',()=>{
  const held=(sea,docks)=>{
    const g=shipyard(3),row=REGIONS[sea];
    const gone=row.slice(docks,-1),single=row.slice(0,docks).map(id=>id+'.1');
    g.ship.sites=g.ship.sites.filter(id=>!gone.includes(id.split('.')[0]) && !single.includes(id));
    return serializeGame(g);
  };
  assert.equal(resume(held(1,3)).ship.sites.includes(REGIONS[1][0]+'.1'),false);
  assert.throws(()=>resume(held(1,2)));
  assert.ok(resume(held(0,4)));
  assert.throws(()=>resume(held(0,3)));
  const fortress=shipyard(3);
  fortress.ship.sites=fortress.ship.sites.filter(id=>id!==REGIONS[1].at(-1)+'.1');
  assert.throws(()=>resume(serializeGame(fortress)),'a fortress needs both sentries');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { startAtHarbour } from '../tools/previewReach.js?orders';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { fleetOrders, siteOrders } from '../src/systems/fleet.js';
import { fleetFits } from '../src/systems/fleetSave.js';
import { REGIONS } from '../src/data/archipelago.js';
import { capacity } from '../src/data/shipyard.js';
import { stockOrder } from '../src/bells/armoury.js';
import { HAIL_RANGE, pendingHand } from '../src/data/seaSignals.js';
import { hails, charted, completed, signalsFit } from '../src/systems/seaSignals.js';
import { mooring, seaPath, availableMarks } from '../src/world/seaChart.js';
import { hexDistance, hexKey } from '../src/world/hex.js';
import { waterAt } from '../src/world/seaRegions.js';
import { resume } from '../src/bells/encounter.js';
import { crewFor } from '../src/bells/crossing.js';
import { example } from '../src/bells/example.js';
import { SEA_CARDS } from '../src/bells/seaCards.js';
import { actions, plan, tap } from '../src/ui/sailing.js';
import { guidePage, signalPage } from '../src/ui/signals.js';
import { seaLog } from '../src/ui/seaLog.js';
import { sightings } from '../src/render/seaSights.js';
import { buildModel } from '../src/render/figureModels.js';

const start=startAtHarbour('everwake');
const turns=createTurnSystem(),w=start.world;
const signs=w.chart.marks.filter(m=>m.type==='signal');
const [boat,raft,gate]=signs;
function reload(g) {
  const r=restoreGame(serializeGame(g),{makeWorld:()=>w,inactiveZone:start.inactiveZone});
  assert.ok(r.ok,r.error);
  return r.game;
}
function act(g,id,props={},valid=true) {
  const previous=!valid && structuredClone(g.ship);
  const r=turns.perform(g,{type:'fleet',id,...props});
  assert.equal(r.ok,valid,id+' · '+(r.error??r.reason??''));
  if(!valid) assert.deepEqual(g.ship,previous);
}
function cast() {
  const g=reload(start);
  act(g,'commission');
  act(g,'cast');
  return g;
}
function place(g,m) {
  g.player.position=g.ship.at={...m.at};
  g.memory.observe(m.at,8);
}
function answer(g,m,choice,valid=true) {
  act(g,'answer.'+m.id+'.'+choice,{},valid);
}
function turn(g,id,detail={},valid=true) {
  const {seed,round}=g.ship.battle;
  act(g,'bells.'+id,{detail:{seed,round,...detail}},valid);
}
function win(g) {
  for(let n=0;n<20 && g.ship.battle.hp;n++) {
    const {state,rig}=resume(g.ship);
    const o=example(state,rig);
    turn(g,'play',{slots:o.slots.map(slot=>slot?.card??slot?.ship??null),keep:o.keep});
  }
  assert.equal(g.ship.battle.hp,0);
  turn(g,'claim',{mode:'silver'});
}

test('three lights in each sea are distinct, physical, and reachable from the stated passage',()=>{
  const g=cast();
  assert.equal(signs.length,18);
  assert.equal(new Set(w.chart.marks.map(m=>hexKey(m.at))).size,w.chart.marks.length);
  const available=availableMarks(w,g.ship);
  assert.deepEqual(available.filter(m=>m.type==='signal'),signs.slice(0,3));
  assert.ok(!availableMarks(w,{...g.ship,bells:undefined}).some(m=>m.type==='signal'));
  assert.equal(charted(g,gate),false);
  const log=signalPage(g,fleetOrders(g),()=>'',null,'');
  assert.match(log,/Look between/);
  assert.doesNotMatch(log,/The cradle boat/);
  for(const m of signs) {
    const path=seaPath(w,{at:mooring(w,m.a)},mooring(w,m.b));
    assert.ok(path.some(h=>hexDistance(h,m.at)<=HAIL_RANGE));
    assert.equal(waterAt(w,{chains:6},m.at),m.sea);
    assert.ok(w.isSailable(m.at));
    const geo=buildModel('coast:'+m.id);
    assert.ok(geo.attributes.position.count>60);
    assert.ok(geo.attributes.position.array.every(Number.isFinite));
  }
});

test('a passing hail preserves a live course and only spends the extra hand after a real encounter',()=>{
  let g=cast();
  const to=mooring(w,'gulls');
  const route=plan(g,to);
  assert.deepEqual(route.intercept,to);
  assert.equal(route.signal.id,boat.id);
  assert.deepEqual(route.path[route.signal.miles-1],route.signal.at);
  assert.equal(hexDistance(boat.at,route.signal.at),2);
  // On the first voyage the plain Sail stops there, so the row has no order of its own for it. After that it does.
  assert.ok(!actions(g,route,false).some(a=>a.id==='sail-hail'));
  g.ship.kills=1;
  assert.ok(actions(g,route,false).some(a=>a.id==='sail-hail'));
  g.ship.kills=0;
  assert.equal(plan(g,boat.at).signal,null);
  assert.deepEqual(plan(g,to,[g.ship.at,...route.path]).signal.at,route.signal.at);
  answer(g,boat,'watch',false);
  let helped=false;
  for(const at of route.path) {
    act(g,'sailStep',{to:at,destination:to});
    if(!helped && hails(w,g.ship).includes(boat)) {
      assert.equal(tap(g,boat.at,null,to).kind,'hail');
      assert.ok(actions(g,null,true).some(a=>a.id==='signals'));
      assert.ok(sightings(g).some(m=>m.id===boat.id && m.lamp && m.visible));
      answer(g,boat,'fight',false);
      answer(g,raft,'hush',false);
      answer(g,boat,'watch');
      answer(g,boat,'guide',false);
      g=reload(g);
      assert.ok(pendingHand(g.ship));
      assert.equal(plan(g,to).signal,null);
      assert.deepEqual(g.ship.course,to);
      assert.ok(!sightings(g).some(m=>m.id===boat.id));
      helped=true;
    }
  }
  assert.ok(helped);
  assert.equal(g.ship.quarry,'gulls');
  g=reload(g);
  const {state}=resume(g.ship);
  assert.equal(state.fit.guard,7);
  assert.equal(crewFor(state).length,5);
  assert.equal(crewFor({...state,round:2}).length,4);
  turn(g,'flee');
  assert.equal(pendingHand(reload(g).ship),undefined);
  assert.match(seaLog(g),/Signals · 1\/3/);
});

function beach(g,id='gulls') {
  place(g,{at:mooring(w,id)});
  g.ship.taken.push(id);
  act(g,'land');
}

test('a guide bypasses one chosen sentry on one local beach, costing its loot and oath',()=>{
  for(const [name,n] of [['gulls',1],['tide',2]]) {
    let g=cast();
    place(g,boat);
    answer(g,boat,'guide');
    const order='guide.'+name+'.'+n;
    act(g,order,{},false);
    beach(g,name);
    const menu=fleetOrders(g);
    const html=guidePage(g,menu,siteOrders(g));
    assert.match(html,/Bypass sentry 1/);
    assert.match(html,/Bypass sentry 2/);
    act(g,'guide.crown.1',{},false);
    act(g,'guide.'+name+'.3',{},false);
    const {cargo,bank}=g.ship;
    act(g,order);
    assert.equal(g.ship.bank,bank);
    assert.equal(g.ship.cargo,cargo);
    g=reload(g);
    assert.equal(g.ship.signals[boat.id].site,name+'.'+n);
    assert.ok(siteOrders(g)[n].done);
    assert.equal(siteOrders(g)[3].needs,false,'one sentry is enough on an ordinary island');
    assert.ok(!fleetOrders(g).some(o=>o.id.startsWith('guide.')));
    act(g,'guide.'+name+'.'+(3-n),{},false);
    g.player.position={...siteOrders(g)[0].at};
    act(g,'swear',{},false);
    act(g,'site.0');
    assert.equal(reload(g).ship.sites.length,2);
  }
  const g=cast();
  place(g,boat);
  answer(g,boat,'guide');
  beach(g);
  g.ship.sworn=['gulls'];
  g.ship.sites.push('gulls.0');
  act(g,'guide.gulls.2',{},false);
  act(g,'withdraw');
  act(g,'guide.gulls.2');
  assert.ok(reload(g).ship.sites.includes('gulls.2'));
});

test('a last survivor still has a home after all local sentries and sea fights are gone',()=>{
  const g=cast(),s=g.ship;
  place(g,boat);
  answer(g,boat,'ferry',false);
  assert.equal(signalsFit({...s,signals:{[boat.id]:{choice:'ferry'}}}),false);
  for(const id of REGIONS[0].slice(0,-1)) {
    s.visits.push(id);
    s.taken.push(id);
    s.sites.push(id+'.1',id+'.2',id+'.3');
  }
  assert.ok(charted(g,gate));
  place(g,gate);
  answer(g,gate,'slip');
  place(g,raft);
  answer(g,raft,'haul');
  place(g,boat);
  answer(g,boat,'guide',false);
  const before=s.bank;
  answer(g,boat,'ferry');
  assert.equal(s.bank,before+12);
  assert.equal(reload(g).ship.signals[boat.id].prize,'keelTurn');
  assert.match(signalPage(g,[],()=>'',boat.id,''),/Keel turn learned/);
});

test('a workshop either salvages a real mount within the quality cap or patches a ship quietly',()=>{
  for(const level of [undefined,0,1]) {
    const g=cast();
    place(g,raft);
    const s=g.ship;
    if(level!==undefined) s.bells.levels[raft.gear]=level;
    s.wake=84;
    const before=s.bank,order=stockOrder(s,raft.gear);
    answer(g,raft,'haul');
    assert.equal(s.wake,99);
    assert.equal(s.bank,before+(order.locked?12:0));
    assert.equal(s.bells.levels[raft.gear],order.locked?level:order.step);
    assert.equal(reload(g).ship.signals[raft.id].grade,order.locked?undefined:order.step);
    answer(g,raft,'hush',false);
  }
  const g=cast(),s=g.ship;
  place(g,raft);
  const max=s.hull;
  s.repairs=4;
  s.wake=0;
  answer(g,raft,'hush',false);
  s.hull-=2;
  s.repairs=2;
  s.wake=19;
  const offer=fleetOrders(g).find(o=>o.id.endsWith('.hush'));
  assert.equal(offer.hint,'+2 hull · +1 repair kit · Wake 19 → 0');
  answer(g,raft,'hush');
  assert.ok(s.note.includes(offer.hint));
  assert.deepEqual([s.hull,s.repairs,s.wake],[max,3,0]);
  assert.ok(!availableMarks(w,reload(g).ship).includes(raft));
});

test('false lights support a real resumable duel, reward only on claim and survive a withdrawal',()=>{
  let g=cast();
  place(g,gate);
  act(g,'mark.'+gate.id,{},false);
  const {bank,kills}=g.ship;
  answer(g,gate,'fight');
  assert.equal(g.ship.battle.kind,gate.kind);
  assert.equal(g.ship.quarry,gate.id);
  assert.equal(g.ship.signals,undefined);
  turn(g,'claim',{mode:'silver'},false);
  g=reload(g);
  assert.equal(resume(g.ship).state.round,1);
  const quit=reload(g);
  turn(quit,'flee');
  assert.equal(quit.ship.bank,bank);
  assert.ok(!quit.ship.signals?.[gate.id]);
  act(quit,'cast');
  place(quit,gate);
  quit.ship.cargo=capacity(quit.ship);
  quit.ship.wake=0;
  answer(quit,gate,'slip',false);
  quit.ship.cargo--;
  quit.ship.wake=32;
  assert.equal(fleetOrders(quit).find(o=>o.id.endsWith('.slip')).hint,'+1 cargo · Wake 32 → 12');
  answer(quit,gate,'slip');
  assert.equal(quit.ship.cargo,capacity(quit.ship));
  assert.equal(quit.ship.wake,12);
  assert.equal(reload(quit).ship.kills,kills);
  win(g);
  assert.equal(g.ship.kills,kills+1);
  assert.equal(g.ship.bank,bank+5+12);
  assert.equal(reload(g).ship.signals[gate.id].choice,'fight');
  assert.ok(!g.ship.taken.includes(gate.id));
  answer(g,gate,'fight',false);
  answer(g,gate,'slip',false);
});

test('complete the three in any order to learn a missing local rare, then silver if both known',()=>{
  const rares=SEA_CARDS[0].slice(6).map(c=>c.id);
  for(const count of [0,1,2]) {
    const g=cast(),s=g.ship;
    s.bells.learned.push(...rares.slice(0,count));
    place(g,gate);
    answer(g,gate,'slip');
    place(g,raft);
    answer(g,raft,'haul');
    assert.equal(completed(s,0),2);
    const {bank}=s;
    place(g,boat);
    answer(g,boat,'guide');
    assert.equal(s.signals[boat.id].prize,rares[count]??'silver');
    assert.equal(completed(s,0),3);
    assert.deepEqual(reload(g).ship.bells.learned,rares.slice(0,count+1));
    assert.equal(s.bank,bank+(count===rares.length?20:0));
    assert.equal(availableMarks(w,s).filter(m=>m.type==='signal').length,0);
    const result=signalPage(g,[],()=>'',boat.id,'');
    assert.match(result,/Three signals/);
    assert.match(result,/3\/3 signals/);
    assert.match(result,count===2?/Both rare cards known/:/learned · [0-9] crew/);
    assert.doesNotMatch(result,/undefined|\{power\}|\{heal\}/);
    delete s.signals[boat.id].prize;
    assert.equal(signalsFit(s),false);
  }
});

test('reject answers for the wrong light, region or benefit and forged battle completions',()=>{
  const g=cast(),s=g.ship;
  for(const signals of [null,[],{wrong:{choice:'haul'}},{[boat.id]:{choice:'slip'}},
    {[boat.id]:{choice:'guide',site:'gulls.2'}},{[boat.id]:{choice:'guide',used:true}},
    {[signs[3].id]:{choice:'watch'}},{[raft.id]:{choice:'haul',grade:1}},
    {[gate.id]:{choice:'slip',prize:'silver'}}]) {
    assert.equal(fleetFits({...s,signals},w,g.player.position),false,JSON.stringify(signals));
  }
  assert.equal(fleetFits({...s,taken:[boat.id]},w,g.player.position),false);
  place(g,gate);
  answer(g,gate,'fight');
  assert.equal(fleetFits({...s,signals:{[gate.id]:{choice:'fight'}}},w,g.player.position),false);
  place(g,boat);
  assert.equal(fleetFits(s,w,g.player.position),false);
});

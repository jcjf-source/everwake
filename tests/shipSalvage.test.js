import test from 'node:test';
import assert from 'node:assert/strict';
import { startAtHarbour } from '../tools/previewReach.js?orders';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { mooring } from '../src/world/seaChart.js';
import { regionOf } from '../src/data/archipelago.js';
import { LEGENDS } from '../src/data/legends.js';
import { fittedDeck, validBuild, stockOrder, bookFits, modOwned } from '../src/bells/armoury.js';
import { LOST_GEAR, gearLeads, recoverGear } from '../src/bells/salvage.js';
import { makeContact, resume } from '../src/bells/encounter.js';
import { STRIKES } from '../src/bells/tactics.js';
import { plot } from '../src/bells/battle.js';
import { boardReady } from '../src/bells/boarding.js';
import { initial, put, pick, aboard, SHIP } from '../src/bells/cards.js';

const start=startAtHarbour('everwake'),turns=createTurnSystem();
function reload(g) {
  const r=restoreGame(serializeGame(g),{makeWorld:()=>start.world,inactiveZone:start.inactiveZone});
  assert.ok(r.ok,r.error);
  return r.game;
}
function act(g,id,detail) {
  const r=turns.perform(g,{type:'fleet',id,detail});
  assert.ok(r.ok,id);
}
function make() {
  const g=reload(start);
  act(g,'commission');
  return g;
}

test('each sea has a distinct real supply site and wreck, separate from legends and guardian prizes',()=>{
  const {ship:s,world:w}=make();
  const legends=LEGENDS.flatMap(legend=>legend.steps.map(([id])=>id));
  assert.equal(LOST_GEAR.length,6);
  for(const item of LOST_GEAR) {
    const port=item.chart.split('.')[0];
    const wreck=w.chart.marks.find(m=>m.id===item.wreck);
    assert.equal(w.chart.sites[port][0].id,item.chart);
    assert.equal(regionOf(port),item.sea);
    assert.equal(wreck.sea,item.sea);
    assert.equal(wreck.type,'wreck');
    assert.notEqual(wreck.port,port);
    assert.ok(!legends.includes(item.wreck) && !legends.includes(item.chart));
    assert.equal(stockOrder(s,item.id),null);
    const build={...fittedDeck(s),mods:[item.id]};
    assert.equal(validBuild(s,build),false);
    s.sites.push(item.chart);
    assert.equal(validBuild(s,build),false);
    s.bells.mods.push(item.id);
    assert.equal(bookFits(s),false);
    s.bells.mods.pop();
    s.taken.push(item.wreck);
    // Both discoveries predate the upgrade on an older save.
    assert.equal(validBuild(s,build),true);
    recoverGear(s);
    recoverGear(s);
    assert.equal(s.bells.mods.filter(id=>id===item.id).length,1);
    assert.equal(bookFits(s),true);
    assert.ok(gearLeads(s,item).every(t=>t.done && !t.label.includes('undefined')));
  }
  assert.equal(validBuild(s,{...fittedDeck(s),mods:['grapple','plating']}),false);
});

test('both discovery orders and swearing an oath recover the grapnel, even with a reload between them',()=>{
  for(const steps of [['site.0','mark.moss-3'],['mark.moss-3','site.0'],['mark.moss-3','swear']]) {
    let g=make();
    const item=LOST_GEAR[0];
    // (An oath waits until a captain has a dock.)
    if(steps.includes('swear')) {
      g.ship.taken.push('moss');
      g.ship.visits.push('moss');
      g.ship.sites.push('moss.0','moss.1','moss.2','moss.3');
    }
    for(const [i,id] of steps.entries()) {
      const s=g.ship;
      if(id.startsWith('mark.')) {
        s.shore=null;
        s.at=g.player.position={...g.world.chart.marks.find(m=>m.id===item.wreck).at};
      } else {
        s.shore='steps';
        s.at=mooring(g.world,'steps');
        s.taken.push('steps');
        s.visits.push('steps');
        g.player.position={...g.world.chart.sites.steps[0].at};
      }
      act(g,id);
      assert.match(s.note,i?/Recovered Drowned grapnel/:/Drowned grapnel \(1\/2\)/);
      assert.equal(modOwned(s,item),i===1);
      g=reload(g);
    }
    act(g,'tow');
    act(g,'bells.outfit',{...fittedDeck(g.ship),mods:[item.id]});
    const s=reload(g).ship;
    assert.deepEqual(fittedDeck(s).mods,['grapple']);
    assert.deepEqual(s.bells.mods,['grapple']);
  }
});

test('old discoveries, roles and saved sockets survive the next tide without repeating either journey',()=>{
  const g=make(),s=g.ship;
  s.kills=s.hullWins[0]=5;
  s.sites.push('steps.0','steps.3');
  s.taken.push('moss-3');
  s.bank=40;
  s.chains=6;
  s.finished=true;
  act(g,'bells.outfit',{...fittedDeck(s),mods:['grapple'],tuned:'bullseye',role:'hunter',post:'deck',price:24});
  act(g,'season');
  assert.equal(s.season,1);
  assert.deepEqual(s.sites,[]);
  assert.deepEqual(s.bells.mods,['grapple']);
  assert.deepEqual(s.bells.roles,['hunter']);
  const kept=fittedDeck(reload(g).ship);
  assert.deepEqual(kept.mods,['grapple']);
  assert.equal(kept.post,'deck');
});

function forecast(id,ids,details={}) {
  const {ship:s,world:w}=make();
  const mark=w.chart.marks.find(m=>m.id==='gulls');
  s.quarry=mark.id;
  s.battle=makeContact(s,mark,123);
  const {state,rig}=resume(s);
  const rival={...state.rival,strike:STRIKES.corsair,kind:'corsair',armour:3};
  const sim={...state,foe:160,maxFoe:160,rival,hp:6,wake:19,...details,
    fit:{...state.fit,mods:id?{[id]:true}:{}},deck:{...state.deck,hand:['guns','pump','mend','snap','bullseye']}};
  const order=ids.reduce((o,k,i)=>put(o,i,SHIP.includes(k)||k==='cutRig'?aboard(k):pick(k)),initial());
  const p=plot(sim,order,rig);
  if(id) {
    assert.equal(p.reason,'',id);
    assert.deepEqual(p.events.flatMap(e=>e.salvage??[]),[id]);
  }
  return p;
}

test('grapnel opens boarding immediately and still adds guard when a hit or Deck hand would allow it',()=>{
  const orders=['left','cutRig'];
  assert.match(forecast(null,orders).reason,/Land a weapon hit/);
  const p=forecast('grapple',orders);
  assert.equal(p.boarding.guardGain,5);
  assert.equal(p.stopped,true);
  assert.ok(boardReady(p.state));
  const plus=forecast('grapple',['iron','cutRig']);
  const plain=forecast(null,['iron','cutRig']);
  assert.equal(plus.guard,plain.guard+5);
  const deck=plot({...p.state,fit:{...p.state.fit,post:'deck'}},p.order,p.rig);
  assert.equal(deck.boarding.guardGain,5);
  assert.equal(deck.boarding.cmd.cost,0);
});

test('raft scales count both layers of protection and the fuse silences an actual paid powder order',()=>{
  const p=forecast('plating',['guns'],{sea:1});
  const base=forecast(null,['guns'],{sea:1});
  // Compare before the stock mist fitting can cancel the incoming salvo.
  assert.equal(p.events[0].guard-base.events[0].guard,2*(p.absorbed+p.shots[0].shot.absorbed));
  assert.equal(p.dealt,base.dealt);
  const line=['left','iron','guns'];
  const quiet=forecast('hush',line);
  assert.equal(quiet.events[2].cmd.silent,true);
  assert.equal(quiet.next.wake,forecast(null,line).next.wake-27);
});

test('the boiler rewards the first post-shot repair only, the splice spends a mark and the drum needs a counter',()=>{
  const repairs=['guns','pump','mend'];
  const vent=forecast('vent',repairs,{sea:3});
  assert.equal(vent.events.at(-1).bonus,10+4); // Pump out adds 4 of its own.
  assert.equal(forecast(null,repairs,{sea:3}).events.at(-1).bonus,4);
  assert.equal(vent.next.wake,forecast(null,repairs,{sea:3}).next.wake-12);
  const splice=forecast('splice',['guns'],{mark:'hooked',faults:['helm','bow']});
  assert.deepEqual(splice.next.faults,['bow']);
  assert.equal(splice.heal,4);
  const drum=forecast('dirge',['guns','left','iron'],{primed:true});
  assert.equal(drum.interrupted,true);
  assert.deepEqual(drum.next.carry,{bonus:8,assist:1});
  assert.equal(plot(drum.state,initial(),drum.rig).next.carry,undefined);
  // The same hits during the warning stop nothing, so the drum stays quiet.
  const {next}=plot({...drum.state,primed:false},drum.order,drum.rig);
  assert.ok(next.primed && !next.carry);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js?orders';
import { createTurnSystem } from '../src/core/game.js';
import { mooring } from '../src/world/seaChart.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { fleetFits } from '../src/systems/fleetSave.js';
import { FOES } from '../src/systems/naval.js';
import { plot, resolve, suggest } from '../src/bells/battle.js';
import { initial, aboard, commands, pick } from '../src/bells/cards.js';
import { ABOARD } from '../src/bells/catalogue.js';
import { PARTY_IDS } from '../src/bells/boarding.js';
import { countered, remaining, TACTICS } from '../src/bells/tactics.js';
import { makeContact, opening, resume } from '../src/bells/encounter.js';
import { example } from '../src/bells/example.js';
import { orderFilters } from '../src/bells/orderCards.js';
import { MODS } from '../src/bells/armoury.js';
import { fittingText, techniqueText, upgradeText } from '../src/bells/shipFit.js';
import { bannerText, mateText, prowText } from '../src/bells/shipText.js';
import { liveRule } from '../src/bells/crossing.js';
import { frameAt, sequence } from '../tools/browser/mockups/four-bells/playback.js';

const root=startAtHarbour('everwake'),turns=createTurnSystem();
function reload(g) {
  const restored=restoreGame(serializeGame(g),{makeWorld:()=>root.world,inactiveZone:root.inactiveZone});
  assert.ok(restored.ok,restored.error);
  return restored.game;
}
function act(g,id,args={}) {
  const res=turns.perform(g,{type:'fleet',id,...args});
  assert.ok(res.ok,res.reason);
}
function cast(id='steps',hull=0) {
  const g=reload(root);
  act(g,'commission');
  if(hull) act(g,'hull.'+hull);
  act(g,'cast');
  const to=mooring(g.world,id);
  for(let n=0;!g.ship.battle && n<20;n++) act(g,'sail',{to});
  assert.equal(g.ship.quarry,id);
  assert.equal(g.ship.battle.bells.tactics,TACTICS);
  return g;
}
const shipKeys=[...ABOARD,...PARTY_IDS];
const orders=(...keys)=>({keep:null,slots:initial().slots.map((_,i)=>
  !keys[i]?null:shipKeys.includes(keys[i])?aboard(keys[i]):pick(keys[i]))});
function play(g,...keys) {
  const {state,rig}=resume(g.ship);
  const p=plot(state,orders(...keys),rig);
  assert.equal(p?.reason,'');
  const {seed,round}=g.ship.battle;
  act(g,'bells.play',{detail:{seed,round,keep:null,slots:p.order.slots.map(c=>c?.ship??c?.card??null)}});
  assert.deepEqual(resume(reload(g).ship).state,p.next);
  return p;
}

test('The gear panel describes the current contact until its reward is claimed',()=>{
  const s=cast().ship;
  const read=()=>[mateText(s,'edda'),bannerText(s,2,1),prowText(s,0,1),
    fittingText(s,'ram'),techniqueText(s,'grape'),...MODS.map(m=>upgradeText(s,m))].join(' ');
  const current=read();
  assert.match(current,/Boosted bow hits/);
  assert.match(current,/Shelter \+3 guard/);
  assert.doesNotMatch(current,/stern|\d+ m\b|Tacks/i);
  for(const tactics of [undefined,1,2]) {
    s.battle.bells.tactics=tactics;
    const aimed=read();
    assert.match(aimed,/Stern hits/);
    assert.match(aimed,/within 142 m/);
    assert.match(aimed,/50 m farther/);
    assert.doesNotMatch(aimed,/Boosted|Shelter/);
  }
  s.battle=null;
  assert.equal(read(),current);
});

test('Every opening attack works on the first tap, at every bell, on both starter ships',()=>{
  for(const hull of [0,1]) {
    const g=cast('gulls',hull),before=structuredClone(g.ship);
    const {state,rig}=resume(g.ship);
    assert.equal(state.cardOrders,true);
    const p=plot(state,initial(),rig);
    const hand=state.deck.hand.map(pick);
    for(const {matches} of Object.values(orderFilters)) assert.ok(hand.some(c=>matches(p.kit[c.id])));
    const shots=[...hand.filter(x=>p.kit[x.id].power),aboard('iron')];
    assert.equal(shots.length,3);
    for(const shot of shots) for(let focus=0;focus<4;focus++) {
      const next=suggest({...p,focus},shot);
      assert.equal(next.index,focus);
      const {trial}=next;
      assert.ok(!trial.reason && trial.events[focus].shot.hits && trial.dealt>0);
      assert.equal(trial.dealt,p.kit[shot.id].power);
      assert.equal(trial.collision,null);
      assert.ok(!trial.trapped && !trial.chase);
    }
    assert.deepEqual(g.ship,before);
  }
});

test('The same hand and gear resolve identically even if a different scene is rendered',()=>{
  const {state,rig}=resume(cast().ship);
  const fit={...state.fit,gear:{ram:2,lens:true},skills:{grape:true}};
  const start={...state,fit,deck:{...state.deck,hand:['guns','wick','charge','snap','crossfire']}};
  const plan=orders('right','wick','snap','iron');
  const economics=p=>[p.reason,p.blast,p.incoming.station,p.windup,p.guard,p.dealt,p.taken,p.damage,
    p.calls,p.shots.map(e=>[e.dealt,e.shot.hits,e.shot.rake]),p.next.mark,p.next.wake,p.next.deck];
  const left=plot(start,plan,rig);
  assert.deepEqual(left.calls,['ram','ram']);
  assert.equal(left.events[2].dealt,left.kit.snap.power+7+4);
  for(const x of [1,75,170,600]) {
    const turned={...start,player:{x:-x,z:0,h:1.2},enemy:{x,z:0,h:-1.2}};
    const other=plot(turned,plan,rig);
    assert.deepEqual(economics(other),economics(left));
    assert.notDeepEqual(left.sail(.25),other.sail(.25));
  }
});

test('Boosting a shot bypasses armour. The next hit consumes all stacked boosts, even in a different hand slot',()=>{
  const {state,rig}=resume(cast().ship);
  const armoured={...state,rival:{...state.rival,armour:7}};
  const unboosted=plot(armoured,orders('steelBolt','wick'),rig);
  assert.deepEqual(unboosted.shots.map(e=>e.dealt),[2,6]);
  const boosted=plot(armoured,orders('veilTurn','right','wick','steelBolt'),rig);
  assert.deepEqual(boosted.shots.map(e=>e.before),[8,0]);
  assert.deepEqual(boosted.shots.map(e=>e.dealt),[22,9]);
  assert.equal(boosted.shots[0].shot.absorbed,0);
  assert.equal(boosted.shots[0].shot.rake,true);
  assert.equal(boosted.shots[1].shot.rake,false);
  assert.equal(boosted.next.wake,0);
  const unspent=plot(armoured,orders('iron','right'),rig);
  assert.equal(unspent.next.carry?.bonus,undefined);
});

test('Guard protects the named station, earns coastal cover once and can save a Mist flask',()=>{
  const g=cast(),{state,rig}=resume(g.ship);
  const wait=plot(state,initial(),rig);
  assert.deepEqual([wait.blast,wait.incoming.station,wait.autoGuard,wait.calls],[12,'helm',9,['mist']]);
  const block=plot(state,orders('left','brace'),rig);
  assert.deepEqual([block.cover,block.events[0].guardGain,block.events[1].guardGain],[3,9,10]);
  assert.equal(block.autoGuard,0);
  assert.equal(block.calls.length,0);
  assert.match(liveRule(block),/Reef cover/);
  const quiet=plot({...state,approach:'quiet'},orders('left'),rig);
  assert.deepEqual([quiet.cover,quiet.hands.length],[5,3]);
  const naked=plot({...state,fit:{...state.fit,gear:{}}},orders('right'),rig);
  assert.equal(naked.cover,0);
  assert.deepEqual(naked.next.faults,['helm']);
  assert.match(plot(naked.next,orders('left'),rig).reason,/Jammed helm/);
  assert.equal(plot(naked.next,orders('patch','left'),rig).reason,'');
  const deck=plot(state,orders('left','right','steelBolt','iron'),rig);
  assert.deepEqual([deck.dealt,deck.guard,deck.taken,deck.next.wake,deck.interrupted],[22,12,0,0,true]);
  assert.deepEqual(play(g,'left','right','steelBolt','iron').next,deck.next);
});

test('A warning, a charged strike and a flooded gun replay the same on reload',()=>{
  const g=cast();
  const first=play(g,'iron');
  assert.ok(first.next.primed && first.calls.includes('mist'));
  assert.equal(first.next.mark,'hooked');
  const {state,rig}=resume(g.ship);
  const hit=plot(state,orders('guns','iron'),rig);
  assert.equal(hit.shots[0].follow.name,'Hooked');
  assert.equal(hit.dealt,19);
  assert.ok(hit.stopped && !hit.blast);
  const broken=play(g);
  assert.deepEqual([broken.blast,broken.taken,broken.next.hp,broken.next.faults],[18,18,8,['guns']]);
  const original=structuredClone(g.ship);
  const invalid={seed:g.ship.battle.seed,round:3,slots:['patch','patch',null,null],keep:null};
  assert.ok(!turns.perform(g,{type:'fleet',id:'bells.play',detail:invalid}).ok);
  assert.deepEqual(g.ship,original);
  const repaired=play(g,'patch','brace','right','bullseye');
  assert.deepEqual([repaired.dealt,repaired.guard,repaired.next.hp,repaired.next.faults],[23,13,8,[]]);
  assert.ok(fleetFits(g.ship,g.world,g.player.position));
  for(const version of [2,4]) {
    const bad=structuredClone(g.ship);
    bad.battle.bells.tactics=version;
    assert.ok(!fleetFits(bad,g.world,g.player.position));
  }
});

test('One boarding party may follow a hit or use Hooked. A station must fire before sending its crew',()=>{
  const g=cast(),{state,rig}=resume(g.ship);
  assert.match(plot(state,orders('cutRig'),rig).reason,/weapon hit/);
  assert.equal(resolve(state,orders('iron','kegRaid','cutRig'),rig),null);
  assert.match(plot(state,orders('iron','cutRig','wick'),rig).reason,/crew away/);
  const cut=plot(state,orders('iron','cutRig'),rig);
  assert.ok(cut.stopped && !cut.blast && cut.next.boarded);
  assert.equal(cut.boarding.gap,undefined);
  assert.equal(resolve(cut.next,orders('cutRig'),rig),null);
  const hot=plot({...state,wake:98},orders('iron','kegRaid'),rig);
  assert.ok(hot.breach && hot.blast && hot.taken===9);
  const open=play(g,'left','iron');
  const raid=play(g,'kegRaid');
  assert.equal(raid.used,2);
  assert.deepEqual([raid.dealt,raid.taken,raid.next.wake],[18,9,18]);
  assert.equal(raid.shots.length,0);
  assert.equal(raid.next.mark,undefined);
  const seq=sequence(raid),frame=frameAt(raid,seq,seq.bells[0]+.7);
  assert.equal(frame.volley,raid.boarding);
  assert.equal(frame.exchange.order.weapon,'board');
  assert.deepEqual(raid.sail(0),open.sail(1));
  assert.deepEqual(raid.enemy(0),open.enemy(1));
});

test('Card counters count the advertised plays, including guard on hit and two separately boosted hits',()=>{
  const s=cast().ship;
  const clash=(kind,...cards)=>{
    const ship={...s,battle:makeContact(s,{kind,sea:0,type:'guard'},90)};
    const {state,rig}=opening(ship);
    const p=plot({...state,deck:{...state.deck,hand:['snap','steelBolt','wick','charge','brace']}},orders(...cards),rig);
    assert.equal(p.reason,'');
    return [remaining(p.windup,p),p.interrupted,p.next.primed];
  };
  assert.deepEqual(clash('kraken','snap'),[1,false,true]);
  assert.deepEqual(clash('kraken','snap','left'),[0,true,undefined]);
  assert.deepEqual(clash('hydra','steelBolt','iron'),[1,false,true]);
  assert.deepEqual(clash('hydra','steelBolt','iron','wick'),[0,true,undefined]);
  assert.deepEqual(clash('admiral','right','charge','iron','wick'),[1,false,true]);
  assert.deepEqual(clash('admiral','right','iron','charge','wick'),[0,true,undefined]);
  assert.deepEqual(clash('queen','right','wick'),[undefined,true,undefined]);
});

test('Every rival announces one fixed, actionable intent. The suggestion never depends on a bearing',()=>{
  const s=cast().ship;
  for(const kind of Object.keys(FOES)) {
    const ship={...s,battle:makeContact(s,{kind,sea:0,type:'guard'},61)};
    const {state,rig}=opening(ship);
    state.round=state.rival.strike.first;
    const idle=plot(state,initial(),rig);
    const intent=p=>[p.incoming.power,p.incoming.station,p.incoming.move.name,p.windup?.answer];
    assert.doesNotMatch(JSON.stringify(intent(idle)),/°|\d+ m\b|turn twice|stern|bearing|stripes/i);
    const before=structuredClone(state);
    const answer=example(state,rig);
    const p=plot(state,answer,rig);
    assert.equal(p.reason,'');
    assert.deepEqual(intent(p),intent(idle));
    assert.equal(countered(p.windup,p) || !!p.boarding?.cmd.suppress,p.interrupted);
    assert.deepEqual(answer,example({...state,player:state.enemy,enemy:state.player},rig));
    assert.deepEqual(state,before);
    assert.equal(commands(rig,state).left.name,'Take shelter');
    for(const e of p.events) {
      assert.deepEqual(e.at,p.sail(e.t));
      assert.deepEqual(e.target,p.enemy(e.t));
      if(e.shot) assert.ok(e.shot.hits && e.dealt && e.shot.target===e.target);
    }
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { fleetFits } from '../src/systems/fleetSave.js';
import { FOES } from '../src/systems/naval.js';
import { mooring } from '../src/world/seaChart.js';
import { makeContact, opening, resume } from '../src/bells/encounter.js';
import { phaseOf, threshold, salvoAt, rivalFor } from '../src/bells/rivals.js';
import { countered, warning, STRIKES } from '../src/bells/tactics.js';
import { ABOARD } from '../src/bells/catalogue.js';
import { PARTY_IDS, canBoard, boardReach, shipTarget } from '../src/bells/boarding.js';
import { aboard, initial, pick } from '../src/bells/cards.js';
import { plot, resolve, suggest } from '../src/bells/battle.js';
import { RAIDERS } from '../src/render/shipPlans.js';
import { sequence, frameAt, sounds } from '../tools/browser/mockups/four-bells/playback.js';
import { describeBell } from '../tools/browser/mockups/four-bells/rehearsal.js';
import { landing } from '../tools/browser/mockups/four-bells/courseGuide.js';
import { crossing } from '../tools/browser/mockups/sea-duel/longboat.js';
import { battery } from '../tools/browser/mockups/sea-duel/volley.js';
import { charged, strikeFront } from '../tools/browser/mockups/sea-duel/charged.js';
import { shotPath } from '../tools/browser/mockups/sea-duel/pass.js';
import { Scene } from '../src/vendor/three.module.min.js';
import { distance } from '../src/bells/geometry.js';

const harbour=startAtHarbour('everwake'), snapshot=serializeGame(harbour);
const turns=createTurnSystem();
function restore(data) {
  const result=restoreGame(data,{makeWorld:()=>harbour.world,inactiveZone:harbour.inactiveZone});
  assert.ok(result.ok,result.error);
  return result.game;
}
function run(g,id,args={}) {
  const r=turns.perform(g,{type:'fleet',id,...args});
  assert.ok(r.ok,r.reason??r.error);
}
// Exercise the complete version 2 replay path, including old misses,
// boarding distances and the exact HP saved at the two opening contacts.
function cast(id='steps') {
  const g=restore(snapshot);
  run(g,'commission');
  if(!g.ship.bells) run(g,'bells.join');
  run(g,'cast');
  const to=mooring(g.world,id);
  for(let i=0;i<15 && !g.ship.battle;i++) run(g,'sail',{to});
  assert.equal(g.ship.quarry,id);
  const b=g.ship.battle;
  assert.equal(b.bells.tactics,3);
  b.bells.tactics=2;
  b.hp=b.maxHp=id==='gulls'?54:58;
  return g;
}
const order=(...ids)=>({slots:initial().slots.map((_,i)=>!ids[i]?null:
  ABOARD.includes(ids[i])||PARTY_IDS.includes(ids[i])?aboard(ids[i]):pick(ids[i])),keep:null});
const detail=(g,o)=>({round:g.ship.battle.round,seed:g.ship.battle.seed,keep:o.keep,
  slots:o.slots.map(item=>item?.card??item?.ship??null)});
function play(g,...ids) {
  const {state,rig}=resume(g.ship),plan=order(...ids);
  const p=plot(state,plan,rig);
  assert.equal(p.reason,'');
  run(g,'bells.play',{detail:detail(g,plan)});
  const reloaded=restore(serializeGame(g));
  assert.deepEqual(resume(reloaded.ship).state,p.next);
  return p;
}
function reject(g,...ids) {
  const before=structuredClone(g.ship),turn=g.clock.turn;
  assert.equal(turns.perform(g,{type:'fleet',id:'bells.play',detail:detail(g,order(...ids))}).ok,false);
  assert.deepEqual(g.ship,before);
  assert.equal(g.clock.turn,turn);
}

test('The last pre-strike Gull Rock recording retains its firing angles, hands and damage',()=>{
  const g=cast('gulls');
  g.ship.battle.bells.tactics=1;
  for(const [ids,foe,wake,x,hand] of [
    [['left','wick'],32,0,-21.53147,['netBolt','brace','charge','freshWatch','guns']],
    [['guns',null,null,'left'],18,27,64.47312,['guns:2','pump','bullseye','guns','steelBolt']],
    [[null,'right','bullseye'],0,22,149.44762,['guns:2','pump','bullseye','guns','steelBolt']],
  ]) {
    const p=play(g,...ids);
    assert.ok(p.incoming.move);
    assert.ok(!p.windup && !p.next.mark && !p.next.primed && !canBoard(p.state));
    assert.deepEqual([p.next.foe,p.next.wake,p.next.hp,p.next.deck.hand],[foe,wake,26,hand]);
    assert.ok(Math.abs(p.next.enemy.x-x)<.00001);
  }
});

test('The opening lesson stays clear, then every rival declares an attack with a fixed target',()=>{
  const g=cast('gulls');
  assert.equal(play(g,'left','wick').windup,null);
  assert.equal(resume(g.ship).state.mark,'hooked');
  assert.equal(play(g,'guns',null,null,'left').windup.name,'Bone bite');
  assert.deepEqual(Object.keys(STRIKES).sort(),Object.keys(FOES).sort());
  assert.equal(new Set(Object.values(STRIKES).map(s=>s.name)).size,12);
  for(const kind of Object.keys(FOES)) {
    const s={...g.ship,quarry:'steps',slots:[],wake:64};
    s.battle=makeContact(s,{type:'guard',kind,sea:0},1);
    const {state,rig}=opening(s);
    const spec=STRIKES[kind];
    const p=plot({...state,round:spec.first},initial(),rig);
    assert.ok(!p.reason && p.next.primed && !p.windup.ready,kind);
    const next={...p.next,faults:[]};
    const fire=plot(next,initial(),rig);
    const veer=plot(next,order('left'),rig);
    assert.ok(fire.windup.ready);
    assert.equal(fire.incoming.power,salvoAt({...next,primed:false}).power+spec.extra);
    assert.equal(fire.incoming.station,spec.station);
    const intent=p=>[p.incoming.power,p.incoming.station,p.incoming.move,p.windup.answer];
    assert.deepEqual(intent(fire),intent(veer));
    if(fire.chase) assert.equal(fire.blast,next.bow);
    if(veer.chase) assert.equal(veer.blast,next.bow);
    assert.ok(!fire.next.primed && !veer.next.primed);
  }
});

test('A warning can be broken now or left for an interrupt or clean dodge on the next pass',()=>{
  const g=cast(),{state,rig}=resume(g.ship);
  const broken=plot(state,order('left','steelBolt','iron'),rig);
  assert.ok(broken.interrupted && !broken.stopped && !broken.next.primed);
  assert.ok(broken.blast>0,'the usual shot still fires on the warning turn');
  assert.equal(plot(broken.next,initial(),rig).windup,null);
  const first=play(g,'left','iron');
  assert.ok(first.next.primed);
  const due=resume(g.ship).state;
  const take=plot(due,initial(),rig),dodge=plot(due,order('right'),rig);
  const close=plot(due,order('left'),rig);
  assert.ok(!close.danger && close.chase && close.taken===6 && !close.damage);
  assert.ok(take.danger && take.blast===21 && !take.hurt && take.calls.includes('mist'));
  assert.ok(!dodge.danger && !dodge.chase && !dodge.blast);
  for(const pass of [take,dodge,close]) {
    const {salvo}=sequence(pass);
    assert.equal(sounds(pass,{elapsed:salvo-.1},{elapsed:salvo+.1})[0][0],pass.chase?'seaGuns':'seaBelow');
  }
  const counter=play(g,'left','netBolt','iron');
  assert.ok(counter.interrupted && counter.stopped && !counter.blast);
  assert.ok(!counter.next.primed);
});

test('Taking the warning salvo on the Mist flask leaves the guns vulnerable on the next pass',()=>{
  const g=cast();
  const first=play(g,null,null,null,'left');
  assert.deepEqual(first.calls,['mist']);
  const hit=play(g);
  assert.equal(hit.hurt,21);
  assert.equal(hit.next.hp,5);
  assert.deepEqual(hit.next.faults,['guns']);
  const {state,rig}=resume(g.ship);
  const shot=state.deck.hand.find(k=>k.startsWith('guns'));
  assert.ok(shot);
  assert.match(plot(state,order(shot),rig).reason,/repair first/);
  assert.ok(plot(state,order('patch',shot),rig).events[1].shot);
});

test('Hooked and Exposed use the last hit, expire, and pay once even after a miss and a reload',()=>{
  const g=cast();
  const bow=play(g,'left','iron');
  assert.equal(bow.next.mark,'hooked');
  const {state,rig}=resume(g.ship);
  const miss=plot(state,order('left','guns:2'),rig);
  assert.ok(!miss.dealt && !miss.next.mark);
  const mix=plot(state,order('guns:2','left','iron'),rig);
  assert.equal(mix.next.mark,'hooked');
  const guns=play(g,'guns:2','left');
  assert.equal(guns.next.mark,'exposed');
  assert.equal(guns.events[0].follow.name,'Hooked');
  assert.equal(guns.dealt,plot({...state,mark:undefined},guns.order,rig).dealt+5);
  const later=play(g,'iron','right','bullseye','left');
  const plain=plot({...later.state,mark:undefined},later.order,rig);
  assert.equal(later.events[0].follow,undefined);
  assert.equal(later.events[2].follow.name,'Exposed');
  assert.equal(later.dealt,plain.dealt+5);
  assert.equal(later.next.wake,plain.next.wake-8);
  const twice=plot({...later.state,mark:'exposed'},order('right','iron','left','bullseye'),rig);
  assert.equal(twice.events.filter(e=>e.follow).length,1);
});

test('Boarding requires a ship, a free bell, a close approach and a working station',()=>{
  const beast=cast('gulls');
  reject(beast,'cutRig');
  const old=cast();
  old.ship.battle.bells.tactics=1;
  reject(old,'left','kegRaid');
  const g=cast();
  reject(g,'left','cutRig');
  play(g,'left','iron');
  reject(g,'kegRaid');
  reject(g,'left','cutRig','kegRaid');
  reject(g,'left','cutRig','iron');
  reject(g,'left','kegRaid','guns:2');
  const {state,rig}=resume(g.ship);
  assert.equal(boardReach(state),155);
  assert.equal(boardReach({...state,mark:undefined}),110);
  const dry=plot({...state,mark:undefined},order('left','cutRig'),rig);
  assert.match(dry.reason,/131 m apart/);
  const snared={...state,faults:['bow']};
  assert.equal(resolve(snared,order('left','cutRig'),rig),null);
  assert.ok(resolve(snared,order('left','patch','cutRig'),rig)?.boarded);
  const choice=suggest(plot(state,order('guns:2','left'),rig),aboard('cutRig'));
  assert.equal(choice.index,2);
  assert.equal(choice.trial.boarding.gap,144);
  assert.ok(!g.ship.battle.bells.boarded);
});

test('Choose a party once per fight. A raid has a different crew, Wake and return shot',()=>{
  const g=cast();
  play(g,'left','steelBolt','iron');
  const other=restore(serializeGame(g));
  const cut=play(g,'left','cutRig'),raid=play(other,'left','kegRaid');
  assert.deepEqual([cut.used,cut.dealt,cut.next.wake,cut.blast],[1,4,0,0]);
  assert.deepEqual([raid.used,raid.dealt,raid.next.wake,raid.blast],[2,18,18,6]);
  assert.ok(cut.stopped && !raid.stopped);
  assert.equal(cut.shots.length,0);
  assert.ok(cut.next.boarded && raid.next.boarded && !canBoard(raid.next));
  reject(g,'kegRaid');
  reject(other,'cutRig');
  const bad=structuredClone(g.ship);
  bad.battle.bells.turns[1].slots[1]='kegRaid';
  assert.equal(fleetFits(bad,g.world,g.player.position),false);
  assert.equal(resolve(cut.next,order('iron'),cut.rig)?.boarded,true);
});

test('Boarders cannot spend a charge after a phase break or hide the cost of a powder breach',()=>{
  const g=cast();
  const {next:state,rig}=play(g,'left','iron');
  const hot=plot({...state,wake:95},order('left','kegRaid'),rig);
  assert.ok(hot.breach && hot.chase && hot.hurt===6 && hot.taken===9+hot.hurt);
  const phased={...state,rival:{...state.rival,stages:2},foe:30};
  const cut=plot(phased,order('left','cutRig'),rig);
  assert.ok(cut.transition && cut.dealt===1 && !cut.next.mark && !cut.next.primed && cut.next.boarded);
  assert.equal(resolve(phased,order('left','iron','kegRaid'),rig),null);
  const s=g.ship;
  s.battle=makeContact(s,{type:'abyss',kind:'leviathan',sea:6},1);
  let eye=opening(s).state;
  for(const counter of ['walls','pair','boosted','quiet']) {
    assert.equal(warning(eye,phaseOf(eye)).counter,counter);
    eye={...eye,foe:threshold(eye)};
  }
});

test('The sail and creature lists agree with boarding eligibility. Older rivals keep their armour',()=>{
  assert.deepEqual(Object.keys(FOES).filter(shipTarget).sort(),RAIDERS.slice().sort());
  const m={kind:'ironclad',type:'boss'};
  const rival=version=>rivalFor(m,3,true,'Furnace',FOES[m.kind].hp,version);
  assert.equal(rival(0).armour,2);
  assert.equal(rival(1).armour,2);
  assert.equal(rival(2).armour,6);
  assert.ok(!rival(1).strike && rival(2).strike);
});

test('A boiler needs one strong hit, a quiet ending must avoid breaches, and early hits have a deadline',()=>{
  const shot=(index,dealt)=>({index,dealt,cmd:{station:'bow'},shot:{rake:false}});
  const stops=(kind,...shots)=>countered(warning({rival:{strike:STRIKES[kind]},round:1}),{shots});
  assert.equal(stops('ironclad',shot(0,13),shot(2,19)),false);
  assert.equal(stops('ironclad',shot(3,20)),true);
  assert.equal(stops('hydra',shot(1,1)),true);
  assert.equal(stops('hydra',shot(0,0),shot(2,20)),false);
  const deathSong=warning({rival:{strike:STRIKES.siren},round:1});
  assert.ok(countered(deathSong,{wake:30,breaches:0}));
  assert.ok(!countered(deathSong,{wake:31,breaches:0}));
  assert.ok(!countered(deathSong,{wake:28,breaches:1}));
});

test('Boarding plays one crossing at the selected bell. Cutting the stays silences sound and fire',()=>{
  const {next:state,rig}=play(cast(),'left','iron');
  const cut=plot(state,order('left','cutRig'),rig);
  const raid=plot(state,order('left','kegRaid'),rig);
  assert.match(describeBell(cut,1),/131 m · 4 damage/);
  assert.equal(landing(cut).label,'Fire stopped');
  assert.match(landing(raid).label,/Bow −6/);
  for(const p of [cut,raid]) {
    const seq=sequence(p),at=seq.bells[1];
    assert.equal(frameAt(p,seq,at-.01).beat.crossing,null);
    const middle=frameAt(p,seq,at+.8);
    assert.equal(middle.volley.id,p.boarding.id);
    assert.equal(middle.exchange.order.weapon,'board');
    assert.equal(middle.beat.landed,false);
    assert.ok(middle.beat.crossing>0 && middle.beat.crossing<1);
    const boat=crossing(p,middle.beat);
    assert.ok(distance(boat.at,p.boarding.at)>12 && distance(boat.at,p.boarding.target)>14);
    const end=frameAt(p,seq,seq.strike+.01);
    assert.equal(end.beat.t,1);
    assert.equal(end.beat.landed,true);
    const cues=sounds(p,{elapsed:seq.salvo-.001},end.beat);
    if(p===cut) {
      assert.equal(end.beat.salvo,-1);
      assert.deepEqual(cues,[]);
    } else {
      assert.ok(end.beat.salvo>=0);
      assert.deepEqual(cues.map(c=>c[0]),['seaGuns','seaWood']);
    }
  }
});

test('Charged attacks follow the shot clock on both charts. A chase or interrupted strike uses no heavy effects',()=>{
  const {next:state,rig}=play(cast(),'left','iron');
  const due=plot(state,initial(),rig);
  assert.equal(charged(due),'corsair');
  assert.equal(charged(plot(state,order('left'),rig)),null);
  assert.equal(charged(plot(state,order('left','cutRig'),rig)),null);
  const scene=new Scene();
  const draw=battery(scene,null,{height:(x,z,t)=>Math.sin(.1*x+.03*z+t)});
  const offset={x:2,z:3};
  const seq=sequence(due);
  for(const kind of Object.keys(FOES)) {
    const p={...due,state:{...state,rival:{...state.rival,kind}}};
    const path=shotPath(p,true);
    let count=0;
    strikeFront(kind,path,.5,(head,tail,tint,size)=>{
      for(const pt of [head,tail]) assert.ok([pt.x,pt.z,pt.rise].every(Number.isFinite));
      assert.ok(Number.isInteger(tint) && size>0,kind);
      count++;
    });
    assert.ok(count>0 && count<=7,kind);
    for(const dt of [0,.1,.44,.46,.83,1.59]) {
      const {exchange,beat}=frameAt(p,seq,seq.salvo+dt);
      draw({p:exchange,beat,time:dt},offset);
      scene.updateMatrixWorld();
      scene.traverseVisible(obj=>assert.ok(obj.matrixWorld.elements.every(Number.isFinite)));
    }
  }
  const raid=plot({...state,wake:99},order('left',null,null,'kegRaid'),rig);
  assert.ok(raid.boarding && !raid.reason && raid.breach);
  const overlap=sequence(raid);
  for(let t=overlap.bells[3];t<overlap.duration;t+=.02) {
    const {exchange,beat}=frameAt(raid,overlap,t);
    draw({p:exchange,beat,time:t},offset);
  }
  draw({p:raid,beat:null,time:0},offset);
  assert.equal(scene.children[0].visible,false);
});

test('A boarding order can be the last hit, with exactly one saved reward',()=>{
  const g=cast();
  play(g,'left','iron','wick');
  const p=play(g,'left','iron','kegRaid');
  assert.equal(p.next.outcome,'won');
  assert.ok(p.boarding.sunk);
  assert.equal(p.boarding.dealt,13);
  const detail={seed:g.ship.battle.seed,round:g.ship.battle.round,mode:'silver'};
  run(g,'bells.claim',{detail});
  assert.equal(g.ship.kills,1);
  const bank=g.ship.bank;
  assert.equal(turns.perform(g,{type:'fleet',id:'bells.claim',detail}).ok,false);
  assert.equal(g.ship.bank,bank);
});

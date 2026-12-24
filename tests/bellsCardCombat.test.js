import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js?orders';
import { createTurnSystem } from '../src/core/game.js';
import { mooring } from '../src/world/seaChart.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { fleetFits } from '../src/systems/fleetSave.js';
import { FOES } from '../src/systems/naval.js';
import { plot, resolve, suggest } from '../src/bells/battle.js';
import { STATIONS, initial, aboard, commands, pick } from '../src/bells/cards.js';
import { ABOARD } from '../src/bells/catalogue.js';
import { PARTY_IDS } from '../src/bells/boarding.js';
import { countered, remaining, TACTICS } from '../src/bells/tactics.js';
import { makeContact, opening, resume } from '../src/bells/encounter.js';
import { example } from '../src/bells/example.js';
import { phaseOf, salvoAt } from '../src/bells/rivals.js';
import { orderFilters } from '../src/bells/orderCards.js';
import { MODS } from '../src/bells/armoury.js';
import { fittingText, techniqueText, upgradeText } from '../src/bells/shipFit.js';
import { bannerText, mateText, prowText } from '../src/bells/shipText.js';
import { liveRule } from '../src/bells/crossing.js';
import { causeOf } from '../src/ui/lastWatch.js';
import { lastWatchFits } from '../src/systems/lastWatch.js';
import { fleetOrders } from '../src/systems/fleet.js';
import { seaPrize } from '../src/systems/seaPrizes.js';
import { REGIONS } from '../src/data/archipelago.js';
import { HULLS } from '../src/data/hulls.js';
import { tip } from '../tools/browser/mockups/four-bells/hud.js';
import { attackLine } from '../tools/browser/mockups/four-bells/outcomes.js';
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
  assert.deepEqual([deck.dealt,deck.guard,deck.taken,deck.next.wake,deck.interrupted,deck.next.primed],[22,12,0,0,false,true]);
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

test('Card counters count the advertised plays on the turn the strike is due, and nothing before it',()=>{
  const s=cast().ship;
  let primed=true;
  const clash=(kind,...cards)=>{
    const ship={...s,chains:1,battle:makeContact({...s,chains:1},{kind,sea:1,type:'guard'},90)};
    const {state,rig}=opening(ship);
    const p=plot({...state,primed,round:state.rival.strike.first,deck:{...state.deck,hand:['snap','steelBolt','wick','charge','brace']}},orders(...cards),rig);
    assert.equal(p.reason,'');
    assert.equal(p.stopped,p.interrupted);
    return [remaining(p.windup,p),p.interrupted];
  };
  assert.deepEqual(clash('kraken','snap'),[1,false]);
  assert.deepEqual(clash('kraken','snap','left'),[0,true]);
  assert.deepEqual(clash('hydra','steelBolt','iron'),[1,false]);
  assert.deepEqual(clash('hydra','steelBolt','iron','wick'),[0,true]);
  assert.deepEqual(clash('admiral','right','charge','iron','wick'),[1,false]);
  assert.deepEqual(clash('admiral','right','iron','charge','wick'),[0,true]);
  assert.deepEqual(clash('queen','right','wick'),[undefined,true]);
  assert.deepEqual(clash('reef','iron'),[1,false]);
  assert.deepEqual(clash('reef','iron','wick'),[0,true]);
  assert.deepEqual(clash('eel','iron','right','wick'),[1,false]);
  assert.deepEqual(clash('eel','iron','snap'),[0,true]);
  assert.deepEqual(clash('raider','iron'),[undefined,false]);
  assert.deepEqual(clash('raider','right','snap','iron'),[undefined,false]);
  assert.deepEqual(clash('raider','right','iron'),[undefined,true]);
  assert.deepEqual(clash('ghost','iron','snap'),[undefined,false]);
  assert.deepEqual(clash('ghost','iron','wick'),[undefined,true]);
  // Sending the gunners across is not firing the guns.
  assert.deepEqual(clash('ghost','iron','kegRaid'),[undefined,true]);
  assert.deepEqual(clash('siren','right','iron','wick'),[undefined,false]);
  assert.deepEqual(clash('siren','right','wick'),[undefined,true]);
  // The same answers during the warning leave the strike coming.
  primed=false;
  for(const line of [['kraken','snap','left'],['reef','iron','wick'],['siren'],['ghost','iron'],['queen','right','wick']]) {
    assert.equal(clash(...line)[1],false,line[0]);
  }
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
    assert.equal(p.windup.ready && (countered(p.windup,p) || !!p.boarding?.cmd.suppress),p.interrupted);
    assert.ok(p.next.outcome || p.next.primed);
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

test('Cutting the stays silences either turn but only breaks a strike that is due',()=>{
  const {state,rig}=resume(cast().ship);
  const warned=plot(state,orders('iron','cutRig'),rig);
  assert.ok(warned.stopped && !warned.blast && !warned.interrupted && warned.next.primed);
  const due=plot({...state,primed:true,round:2},orders('iron','cutRig'),rig);
  assert.ok(due.stopped && due.interrupted && !due.next.primed);
  assert.match(warned.kit.cutRig.text,/still comes/);
});

test('The first fight keeps its numbers, the first sea takes half the weight and later patrols all of it',()=>{
  const s=cast().ship;
  const meet=(ship,mark)=>opening({...ship,quarry:'practice',battle:makeContact(ship,mark,7)}).state;
  const patrol=sea=>({kind:'corsair',sea,type:'guard'});
  const first=meet(s,patrol(0)),later=meet({...s,kills:1},patrol(0));
  assert.equal(first.foe,70);
  assert.equal(later.foe,Math.round(first.foe*1.15));
  assert.equal(later.firepower,first.firepower);
  const deep=meet({...s,kills:9,chains:3},patrol(3));
  assert.equal(deep.foe,Math.round((first.foe+3*14+3*3+3*4)*1.3));
  assert.equal(deep.rival.power,1+3*2+4);
  // The fifth sea is met before a flagship can be paid for, so the first tide's patrols there add 2 attack. The
  // sixth, the next tide and the guardians keep their full weight.
  const old=(sea,extra)=>1+(sea+extra)*2+Math.min(sea+extra,6)+1;
  assert.equal(meet({...s,kills:9,chains:4},patrol(4)).rival.power,1+4*2+2);
  assert.equal(meet({...s,kills:9,chains:5},patrol(5)).rival.power,old(5,0));
  assert.equal(meet({...s,kills:9,chains:4,season:1},patrol(4)).rival.power,old(4,2));
  assert.equal(meet({...s,kills:9,chains:2,season:1},patrol(2)).rival.power,old(2,2));
  assert.equal(meet({...s,kills:9,chains:4},{kind:'corsair',sea:4,type:'boss'}).rival.power,1+4*2+4);
  // One tide on, the first sea is no longer a lesson.
  assert.ok(meet({...s,season:1,kills:40},patrol(0)).rival.power>later.rival.power+2);
  // A reefstalker asks for a single bow hit only where a starter has one.
  assert.equal(meet(s,{kind:'reef',sea:0,type:'hunt'}).rival.strike.counter,'bow');
  assert.equal(meet({...s,kills:9,chains:1},{kind:'reef',sea:1,type:'hunt'}).rival.strike.counter,'bowPair');
  // Guardians keep their scale, apart from the second.
  const boss=(kind,sea)=>meet({...s,kills:9,chains:sea},{kind,sea,type:'boss'});
  assert.equal(boss('siren',2).rival.armour,5);
  assert.equal(boss('queen',1).rival.armour,3);
  // Hers is the lowest hull after the first: thorns make up the rest.
  assert.ok(boss('queen',1).foe<boss('siren',2).foe-40);
  assert.equal(boss('ironclad',3).rival.armour,4);
  assert.equal(boss('siren',3).rival.armour,6);
});

test('Three rivals bring one rule each, and the forecast includes it',()=>{
  const s={...cast().ship,kills:9,chains:4};
  const face=(kind,extra={})=>{
    const {state,rig}=opening({...s,quarry:'practice',battle:makeContact(s,{kind,sea:4,type:'guard'},90)});
    return {rig,state:{...state,...extra,sea:0,faults:[],deck:{...state.deck,hand:['snap','steelBolt','wick','charge','brace']}}};
  };
  const run=(kind,cards,extra)=>{const {state,rig}=face(kind,extra);return plot(state,orders(...cards),rig);};
  const plate=run('ironclad',['iron','steelBolt','right','wick']);
  assert.ok(plate.shots[0].shot.absorbed && plate.shots[1].shot.absorbed);
  assert.equal(plate.shots[2].shot.absorbed,0);
  assert.equal(run('corsair',['iron','steelBolt']).shots[1].shot.absorbed,0);
  assert.deepEqual([[],['iron'],['iron','wick'],['right','iron']].map(c=>run('queen',c).thorns),[0,3,6,0]);
  const queen=run('queen',['left','brace','iron']);
  assert.equal(queen.taken,queen.hurt+3);
  assert.equal(run('queen',['iron'],{foe:1}).thorns,0);
  const heal=run('hydra',['iron','wick'],{foe:60});
  assert.equal(heal.regrown,8);
  assert.equal(heal.next.foe,60-heal.dealt+8);
  assert.equal(run('hydra',['iron','wick','steelBolt'],{foe:60}).regrown,0);
  const whole=face('hydra').state;
  assert.equal(run('hydra',['iron']).next.foe,whole.maxFoe);
  assert.equal(run('hydra',['iron'],{foe:1}).regrown,0);
  for(const kind of Object.keys(FOES)) assert.equal(!!face(kind).state.rival.trait,['ironclad','queen','hydra'].includes(kind));
});

test('The next attack on the board is the one that comes, for every rival and phase',()=>{
  const s={...cast().ship,kills:9,chains:4};
  for(const kind of Object.keys(FOES)) for(const type of ['guard','boss']) {
    const {state,rig}=opening({...s,quarry:'practice',battle:makeContact(s,{kind,sea:4,type},90)});
    let now={...state,hp:900,maxHull:900,sea:0};
    for(let turn=0;turn<6;turn++) {
      const p=plot(now,example(now,rig),rig);
      assert.equal(p.reason,'');
      if(p.next.outcome) break;
      const shown=salvoAt(p.next,phaseOf(p.next)),came=plot(p.next,orders(),rig);
      assert.deepEqual([came.incoming.power,came.incoming.station],[shown.power,shown.station],kind);
      assert.equal(!!came.windup?.ready,!!p.next.primed);
      if(p.next.primed) assert.equal(came.incoming.station,p.windup.station);
      now=p.next;
    }
  }
});

test('A strike that holding back stops is stopped before a card is played, and keeps the number promised',()=>{
  const s={...cast().ship,kills:9,chains:4};
  // Fire no guns, two cards or fewer, 30 Wake or less: what the captain plays can only let these through.
  const loud={ghost:[['snap'],{}],siren:[['wick','iron','steelBolt'],{}],leviathan:[[],{wake:31}]};
  for(const [kind,[cards,more]] of Object.entries(loud)) {
    const {state,rig}=opening({...s,quarry:'practice',battle:makeContact(s,{kind,sea:4,type:kind==='leviathan'?'boss':'guard'},90)});
    const last=kind==='leviathan'?{foe:Math.floor(state.maxFoe/5)}:{};
    const now={...state,hp:300,maxHull:300,sea:0,round:4,primed:true,wake:0,faults:[],...last,
      deck:{...state.deck,hand:['snap','steelBolt','wick','charge','brace']}};
    const promised=salvoAt(now,phaseOf(now)),idle=plot(now,orders(),rig);
    assert.ok(idle.stopped && !idle.taken,kind);
    assert.equal(attackLine(idle),'Attack '+promised.power+' stopped');
    const through=plot({...now,...more},orders(...cards),rig);
    assert.equal(through.reason,'',kind);
    assert.deepEqual([through.stopped,through.blast],[false,promised.power],kind);
    assert.equal(attackLine(through),'Attack '+promised.power+' → '+STATIONS[promised.station]);
  }
});

test('A station about to break comes before the rival’s rule in the hint',()=>{
  const s={...cast().ship,kills:9,chains:4};
  const face=kind=>opening({...s,quarry:'practice',battle:makeContact(s,{kind,sea:4,type:'guard'},90)});
  for(const [kind,rule] of [['queen',/thorns cost you 3 hull/],['hydra',/It will heal \d hull/]]) {
    const {state,rig}=face(kind),now={...state,sea:0,faults:[],fit:{...state.fit,gear:{}},hp:200,maxHull:200};
    const open=plot(now,orders('iron'),rig);
    assert.ok(open.damage && (open.thorns || open.regrown));
    assert.equal(tip(open),'Helm at risk. Add '+open.hurt+' guard to block the hit.');
    const covered=plot({...now,carry:{guard:99},foe:now.foe-30},orders('iron'),rig);
    assert.match(tip(covered),rule);
  }
});

test('A loss to a charged strike names it and the way to stop it',()=>{
  const g=cast(),b=g.ship.battle;
  g.ship.hull=b.bells.hull=15;
  play(g,'iron');
  act(g,'bells.play',{detail:{seed:b.seed,round:2,keep:null,slots:[null,null,null,null]}});
  const log=g.ship.lastWatch;
  assert.equal(log.strike,'pair');
  assert.equal(causeOf(log)[1],'Chain volley hit for 18. Land two hits on the turn it is due to stop it.');
  assert.deepEqual(reload(g).ship.lastWatch,log);
  const fits=change=>lastWatchFits({...g.ship,lastWatch:{...log,...change}});
  assert.ok(fits({strike:undefined}) && fits({hits:{...log.hits,fire:10,thorns:6}}));
  for(const strike of ['toString',4,null,'']) assert.ok(!fits({strike}),String(strike));
  assert.ok(!fits({hits:{...log.hits,thorns:-3}}));
});

test('Three weak fittings leave the market and the prize table of a card campaign. An owner keeps them',()=>{
  const g=reload(root);
  act(g,'commission');
  const s=g.ship,gone=['salt','spring','chainmail'];
  s.chains=6;
  const sold=()=>fleetOrders(g).map(o=>o.id).filter(id=>gone.some(k=>id==='part.'+k));
  assert.deepEqual(sold(),[]);
  assert.ok(fleetOrders(g).some(o=>o.id==='part.ram'));
  s.parts.push('spring');
  assert.deepEqual(sold(),['part.spring']);
  const port=REGIONS[1][0];
  assert.ok(seaPrize({...s,taken:[port],claimed:[]}).cards.every(p=>!gone.includes(p.id)));
  const {bells,...old}=s;
  assert.ok(seaPrize({...old,taken:[port],claimed:[],parts:['net','ram','saw']}).cards.some(p=>p.id==='salt'));
});

test('The lead line frees two snares a fight and loads the next hit. The Far Lantern starts each turn with guard',()=>{
  const {state,rig}=resume(cast().ship);
  const snared={...state,hp:500,maxHull:500,faults:['helm'],fit:{...state.fit,gear:{leadline:2}}};
  const first=plot(snared,orders('brace'),rig);
  assert.deepEqual(first.next.faults,[]);
  assert.deepEqual([first.next.carry,first.next.used.leadline],[{bonus:10},1]);
  const hit=plot(first.next,orders('iron'),rig);
  assert.equal(hit.dealt,hit.kit.iron.power+10+2); // The Skiff adds 2 to a boosted bow hit.
  const again=plot({...hit.next,faults:['helm']},orders(),rig);
  assert.equal(again.next.used.leadline,2);
  assert.ok(plot({...again.next,faults:['helm']},orders(),rig).next.faults.includes('helm'));
  assert.equal(HULLS[5].health,62);
  const lantern=plot({...state,hullId:5},orders('right'),rig),skiff=plot(state,orders('right'),rig);
  assert.equal(lantern.events[0].guard,skiff.events[0].guard+2);
});

test('Card orders say guard, never block, and the filler cards all do a second thing',()=>{
  const {state,rig}=resume(cast().ship);
  const kit=commands(rig,state);
  for(const c of Object.values(kit)) assert.doesNotMatch(c.text+c.effect,/\bblock\b/i,c.id);
  assert.equal(kit.brace.text,'Gain 10 guard.');
  assert.equal(kit.screen.text,'Gain 9 guard. Shed 12 Wake.');
  assert.equal(kit.pump.text,'Fix one station and restore 2 hull. Next hit this turn +4 damage.');
  for(const id of ['pump','bucket','quench','flotsam','relief','salvors','felt']) assert.match(kit[id].text,/Next hit this turn \+[45] damage/);
  for(const id of ['mend','stitch','salvage','graft','coolant']) assert.match(kit[id].text,/Gain \d+ guard/);
  assert.match(kit.flotsam.text,/After a hit, restore 5 more hull/);
  assert.match(kit.quench.text,/After powder, shed 22 Wake/);
});

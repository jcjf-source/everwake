import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js?orders';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { fleetFits } from '../src/systems/fleetSave.js';
import { mooring } from '../src/world/seaChart.js';
import { HULLS } from '../src/data/hulls.js';
import { fittedDeck, setupFor, validBuild, canSetDeck, bookFits, shipBook } from '../src/bells/armoury.js';
import { ALL, isPrize } from '../src/bells/catalogue.js';
import { pick, initial, put, aboard, commands, SHIP } from '../src/bells/cards.js';
import { HULL_CARDS, equipment } from '../src/bells/equipment.js';
import { deal } from '../src/bells/deck.js';
import { pack } from '../src/bells/loadouts.js';
import { ROLES, ROLES_BY_ID, ROLE_CARDS } from '../src/bells/roles.js';
import { roleProgress } from '../src/bells/progression.js';
import { makeContact, resume } from '../src/bells/encounter.js';
import { requirement } from '../src/bells/rewards.js';
import { comboTracker } from '../src/bells/combos.js';
import { boardReady } from '../src/bells/boarding.js';
import { plot } from '../src/bells/battle.js';
import { example } from '../src/bells/example.js';

const start=startAtHarbour('everwake'),turns=createTurnSystem();
function reload(g) {
  const r=restoreGame(serializeGame(g),{makeWorld:()=>start.world,inactiveZone:start.inactiveZone});
  assert.ok(r.ok,r.error);
  return r.game;
}
function act(g,id,detail,valid=true) {
  const before=!valid && structuredClone(g.ship);
  const r=turns.perform(g,{type:'fleet',id,detail});
  assert.equal(r.ok,valid,id);
  if(!valid) assert.deepEqual(g.ship,before);
}
function ready() {
  const g=reload(start);
  act(g,'commission');
  const s=g.ship;
  s.taken.push('pines');
  s.visits.push('pines');
  s.sites.push('pines.1','pines.2','pines.3');
  s.bank=100;
  s.kills=s.hullWins[0]=5;
  return g;
}
function specialise(s,role=ROLES[0][0]) {
  const tuned=HULL_CARDS[role.owner].cards[1].id;
  return {...fittedDeck(s,role.owner),tuned,role:role.id,post:role.post};
}
function contact(s,build,mark=start.world.chart.marks.find(m=>m.id==='gulls')) {
  const ship={...s,bells:structuredClone(s.bells),quarry:mark.id};
  ship.bells.builds[ship.hullId]=build;
  ship.battle=makeContact(ship,mark,123);
  return resume(ship);
}
const order=(...ids)=>ids.reduce((o,id,i)=>id?put(o,i,SHIP.includes(id)?aboard(id):pick(id)):o,initial());

test('the yard takes the quoted silver once on save and remembers each hull and paid role',()=>{
  const g=ready(),s=g.ship,stock=fittedDeck(s),hunter=specialise(s);
  const fit=(d,ok=true)=>act(g,'bells.outfit',d,ok);
  const quote={...hunter,price:24};
  const sites=s.sites;
  s.sites=[];
  fit(quote,false);
  s.sites=sites;
  s.hullWins[0]=1;
  fit(quote,false);
  s.hullWins[0]=2;
  s.bank=23;
  fit(quote,false);
  s.bank=100;
  for(const patch of [{price:0},{price:23},{price:25},{price:'24'},{price:null},{tuned:null},{tuned:'hushBolt'},
    {role:'knife'},{role:'toString'},{role:['hunter']},{role:null},{post:null},{post:'deck'},{post:'guns'},
    {cards:[...hunter.cards.slice(0,5),'hushBolt']}]) fit({...quote,...patch},false);
  assert.equal(validBuild(s,hunter),false);
  assert.equal(canSetDeck(s,quote),true);
  assert.deepEqual(fittedDeck(s),stock);
  assert.equal(s.bank,100);
  fit(quote);
  fit(quote,false);
  assert.deepEqual(fittedDeck(s),hunter);
  assert.equal(s.bank,76);
  fit({...specialise(s,ROLES[0][2]),price:24});
  assert.deepEqual(s.bells.roles,['hunter','runner']);
  fit(stock);
  fit(hunter);
  assert.equal(s.bank,52);
  act(g,'hull.1');
  assert.equal(fittedDeck(s).role,undefined);
  fit(hunter,false);
  fit({...specialise(s,ROLES[1][0]),price:24},false);
  s.hullWins[1]=2;
  fit({...specialise(s,ROLES[1][0]),price:24});
  act(g,'hull.0');
  assert.equal(s.bank,28);
  const restored=reload(g).ship;
  assert.deepEqual(fittedDeck(restored),hunter);
  assert.equal(fittedDeck(restored,1).role,'outrider');
  assert.deepEqual(restored.bells.roles,['hunter','runner','outrider']);
  assert.equal(restored.bank,28);
});

test('veteran posts need five victories on this hull and the tier’s first chain, even for a paid role',()=>{
  const {ship}=ready();
  for(const h of HULLS) {
    const s={...ship,hullId:h.id,fleet:[h.id],hullWins:HULLS.map(()=>5),chains:2*h.tier-2};
    const role=ROLES[h.id][0];
    const veteran={...specialise(s,role),post:role.veteran};
    const {cost}=roleProgress(s,role);
    assert.equal(cost,[24,38,54][h.tier-1]);
    assert.equal(canSetDeck(s,{...veteran,price:cost}),false);
    s.chains++;
    assert.equal(canSetDeck(s,{...veteran,price:cost}),true);
    s.bells={...s.bells,roles:[role.id]};
    assert.equal(validBuild(s,veteran),true);
    s.hullWins[h.id]=4;
    assert.equal(validBuild(s,veteran),false);
    s.chains=0;
    s.season=1;
    s.hullWins[h.id]++;
    assert.equal(validBuild(s,veteran),true);
  }
});

test('old books need no migration and corrupt, missing and duplicate licences are rejected before combat',()=>{
  const g=ready(),s=g.ship;
  assert.equal(s.bells.roles,undefined);
  assert.equal(bookFits(reload(g).ship),true);
  const {state}=contact(s,fittedDeck(s));
  assert.ok(!('role' in state.fit) && !('post' in state.fit));
  act(g,'bells.outfit',{...specialise(s),price:24});
  for(const roles of [null,{},['hunter','hunter'],['knife'],['hunter','knife'],['constructor'],undefined]) {
    const copy=structuredClone(s);
    copy.bells.roles=roles;
    assert.equal(fleetFits(copy,g.world,g.player.position),false);
  }
  for(const bad of [{role:'runner'},{post:'deck'},{tuned:null},{role:undefined}]) {
    const copy=structuredClone(s);
    Object.assign(copy.bells.builds[0],bad);
    assert.equal(fleetFits(copy,g.world,g.player.position),false);
  }
});

test('all 21 roles replace just the untuned card, obey ship and orders priority, and actually resolve',()=>{
  const {ship}=ready(),stock=structuredClone(HULL_CARDS);
  assert.equal(ROLES_BY_ID.size,21);
  assert.equal(ROLE_CARDS.size,21);
  const names=new Set(ALL.map(c=>c.name));
  for(const [id,card] of ROLE_CARDS) {
    assert.equal(names.has(card.name),false,card.name);
    names.add(card.name);
    assert.equal(isPrize(id),false);
    const h=card.owner,role=ROLES_BY_ID.get(card.role);
    const s={...ship,hullId:h};
    const build=specialise(s,role);
    assert.match(requirement(shipBook(s),id),new RegExp(role.name));
    const setup=setupFor(s,0,91,build);
    const packed=pack(setup);
    assert.equal(packed.cards.length,pack(setupFor(s,0,91)).cards.length);
    assert.equal(packed.cards.includes(stock[h].cards[0].id),false);
    assert.deepEqual(deal(packed).hand.slice(1,3),[build.tuned,id]);
    assert.equal(deal(pack({...setup,lead:'orders'})).hand[1],build.cards[0]);
    assert.throws(()=>deal({...packed,role:null}),/Invalid starting deck/);
    assert.throws(()=>deal({...packed,campaign:false}),/Invalid starting deck/);
    assert.throws(()=>deal({...packed,cards:[...packed.cards,id+':2']}),/Invalid starting deck/);
    const {state,rig}=contact(s,build);
    assert.deepEqual(equipment(state)[0].cards.map(c=>c.id),[build.tuned,id]);
    const pass=plot(state,order(id),rig);
    assert.equal(pass.reason,'',id);
    const cmd=pass.events[0].cmd;
    assert.equal(cmd.role,role.id);
    assert.doesNotMatch(cmd.text+cmd.effect,/\{|undefined/);
    assert.equal(cmd.cost,card.cost-1,id);
    assert.equal(pass.used,cmd.cost);
    assert.equal(pass.hands.length,HULLS[h].crew-1);
    assert.equal(pass.kit[build.tuned].tuned,true);
    assert.equal(plot(state,example(state,rig),rig).reason,'',id);
    const bonus=setupFor({...s,bells:{...s.bells,bonus:'ghost'}},0,91,build);
    const hand=deal(pack(bonus)).hand;
    assert.ok(hand.includes(id) && hand.includes(build.tuned) && hand.includes('ghost'));
  }
  assert.deepEqual(HULL_CARDS,stock);
});

test('same Skiff, same approach, different shot sequence, crew, guard, noise and next-round payoff',()=>{
  const {ship:s}=ready();
  const pass=(index,...cards)=>{
    const {state,rig}=contact(s,specialise(s,ROLES[0][index]));
    const p=plot(state,order(...cards),rig);
    assert.equal(p.reason,'');
    return p;
  };
  const quiet=pass(0,'right','hushBolt','bullseye','iron');
  const close=pass(1,'right','bullseye','boardingRun','iron');
  const loud=pass(2,'right','bullseye','redFuse','iron');
  assert.deepEqual(quiet.state.enemy,loud.state.enemy);
  assert.deepEqual([quiet.used,close.used,loud.used],[1,2,3]);
  assert.ok(quiet.dealt>close.dealt && loud.next.wake>quiet.next.wake);
  assert.ok(close.guard>quiet.guard && close.events[2].silence);
  assert.equal(loud.next.carry.bonus,6);
  assert.equal(quiet.kit.iron.cost,0);
  assert.equal(loud.kit.iron.cost,1);
  assert.equal(quiet.kit.guns.cost,2);
  assert.equal(loud.kit.guns.cost,1);
  assert.equal(boardReady(close.state),true);
  assert.equal(boardReady(quiet.state),false);
  assert.equal(boardReady({...quiet.state,mark:'hooked'}),true);
  const kit=commands(close.rig,{...close.state,rival:{strike:true,kind:'corsair'}});
  assert.deepEqual([kit.cutRig.cost,kit.kegRaid.cost],[0,1]);
  const tracker=comboTracker({...quiet.state,carry:{assist:1}});
  assert.equal(tracker.before(quiet.kit.iron,0,0,0).cost,0);
  assert.equal(tracker.before(quiet.kit.hushBolt,1,0,0).cost,0);
});

// Resolve a role order against the real opening, with any setup on earlier
// bells. Each case must be possible from that hull's own starting hand.
function playRole(id,before=[],changes={}) {
  const role=ROLES_BY_ID.get(ROLE_CARDS.get(id).role);
  const s=ready().ship;
  s.hullId=role.owner;
  const {state,rig}=contact(s,specialise(s,role));
  const p=plot({...state,...changes},order(...before,id),rig);
  assert.equal(p?.reason,'',id);
  return {...p.events[before.length],carry:p.next.carry};
}

test('role weapons check Wake, cover and timing on the bell they fire',()=>{
  const power=(id,wake)=>playRole(id,[],{wake}).cmd.power;
  assert.deepEqual([power('hushBolt',30),power('hushBolt',31)],[18,10]);
  assert.deepEqual([power('nightGuns',30),power('nightGuns',31)],[29,13]);
  assert.deepEqual([power('furnaceShell',59),power('furnaceShell',60)],[19,35]);
  assert.equal(playRole('parapet').cmd.power,33);
  assert.equal(playRole('parapet',[null],{round:2}).cmd.power,15);
  assert.equal(playRole('finalOrder').cmd.power,16);
  const final=playRole('finalOrder',[null,null,null]);
  assert.equal(final.cmd.power,34);
  assert.deepEqual(final.carry,{assist:2});
  const wheel=playRole('squallWheel',['iron'],{approach:'storm'});
  assert.equal(wheel.cover,3);
  assert.equal(wheel.guard-wheel.cover-playRole('squallWheel',['iron']).guard,14);
});

test('guard, a bow shot, powder and a boost each reward different role weapons',()=>{
  assert.equal(playRole('leeGuns').cmd.power,8);
  assert.equal(playRole('leeGuns',['right']).cmd.power,8);
  assert.equal(playRole('leeGuns',['left','iron']).cmd.power,19);
  assert.equal(playRole('flensing').cmd.power,11);
  assert.equal(playRole('flensing',['iron']).cmd.power,25);
  assert.equal(playRole('flensing',['left','iron']).cmd.power,25);
  assert.equal(playRole('shootingStar',[null]).cmd.power,12);
  const star=playRole('shootingStar',['grape']);
  assert.equal(star.cmd.power,27);
  assert.ok(star.shot.hits);
  const boosted=playRole('ivoryLance',['right']);
  assert.ok(boosted.shot.rake);
  assert.equal(boosted.dealt,boosted.cmd.power+4+12);
  assert.deepEqual(playRole('coralKnife').paid,{guard:5});
  assert.deepEqual(playRole('coralKnife',['left','reefRun']).paid,{guard:5});
  assert.deepEqual(playRole('beak',['left']).paid,{guard:9,bonus:9});
  assert.deepEqual(playRole('redFuse',['left']).carry,{bonus:6});
  assert.deepEqual(playRole('redFuse').carry,{bonus:6});
});

test('damage control, turns and guard split their benefits between this watch and the next',()=>{
  const damaged={wake:44,hp:6,faults:['guns','bow']};
  assert.equal(playRole('runningPatch',[],damaged).assist,0);
  const running=playRole('runningPatch',['left'],damaged);
  assert.deepEqual([running.assist,running.heal,running.fixed.length],[2,4,2]);
  const fire=playRole('firebreak',[],damaged);
  assert.deepEqual([fire.wake,fire.bonus,fire.heal,fire.fixed.length],[24,12,5,2]);
  const mercy=playRole('mercy',[],{...damaged,faults:['helm','guns','bow']});
  assert.deepEqual([mercy.heal,mercy.fixed.length,mercy.carry],[8,3,{guard:10,assist:1}]);
  const moon=playRole('moonWake',[],{wake:20});
  assert.deepEqual([moon.bonus,moon.wake,moon.silence],[8,2,2]);
  const line=playRole('whaleLine',[],{wake:20});
  assert.deepEqual([line.bonus,line.wake,line.carry],[8,4,{guard:5}]);
  assert.deepEqual(playRole('doubleHull').carry,{guard:8,bonus:6});
  assert.deepEqual(playRole('grandTurn').carry,{assist:2,bonus:10});
  assert.equal(playRole('boardingRun').silence,1);
});

test('a post cannot change at sea and its forecast is identical after saving mid-fight',()=>{
  const g=ready(),s=g.ship;
  act(g,'bells.outfit',{...specialise(s),price:24});
  act(g,'cast');
  act(g,'bells.outfit',{...specialise(s,ROLES[0][2]),price:24},false);
  const to=mooring(g.world,'gulls');
  for(let i=0;i<20&&!s.battle;i++) assert.ok(turns.perform(g,{type:'fleet',id:'sail',to}).ok);
  const {state,rig}=resume(s);
  const prediction=plot(state,order('left','hushBolt'),rig);
  act(g,'bells.outfit',{...specialise(s,ROLES[0][2]),price:24},false);
  act(g,'bells.play',{round:s.battle.round,seed:s.battle.seed,slots:['left','hushBolt',null,null],keep:null});
  const replay=resume(reload(g).ship);
  assert.deepEqual(replay.state,prediction.next);
  assert.equal(replay.history[0].used,2);
  assert.equal(replay.history[0].events[1].cmd.staffed,'bow');
});

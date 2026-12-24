import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HULLS, tierOf } from '../src/data/hulls.js';
import { COAST, DRIFTWOOD, GLASS, CINDER, VERDIGRIS, MOURNING } from '../src/data/seaRules.js';
import { OPENING, STARTER, recruit } from '../src/bells/deck.js';
import { flagship } from '../tools/browser/mockups/four-bells/profiles.js';
import { start,plot,resolve } from '../src/bells/battle.js';
import { fittings,initial,commands,aboard,pick,shipCards } from '../src/bells/cards.js';
import { example } from '../src/bells/example.js';
import { APPROACHES, RIVALS, limitFor, liveRule, finalSea, crewFor } from '../src/bells/crossing.js';
import { nextLeg, firstLeg, fitRig, restore } from '../tools/browser/mockups/four-bells/voyage.js';
import { frameAt,sequence } from '../tools/browser/mockups/four-bells/playback.js';
import { landing } from '../tools/browser/mockups/four-bells/courseGuide.js';
const orders=(...ids)=>({slots:Array.from({length:4},(_,i)=>!ids[i]?null:['left','right','iron','patch'].includes(ids[i])?aboard(ids[i]):pick(ids[i])),keep:null});

const trial=(sea,hullId=0,approach='full')=>start({hullId,sea,approach,opening:OPENING});
const fire=(s,...sequence)=>plot(s,orders(...sequence),fittings(true));

test('Seven hulls can face all six rivals under all three approaches',()=>{
  const keys=new Set();
  for(const {id:hullId,health} of HULLS) {
    keys.add(flagship(hullId).key);
    for(const [sea,rival] of RIVALS.entries()) for(const {id:approach} of APPROACHES) {
      const s=trial(sea,hullId,approach);
      assert.deepEqual([s.hp,s.maxHull,s.foe,s.maxFoe],[health,health,rival.hp,rival.hp]);
      const p=plot(s,initial(),fittings());
      assert.equal(p.reason,'');
      assert.equal(p.hands,crewFor(s));
      assert.ok(liveRule(p));
      assert.deepEqual(p.next,resolve(s,p.order,p.rig));
      assert.equal(p.next.hp,Math.max(0,s.hp-p.taken));
      if(approach==='quiet') assert.equal(crewFor(p.next).length,p.hands.length+1);
      if(tierOf(hullId).chains>sea) assert.throws(()=>start({sea,hullId,voyage:true}),/Unavailable/);
      else assert.equal(start({sea,hullId,voyage:true}).hp,s.hp);
    }
  }
  assert.equal(keys.size,7);
  for(const [sea,hull,approach] of [[6,0],[-1,1],[0,'1'],[1,7],[1.1,2],[2,2,'rogue']])
    assert.throws(()=>trial(sea,hull,approach),/Unavailable/);
});

test('Starter ships have different free moves and the Skiff can rake with iron',()=>{
  const skiff=trial(COAST),cutter=trial(COAST,1);
  const a=commands(fittings(),skiff),b=commands(fittings(),cutter);
  assert.deepEqual([a.left.cost,a.right.cost,a.port.cost,a.run.cost],[0,0,1,1]);
  assert.deepEqual([b.left.cost,b.right.cost,b.port.cost,b.run.cost],[1,1,0,0]);
  const rake=s=>fire(s,'left','charge','iron','brace');
  assert.ok(rake(skiff).shots[0].shot.rake);
  assert.equal(rake(skiff).dealt,rake(cutter).dealt+2);
  assert.equal(fire(skiff,'left').cover,3);
  assert.equal(fire(skiff,'right','left').cover,0);
  assert.equal(fire({...skiff,round:2},'right').cover,3);
  assert.equal(fire(trial(COAST,0,'quiet'),'left').cover,5);
});

test('A quiet entry slips under the first raft for one less crew member',()=>{
  const first=trial(DRIFTWOOD);
  const q=trial(DRIFTWOOD,0,'quiet');
  const strike=s=>fire(s,'pump','port','guns');
  assert.equal(strike(first).absorbed,4);
  assert.equal(strike(q).absorbed,null);
  assert.equal(strike(q).hands.length,3);
  assert.equal(strike(q).dealt,strike(first).dealt+4);
  assert.equal(strike({...q,round:2}).absorbed,4);
  assert.match(fire(q,'pump','port','guns','brace').reason,/crew/);
});

test('An iron hit stills Glass for later bells and a Whaler vents extra Wake',()=>{
  const whale={...trial(GLASS,2),faults:[]};
  const loud=fire(whale,'port','guns');
  assert.equal(loud.echo,18);
  assert.equal(loud.next.wake,42+27+18);
  const iron=fire(whale,'left','iron',null,'guns');
  assert.equal(iron.stilled,true);
  assert.ok(iron.shots.every(e=>e.dealt));
  assert.equal(iron.echo,0);
  assert.equal(iron.next.wake,42-9-6+27);
  const miss=fire(whale,'iron','guns');
  assert.equal(miss.stilled,false);
  assert.equal(miss.next.wake,42-9+27+18);
  const cards=recruit(recruit(STARTER,'thunder').cards,'thunder').cards;
  const full=fire({...trial(GLASS,3,'storm'),faults:[],
    deck:start({cards,opening:['guns','thunder','thunder:2']}).deck},'guns','thunder','thunder:2');
  assert.equal(full.breaches,2);
  assert.equal(full.taken,full.hurt+18);
});

test('Cinder floods before a second shot and a squall cools both broadsides',()=>{
  const brig=approach=>start({sea:CINDER,hullId:3,approach,opening:['pump','port','guns','guns:2','brace']});
  const calm=brig('full'),rain=brig('storm');
  assert.ok(shipCards({...calm,faults:[]}).includes('patch'));
  assert.equal(fire(calm,'pump','port','guns').kit.guns.power,20);
  assert.equal(fire(calm,'pump','port','guns').events[2].flood,true);
  assert.match(fire(calm,'pump','port','guns','guns:2').reason,/Flooded/);
  const patch=fire(calm,'pump','port','guns','patch');
  assert.deepEqual(patch.events[3].fixed,['guns']);
  const double=fire(rain,'pump','port','guns','guns:2');
  assert.equal(double.hands.length,5);
  assert.equal(double.reason,'');
  assert.equal(double.kit.guns.noise,33);
  assert.equal(double.shots.length,2);
  assert.deepEqual(double.events[3].faults,[]);
});

test('Vines count only unfixed faults before return fire and cannot revive a kill',()=>{
  const s=trial(VERDIGRIS,4);
  assert.equal(fire(s).guard,4);
  const a=fire(s,'left','iron');
  assert.equal(a.growth,4);
  assert.equal(a.next.foe,s.foe-a.dealt+4);
  assert.equal(fire(s,'left','iron','patch').growth,0);
  assert.equal(fire({...s,foe:1},'left','iron').next.outcome,'won');
  assert.equal(fire(s).growth,0);
});

test('Mourning checks final Wake and spare crew, piercing armour only while the rival lives',()=>{
  const s=trial(MOURNING,4);
  const full=s=>fire(s,'pump','port','guns','brace');
  assert.equal(full(s).next.wake,69);
  assert.equal(full(s).toll,0);
  const high=full({...s,wake:43});
  assert.equal(high.toll,6);
  assert.equal(high.taken,high.hurt+6);
  assert.match(landing(high).label,/Bell/);
  assert.equal(full({...s,wake:43,foe:1}).toll,0);
  assert.equal(full({...s,round:2}).toll,6);
  const lantern=full({...trial(MOURNING,5),wake:72});
  assert.equal(lantern.hands.length,5);
  assert.equal(lantern.next.wake,89);
  assert.equal(lantern.toll,0);
  const seq=sequence(high);
  assert.ok(frameAt(high,seq,seq.duration).beat.done);
});

test('A voyage can earn a deck, refit and win all six duels without steering',()=>{
  let leg=firstLeg();
  for(const [sea,hullId] of [0,0,2,2,6,6].entries()) {
    const approach=['full','quiet','quiet','storm','full','quiet'][sea];
    leg={...leg,hullId,approach};
    const rig=fitRig(leg,fittings(true));
    let s=start(leg);
    assert.deepEqual(restore(JSON.stringify({setup:leg,rig})),{setup:leg,rig});
    assert.equal(s.deck.cards.length,12+sea);
    if(sea) assert.equal(s.deck.hand[0],s.deck.cards.at(-1));
    assert.equal(limitFor(s),Math.min(4,Math.floor(HULLS[hullId].slots/2),sea));
    if(limitFor(s)<4) assert.equal(resolve(s,initial(),fittings(true)),null);
    while(!s.outcome && s.round<=22) {
      const pass=example(s,rig);
      const p=plot(s,pass,rig);
      assert.equal(p.reason,'');
      const next=resolve(s,pass,rig);
      assert.deepEqual(next,p.next);
      assert.equal(next.foe,s.foe-p.dealt+p.growth);
      s=next;
    }
    assert.equal(s.outcome,'won');
    assert.equal(finalSea(s),sea===5);
    leg=nextLeg(s,['thunder','salvage','thunder','ghost','salvage'][sea]);
  }
  assert.equal(leg,null);
});

test('Checkpoints refuse invalid berths, invented cards and excess slots',()=>{
  const setup=firstLeg(),rig=fittings(true);
  const checkpoint=patch=>restore(JSON.stringify({setup:{...setup,...patch},rig}));
  assert.equal(restore('{'),null);
  assert.equal(checkpoint({hullId:4}),null);
  assert.equal(checkpoint({seed:-1}),null);
  assert.equal(checkpoint({opening:['guns']}),null);
  assert.equal(checkpoint({cards:[...STARTER,'ghost']}),null);
  assert.equal(checkpoint({sea:1,cards:[...STARTER,'mend']}),null);
  assert.equal(checkpoint({sea:2,cards:[...STARTER,'ghost:2']}),null);
  assert.deepEqual(checkpoint({}).rig,fittings());
  assert.equal(nextLeg(start(setup),'ghost'),null);
  assert.equal(nextLeg({...trial(COAST),outcome:'won'},'ghost'),null);
});

test('The marks a campaign adds to the board share no id with the yard, whose styles would reach them',()=>{
  const read=name=>readFileSync(new URL('../tools/browser/mockups/four-bells/'+name+'.js',import.meta.url),'utf8');
  const added=['atSea','hud','signals'].flatMap(name=>[...read(name).matchAll(/\.id='([\w-]+)'/g)].map(m=>m[1]));
  assert.ok(added.includes('foeRule') && added.includes('armour'));
  const yard=[...read('shipyard').matchAll(/ id="([\w-]+)"/g)].map(m=>m[1]);
  assert.ok(yard.includes('trait'));
  assert.deepEqual(added.filter(id=>yard.includes(id)),[]);
});

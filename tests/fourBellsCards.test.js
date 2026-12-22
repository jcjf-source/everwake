import test from 'node:test';
import assert from 'node:assert/strict';
import { commands, fittings, initial, pick, aboard } from '../tools/browser/mockups/four-bells/cards.js';
import { ALL, ABOARD, INDEX, designs, regular, signatureFor } from '../tools/browser/mockups/four-bells/catalogue.js';
import { CORE, CAPTAIN } from '../tools/browser/mockups/four-bells/loadouts.js';
import { sourceFor } from '../tools/browser/mockups/four-bells/equipment.js';
import { TRIGGERS } from '../tools/browser/mockups/four-bells/combos.js';
import { deal, STARTER, endTurn, trade } from '../tools/browser/mockups/four-bells/deck.js';
import { start, plot, resolve } from '../tools/browser/mockups/four-bells/battle.js';
import { frameAt, sequence, sounds } from '../tools/browser/mockups/four-bells/playback.js';
import { HULLS } from '../src/data/hulls.js';
import { GLASS, CINDER } from '../src/data/seaRules.js';

const base=fittings();
function plan(list,extra={},rig=base) {
  const drawn=list.filter(id=>id && !ABOARD.includes(id));
  const cards=[...new Set([...drawn.filter(regular),...CAPTAIN.map(k=>k.split(':')[0]),'star'])].slice(0,CORE);
  const load={sea:0,hullId:0,cards};
  for(const id of drawn) {
    const card=INDEX[id],part=sourceFor(card);
    if(part) load[part.type==='hull'?'hullId':part.type]=part.id;
    if(card.rarity==='signature') Object.assign(load,{hullId:card.hullId,signature:id});
    if(card.rarity==='legendary') load.legend=id;
  }
  const state={...start(load),faults:[],...extra};
  state.deck=deal({cards:state.deck.cards,opening:drawn});
  const slots=Array.from({length:4},(_,i)=>!list[i]?null:ABOARD.includes(list[i])?aboard(list[i]):pick(list[i]));
  return plot(state,{slots,keep:null},rig);
}

test('122 different designs, one per name and rule, with three signatures per ship',()=>{
  assert.equal(ALL.length,122);
  assert.equal(Object.keys(INDEX).length,122);
  const kit=commands(base);
  assert.deepEqual(Object.keys(kit).sort(),Object.keys(INDEX).sort());
  assert.equal(new Set(ALL.map(c=>kit[c.id].name)).size,122);
  assert.deepEqual(['starter','common','uncommon','rare','signature','legendary','ship','hull','weapon','fitting'].map(k=>designs(k).length),[11,18,18,15,21,9,4,14,6,6]);
  for(const h of HULLS) assert.equal(ALL.filter(c=>signatureFor(c.id,h.id)).length,3);
  const rules=new Set();
  for(const {id} of ALL) {
    const {name,school,icon,suit,text,effect,rarity,sea,hullId,rank,index,prize,owner,id:key,...fields}=kit[id];
    assert.equal(key,id);
    assert.ok(name && text && effect && icon && suit && school && rarity,id);
    assert.doesNotMatch(text+effect,/[{}]|undefined|NaN/);
    if(fields.when) assert.ok(TRIGGERS[fields.when],id);
    assert.ok(Number.isInteger(fields.cost) && fields.cost>=0 && fields.cost<=2);
    const signature=JSON.stringify(fields,Object.keys(fields).sort());
    // Also account for values inside nested trigger and payoff objects.
    const fingerprint=signature+JSON.stringify([fields.hit,fields.then,fields.next]);
    assert.ok(!rules.has(fingerprint),'Duplicate rules for '+id);
    rules.add(fingerprint);
  }
});

test('Every draw fits an actual opening, every weapon connects and playback matches the forecast',()=>{
  for(const c of ALL.filter(c=>c.rarity!=='ship')) {
    let pass;
    for(const prefix of [[],['left'],['left',null],['right'],['right',null],[null],[null,null],[null,null,null],['port',null]]) {
      if(prefix.includes(c.id)) continue;
      const p=plan([...prefix,c.id]);
      if(!p.reason && (!p.kit[c.id].power || p.shots[0]?.dealt)) {pass=p;break;}
    }
    assert.ok(pass,c.id);
    const before=structuredClone(pass.state);
    assert.deepEqual(resolve(pass.state,pass.order,pass.rig),pass.next);
    assert.deepEqual(pass.state,before);
    const seq=sequence(pass);
    if(pass.shots.length) {
      const shot=pass.shots[0],iron=shot.cmd.station==='bow';
      const frame=frameAt(pass,seq,seq.bells[shot.index]+.48);
      assert.equal(frame.exchange.order.weapon,iron?'iron':'guns');
      assert.equal(frame.exchange.dealt,shot.dealt);
      assert.ok(sounds(pass,{elapsed:0},{elapsed:seq.duration}).some(([cue])=>cue===(iron?'seaBolt':'seaGuns')));
    }
  }
});

test('Ship, signature and legendary restrictions hold even with custom deal input',()=>{
  for(const id of [...ABOARD,'notACard','toString']) assert.throws(()=>deal({cards:[...STARTER,id]}),/Invalid/);
  assert.throws(()=>start({sea:0,hullId:0,cards:[...STARTER,'flyby']}),/Incompatible/);
  assert.throws(()=>start({sea:0,hullId:0,cards:[...STARTER,'wick','wisp']}),/Incompatible/);
  assert.throws(()=>start({cards:[...STARTER,'wreck','sunfall']}),/Incompatible/);
});

test('An assist follows paid orders and cannot be spent twice, including when a zero-cost Tack intervenes',()=>{
  const p=plan(['bosun','left','iron','brace']);
  assert.deepEqual(p.events.map(e=>e.assist),[2,2,1,0]);
  assert.equal(p.used,1);
  assert.equal(p.events[2].crew,'');
  assert.equal(plan(['left','coils','iron']).used,0);
  assert.equal(plan(['coils','left','iron']).used,1);
  assert.equal(plan(['watchGun']).used,1);
  assert.equal(plan([null,'watchGun']).used,2);
  const invalid=plan(['pump','guns','furnace']);
  assert.match(invalid.reason,/more crew/);
  assert.equal(resolve(invalid.state,invalid.order,base),null);
});

test('Follow-ups check actual hits and cleared faults, not just cards played',()=>{
  const p=plan(['left','grapnel','barb']);
  assert.equal(p.shots[0].paid.guard,4);
  assert.equal(p.shots[1].cmd.power,12);
  assert.equal(plan(['grapnel','barb']).shots[1].cmd.power,6);
  assert.equal(plan(['pump','left','thorn'],{faults:['guns']}).shots[0].cmd.power,11);
  assert.equal(plan(['pump','left','thorn']).shots[0].cmd.power,5);
  assert.equal(plan(['pump','graft'],{faults:['helm']}).guard,9);
  assert.equal(plan(['graft','pump'],{faults:['helm']}).guard,2);
  assert.equal(plan(['pump','traverse'],{faults:['guns']}).shots[0].cmd.power,6);
  assert.equal(plan(['port','traverse']).shots[0].cmd.power,12);
});

test('Silence is consumed by one powder shot even on a miss and prevents the echo',()=>{
  const p=plan(['felt','flare','choir'],{sea:GLASS});
  assert.equal(p.shots[0].cmd.noise,0);
  assert.equal(p.shots[0].echo,0);
  assert.equal(p.shots[1].echo,18);
  assert.equal(p.next.wake,42-8+17+18);
  assert.equal(plan(['felt','iron','guns'],{sea:GLASS}).shots[1].cmd.noise,0);
  const q=plan(['left','grapnel',null,'choir'],{sea:GLASS});
  assert.equal(q.echo,0);
  assert.equal(q.shots[1].cmd.power,13);
});

test('The previous bell can move a hand through either Wake threshold',()=>{
  assert.equal(plan(['fog','shade']).shots[0].cmd.power,12);
  assert.equal(plan(['shade','fog']).shots[0].cmd.power,5);
  assert.equal(plan(['flare','redShot']).shots[1].cmd.power,15);
  assert.equal(plan(['redShot','flare']).shots[0].cmd.power,8);
  assert.equal(plan(['coolant'],{wake:60}).guard,5);
  assert.equal(plan(['coolant'],{wake:59}).guard,0);
  assert.equal(plan(['thunder','quench'],{sea:CINDER}).next.wake,52);
});

test('A banked benefit lasts for exactly the next hand and forecasts do not mutate it',()=>{
  const p=plan(['shadows','timbers']);
  assert.deepEqual(p.next.carry,{bonus:5,assist:1,guard:4});
  const q=plot(p.next,{...initial(),slots:[aboard('iron'),null,null,null]},base);
  assert.equal(q.events[0].before,5);
  assert.equal(q.used,0);
  assert.equal(q.guard,4);
  assert.equal(q.next.carry,undefined);
  assert.deepEqual(p.next.carry,{bonus:5,assist:1,guard:4});
  assert.deepEqual(plan(['left','tuning']).next.carry,{bonus:5});
  assert.equal(plan(['tuning']).next.carry,undefined);
});

test('Move-and-fire legends need both stations. The shot uses the new heading.',()=>{
  const p=plan(['keelhaul']);
  const e=p.events[0];
  assert.equal(e.bend,-54);
  assert.equal(e.shot.arc.at.h,e.at.h);
  assert.equal(e.dealt,21);
  assert.match(plan(['keelhaul'],{faults:['helm']}).reason,/Jammed helm/);
  assert.match(plan(['keelhaul'],{faults:['guns']}).reason,/Flooded guns/);
  assert.match(plan(['blackMoon'],{faults:['bow']}).reason,/Snared bow/);
  assert.equal(plan(['patch','keelhaul'],{faults:['helm']}).reason,'');
});

test('A played legend leaves the rotation. Trading, keeping and merely forecasting one do not spend it.',()=>{
  const p=plan(['reefCrown']);
  let deck=p.next.deck;
  assert.deepEqual(deck.burnt,['reefCrown']);
  for(let n=0;n<12;n++) {
    const active=[...deck.hand,...deck.draw,...deck.discard];
    assert.ok(!active.includes('reefCrown'));
    assert.equal(active.length,deck.cards.length-1);
    deck=endTurn(deck,initial());
  }
  const d=p.state.deck;
  assert.equal(d.burnt,undefined);
  assert.ok(trade(d,initial(),'reefCrown').discard.includes('reefCrown'));
  assert.ok(endTurn(d,{...initial(),keep:'reefCrown'}).hand.includes('reefCrown'));
});

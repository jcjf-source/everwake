import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL, designs, INDEX, isPrize } from '../tools/browser/mockups/four-bells/catalogue.js';
import { pick, aboard, fittings, commands } from '../tools/browser/mockups/four-bells/cards.js';
import { start, plot } from '../tools/browser/mockups/four-bells/battle.js';
import { example } from '../tools/browser/mockups/four-bells/example.js';
import { STARTER, kind } from '../tools/browser/mockups/four-bells/deck.js';
import { firstLeg, nextLeg, fitRig, restore } from '../tools/browser/mockups/four-bells/voyage.js';
import { blankLog, collectVictory, known, readLog, importLog, exportLog, offers, requirement, victory, DEEDS } from '../tools/browser/mockups/four-bells/rewards.js';
import { CAPTAIN, chainTrial, favourite, useBuild, missingFor, pickHull, validPack, canUse, setBase, equip, baseCards, sizeOf, PRESETS } from '../tools/browser/mockups/four-bells/loadouts.js';
import { sourceFor, changeGear } from '../tools/browser/mockups/four-bells/equipment.js';
import { face } from '../tools/browser/mockups/four-bells/hand.js';
import { vignette } from '../tools/browser/mockups/four-bells/illustrations.js';

const testBoat={...firstLeg(),voyage:false};
const roundTrip=setup=>restore(JSON.stringify({setup,rig:fittings()}))?.setup;

test('Every illustration resolves locally and every face has cost, name and rules',()=>{
  const art=new Set();
  const kit=commands(fittings());
  for(const {id} of ALL) {
    const pic=vignette(id),html=face(id,kit);
    assert.ok(html.includes(kit[id].name) && html.includes(kit[id].text),id);
    assert.doesNotMatch(html,/undefined|NaN|<image |https?:/);
    assert.match(html,/class="denom"/);
    art.add(pic);
  }
  assert.equal(art.size,122);
});

test('Every card is equippable or visible aboard the correct trial hull',()=>{
  const log=blankLog();
  const kit=commands(fittings());
  for(const c of ALL) {
    const part=sourceFor(c);
    const ship={...pickHull(testBoat,part?.type==='hull'?part.id:c.hullId??0),signature:null};
    const chosen=equip(ship,log,c.id,3);
    if(c.rarity==='ship') {assert.equal(chosen,null);continue;}
    if(part) {
      assert.equal(chosen,null);
      const equipped=part.type==='hull'?ship:changeGear(ship,part.type,part.id);
      assert.ok(start(equipped).deck.cards.includes(c.id));
      continue;
    }
    if(!chosen) {
      assert.ok(baseCards(ship).includes(c.id));
      continue;
    }
    const s=start(chosen);
    assert.ok(s.deck.cards.includes(c.id),kit[c.id].name);
    assert.equal(s.deck.cards.length,sizeOf(chosen));
    if(c.rarity==='legendary') assert.ok(s.deck.hand.includes(c.id));
    if(c.rarity==='signature' && chosen.signature) assert.ok(s.deck.hand.includes(c.id));
  }
});

test('Trial builds, locks, editing and two-copy limit apply to the right slots',()=>{
  const log=blankLog(),s=firstLeg();
  assert.equal(ALL.filter(c=>known(log,c.id)).length,66);
  assert.equal(canUse(s,log,'wick'),true);
  assert.equal(canUse(s,log,'wisp'),false);
  assert.equal(canUse(s,log,'narwhal'),false);
  assert.equal(canUse(testBoat,log,'narwhal'),false);
  assert.equal(canUse(testBoat,log,'wisp'),true);
  assert.equal(canUse(s,log,'glass'),false);
  assert.equal(equip(s,log,'wet',0),null);
  assert.equal(equip(s,log,'guns',4),null);
  assert.equal(equip(s,log,'pump',12),null);
  const two=equip(s,log,'pump',0);
  assert.deepEqual(two.cards.slice(0,2),['pump','pump:2']);
  assert.deepEqual(roundTrip(two),two);
  assert.equal(equip(two,log,'pump',2),null);
  assert.equal(s.cards,undefined);
  assert.equal(PRESETS.length,6);
  for(const build of PRESETS) {
    const load=setBase(testBoat,log,build.cards);
    assert.ok(load,build.name);
    assert.ok(validPack(load.cards,0));
    assert.deepEqual(start({...load,lead:'orders'}).deck.hand,load.cards.slice(0,5));
    assert.equal(!!setBase(s,log,build.cards),build.cards.every(id=>known(log,id)));
  }
});

test('New prizes stay obtainable until every regional pool is exhausted',()=>{
  let log=blankLog();
  const offered=new Set();
  for(let sea=0;sea<6;sea++) {
    for(let t=0;t<6;t++) {
      const options=offers(log,sea);
      assert.equal(new Set(options).size,3);
      assert.deepEqual(options,offers(readLog(JSON.stringify(log)),sea));
      assert.ok(options.some(k=>INDEX[k].rarity==='rare'));
      assert.ok(options.some(k=>INDEX[k].rarity==='uncommon'));
      for(const id of options) {
        assert.ok(isPrize(id));
        offered.add(id);
      }
      const award={options,gifts:[],hullId:0,sea};
      assert.equal(collectVictory(log,award,'glass'),null);
      const choice=options.find(k=>!known(log,k));
      assert.ok(choice || t===5);
      log=collectVictory(log,award,choice??null);
    }
  }
  const all=ALL.filter(c=>isPrize(c.id));
  assert.equal(offered.size,33);
  assert.ok(all.every(c=>known(log,c.id) && offered.has(c.id)));
});

test('Only the selected signature stays aboard and a repeated prize remains the latest copy',()=>{
  const log=blankLog();
  const boat=pickHull(firstLeg(),0);
  const pass=nextLeg({...start(boat),outcome:'won'},'ghost');
  log.learned.push('ghost','glass');
  const chosen=equip(equip(pass,log,'ghost',1),log,'glass');
  assert.equal(chosen.opening[0],'ghost:2');
  assert.deepEqual(roundTrip(chosen),chosen);
  const deck=start(chosen).deck;
  assert.deepEqual(deck.hand.slice(0,2),['ghost:2','wick']);
  assert.equal(deck.cards.length,15);
  const next=pickHull(nextLeg({...start(chosen),outcome:'won'},null),2);
  assert.deepEqual(roundTrip(next),next);
  assert.equal(next.signature,'narwhal');
  assert.deepEqual(next.cards,chosen.cards);
  const carried=start(next).deck;
  assert.equal(carried.cards.length,15);
  assert.equal(carried.cards.includes('wick'),false);
  assert.ok(carried.cards.includes('narwhal') && carried.cards.includes('glass'));
  assert.equal(carried.cards.filter(k=>kind(k)==='ghost').length,2);
});

test('Damaged checkpoints and collection data cannot add foreign or invented orders',()=>{
  const bad={...firstLeg(),sea:1,cards:STARTER};
  for(const patch of [{cards:['pump']},{cards:[...STARTER,'guns:3']},{cards:[...STARTER,'glass']},
    {cards:[...STARTER,'needle']},{signature:'sound'},{legend:'ghost'},{legend:['glass']},{opening:['fake']},
    {cards:STARTER.map(c=>c==='pump'?'constructor':c)}]) assert.equal(roundTrip({...bad,...patch}),undefined);
  assert.deepEqual(readLog('[]'),blankLog());
  assert.deepEqual(readLog('{'),blankLog());
  const a=readLog(JSON.stringify({ships:[-1,1.2,'3',7],learned:['glass','glass','left','bogus','wick',[]]}));
  assert.deepEqual(a.ships,[0,0,0,7,0,0,0]);
  assert.deepEqual(a.learned,['glass']);
});

test('Legendary deeds recognise actual plays, with no reward on a failed or practice run',()=>{
  const crew=fittings();
  function turn(sea,items,setup={}) {
    const boat=start({sea,hullId:0,voyage:true,cards:['flare',...CAPTAIN.slice(0,5)],opening:['flare','pump','port','guns','brace'],...setup});
    const p=plot(boat,{slots:items,keep:null},crew);
    assert.equal(p.reason,'');
    return p;
  }
  const first=turn(0,[aboard('left'),null,null,null]);
  assert.ok(!DEEDS[0].done([first]));
  const second=plot(first.next,{slots:[aboard('right'),null,null,null],keep:null},crew);
  assert.ok(!second.reason && DEEDS[0].done([first,second]));
  for(const sea of [1,2]) {
    const p=turn(sea,[aboard('left'),aboard('iron'),aboard('patch'),pick('flare')]);
    assert.ok(DEEDS[sea].done([p]));
    assert.ok(!DEEDS[sea].done([turn(sea,[null,null,null,null])]));
  }
  const hot=turn(3,[pick('pump'),pick('port'),pick('guns'),null],{approach:'storm'});
  assert.ok(DEEDS[3].done([hot]));
  const rising=turn(3,[pick('pump'),pick('port'),pick('guns'),null],{approach:'full'});
  assert.ok(rising.state.wake<60 && rising.events[2].wake>=60 && !DEEDS[3].done([rising]));
  const vines=turn(4,[aboard('left'),aboard('iron'),null,null]);
  assert.ok(!DEEDS[4].done([vines]));
  assert.equal(victory(blankLog(),hot.state,[hot]),null);
  assert.equal(victory(blankLog(),{...hot.state,outcome:'won',voyage:false},[hot]),null);
  for(const [index,approach] of ['full','quiet','storm'].entries()) {
    const last=turn(5,[null,null,null,null],{approach});
    const award=victory(blankLog(),{...last.next,outcome:'won'},[last]);
    assert.deepEqual(award.gifts,['still',DEEDS[index+6].id,'wisp']);
    const next=collectVictory(blankLog(),award,null);
    assert.ok(known(next,'wisp') && known(next,DEEDS[index+6].id));
    assert.ok(!known(next,'shutter'));
    assert.match(requirement(next,'shutter'),/1\/3/);
    assert.ok(known(collectVictory(collectVictory(next,award,null),award,null),'shutter'));
  }
});

test('Chain fire demonstrates a multi-shot combo with the cards actually drawn',()=>{
  const cutter=pickHull(testBoat,1);
  const build=useBuild(cutter,blankLog(),PRESETS[4]);
  assert.deepEqual(chainTrial(),build);
  const state=start(build),rig=fittings();
  const pass=plot(state,example(state,rig),rig);
  assert.equal(pass.reason,'');
  assert.deepEqual(pass.shots.map(e=>e.id),['scatter','splinter']);
  assert.equal(pass.shots[1].before,3);
  assert.equal(pass.shots[1].combo,'After a hit');
  assert.equal(pass.next.outcome,'won');
});

test('Six playable voyages can complete the collection without trials or edited saves',()=>{
  // Rotate each tier and face the Admiral under all three approaches.
  // Use the gun line for the two deeds that need two shots on one turn.
  let log=blankLog();
  for(let run=0;run<6;run++) {
    const starter=run%2,flagship=[6,4,5][run%3];
    const ships=[starter,starter,starter+2,starter+2,flagship,flagship];
    const approaches=['full','full','full','storm','full',['quiet','storm','full'][run%3]];
    let setup=firstLeg();
    for(const [sea,hullId] of ships.entries()) {
      assert.equal(setup.sea,sea);
      setup=pickHull({...setup,approach:approaches[sea]},hullId);
      if(sea===1 || sea===2) setup=useBuild(setup,log,PRESETS[2]);
      if(sea===4) setup=useBuild(setup,log,PRESETS[0]);
      const rig=fitRig(setup,fittings(true));
      const resume=restore(JSON.stringify({setup,rig}));
      let state=start(resume.setup);
      const passes=[];
      while(!state.outcome && passes.length<24) {
        let order;
        if(!run && sea===0 && state.round<=2) {
          order={slots:[aboard(state.round===1?'left':'right'),null,null,null],keep:null};
        } else if(!run && (sea===1 || sea===2) && state.round===1) {
          order={slots:[aboard('left'),aboard('iron'),aboard('patch'),pick('flare')],keep:null};
        } else order=example(state,resume.rig);
        const pass=plot(state,order,resume.rig);
        assert.equal(pass?.reason,'');
        passes.push(pass);
        state=pass.next;
      }
      assert.equal(state.outcome,'won',`Voyage ${run+1}, sea ${sea+1}`);
      const award=victory(log,state,passes);
      const prize=award.options.find(id=>!known(log,id))??null;
      log=readLog(JSON.stringify(collectVictory(log,award,prize)));
      setup=nextLeg(state,prize);
    }
    assert.equal(setup,null);
  }
  assert.deepEqual(ALL.filter(c=>!known(log,c.id)).map(c=>c.id),[]);
});

test('Saved decks remember a ship, never prizes, and cannot smuggle trial cards into a voyage',()=>{
  const log=blankLog(),s=pickHull(firstLeg(),0);
  const test=equip(equip({...s,voyage:false},log,'wisp'),log,'keelhaul');
  const saved=favourite(setBase(test,log,PRESETS[1].cards));
  assert.deepEqual(missingFor(s,log,saved),['wisp','keelhaul']);
  assert.equal(useBuild(s,log,saved),null);
  assert.equal(useBuild(pickHull(test,1),log,saved),null);
  assert.deepEqual(favourite(useBuild(test,log,saved)),saved);
  const leg=nextLeg({...start(s),outcome:'won'},'ghost');
  const earned=collectVictory(log,{hullId:0,sea:0,options:['ghost'],gifts:['wisp','keelhaul']},'ghost');
  const fit=useBuild(leg,earned,saved);
  assert.deepEqual(favourite(fit),saved);
  assert.equal(fit.cards.length,7);
  assert.equal(start(fit).deck.hand[0],'ghost');
  assert.equal(start(fit).deck.hand[1],'wisp');
  assert.equal(sizeOf(fit),15);
});

test('A collection backup merges once, keeps local favourites and rejects other kinds of save',()=>{
  const log=blankLog();
  log.learned=['glass'];
  log.ships[1]=4;
  log.clears[0]=2;
  log.favourites[0]=favourite(pickHull(firstLeg(),0));
  const other=blankLog();
  other.learned=['glass','ghost','bogus','toll','right'];
  other.ships[0]=3;
  other.clears[0]=1;
  other.clears[1]=1;
  other.favourites[0]=favourite({...firstLeg(),signature:null});
  other.favourites[2]=favourite(pickHull(testBoat,2));
  other.favourites[3]=other.favourites[2];
  other.favourites[4]={...other.favourites[0],cards:Array(12).fill('guns')};
  other.favourites[5]={...other.favourites[0],legend:'pump'};
  const file=exportLog(other);
  const merged=importLog(log,file);
  assert.deepEqual(merged.learned,['glass','ghost','toll']);
  assert.deepEqual(merged.ships,[3,4,0,0,0,0,0]);
  assert.deepEqual(merged.clears,[2,1,0,0,0,0]);
  assert.deepEqual(merged.favourites,[log.favourites[0],null,other.favourites[2],null,null,null,null]);
  assert.deepEqual(importLog(merged,file),merged);
  assert.deepEqual(importLog(blankLog(),exportLog(merged)),merged);
  assert.deepEqual(log.learned,['glass']);
  assert.equal(importLog(log,'{'),null);
  assert.equal(importLog(log,JSON.stringify({setup:firstLeg(),rig:fittings()})),null);
  assert.equal(importLog(log,JSON.stringify(log)),null);
});

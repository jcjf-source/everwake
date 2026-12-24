import test from 'node:test';
import assert from 'node:assert/strict';
import { guideStart, guidePages } from '../src/ui/seaGuide.js';
import { practicePosition, practiceBoard } from '../src/ui/helmPractice.js';
import { engageFleet, incoming, issue, orders, maxHull } from '../src/systems/naval.js';
import { SYSTEMS } from '../src/data/shipyard.js';

function watch(hullId,seed) {
  const s={hullId,wake:42,slots:['spring','mist'],damage:[false,false,false],chains:0,sites:[],
    ranks:Object.fromEntries(Object.keys(SYSTEMS).map(k=>[k,3]))};
  s.hull=maxHull(s)-3;
  engageFleet(s,'leviathan',seed,6,true);
  return s;
}

test('the guide opens at the current job and distinguishes a breach from an ordinary fight',()=>{
  const s=watch(1,775);
  assert.equal(guideStart(s,'fight'),'fight');
  s.battle.breach=true;
  assert.equal(guideStart(s,'fight'),'wake');
  assert.equal(practicePosition(s,[]),null);
  s.battle=null;
  assert.equal(guideStart(s,'island'),'shore');
  assert.equal(guideStart(s,'ships'),'yard');
  assert.equal(guideStart(s,'deck'),'helm');
  assert.equal(guideStart(s,'pilots'),'pilots');
  assert.equal(guideStart({...s,dive:{}},'dive'),'wrecks');
  assert.equal(guideStart({...s,shore:'harbour'},'deck'),'voyage');
});

test('the campaign, quieter ocean and short trial show only their own instructions',()=>{
  const s=watch(0,1);
  assert.deepEqual(Object.keys(guidePages(s,false)),['voyage','fight','wake']);
  const pages=guidePages(s,true);
  assert.equal(Object.keys(pages).length,9);
  assert.match(pages.wake.body,/100 Wake/);
  assert.match(guidePages({...s,finished:true},true).wake.body,/first morning/);
  assert.match(pages.wrecks.body,/22 Wake/);
  assert.match(pages.pilots.body,/Within 7 miles/);
  assert.match(guidePages({...s,harbour:{lamp:true}},true).pilots.body,/Within 10 miles/);
});

test('rehearsal exercises the actual ship without spending crew or consuming rolls',()=>{
  for(let i=0;i<7;i++) for(let seed=1;seed<=11;seed++) {
    const s=watch(i,seed);
    const before=structuredClone(s),real=structuredClone(s);
    const sequence=[];
    for(const id of ['turn','left','guard','right']) {
      const allowed=!orders(real).find(o=>o.id===id).disabled;
      const result=practicePosition(s,sequence.concat(id));
      if(!allowed) {
        assert.equal(result,null);
        continue;
      }
      sequence.push(id);
      assert.ok(issue(real,id));
      assert.deepEqual(result,real);
      const board=practiceBoard(result,sequence);
      assert.ok(board.includes('Chain') && !board.includes('undefined'));
      assert.deepEqual(incoming(result),incoming(real));
      assert.deepEqual(s,before);
    }
  }
});

test('no volley, end-round, card, breach or over-budget order can leave the practice board',()=>{
  const s=watch(0,22);
  const before=structuredClone(s);
  for(const id of ['spear','guns','mist','end','guard','flee','dive','cut','bogus']) {
    assert.equal(practicePosition(s,['guard',id]),null);
  }
  assert.equal(practicePosition(s,['left','left','left']),null);
  assert.deepEqual(s,before);
});

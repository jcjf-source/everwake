import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, SYSTEMS } from '../src/data/shipyard.js';
import { fittingPreview, incoming, issue, orders, engageFleet, maxHull } from '../src/systems/naval.js';
import { boundary } from '../src/systems/navalIntents.js';
import { fittingMark } from '../src/render/fittingArt.js';
import { fittingDetail, cardForecast } from '../src/ui/fittingHand.js';

function fit(id,kind='leviathan') {
  const s={hullId:6,slots:[id],wake:38,damage:[true,false,false],storm:false,
    ranks:Object.fromEntries(Object.keys(SYSTEMS).map(k=>[k,1]))};
  s.hull=maxHull(s)-15;
  const b=engageFleet(s,kind,12578,6,true);
  b.hp=Math.floor(b.maxHp*.4);
  b.phase=2;
  b.targets=[b.pos,b.pos-1];
  b.enemy=b.pos;
  b.weak=b.pos-1;
  b.guard=6;
  b.used=['spear','chain'];
  return s;
}

test('all forty fittings have distinct plates and all active previews match the committed order',()=>{
  const marks=new Set();
  let count=0;
  for(const p of Object.values(PARTS)) {
    const mark=fittingMark(p.id);
    assert.doesNotMatch(mark,/undefined/);
    assert.ok(!marks.has(mark),p.id);
    marks.add(mark);
    const s=fit(p.id),b=s.battle;
    const order=orders(s).find(o=>o.id===p.id);
    const before=structuredClone(s);
    const html=fittingDetail(s,p,order);
    assert.doesNotMatch(html,/undefined|NaN/);
    const preview=fittingPreview(s,p.id);
    assert.deepEqual(s,before);
    if(!p.uses) {
      assert.equal(preview,null);
      assert.match(html,/Always active/);
      assert.doesNotMatch(html,/data-order/);
      continue;
    }
    assert.ok(preview,p.id);
    count++;
    assert.ok(html.includes('data-order="'+p.id+'"'));
    const {quiet:q,low,high}=preview;
    assert.ok(issue(s,p.id));
    assert.deepEqual(s.damage,q.damage);
    assert.equal(b.guard,q.guard);
    assert.equal(s.hull,q.hull);
    assert.equal(b.hp,q.hp);
    assert.equal(b.crew,q.crew);
    assert.equal(b.weak,q.weak);
    assert.equal(b.pos+b.facing,q.bow);
    assert.equal(s.wake>=q.wake && s.wake<=q.wake+high-low,true,p.id);
    assert.deepEqual(incoming(s),q.pending,p.id);
  }
  assert.ok(count>=24);
});

test('card conditions and the two fitting limit have readable reasons and consume nothing',()=>{
  const s=fit('double');
  const b=s.battle;
  b.used=[];
  for(const [used,left,reason] of [[[],1,'Fire the harpoon first'],[['spear'],0,'No charges left'],
    [['spear','ward','mist'],1,'Two cards played']]) {
    b.used=used;
    b.charges.double=left;
    const before=structuredClone(s);
    const o=orders(s).find(o=>o.id==='double');
    assert.equal(o.reason,reason);
    assert.ok(fittingDetail(s,PARTS.double,o).includes(reason));
    assert.equal(fittingPreview(s,'double'),null);
    assert.equal(issue(s,'double'),null);
    assert.deepEqual(s,before);
  }
  assert.equal(fittingPreview(s,'end'),null);
  assert.equal(fittingPreview(s,'guns'),null);
});

test('the order range leaves the powder roll secret and warns of both types of fatal backlash',()=>{
  for(const kind of ['leviathan','ironclad']) {
    const s=fit('mortar',kind);
    const b=s.battle;
    b.phase=kind==='leviathan'?3:2;
    b.hp=1;
    b.interrupted=true;
    s.wake=67;
    s.hull=9;
    const preview=fittingPreview(s,'mortar');
    assert.equal(preview.quiet.outcome,'won');
    if(kind==='leviathan') {
      assert.equal(preview.loud.outcome,'sunk');
      assert.match(cardForecast(s,'mortar'),/Lethal even on a kill/);
    } else {
      assert.equal(preview.loud.breach,true);
      assert.match(cardForecast(s,'mortar'),/may breach/);
    }
    const outcomes=new Set();
    for(let i=0;i<64;i++) {
      b.seed=i;
      assert.deepEqual(fittingPreview(s,'mortar'),preview);
      outcomes.add(issue(structuredClone(s),'mortar').outcome);
    }
    assert.equal(outcomes.size,2);
  }
});

test('a stage-ending card previews a safe dive unless the gun deck is leaking',()=>{
  const s=fit('sun'),b=s.battle;
  b.hp=boundary(b)+1;
  s.damage=[true,true,true];
  assert.match(cardForecast(s,'sun'),/3 stations mended/);
  const sun=fittingPreview(s,'sun');
  assert.ok(sun.quiet.under);
  assert.equal(sun.quiet.pending.loss,0);
  assert.match(cardForecast(s,'sun'),/Driven under/);
  const other=fit('needle');
  other.battle.hp=boundary(other.battle)+1;
  other.damage[1]=true;
  const needle=fittingPreview(other,'needle');
  assert.equal(needle.quiet.pending.loss,1);
});

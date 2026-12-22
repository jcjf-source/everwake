import test from 'node:test';
import assert from 'node:assert/strict';
import { surfacing } from '../src/render/surfacing.js';
import { boundary } from '../src/systems/navalIntents.js';

const beast=()=>({boss:true,kind:'leviathan',maxHp:300,hp:300,used:[],round:1,phase:0});

test('a boss emerges once, dives below the surface then returns wearing its new armour',()=>{
  const contact=surfacing();
  const b=beast();
  const before=structuredClone(b);
  assert.equal(contact(null,1),null);
  const start=contact(b,10);
  assert.ok(start.depth>.92);
  const rise=contact(b,640);
  assert.ok(rise.depth>0 && rise.depth<start.depth);
  assert.ok(rise.crest>.8);
  assert.equal(contact(b,1600).depth,0);
  assert.deepEqual(b,before);
  b.hp=boundary(b);
  b.used=['spear'];
  assert.equal(contact(b,1800).depth,0);
  assert.ok(contact(b,2400).depth>0);
  assert.equal(contact(b,3000).depth,1);
  assert.equal(contact(b,4500).under,true);
  b.phase++;
  b.round++;
  b.used=[];
  assert.ok(contact(b,4700).depth>.9);
  assert.equal(contact(b,6400).depth,0);
  assert.equal(contact(b,6600).phase,1);
});

test('a command clears the reveal and saves resume either up or underwater immediately',()=>{
  const contact=surfacing();
  const b=beast();
  assert.ok(contact(b,500).depth>.9);
  b.turned=true;
  assert.equal(contact(b,550).depth,0);
  assert.equal(contact(b,600).crest,0);
  b.turned=false;
  b.round++;
  assert.equal(surfacing()(b,670).depth,0);
  b.hp=boundary(b);
  assert.equal(surfacing()(b,680).depth,1);
  const reduce=surfacing();
  const top=beast();
  assert.equal(reduce(top,1,true).depth,0);
  top.hp=boundary(top);
  assert.equal(reduce(top,2,true).depth,1);
  assert.equal(reduce(top,3,true).crest,0);
});

test('ordinary encounters have no entrance unless a shot calls the Leviathan',()=>{
  const b={...beast(),kind:'reef',boss:false};
  const contact=surfacing();
  assert.equal(contact(b,400),null);
  b.breach=true;
  b.used=['guns'];
  assert.ok(contact(b,600).depth>.9);
  assert.equal(contact(b,2200).depth,0);
});

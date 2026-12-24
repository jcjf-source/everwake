import test from 'node:test';
import assert from 'node:assert/strict';
import { startAtHarbour } from '../tools/previewReach.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { floodWalkable } from '../src/world/world.js';
import { hexEquals, hexDistance, hexKey, hexNeighbors } from '../src/world/hex.js';
import { CHART, chartWorld, port } from '../src/world/seaChart.js';
import { LANDFALLS } from '../src/data/landfalls.js';
import { createTurnSystem } from '../src/core/game.js';
import { plan, plotIntercept } from '../src/ui/sailing.js';

const home=startAtHarbour('everwake');
const w=home.world;
const old=chartWorld(w.seed,w.radius,2);
const snapshot=()=>serializeGame(home,{savedAt:'2026-12-23T00:00:00.000Z'});

test('the twelve story islands grow around the same landings, with paths on both generations',()=>{
  assert.equal(w.generatorVersion,CHART);
  assert.deepEqual(w.islands.map(p=>p.landing),old.islands.map(p=>p.landing));
  assert.equal(Object.keys(w.chart.inland).length,12);
  for(const p of w.islands) {
    const before=port(old,p.id);
    if(w.chart.inland[p.id]) assert.ok(p.size>2*before.size,p.id);
    else assert.deepEqual(p,before);
  }
  for(const world of [w,old,chartWorld('lazaretto')]) {
    for(const {ruin,deep,landmark,dungeon} of LANDFALLS) for(const id of [ruin,deep]) {
      const p=port(world,id),beach=p.landing.land;
      const place=world.chart.inland[id],sites=world.chart.sites[id];
      assert.equal(place.ruin,id===ruin);
      assert.equal(place.name,id===ruin?landmark:dungeon);
      assert.ok(![beach,...sites.map(t=>t.at)].some(h=>hexEquals(h,place.at)));
      const land=floodWalkable(beach,h=>world.isWalkable(h)&&world.tileAt(h).island===id);
      assert.equal(land.length,p.size);
      for(const h of land) assert.ok(!hexNeighbors(h).some(n=>world.isWalkable(n)&&world.islandAt(n)?.id!==id));
      for(const [i,path] of place.roads.entries()) {
        assert.deepEqual(path[0],place.at);
        assert.deepEqual(path.at(-1),i?sites[i].at:beach);
        for(const [j,h] of path.entries()) {
          assert.equal(world.islandAt(h).id,id);
          assert.ok(world.isWalkable(h));
          if(j) assert.equal(hexDistance(h,path[j-1]),1);
        }
      }
    }
  }
});

test('new seas connect all 277 marks, moorings, both whirlpools and moving targets',()=>{
  for(const world of [w,chartWorld('the long cut'),chartWorld('charcoal')]) {
    const sea=new Set(floodWalkable(world.islands[0].landing.water,world.isSailable).map(hexKey));
    const {marks,lanes}=world.chart;
    assert.equal(marks.length,277);
    assert.equal(lanes.centres.length,12);
    assert.equal(lanes.tracks.length,6);
    for(const m of [...marks,...lanes.centres]) assert.ok(sea.has(hexKey(m.at)),m.id);
    for(const path of [...lanes.tracks.map(t=>t.path),lanes.migration]) {
      assert.ok(path.length);
      for(const [i,h] of path.entries()) {
        assert.ok(sea.has(hexKey(h)));
        assert.equal(hexDistance(h,path.at(i-1)),1);
      }
    }
  }
});

test('restoring a prior sailing map keeps open water beneath an old course and preserves new inland visits',()=>{
  const data=snapshot(),z=data.zones.drownedReach;
  z.world.versions.terrain=2;
  const result=restoreGame(data);
  assert.ok(result.ok,result.error);
  const g=result.game,turns=createTurnSystem();
  for(const id of ['commission','cast']) assert.ok(turns.perform(g,{type:'fleet',id}).ok);
  const at=old.cells.find(h=>old.isSailable(h) && w.tileAt(h)?.island==='tide');
  g.player.position=g.ship.at=at;
  const re=restoreGame(serializeGame(g));
  assert.ok(re.ok,re.error);
  assert.equal(re.game.world.generatorVersion,2);
  assert.deepEqual(re.game.world.chart.inland,old.chart.inland);
  assert.deepEqual(re.game.ship.at,at);
  const bad=serializeGame(g);
  bad.zones.drownedReach.world.versions.terrain=3;
  assert.equal(restoreGame(bad).ok,false);
  z.world.versions.terrain=999;
  assert.equal(restoreGame(data).ok,false);
});

test('on new waters a plotted rescue leads to a real intercept and a recoverable fight',()=>{
  const g=restoreGame(snapshot(),{makeWorld:()=>w,inactiveZone:home.inactiveZone}).game;
  const turns=createTurnSystem();
  function order(id,to,destination) { assert.ok(turns.perform(g,{type:'fleet',id,to,destination}).ok,id); }
  order('commission');order('bells.join');order('cast');
  const s=g.ship;
  s.taken.push('gulls');s.visits.push('gulls');s.sites.push('gulls.1','gulls.2','gulls.3');
  const track=w.chart.lanes.tracks[0];
  let p;
  for(let i=0;i<track.path.length;i++) {
    g.player.position=s.at=track.path[i];
    const q=plotIntercept(g,track.id);
    if(q?.roaming?.rescue && q.path.length>1 && !q.water.harm) {p=q;break;}
  }
  assert.ok(p);
  assert.deepEqual(plan(g,p.destination).path,p.path);
  for(const h of p.path) {
    order('sailStep',h,p.destination);
    if(s.battle) break;
  }
  assert.equal(s.quarry,track.id);
  assert.ok(s.battle?.bells);
  const back=restoreGame(serializeGame(g));
  assert.ok(back.ok,back.error);
  assert.deepEqual(back.game.ship,s);
});

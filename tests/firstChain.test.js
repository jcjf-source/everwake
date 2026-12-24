import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js?orders';
import { createTurnSystem } from '../src/core/game.js';
import { mooring, port } from '../src/world/seaChart.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { coastRoutes, nextSite, sentriesToGo } from '../src/systems/firstChain.js';
import { REGIONS, docksNeeded } from '../src/data/archipelago.js';
import { objective, siteOrders } from '../src/systems/fleet.js';
import { coastBook, departure, shoreHint } from '../src/ui/firstChain.js';
import { bearing } from '../src/ui/sailing.js';

const start=startAtHarbour('everwake');
const turns=createTurnSystem();
function reload(g) {
  const r=restoreGame(serializeGame(g),{makeWorld:()=>start.world,inactiveZone:start.inactiveZone});
  assert.ok(r.ok,r.error);
  return r.game;
}
function act(g,id,to) {
  const result=turns.perform(g,{type:'fleet',id,to});
  assert.ok(result.ok,id);
}
function quay() {
  const g=reload(start);
  act(g,'commission');
  return g;
}

test('the first proposal is a course, never an automatic departure, and reload retains it',()=>{
  const g=quay(),s=g.ship;
  const before=structuredClone(s);
  assert.match(departure(g),/data-landfall="gulls"/);
  assert.match(coastBook(g,true),/missing keepers/);
  assert.match(objective(s),/Gull Rock/);
  assert.equal(coastRoutes(g).length,6);
  assert.deepEqual(s,before);
  act(g,'cast');
  const chosen=coastRoutes(g).find(r=>r.id==='pines');
  act(g,'course',chosen.at);
  assert.deepEqual(reload(g).ship.course,mooring(g.world,'pines'));
  assert.deepEqual(s.at,before.at);
  assert.equal(s.miles,0);
  assert.equal(s.battle,null);
});

test('a different beach, reversed sentries and a tow still point back to the real objective',()=>{
  let g=quay();
  const s=g.ship;
  s.taken.push('bell');
  assert.match(objective(s),/Bell Shoal/);
  assert.deepEqual(bearing(g),mooring(g.world,'bell'));
  s.shore='bell';
  s.at=mooring(g.world,'bell');
  s.visits.push('bell');
  g.player.position=port(g.world,'bell').landing.land;
  assert.equal(nextSite(s),0);
  assert.match(shoreHint(g,siteOrders(g),true),/Toll house/);
  assert.doesNotMatch(coastBook(g,true),/data-landfall/);
  assert.match(objective(s),/Beat a sentry · Clapper pit/);
  s.sites.push('bell.0');
  assert.equal(nextSite(s),1);
  s.sites.push('bell.2');
  assert.equal(nextSite(s),3,'either sentry will do');
  assert.match(objective(s),/Belfry/);
  act(g,'tow');
  g=reload(g);
  assert.deepEqual(bearing(g),mooring(g.world,'bell'));
  const mark=g.world.chart.marks.find(m=>m.type==='hunt' && !m.sea);
  act(g,'bounty.'+mark.id);
  assert.deepEqual(bearing(g),mark.at);
  assert.match(departure(g),new RegExp('data-landfall="'+mark.id+'"'),'the lit order goes where the card points');
});

test('four alternate docks lead to the Crown even with Gull Rock untouched',()=>{
  const g=quay(),s=g.ship;
  const secure=id=>{
    s.taken.push(id);
    s.visits.push(id);
    for(const n of [1,2,3]) s.sites.push(id+'.'+n);
  };
  for(const id of ['pines','bell','moss','tide']) secure(id);
  const saved=reload(g);
  const log=coastBook(saved,true);
  assert.equal(log.match(/class="lit"/g).length,4);
  assert.equal(log.match(/class="coast-entry"/g).length,4);
  assert.equal(log.match(/data-landfall=/g).length,1);
  assert.deepEqual(bearing(saved),mooring(g.world,'crown'));
  assert.match(objective(s),/blockade at the Crown/);
  secure('crown');
  assert.match(objective(s),/Return to the Crown/);
  s.chains=1;
  assert.deepEqual(coastRoutes(g),[]);
  assert.match(coastBook(g,true),/empty chairs/);
  assert.doesNotMatch(coastBook(g,true),/data-landfall/);
  assert.match(objective(s),/Driftwood/);
});

test('one sentry opens the way on an ordinary island; a fortress and an oath ask for both',()=>{
  assert.deepEqual([0,1,2,3,4,5].map(docksNeeded),[4,3,3,3,3,3]);
  const s={sites:[],sworn:[],shore:'gulls'};
  assert.equal(sentriesToGo(s),1);
  assert.equal(sentriesToGo(s,'crown'),2);
  s.sites.push('gulls.2','crown.1');
  assert.equal(sentriesToGo(s),0);
  assert.equal(sentriesToGo(s,'crown'),1);
  s.sworn.push('gulls');
  assert.equal(sentriesToGo(s),1);
  s.sites.push('gulls.1');
  assert.equal(sentriesToGo(s),0);
});

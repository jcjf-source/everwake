import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { fleetOrders } from '../src/systems/fleet.js';
import { harbourPlan } from '../src/systems/harbour.js';
import { BUILDING_IDS } from '../src/data/harbourLevels.js';
import { REGIONS } from '../src/data/archipelago.js';
import { beachOfficers, harbourAtSea, harbourKnown, harbourOffer, harbourPage, officers, openAtSea, pilotOrder, pilotPage } from '../src/ui/harbour.js';
import { actions, plan } from '../src/ui/sailing.js';
import { lanternLog } from '../src/ui/islandJobs.js';
import { locker } from '../src/ui/locker.js';
import { fittedDeck, rigOf, setupFor } from '../src/bells/armoury.js';
import { mooring } from '../src/world/seaChart.js';
import { draftKit, shop } from '../tools/browser/mockups/four-bells/workshop.js';

const start=startAtHarbour('everwake'),turns=createTurnSystem();
const order=(g,id)=>{
  const r=turns.perform(g,{type:'fleet',id});
  assert.ok(r.ok,id+' '+(r.reason??r.error??''));
};
function rich(chains,harbour,more={}) {
  const r=restoreGame(serializeGame(start),{makeWorld:()=>start.world,inactiveZone:start.inactiveZone});
  assert.ok(r.ok,r.error);
  const g=r.game;
  order(g,'commission');
  if(!g.ship.bells) order(g,'bells.join');
  for(const id of REGIONS.slice(0,chains).flat()) {
    g.ship.taken.push(id);
    g.ship.visits.push(id);
    g.ship.sites.push(id+'.1',id+'.2',id+'.3');
  }
  Object.assign(g.ship,{chains,kills:80,bank:5000,pearls:260,...(chains>=3?{surfaced:'dived'}:{}),...(harbour?{harbour}:{}),...more});
  return g;
}
const ALL={refuge:2,forge:2,beacon:2,chart:2,yard:2};
const words=html=>html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
const off=(html,id)=>new RegExp('data-order="'+id.replace('.','\\.')+'"[^>]*disabled').test(html);
// Open water away from any berth, with something to bring home.
function atSea(g,more={}) {
  order(g,'cast');
  const far=mooring(g.world,REGIONS[2][0]);
  let at={q:far.q+8,r:far.r};
  while(!g.world.isSailable(at)) at={q:at.q+1,r:at.r};
  Object.assign(g.ship,{at,cargo:7},more);
  g.player.position={...at};
  return g;
}

test('the Harbour page sells what the rules would, and none of it is the lit order',()=>{
  for(const g of [rich(1,null,{bank:62,pearls:0}),rich(3,{refuge:1,forge:2,chart:1},{bank:274,pearls:28}),rich(6,ALL)]) {
    const html=harbourPage(g.ship),menu=fleetOrders(g);
    assert.match(words(html),/Repairs here change how you sail\. They do not make the ship stronger\./);
    for(const {next} of harbourPlan(g.ship)) {
      if(!next) continue;
      assert.ok(html.includes('data-order="'+next.order+'"'));
      assert.equal(off(html,next.order),!menu.some(o=>o.id===next.order && !o.disabled),next.order);
      assert.ok(words(html).includes(next.cost));
    }
    assert.doesNotMatch(html,/coast-course/);
    assert.doesNotMatch(words(html),/['—]| {2}|undefined|null/);
  }
  assert.match(words(harbourPage(rich(3,{refuge:1},{bank:274}).ship)),/300 silver · 30 pearls · 8 drills 26 silver short/);
  assert.match(words(harbourPage(rich(6,ALL).ship)),/Light the great lamp 500 silver · 100 pearls Sink the Leviathan/);
  const lit=harbourPage(rich(6,{...ALL,lamp:true},{finished:true}).ship);
  assert.doesNotMatch(lit,/<button/);
  assert.match(lit,/data-still="lamp-whole"/);
});

test('the tab waits for the first chain, or for a harbour already begun',()=>{
  assert.equal(harbourKnown(rich(0).ship),false);
  for(const s of [rich(1).ship,{chains:0,season:1},{chains:0,season:0,harbour:{refuge:1}}]) assert.equal(harbourKnown(s),true);
});

test('every picture the page can ask for is in its stylesheet',()=>{
  const css=readFileSync(new URL('../css/harbour.css',import.meta.url),'utf8');
  for(const s of [rich(1).ship,rich(6,{...ALL,lamp:true}).ship]) for(const [,still] of harbourPage(s).matchAll(/data-still="([^"]+)"/g))
    assert.ok(css.includes('[data-still="'+still+'"] { background-image: url("../assets/ui/reach/harbour/'+still+'.webp")'),still);
  assert.match(readFileSync(new URL('../css/reach.css',import.meta.url),'utf8'),/harbour\.css/);
});

test('another dock offers the cheapest repair and the free passage, once the hold is empty',()=>{
  const g=rich(2,{refuge:1},{bank:75}),s=g.ship,offer=()=>harbourOffer(s,fleetOrders(g));
  assert.equal(offer(),'','not at home');
  order(g,'passage.'+REGIONS[0][0]);
  assert.match(words(offer()),/Lantern Isle · Clear the bench, 60 silver Free passage home/);
  s.cargo=4;
  assert.match(offer(),/data-order="rest"/);
  order(g,'rest');
  assert.match(offer(),/data-order="passage\.harbour" data-then="harbour"/);
  order(g,'passage.harbour');
  assert.equal(off(harbourPage(s),'build.forge'),false);
  order(g,'passage.'+REGIONS[0][0]);
  s.bank=10;
  assert.equal(offer(),'');
});

test('one mate does both jobs until the cottages are lit',()=>{
  const g=rich(3,{refuge:1}),s=g.ship,page=()=>words(officers(s,fleetOrders(g)));
  assert.match(page(),/Choose a first mate/);
  assert.equal(beachOfficers(s,fleetOrders(g)),'','a secure dock has the Crew page');
  s.harbour.refuge=2;
  order(g,'ashore.edda');
  assert.match(page(),/At sea · Bryn .*Ashore · Edda/);
  const isle=REGIONS[3][0],{landing}=g.world.islands.find(p=>p.id===isle);
  s.taken.push(isle);
  Object.assign(s,{shore:isle,at:{...landing.water}});
  g.player.position={...landing.land};
  assert.match(words(beachOfficers(s,fleetOrders(g))),/Change officers · Edda ashore/);
  delete s.harbour;
  delete s.shoreMate;
  assert.equal(beachOfficers(s,fleetOrders(g)),'');
});

test('at sea the pilots answer or say why, and the bench says when it is packed away',()=>{
  const bare=atSea(rich(5));
  assert.equal(harbourAtSea(bare.world,bare.ship),'','nothing is said of buildings still in ruins');
  const g=atSea(rich(5,{chart:1,forge:1})),{world:w,ship:s}=g,rows=()=>harbourAtSea(w,s);
  const [call]=fleetOrders(g).filter(o=>o.id.startsWith('pilot.'));
  assert.ok(rows().includes('data-order="'+call.id+'"') && words(rows()).includes(call.label+' · '+call.hint));
  assert.match(rows(),/data-crew-deck/);
  assert.doesNotMatch(rows(),/data-tab="locker"/);
  for(const [change,say] of [[{wake:75},/Pilots stay in at 70 Wake or more/],[{storm:true},/Pilots stay in during a squall/]]) {
    const was={wake:s.wake,storm:s.storm};
    Object.assign(s,change);
    assert.match(words(rows()),say);
    assert.match(rows(),/disabled><strong>Call a pilot/);
    assert.equal(pilotOrder(w,s),null);
    Object.assign(s,was);
  }
  s.harbour.bench=s.trip;
  assert.match(rows(),/data-crew-deck disabled/);
  assert.deepEqual([openAtSea(s,'locker'),openAtSea(s,'pilot')],[false,true]);
  s.harbour={...ALL};
  assert.ok(openAtSea(s,'locker') && openAtSea(s,'pilot'));
  assert.match(rows(),/data-tab="pilot"[^]*data-tab="locker"/);
  const page=pilotPage(w,s,list=>list.map(o=>'['+o.id+']').join(''));
  assert.equal(page.match(/\[pilot\./g).length,fleetOrders(g).filter(o=>o.id.startsWith('pilot.')).length);
});

test('a pilot on the map row only ever takes an empty place, before the Waterline',()=>{
  let called=0,looked=0;
  for(const quiet of [false,true]) for(const hull of [4,14]) for(const wake of [10,69]) {
    const g=atSea(rich(5),{quiet,hull,wake,repairs:quiet?0:2}),{world:w,ship:s}=g,home={...s.at};
    for(let i=0;i<5;i++) {
      s.at={q:home.q+(i%3)*4,r:home.r+Math.floor(i/3)*4};
      if(!w.isSailable(s.at)) continue;
      g.player.position={...s.at};
      for(const to of [null,mooring(w,'harbour'),mooring(w,REGIONS[5][0])]) {
        delete s.harbour;
        const before=actions(g,to && plan(g,to),false).map(o=>o.id);
        s.harbour={chart:1};
        const after=actions(g,to && plan(g,to),false).map(o=>o.id);
        looked++;
        called+=after.includes('pilot');
        assert.deepEqual(after.filter(id=>id!=='pilot'),before);
        assert.ok(after.length<=4 && after.at(-1)==='waterline');
        assert.ok(!after.includes('pilot') || after.at(-2)==='pilot');
      }
    }
  }
  assert.ok(looked>50 && called>10,called+'/'+looked);
  const idle=atSea(rich(5,{chart:1}),{cargo:0});
  order(idle,'tow');
  order(idle,'cast');
  assert.equal(pilotOrder(idle.world,idle.ship),null,'a sound, empty ship is not offered one');
});

test('nothing is sold at sea: the armoury and the locker show what is aboard',()=>{
  const g=rich(5,ALL),s=g.ship,deck=fittedDeck(s);
  const sell=()=>shop(s,{...setupFor(s,5,undefined,deck),mods:deck.mods},draftKit(s,{...setupFor(s,5,undefined,deck),mods:deck.mods}));
  assert.ok(rigOf(deck));
  assert.match(sell(),/data-buy/);
  atSea(g);
  assert.doesNotMatch(sell(),/data-buy/);
  assert.match(sell(),/Nothing is sold at sea/);
  const page=locker(s,fleetOrders(g),{selected:null,group:'all'});
  assert.doesNotMatch(page,/data-group="(market|locked|all)"/);
  assert.doesNotMatch(page,/Buy · /);
});

test('each finished building has a line in the log, under By your light',()=>{
  const g=rich(6,ALL);
  assert.doesNotMatch(lanternLog(rich(6).ship),/Workshop/);
  const log=words(lanternLog(g.ship));
  for(const name of ['Keepers’ cottages','Workshop','Lighthouse','Chart room','Shipyard']) assert.ok(log.includes('· '+name),name);
  assert.equal(BUILDING_IDS.length,5);
});

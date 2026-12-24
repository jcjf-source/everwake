/** Lantern Isle's places: which pages stand under each, and what its buttons and lines say (ui/fleetTabs.js, isleHome.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js?orders';
import { createTurnSystem } from '../src/core/game.js';
import { REGIONS } from '../src/data/archipelago.js';
import { BUILDING_IDS } from '../src/data/harbourLevels.js';
import { harbourPlan } from '../src/systems/harbour.js';
import { homeTab, pageTabs, shelf } from '../src/ui/fleetTabs.js';
import { PLACES, dressed, wandererOf, homeLine, homeNews, placeButtons, placeHome, placeLine, placePage } from '../src/ui/isleHome.js';

const start=startAtHarbour('everwake');
assert.ok(createTurnSystem().perform(start,{type:'fleet',id:'commission'}).ok);
/** At Lantern Isle with `chains` broken. */
function home(chains=0,more={}) {
  const s=structuredClone(start.ship);
  for(const id of REGIONS.slice(0,chains).flat()) { s.taken.push(id);s.visits.push(id);s.sites.push(id+'.1',id+'.3'); }
  return Object.assign(s,{chains,...more});
}
const at=(s,mode,isle=true)=>shelf(s,mode,{yard:true,home:isle});
const places=x=>x.tabs.map(t=>t.place);
const whole=Object.fromEntries(BUILDING_IDS.map(id=>[id,2]));

test('a new captain finds the pier, the charts and the fire, and a chain opens every place',()=>{
  assert.deepEqual(places(at(home(),'deck')),['boat','chart','fire']);
  assert.deepEqual(places(at(home(1),'deck')),Object.keys(PLACES));
  // A ruin can be looked at before that, from the island itself.
  const x=at(home(),'isle-yard');
  assert.deepEqual([x.mode,x.tab.place],['isle-yard','yard']);
  assert.match(placeHome(home(),'yard'),/Break 2 chains/);
});

test('every page of the ordinary dock can be reached at home, under one place',()=>{
  for(const s of [home(),home(1),home(6,{finished:true,harbour:{...whole}})]) {
    const plain=at(s,'deck',false).tabs.flatMap(t=>t.pages.map(([id])=>id)).filter(id=>id!=='harbour');
    const isle=at(s,'deck').tabs.flatMap(t=>t.pages.map(([id])=>id));
    assert.deepEqual(plain.filter(id=>!isle.includes(id)),[]);
    assert.equal(new Set(isle).size,isle.length,'no page twice');
    for(const id of plain) {
      const x=at(s,id);
      assert.equal(x.mode,id);
      if(x.tab.pages.length>1) assert.equal((pageTabs(x).match(/aria-current/g)??[]).length,1,id);
    }
  }
  // The pages that open from another one, and the list of all the repairs.
  const s=home(2);
  for(const [id,place] of Object.entries({ports:'chart',stories:'chart',legends:'chart',salvage:'chart',dives:'chart',prows:'refuge',cut:'refuge',harbour:'boat',lookout:'chart',signals:'beacon'})) {
    assert.deepEqual([at(s,id).mode,at(s,id).tab.place],[id,place],id);
  }
});

test('a page opened from another opens at home whenever it does at the ordinary dock',()=>{
  const ids=['prizes','stations','cut','prows','progress','ports','signals','legends','salvage','dives','stories','lookout','harbour','record'];
  for(const s of [home(),home(1),home(3),home(6,{finished:true})]) for(const showAll of [false,true]) for(const id of ids) {
    const open=isle=>shelf(s,id,{yard:true,home:isle,showAll}).mode;
    assert.equal(open(true),open(false),id+' with '+s.chains+' chains'+(showAll?', everything shown':''));
  }
});

test('a building’s page leads to the list of all the repairs',()=>{
  assert.match(placeHome(home(1,{bank:900}),'forge'),/data-tab="harbour".*0 of 11/s);
  assert.doesNotMatch(placeHome(home(),'forge'),/data-tab="harbour"/);
  assert.match(placeHome(home(),'forge',undefined,true),/data-tab="harbour"/,'or with everything shown');
});

test('whatever a place opens on, a button there leads to each of its pages',()=>{
  for(const bank of [0,900]) for(const chains of [0,1,2,3,4,6]) {
    const s=home(chains,{bank});
    for(const {place,pages} of at(s,'deck').tabs) {
      const first=placePage(s,homeTab(s,place)),shown=pageTabs(at(s,first));
      for(const [id] of pages) assert.ok(id===first || shown.includes('data-tab="'+id+'"'),place+' opens on '+first+', with no way to '+id);
    }
  }
});

test('without the picture a building’s page is the ordinary Harbour page',()=>{
  const x=at(home(2),'isle-forge',false);
  assert.deepEqual([x.mode,x.tab.name],['harbour','Harbour']);
  assert.equal(at(home(),'isle-forge',false).mode,'deck','which waits for a chain');
});

test('a place opens on what can be mended there, else on its own work',()=>{
  const poor=home(1,{bank:0}),rich=home(1,{bank:900});
  assert.equal(placePage(poor,homeTab(poor,'forge')),'locker');
  assert.equal(placePage(rich,homeTab(rich,'forge')),'isle-forge');
  assert.equal(placePage(rich,homeTab(rich,'yard')),'ships','the crane waits for a second chain');
  const row=placeButtons(rich,at(rich,'deck'));
  assert.match(row,/aria-label="Workshop, a repair is ready"/);
  assert.match(row,/aria-label="Shipyard"/);
  assert.equal(row.match(/aria-current/g).length,1);
});

test('the lines name a repair, what is short, and nothing before the first chain',()=>{
  assert.equal(homeLine(home()),'');
  assert.equal(placeLine(home(),'forge'),'');
  const cheapest=harbourPlan(home(1,{bank:900})).filter(b=>b.next?.ready).sort((a,b)=>a.next.price.silver-b.next.price.silver)[0];
  assert.match(homeLine(home(1,{bank:900})),new RegExp('isle-'+cheapest.id+'"><strong>'+cheapest.next.verb));
  assert.match(homeLine(home(1,{bank:0})),/data-tab="harbour".*0 of 11 repairs done/);
  assert.match(placeLine(home(1,{bank:20}),'forge'),/40 silver short/);
  assert.match(placeLine(home(1),'yard'),/Break 2 chains/);
  const done=home(6,{finished:true,harbour:{...whole,lamp:true}});
  assert.match(homeLine(done),/Restored/);
  assert.equal(placeLine(done,'beacon'),'');
});

test('the first page says the island can be mended, until something is',()=>{
  assert.equal(homeNews(home()),'');
  assert.match(homeNews(home(1)),/data-tab="harbour"/);
  assert.equal(homeNews(home(1,{harbour:{forge:1}})),'');
});

test('a repair short of drills says how they are earned',()=>{
  const how=/earns a drill/;
  assert.match(placeHome(home(1,{bank:900,trained:99}),'refuge'),how);
  assert.doesNotMatch(placeHome(home(1,{bank:0}),'forge'),how);
});

test('the wanderer by the fire has what this game has them wear',()=>{
  const game=structuredClone({progress:start.progress,player:start.player});
  assert.deepEqual(dressed(wandererOf(game)).gear,['blade','armor']);
  Object.assign(game.player.inventory.equipped,{weapon:'spear',armor:'scaleCoat',offhand:'kiteShield'});
  const own=dressed(wandererOf(game));
  assert.deepEqual([own.gear,own.mail],[['staff','armor','shield'],true]);
});

test('the great lamp is offered at the lighthouse, once that is finished',()=>{
  const lamp=/data-building="lamp"/;
  assert.doesNotMatch(placeHome(home(4,{harbour:{beacon:1}}),'beacon'),lamp);
  assert.match(placeHome(home(4,{harbour:{beacon:2}}),'beacon'),lamp);
  assert.doesNotMatch(placeHome(home(4,{harbour:{beacon:2}}),'forge'),lamp);
});

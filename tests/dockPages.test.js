/** The dock's tabs, its first page and the list of leads (ui/fleetTabs.js, dockPage.js, leads.js, afford.js, workPage.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js?orders';
import { createTurnSystem } from '../src/core/game.js';
import { REGIONS, SEAS, docksNeeded } from '../src/data/archipelago.js';
import { mooring, port } from '../src/world/seaChart.js';
import { escortVictory } from '../src/systems/convoys.js';
import { fleetOrders } from '../src/systems/fleet.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { afford, affordLine } from '../src/ui/afford.js';
import { harbourOffer } from '../src/ui/harbour.js';
import { diveList } from '../src/ui/dive.js';
import { dockPage } from '../src/ui/dockPage.js';
import { departure } from '../src/ui/firstChain.js';
import { question } from '../src/ui/fleetAsk.js';
import { pageTabs, shelf, topTabs } from '../src/ui/fleetTabs.js';
import { lostTo } from '../src/ui/lastWatch.js';
import { leads, leadsPage } from '../src/ui/leads.js';
import { locker } from '../src/ui/locker.js';
import { reachStep } from '../src/ui/reachTask.js';
import { actions, plan } from '../src/ui/sailing.js';
import { guidePages } from '../src/ui/seaGuide.js';
import { islands } from '../src/ui/seaPage.js';
import { shipwright } from '../src/ui/shipwright.js';
import { contractsPage } from '../src/ui/workPage.js';

const start=startAtHarbour('everwake'),turns=createTurnSystem();
const act=(g,id,extra={})=>assert.ok(turns.perform(g,{type:'fleet',id,...extra}).ok,id);
function fresh() {
  const r=restoreGame(serializeGame(start),{makeWorld:()=>start.world,inactiveZone:start.inactiveZone});
  assert.ok(r.ok,r.error);
  act(r.game,'commission');
  return r.game;
}
/** A captain at the dock of an island they have won, with `docks` of them. */
function held(docks=1,chains=0) {
  const g=fresh(),s=g.ship;
  s.chains=chains;
  for(const ports of REGIONS.slice(0,chains)) for(const id of ports) win(s,id);
  for(const id of REGIONS[chains].slice(0,docks)) win(s,id);
  const id=REGIONS[chains][docks-1];
  s.shore=id;
  s.at={...mooring(g.world,id)};
  s.miles=60;
  g.player.position={...port(g.world,id).landing.land};
  return g;
}
function win(s,id) {
  s.taken.push(id);
  s.visits.push(id);
  s.sites.push(id+'.1',id+'.3');
}
const names=x=>x.tabs.map(t=>t.name);
// (A route in the coast's book has the class and plain stone.)
const lit=html=>[...html.replace(/<section class="coast-book.*?<\/section>/s,'').matchAll(/<button[^>]*class="[^"]*coast-course[^>]*>/g)].map(m=>m[0]);
const first=g=>dockPage({game:g,options:{},sighting:()=>({kind:SEAS[g.ship.chains].guardian,type:'boss',sea:g.ship.chains})},fleetOrders(g));

test('five tabs at a dock, Island away from home, three at sea and two on a beach',()=>{
  const s=fresh().ship;
  assert.deepEqual(names(shelf(s,'deck',{yard:true})),['Dock','Log'],'the first dock shows only what it needs');
  const g=held(2);
  assert.deepEqual(names(shelf(g.ship,'deck',{yard:true})),['Dock','Island','Ship','Crew','Work','Log']);
  assert.deepEqual(names(shelf({...g.ship,shore:'harbour'},'deck',{yard:true})),['Dock','Ship','Crew','Work','Log']);
  assert.deepEqual(names(shelf({...held(1,1).ship,shore:'harbour'},'harbour',{yard:true})),['Dock','Harbour','Ship','Crew','Work','Log'],'the first chain opens the harbour');
  assert.deepEqual(names(shelf({...g.ship,shore:null},'deck',{yard:false})),['Chart','Leads','Log']);
  assert.deepEqual(names(shelf(g.ship,'island',{yard:false})),['Island','Log']);
});

test('every page keeps its id, opens under one tab, and falls back when it is shut',()=>{
  const s=held(2,1).ship;
  for(const [page,tab] of Object.entries({locker:'Ship',systems:'Ship',ships:'Ship',crew:'Crew',launch:'Crew',hone:'Crew',banners:'Crew',prows:'Crew',
    bounties:'Work',escorts:'Work',pilots:'Work',leads:'Log',ports:'Log',signals:'Log',dives:'Log',legends:'Log',stories:'Log',salvage:'Log',progress:'Log',log:'Log',record:'Log'})) {
    const x=shelf(s,page,{yard:true});
    assert.equal(x.mode,page);
    assert.equal(x.tab.name,tab,page);
    assert.equal((topTabs(x).match(/aria-current/g)??[]).length,1);
    assert.equal((pageTabs(x).match(/aria-current/g)??[]).length,1,page);
  }
  assert.equal(shelf(s,'stations',{yard:true}).mode,'deck','techniques come free with the systems');
  assert.equal(shelf({...s,shore:null},'locker',{yard:false}).mode,'deck','no fittings at sea');
  // Lantern Isle's help at sea opens under the chart, once it is there to be had.
  const sea={...s,shore:null,harbour:{chart:1,forge:2}};
  for(const page of ['pilot','locker']) assert.deepEqual([shelf(sea,page,{yard:false}).mode,shelf(sea,page,{yard:false}).tab.name],[page,'Chart']);
  assert.equal(shelf({...s,shore:null},'pilot',{yard:false}).mode,'deck');
  assert.equal(shelf(s,'harbour',{yard:true}).mode,'deck','and its page is at Lantern Isle alone');
  assert.equal(shelf(fresh().ship,'escorts',{yard:true}).mode,'deck');
});

test('a button on the first dock’s pages opens the page it names',()=>{
  const s={...fresh().ship,miles:40,losses:1};
  for(const page of ['ships','systems','locker']) {
    const x=shelf(s,page,{yard:true});
    assert.equal(x.mode,page);
    assert.equal(x.tab.name,'Ship');
    assert.equal(shelf(s,page,{yard:false}).mode,'leads','but not on a beach');
  }
  assert.deepEqual(names(shelf(s,'deck',{yard:true})),['Dock','Log'],'and its tab still waits for a dock');
});

test('the Leviathan and a wreck are a course from a dock, and wait for the ship on a beach',()=>{
  const g=held(2,1),s=g.ship,off=(html,id)=>html.match(new RegExp('data-lead="'+id+'" (disabled)?'))?.[1];
  s.sites.push(REGIONS[0][0]+'.0');
  const dive='dive-'+REGIONS[0][0],list=()=>diveList(g,fleetOrders(g),()=>'');
  s.chains=6;
  assert.equal(off(islands(g),'abyss'),undefined);
  assert.match(islands(g),/data-lead="abyss"/);
  assert.match(list(),new RegExp('data-lead="'+dive+'" >'));
  g.player.position={q:g.player.position.q+3,r:g.player.position.r};
  assert.equal(off(islands(g),'abyss'),'disabled');
  assert.equal(off(list(),dive),'disabled');
  assert.match(list(),/Walk to your ship first/);
});

test('one lit order at a dock, the same as the task card, at every step',()=>{
  const cases=[fresh(),held(1),held(2),held(docksNeeded(0)),held(REGIONS[0].length),held(1,1),held(REGIONS[1].length,1)];
  for(const g of cases) {
    const html=first(g),order=lit(html),step=reachStep(g);
    assert.equal(order.length,1,step.quest+order.join());
    const expected={tune:/data-crew-deck="tune"/,boss:/data-order="boss"/,cast:/data-landfall/}[step.quest];
    assert.match(order[0],expected,step.quest+' '+g.ship.shore);
  }
});

test('a contract, a convoy and the last chain each have a course to cast off for',()=>{
  const g=held(2),s=g.ship;
  const hunt=g.world.chart.marks.find(m=>m.type==='hunt' && !m.sea);
  s.bounty=hunt.id;
  assert.ok(departure(g).includes('data-landfall="'+hunt.id+'"'));
  assert.ok(leads(g).some(r=>r.kind==='contract' && r.id===hunt.id));
});

test('leads run nearest first, go no further than the open seas and filter by kind',()=>{
  const g=held(2),all=leads(g);
  assert.ok(all.length>5);
  assert.deepEqual(all.map(r=>r.distance),all.map(r=>r.distance).toSorted((a,b)=>a-b));
  assert.ok(all.every(r=>r.sea===0));
  assert.ok(!all.some(r=>r.id===REGIONS[0].at(-1)+'.3'),'the Crown waits for its docks');
  assert.ok(leads(held(docksNeeded(0))).some(r=>r.id===REGIONS[0].at(-1)+'.3'));
  const page=leadsPage(g,'island',true);
  const kinds=new Set([...page.matchAll(/<button data-lead="[^"]+"[^>]*><small>(\w+)/g)].map(m=>m[1]));
  assert.deepEqual([...kinds],['Island']);
  assert.match(page,/data-kind="island" aria-pressed="true"/);
  assert.equal(lit(page).length,1);
  // Away from the ship nothing can be plotted yet.
  g.player.position={q:g.player.position.q+3,r:g.player.position.r};
  const beach=leadsPage(g,'all',false);
  for(const [,id,off] of beach.matchAll(/<button data-lead="([^"]+)" (disabled)?>/g)) assert.equal(!!off,!id.startsWith(g.ship.shore+'.'),id);
  assert.match(beach,/Walk back to your ship/);
});

test('contracts come nearest first, and two alike share a row and take the nearer',()=>{
  const g=held(2),menu=fleetOrders(g),html=contractsPage(g,menu);
  const ids=[...html.matchAll(/data-order="(bounty\.[^"]+)"/g)].map(m=>m[1]);
  assert.ok(ids.length);
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(ids.length<=menu.filter(o=>o.id.startsWith('bounty.')).length);
  const miles=[...html.split('<details')[0].matchAll(/~(\d+) nm/g)].map(m=>Number(m[1]));
  assert.ok(miles.length<=5);
  assert.deepEqual(miles,miles.toSorted((a,b)=>a-b));
});

test('one line says what the silver buys: a free fit first, then the dearest step the captain can take',()=>{
  const g=held(2),s=g.ship,menu=()=>fleetOrders(g);
  s.bank=0;
  s.parts=s.parts.filter(id=>s.slots.includes(id));
  assert.equal(affordLine(s,menu()),'');
  s.bank=9999;
  assert.match(afford(s,menu()).text,/^You can afford/);
  const spare='lamp';
  if(!s.parts.includes(spare)) s.parts.push(spare);
  s.slots=[];
  assert.match(afford(s,menu()).text,/^Fit /);
  assert.equal(afford(s,menu()).tab,'locker');
  assert.equal((affordLine(s,menu()).match(/<button/g)??[]).length,1);
});

test('fittings open on what is owned or for sale, never on everything',()=>{
  const g=held(2),s=g.ship,menu=fleetOrders(g);
  const pressed=html=>html.match(/data-group="(\w+)" aria-pressed="true"/)?.[1];
  s.slots=[...s.parts].slice(0,s.slots.length);
  assert.ok(['owned','market'].includes(pressed(locker(s,menu,{}))));
  s.slots=[];
  assert.equal(pressed(locker(s,menu,{})),'owned');
  assert.doesNotMatch(locker(s,menu,{}),/data-group="all"/);
});

test('a refit says that it stays with its ship',()=>{
  const g=held(2,1),s=g.ship;
  assert.match(shipwright(s,fleetOrders(g),s.hullId),/Stays with this ship/);
});

test('what cannot be taken back is asked for by its own name',()=>{
  assert.match(question('tow',[]),/data-confirm>Call the tow</);
  assert.match(question('season',[]),/data-confirm>Begin next tide</);
  assert.match(question('withdraw',[]),/data-confirm>Release the oath</);
  assert.match(question('abandon',[]),/data-confirm>Release the convoy</);
  assert.match(question('cut.x',[{id:'cut.x',label:'Bash'}]),/Cut Bash\?.*data-confirm>Cut the card</s);
});

test('a lost fight says why, then what is safe',()=>{
  const g=held(1),s=g.ship;
  s.losses=1;
  s.note='Your ship foundered.';
  assert.equal(lostTo(s),s.note,'an older save without a record keeps its note');
  s.lastWatch={cause:'fire',rescue:1,bells:true,hull:3,hits:{fire:12},damage:[],enemy:{kind:'corsair'},cargo:4};
  assert.match(lostTo(s),/^12 damage against 3 hull\. .*Cargo lost\. Your fleet is safe\.$/s);
  s.losses=2;
  assert.equal(lostTo(s),s.note,'and an old record is not told again');
});

test('at half hull a kit comes straight after the course and says what it mends',()=>{
  const g=held(2),s=g.ship;
  s.shore=null;
  const p=plan(g,mooring(g.world,REGIONS[0][3]));
  assert.notEqual(actions(g,p,false)[1].id,'kit');
  s.hull=8;
  assert.equal(actions(g,p,false)[1].label,'Repair · +10 hull');
});

test('a dock has one line about silver: the harbour has it when the ship needs nothing',()=>{
  const g=held(1,1),s=g.ship,lines=()=>[...first(g).matchAll(/class="(afford-line|harbour-offer)"/g)].map(m=>m[1]);
  s.bank=5000;
  assert.deepEqual(lines(),['afford-line']);
  s.chains=6;
  s.bank=40;
  s.slots=[...s.parts].slice(0,s.slots.length);
  s.parts=[...s.slots];
  for(const id of Object.keys(s.ranks)) s.ranks[id]=6;
  s.launch=6;
  s.harbour={refuge:2,forge:2,chart:2,yard:2};
  assert.ok(lines().length<=1);
  s.harbour={};
  assert.deepEqual(lines(),afford(s,fleetOrders(g))?['afford-line']:harbourOffer(s,fleetOrders(g))?['harbour-offer']:[]);
});

test('the guide and a delivered convoy name tabs and pages that are there',()=>{
  const g=held(2,1),s=g.ship;
  s.convoy={sea:0,rank:0,stage:9,hp:1};
  escortVictory(s);
  const places=new Map(['Dock','Log','Crew','Work','Ship'].map(name=>[name,new Set()]));
  for(const id of ['deck','leads','crew','bounties','locker']) {
    const x=shelf(s,id,{yard:true});
    for(const [,name] of x.tab.pages) places.get(x.tab.name).add(name);
  }
  const books=[...leadsPage(g,'all',true).matchAll(/data-tab="\w+">([^<·]+)/g)].map(m=>m[1].trim());
  for(const name of books) places.get('Log').add(name);
  places.set('Leads',new Set(books));
  const told=[s.note,...Object.values(guidePages(s,true)).map(p=>p.body)].join(' ').replace(/Menu → Import save/g,'');
  const named=[...told.matchAll(/(\w+) → ([A-Z][a-z]+(?: stories)?)/g)];
  assert.ok(named.length>=4,'four lines send the captain to a page');
  for(const [line,tab,page] of named) assert.ok(places.get(tab)?.has(page),line);
  assert.doesNotMatch(told,/under Pilots|Visit Pilots/);
});

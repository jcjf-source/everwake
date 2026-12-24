/** The Reach's task card, lit orders and first notes: a captain always has a named next step (ui/reachTask.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js?orders';
import { createTurnSystem } from '../src/core/game.js';
import { REGIONS, docksNeeded, inWords, portName } from '../src/data/archipelago.js';
import { cleared, mooring, port } from '../src/world/seaChart.js';
import { fleetOrders, objective, siteOrders } from '../src/systems/fleet.js';
import { firstVoyage, nextGuard, prizeHeld, sentriesToGo } from '../src/systems/firstChain.js';
import { islandGuard } from '../src/systems/landing.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { fittedDeck } from '../src/bells/armoury.js';
import { resume } from '../src/bells/encounter.js';
import { plot, suggest } from '../src/bells/battle.js';
import { initial } from '../src/bells/cards.js';
import { firstPass } from '../src/bells/firstPass.js';
import { createFirstTask } from '../src/ui/firstTask.js';
import { reachHint, reachStep, reachTask } from '../src/ui/reachTask.js';
import { actions as shoreActions, islandStatus } from '../src/ui/shore.js';
import { actions as seaActions, plan } from '../src/ui/sailing.js';
import { departure, seaOpened } from '../src/ui/firstChain.js';
import { islandPage } from '../src/ui/island.js';
import { tabShown } from '../src/ui/fleetTabs.js';
import { dockHulls } from '../src/ui/shipwright.js';

const start=startAtHarbour('everwake'),turns=createTurnSystem();
function fresh(ship=true) {
  const r=restoreGame(serializeGame(start),{makeWorld:()=>start.world,inactiveZone:start.inactiveZone});
  assert.ok(r.ok,r.error);
  if(ship) act(r.game,'commission');
  return r.game;
}
const act=(g,id,extra={})=>assert.ok(turns.perform(g,{type:'fleet',id,...extra}).ok,id);
function moor(g,id,ashore=true) {
  const s=g.ship,p=port(g.world,id);
  s.at={...p.landing.water};
  s.shore=ashore?id:null;
  if(!s.taken.includes(id) && id!=='harbour') s.taken.push(id);
  if(!s.visits.includes(id)) s.visits.push(id);
  s.miles||=24;
  g.player.position={...(ashore?p.landing.land:p.landing.water)};
}
/** Beat what stands between the captain and a dock by the rules of the day, however many that is. */
function win(g,id) {
  const s=g.ship;
  moor(g,id);
  for(let i=0;i<5 && !cleared(s,id);i++) {
    const {site}=reachStep(g);
    s.sites.push(id+'.'+site);
  }
  assert.ok(cleared(s,id),id);
  g.player.position={...port(g.world,id).landing.land};
}
const words=g=>{const t=reachTask(g);return t && t.label+' | '+t.detail;};
const stand=(g,n)=>{g.player.position={...g.world.chart.sites[g.ship.shore][n].at};};

test('the card names each step from the quay to the second island, and changes nothing',()=>{
  const g=fresh(false);
  assert.equal(words(g),'Choose your ship | Two are free');
  act(g,'commission');
  const s=g.ship,before=structuredClone(s);
  assert.equal(words(g),'Take your first island | Cast off for Gull Rock');
  assert.deepEqual(s,before);
  moor(g,'gulls',false);
  assert.equal(reachTask(g),null,'at sea the compass says it');
  moor(g,'gulls');
  assert.match(words(g),/^Search the Pearl beds \| \d+ hexes [a-z-]+ · Supplies$/);
  stand(g,0);
  assert.equal(words(g),'Search the Pearl beds | Supplies');
  s.sites.push('gulls.0');
  assert.match(words(g),/^Beat sentry 1 \| \d+ hexes [a-z-]+ · Then /);
  while(sentriesToGo(s)) s.sites.push('gulls.'+reachStep(g).site);
  assert.match(words(g),/^Beat the last guard \| .*Opens the dock$/);
  s.sites.push('gulls.3');
  assert.match(words(g),/^Back to your ship \| \d+ hexes? .* · Your dock$/);
  g.player.position={...port(g.world,'gulls').landing.land};
  assert.equal(words(g),'Improve a ship card | Free, at the dock');
  s.bells.builds[0]={...fittedDeck(s),tuned:'bullseye'};
  assert.match(words(g),new RegExp('^Take island 2 of '+docksNeeded(0)+' \\| Cast off for '));
});

test('the words follow the rules: what the next sentry opens is asked of the rules, not written down',()=>{
  const g=fresh(),s=g.ship;
  moor(g,'gulls');
  s.sites.push('gulls.0');
  const n=reachStep(g).site;
  const after={...s,sites:[...s.sites,'gulls.'+n]};
  assert.equal(reachStep(g).note,'Then '+(sentriesToGo(after)?'sentry '+(3-n):'the last guard'));
  // The marks, the bar and the order for the last guard agree with it.
  s.sites.push('gulls.'+n);
  assert.equal(siteOrders(g)[3].needs,sentriesToGo(s)>0);
  assert.match(islandStatus(s).meter.text,sentriesToGo(s)?/^Sentries 1\/\d$/:/^Beat the last guard$/);
});

test('in every sea there is a named next step until the Leviathan is dead',()=>{
  const g=fresh(),s=g.ship;
  for(const [sea,ports] of REGIONS.entries()) {
    for(let i=0;i<docksNeeded(sea);i++) {
      const next=reachStep(g);
      if(next.quest==='tune') s.bells.builds[0]={...fittedDeck(s),tuned:'bullseye'};
      const {label,note}=reachStep(g);
      assert.equal(label,!sea && !i?'Take your first island':'Take island '+(i+1)+' of '+docksNeeded(sea));
      const id=ports.find(p=>note==='Cast off for '+portName(p).replace(/^The /,'the '));
      assert.ok(id && !cleared(s,id),note);
      assert.match(departure(g),new RegExp('data-landfall="'+id+'"'));
      win(g,id);
    }
    if(reachStep(g).quest==='tune') s.bells.builds[0]={...fittedDeck(s),tuned:'bullseye'};
    const end=ports.at(-1);
    assert.equal(reachStep(g).label,'Take '+portName(end).replace(/^The /,'the '));
    win(g,end);
    assert.equal(reachStep(g).quest,'boss');
    assert.equal(departure(g),'');
    moor(g,'harbour');
    assert.equal(reachStep(g).note,'Cast off for '+portName(end).replace(/^The /,'the '));
    moor(g,end);
    s.chains++;
    assert.equal(!!seaOpened(g),sea===0);
  }
  assert.equal(reachStep(g).label,'Slay the Leviathan');
  s.finished=true;
  assert.equal(reachTask(g),null);
});

test('× puts a step away for that place alone. Past what is optional, the next step comes instead',()=>{
  const kept=new Map(),store={getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,v)};
  const g=fresh(),task=createFirstTask(store);
  moor(g,'gulls');
  const show=()=>createFirstTask(store).resolve(g,reachTask);
  assert.match(show().label,/Pearl beds/);
  task.putAway(g,show().quest);
  assert.equal(show().label,'Beat sentry 1');
  task.putAway(g,show().quest);
  assert.equal(show(),null);
  assert.equal(reachStep(g,task.isAway(g)).site,1,'the lit button still knows the way');
  moor(g,'moss');
  assert.match(show().label,/^Search the/);
  win(g,'gulls');
  assert.equal(show().label,'Improve a ship card');
  task.putAway(g,show().quest);
  assert.match(show().label,/^Take island 2/);
  assert.equal(createFirstTask(store).resolve(g),null,'the public game has no card down here');
});

test('one order is lit on the map, and it is the step the card names',()=>{
  const g=fresh(),s=g.ship,lit=list=>list.filter(a=>a.lead).map(a=>a.id);
  moor(g,'gulls');
  assert.deepEqual(lit(shoreActions(g,reachStep(g))),[]);
  stand(g,0);
  assert.deepEqual(lit(shoreActions(g,reachStep(g))),['site.0']);
  // At sea with no course: ashore while there is something to do there, else where to go next.
  moor(g,'gulls',false);
  assert.deepEqual(lit(seaActions(g,null,false)),['land']);
  win(g,'gulls');
  act(g,'rest');
  act(g,'cast');
  const row=seaActions(g,null,false);
  assert.deepEqual(lit(row),['bearing']);
  assert.match(row[0].label,/^Plot course · .+ · ~\d+ nm$/);
  assert.ok(row.some(a=>a.id==='land'));
  assert.deepEqual(lit(seaActions(g,null,false,false)),['land'],'suggestions put away until the next departure');
});

test('the first notes say what the rules ask, and each comes with its own step',()=>{
  const g=fresh(false);
  const quay=reachHint(g,reachTask(g));
  assert.match(quay.text,new RegExp('Take '+inWords(docksNeeded(0))+' islands'));
  act(g,'commission');
  moor(g,'gulls');
  assert.equal(reachTask(g).hint,'beach');
  assert.match(reachHint(g,reachTask(g)).text,/guard at 3/);
  win(g,'gulls');
  assert.equal(reachTask(g).hint,'dock');
  const course=reachHint(g,{hint:'course',label:'Gull Rock',guard:true});
  assert.match(course.text,/guards Gull Rock/);
  assert.doesNotMatch(reachHint(g,{hint:'course',label:'Open water'}).text,/guards/);
  for(const hint of [quay,course]) assert.ok(hint.onMap && hint.title && hint.glyph);
});

test('the first island asks for no oath, shows the next sentry, and holds back the party and the prize',()=>{
  const g=fresh(),s=g.ship;
  moor(g,'gulls');
  stand(g,0);
  const page=()=>{const list=siteOrders(g);return islandPage(g,list,islandGuard(g,list),fleetOrders(g),rows=>rows.map(o=>'['+o.label+' · '+o.hint+']').join(''),false);};
  assert.ok(!fleetOrders(g).some(o=>o.id==='swear'));
  assert.doesNotMatch(page(),/shore-company|oath/i);
  assert.match(page(),/coast-course[^>]*>\s*<small>Search/);
  // The next spot leads the list, whatever is done: at the foot of it a small phone hides it.
  const first=()=>page().match(/<div class="fleet-grid">(<button.*?>)/s)[1];
  assert.match(first(),/data-order="site\.0".*coast-course/);
  s.sites.push('gulls.0','gulls.1','gulls.2');
  assert.match(first(),/data-walk="3".*coast-course/);
  s.sites.length=0;
  g.player.position={...port(g.world,'gulls').landing.land};
  const guard=islandGuard(g,siteOrders(g));
  assert.equal(guard.site.index,nextGuard(s));
  assert.equal(prizeHeld(s),true);
  assert.ok(!seaActions({...g,ship:{...s,shore:null}},null,false).some(a=>a.id==='prizes'));
  win(g,'gulls');
  assert.equal(prizeHeld(s),false);
  moor(g,'moss');
  stand(g,0);
  assert.match(page(),/\[Swear an oath · .+\. \+25 silver if you win here\.\]/);
  assert.match(page(),/shore-company/);
});

test('the yard waits for the first dock, but never hides what a captain owns',()=>{
  const {ship:s}=fresh(),held=['ships','systems','locker','crew','pilots','bounties','legends','dives'];
  assert.deepEqual(held.filter(id=>tabShown(s,id)),[]);
  for(const id of ['deck','log','island','prizes','ports']) assert.ok(tabShown(s,id));
  assert.ok(held.every(id=>tabShown(s,id,true)),'Show everything');
  const owned={ships:{fleet:[0,2]},systems:{ranks:{...s.ranks,guns:1}},locker:{parts:[...s.parts,'felt']},crew:{kills:4},
    pilots:{prow:0},bounties:{bounty:'gulls-1'},legends:{taken:['legend-0']},dives:{sites:['gulls.0']}};
  for(const id of held) assert.ok(tabShown({...s,...owned[id]},id),id);
  for(const past of [{season:1},{chains:1},{sites:['moss.3']},{bells:undefined}])
    assert.ok(held.every(id=>tabShown({...s,...past},id)),JSON.stringify(past));
  assert.match(dockHulls(s,fleetOrders({...fresh()}),true),/Few, heavy hits\. 26 hull\.[\s\S]*more room for cargo\. 31 hull\./);
});

test('the first light is met by sailing on, and only the first',()=>{
  const g=fresh(),s=g.ship;
  act(g,'cast');
  assert.ok(firstVoyage(s));
  const course=plan(g,mooring(g.world,'gulls'));
  assert.ok(course.signal);
  assert.ok(!seaActions(g,course,false).some(a=>a.id==='sail-hail'),'Sail stops there by itself');
  s.kills=1;
  assert.equal(firstVoyage(s),false);
  assert.match(seaActions(g,course,false).find(a=>a.id==='sail-hail').label,/Sail & hail · A light · \d+ nm/);
});

test('the coach stays three turns wherever the first fight is, and names a wind-up and a mark',()=>{
  const heard=[];
  for(const id of ['gulls','steps']) {
    const g=fresh();
    act(g,'cast');
    for(let i=0;i<40 && !g.ship.battle;i++) act(g,'sail',{to:mooring(g.world,id)});
    assert.equal(g.ship.quarry,id);
    for(let round=1;round<=4;round++) {
      const {state,rig}=resume(g.ship);
      if(state.outcome) break;
      let p=plot(state,initial(),rig);
      for(let i=0;i<5;i++) {
        const lesson=firstPass(g.ship,{...p,focus:0});
        if(round>3) assert.equal(lesson,null);
        if(!lesson) break;
        heard.push(lesson.line);
        if(!lesson.card && !lesson.ship) break;
        const next=suggest(p,lesson).trial;
        assert.ok(!next.reason && !next.breach,lesson.line);
        p=next;
      }
      if(round<4) assert.equal(p.taken,0,id+' turn '+round);
      const {round:turn,seed}=g.ship.battle;
      act(g,'bells.play',{detail:{round:turn,seed,slots:p.order.slots.map(c=>c?.card??c?.ship??null),keep:null}});
    }
  }
  // A card only counts on the turn the strike lands. The turn before, the coach says what to keep.
  assert.ok(!heard.some(line=>/lands next turn/.test(line)));
  assert.ok(heard.includes('Bone bite comes next turn. Land a bow hit then to stop it. You can keep one card.'));
  assert.ok(heard.includes('Bone bite lands this turn. Hit it with a bow card now to stop it.'));
  assert.ok(heard.includes('Chain volley lands this turn. Land two hits now to stop it.'));
  assert.ok(heard.some(line=>/^Hooked: your next gun card hits for 5 more\. Tap /.test(line)));
});

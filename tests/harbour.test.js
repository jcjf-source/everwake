import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { fleetOrders } from '../src/systems/fleet.js';
import { fleetFits } from '../src/systems/fleetSave.js';
import { settleFleet } from '../src/systems/fleetSettle.js';
import { hullTraining } from '../src/bells/progression.js';
import { drills, landingRules, mate, shoreMate } from '../src/data/company.js';
import { fittedDeck } from '../src/bells/armoury.js';
import { charted } from '../src/systems/seaSignals.js';
import { beacons, beaconAt, beaconRange, BEACON_RANGE, LAMP_RANGE } from '../src/world/seaWeather.js';
import { BUILDINGS, LAMP, harbourDrills } from '../src/data/harbour.js';
import { BUILDING_IDS, winsOn } from '../src/data/harbourLevels.js';
import { harbourPlan, harbourServices, pilotDocks, pilotShut, readyRepair } from '../src/systems/harbour.js';
import { REGIONS, flagship } from '../src/data/archipelago.js';
import { resume } from '../src/bells/encounter.js';
import { example } from '../src/bells/example.js';
import { voyage } from '../tools/sim/seaFuzz.mjs';
import { maxHull } from '../src/systems/naval.js';
import { chartLight } from '../src/render/beaconArt.js';
import { escorts, pilots } from '../src/ui/pilots.js';
import { harbourVoices, isleSight } from '../src/data/harbourVoices.js';
import { questAt } from '../src/data/islandQuests.js';
import { COAST_SIGHTS } from '../src/data/reach.js';
import { isleModel } from '../src/render/carvedHarbour.js';
import { buildModel } from '../src/render/figureModels.js';
import { HULLS } from '../src/data/shipyard.js';
import { mooring } from '../src/world/seaChart.js';

const start=startAtHarbour('everwake'),turns=createTurnSystem();
const reload=g=>{
  const r=restoreGame(serializeGame(g),{makeWorld:()=>start.world,inactiveZone:start.inactiveZone});
  assert.ok(r.ok,r.error);
  return r.game;
};
const order=(g,id,detail)=>{
  const r=turns.perform(g,{type:'fleet',id,detail});
  assert.ok(r.ok,id+' '+(r.reason??r.error??''));
};
const refused=(g,id,detail)=>{
  const before=structuredClone(g.ship);
  assert.equal(turns.perform(g,{type:'fleet',id,detail}).ok,false,id);
  assert.deepEqual(g.ship,before);
};
const offered=(g,start)=>fleetOrders(g).filter(o=>o.id.startsWith(start));
const secureSea=(s,i)=>{
  for(const id of REGIONS[i]) {
    s.taken.push(id);
    s.visits.push(id);
    s.sites.push(id+'.1',id+'.2',id+'.3');
  }
};
// A captain with money, at home, who has broken this many chains.
function rich(chains=5) {
  const g=reload(start);
  order(g,'commission');
  const s=g.ship;
  if(!s.bells) order(g,'bells.join');
  for(let i=0;i<chains;i++) secureSea(s,i);
  Object.assign(s,{chains,kills:80,bank:5000,pearls:260,...(chains>=3?{surfaced:'dived'}:{})});
  s.hullWins[0]=20;
  return g;
}
const finish=(g,id,steps=2)=>{ while((g.ship.harbour?.[id]??0)<steps) order(g,'build.'+id); };
function finished() {
  const g=rich(),s=g.ship;
  for(const id of BUILDING_IDS) finish(g,id);
  secureSea(s,5);
  s.chains=6;
  s.finished=true;
  s.taken.push('abyss');
  return g;
}
const atSea=(g)=>{ order(g,'cast'); return g.ship; };

test('a repair costs what it quotes, survives a save and is only sold at home',()=>{
  const g=rich(),s=g.ship,held=drills(s);
  order(g,'build.refuge');
  assert.deepEqual([s.bank,drills(s),s.harbour],[4960,held-4,{refuge:1}]);
  assert.deepEqual(reload(g).ship.harbour,{refuge:1});
  for(const id of BUILDING_IDS) finish(g,id);
  refused(g,'build.refuge');
  refused(g,'build.lamp');
  const steps=Object.values(BUILDINGS).flatMap(b=>b.steps),sum=key=>steps.reduce((n,p)=>n+(p[key]??0),0);
  assert.deepEqual([5000-s.bank,260-s.pearls,harbourDrills(s)],[sum('silver'),sum('pearls'),sum('drills')]);
  reload(g);
  order(g,'passage.gulls');
  assert.equal(offered(g,'build.').length,0);
  refused(g,'build.lamp');
});

test('chains gate each step in the first tide, and a save cannot skip them',()=>{
  const g=rich(1),s=g.ship,fits=()=>fleetFits(s,g.world,g.player.position);
  refused(g,'build.chart');
  order(g,'build.forge');
  refused(g,'build.forge');
  assert.ok(fits());
  for(const forged of [{yard:1},{forge:2},{forge:3},{forge:0},{forge:'1'},{refuge:1.5},{lamp:true},{lamp:false},
    {forge:1,bench:s.trip+1},{bench:1},{pilot:1},{toString:1},{quay:1},[],null,1]) {
    s.harbour=forged;
    assert.equal(fits(),false,JSON.stringify(forged));
  }
  // Drills already spent on the launch can't be spent again on a roof.
  s.harbour={refuge:1};
  assert.ok(fits());
  s.trained=drills(s)+1;
  assert.equal(fits(),false);
  s.trained=0;
  delete s.harbour;
  s.shoreMate='edda';
  assert.equal(fits(),false);
  s.season=1;
  s.harbour={refuge:2};
  assert.ok(fits(),'a later tide has no chain gates');
  for(const id of ['nobody','constructor',7]) {
    s.shoreMate=id;
    assert.equal(fits(),false,String(id));
  }
});

test('the slipway trains a new ship for roles, posts and refits, without pretending it won',()=>{
  const g=rich(),s=g.ship;
  order(g,'hull.4');
  assert.equal(hullTraining(s).available,false);
  finish(g,'yard');
  assert.equal(hullTraining(s).veteran,true);
  assert.equal(s.hullWins[4],0);
  assert.equal(winsOn(s,8),0,'only ships in the fleet');
  order(g,'refit');
  reload(g);
});

test('the crane adds one repair kit at every dock',()=>{
  const g=rich(),s=g.ship;
  order(g,'rest');
  const kits=s.repairs;
  finish(g,'yard',1);
  order(g,'rest');
  assert.equal(s.repairs,kits+1);
  order(g,'passage.gulls');
  assert.equal(s.repairs,kits+1);
  reload(g);
});

test('a mate changes on a beach, and a second officer leads ashore',()=>{
  const g=rich(1),s=g.ship,isle=REGIONS[1][0];
  const beach=()=>{
    s.shore=isle;
    s.at={...mooring(g.world,isle)};
    g.player.position={...g.world.islands.find(p=>p.id===isle).landing.land};
  };
  s.taken.push(isle);
  s.visits.push(isle);
  const home={at:{...s.at},player:{...g.player.position}};
  beach();
  refused(g,'mate.edda');
  Object.assign(s,{shore:'harbour',at:home.at});
  g.player.position=home.player;
  order(g,'build.refuge');
  refused(g,'ashore.edda');
  beach();
  order(g,'mate.edda');
  assert.equal(offered(g,'hone.').length+offered(g,'hull.').length,0,'only the officers change here');

  const h=rich(),plain=landingRules(h.ship);
  finish(h,'refuge');
  order(h,'ashore.tamsin');
  assert.ok(landingRules(h.ship).keepBlock && !plain.keepBlock);
  assert.deepEqual([mate(h.ship),shoreMate(h.ship)],['bryn','tamsin']);
  reload(h);
});

test('the bench opens the deck once a voyage, then at any time, and never mends the ship',()=>{
  const g=rich(),s=g.ship;
  const deck=lead=>({...fittedDeck(s),lead});
  atSea(g);
  refused(g,'bells.outfit',deck('orders'));
  order(g,'tow');
  finish(g,'forge',1);
  atSea(g);
  order(g,'bells.outfit',deck('orders'));
  refused(g,'bells.outfit',deck('ship'));
  reload(g);
  order(g,'tow');
  order(g,'bells.outfit',deck('ship'));
  atSea(g);
  order(g,'bells.outfit',deck('orders'));
  s.harbour.forge=2;
  order(g,'bells.outfit',deck('ship'));
  refused(g,'bells.outfit',{...deck('ship'),price:10});
  // Fittings already in the locker change over. Her hull stays as it is.
  assert.ok(offered(g,'part.').length>0 && offered(g,'part.').every(o=>s.parts.includes(o.id.slice(5))));
  assert.equal(offered(g,'raise.').length+offered(g,'hull.').length,0);
  const fitted=s.slots.slice();
  s.hull=5;
  order(g,'part.oak');
  assert.notDeepEqual(s.slots,fitted);
  assert.equal(s.hull,5);
  s.hull=maxHull(s);
  order(g,'part.oak');
  order(g,'part.oak');
  assert.ok(s.hull<=maxHull(s));
  reload(g);
});

test('nothing of the harbour can be reached in the middle of a sea fight',()=>{
  const g=finished(),s=g.ship;
  Object.assign(s,{finished:false,chains:5});
  s.taken=s.taken.filter(id=>id!=='abyss' && !REGIONS[5].includes(id));
  s.sites=s.sites.filter(id=>!REGIONS[5].includes(id.split('.')[0]));
  atSea(g);
  const mark=g.world.chart.marks.find(m=>m.type==='patrol' || m.type==='hunt');
  s.at={...mark.at};
  g.player.position={...mark.at};
  order(g,'mark.'+mark.id);
  assert.ok(s.battle);
  assert.deepEqual(fleetOrders(g).filter(o=>/^(pilot|part|swap|build|mate|ashore)\./.test(o.id)),[]);
  for(const id of ['pilot.harbour','part.oak','build.lamp']) refused(g,id);
  refused(g,'bells.outfit',{...fittedDeck(s),lead:'ship'});
  assert.ok(pilotShut(s));
});

test('pilots bring a quiet ship in with her cargo, and refuse the rest',()=>{
  const g=rich(),s=g.ship;
  finish(g,'chart',1);
  atSea(g);
  assert.deepEqual(pilotDocks(g.world,s),[],'she is still lying off Lantern Isle');
  const far=mooring(g.world,REGIONS[2][0]);
  s.at={q:far.q,r:far.r};
  while(offered(g,'pilot.').length===0) s.at={q:s.at.q+1,r:s.at.r};
  g.player.position={...s.at};
  s.cargo=7;
  const [call,...more]=offered(g,'pilot.'),bank=s.bank;
  assert.equal(more.length,0);
  for(const [key,value] of [['wake',70],['storm',true],['convoy',{sea:0,rank:0,stage:0,hp:9}]]) {
    const was=s[key];
    s[key]=value;
    assert.equal(offered(g,'pilot.').length,0,key);
    assert.match(pilotShut(s),/^Pilots .+\.$/);
    // Quiet water after the Leviathan doesn't make a loud ship welcome.
    s.finished=true;
    assert.ok(pilotShut(s));
    s.finished=false;
    s[key]=was;
  }
  s.wake=69;
  order(g,call.id);
  assert.deepEqual([s.bank,s.cargo,s.shore],[bank+7,0,call.id.slice(6)]);
  assert.match(s.note,/The pilots brought you in to .+ Banked 7 silver/);
  reload(g);
  atSea(g);
  s.harbour.pilot=s.trip;
  assert.match(pilotShut(s),/once this voyage/);
  s.harbour.chart=2;
  const docks=pilotDocks(g.world,s);
  assert.ok(docks.length>5 && docks.includes('harbour'));
});

test('the lens charts the signals, the beam lights fortresses and the lamp widens every light',()=>{
  const g=rich(2),s=g.ship,signals=g.world.chart.marks.filter(m=>m.type==='signal');
  const next=signals.filter(m=>m.sea===2);
  assert.ok(next.some(m=>!charted(g,m)));
  order(g,'build.beacon');
  assert.ok(next.every(m=>charted(g,m)));
  assert.ok(signals.filter(m=>m.sea>2).every(m=>!charted(g,m)),'not a sea ahead');
  assert.equal(beacons(g.world,s).length,0);
  delete s.delivered;
  s.harbour.beacon=2;
  const lit=beacons(g.world,s);
  assert.deepEqual(lit.map(b=>b.sea),[0,1]);
  assert.ok(g.world.chart.beacons.lights.filter(b=>b.rank===2).every(b=>flagship(b.id)));
  assert.ok(beaconAt(g.world,s,lit[0].at),'a captain who has escorted nobody still shelters here');
  const reach=n=>beaconAt(g.world,s,{q:lit[0].at.q+n,r:lit[0].at.r})?.id;
  assert.equal(beaconRange(s),BEACON_RANGE);
  assert.deepEqual([reach(BEACON_RANGE),reach(BEACON_RANGE+1)],[lit[0].id,undefined]);
  s.harbour.lamp=true;
  assert.equal(beaconRange(s),LAMP_RANGE);
  assert.equal(reach(LAMP_RANGE),lit[0].id);
  assert.notEqual(reach(LAMP_RANGE+1),lit[0].id);
});

test('the chart and the pilots quote the range the rules use',()=>{
  const g=rich(1),s=g.ship;
  const wide=miles=>{
    let first;
    const c=new Proxy({},{get:(o,k)=>k in o?o[k]:k==='createRadialGradient'?
      (x,y,r,x1,y1,r1)=>{first??=r1;return {addColorStop(){}};}:()=>{}});
    chartLight(c,{x:0,y:0},10,miles);
    return first;
  };
  assert.ok(Math.abs(wide(LAMP_RANGE)/wide(BEACON_RANGE)-LAMP_RANGE/BEACON_RANGE)<1e-9);
  const said=()=>pilots(s,[],()=>'',()=>'');
  assert.match(said(),/Within 7 nm/);
  assert.match(escorts(s,[],()=>'',()=>''),/Light the beacon at/);
  s.harbour={refuge:2,forge:2,beacon:2,chart:2,yard:2,lamp:true};
  s.delivered=[2,0,0,0,0,0];
  assert.match(said(),/Within 10 nm/);
  assert.match(escorts(s,[],()=>'',()=>''),/The beacon is already lit at/);
});

test('the next tide keeps the harbour but not a spent pilot or bench',()=>{
  const g=finished(),s=g.ship;
  s.trip=9;
  Object.assign(s.harbour,{bench:9,pilot:8});
  order(g,'ashore.edda');
  order(g,'build.lamp');
  assert.equal(s.pearls,10);
  order(g,'season');
  assert.deepEqual(g.ship.harbour,{refuge:2,forge:2,beacon:2,chart:2,yard:2,lamp:true});
  assert.equal(shoreMate(g.ship),'edda');
  assert.equal(readyRepair(g.ship),null);
  reload(g);
});

test('the plan tells a screen what each repair needs, in the words of the orders',()=>{
  const g=rich(1),s=g.ship;
  Object.assign(s,{bank:50,pearls:0});
  const plan=()=>Object.fromEntries(harbourPlan(s).map(b=>[b.id,b]));
  let now=plan();
  assert.deepEqual(Object.keys(now),[...BUILDING_IDS,'lamp']);
  assert.deepEqual([now.refuge.next.cost,now.refuge.next.ready,now.refuge.next.locked],['40 silver · 4 drills',true,null]);
  assert.deepEqual([now.forge.next.missing,now.forge.next.ready],['10 silver',false]);
  assert.equal(now.chart.next.locked,'Break 2 chains');
  assert.equal(now.lamp.next.locked,'Restore all five, then sink the Leviathan');
  assert.equal(readyRepair(s).verb,'Mend the roofs');
  assert.ok(!harbourPlan(s).some(b=>b.next.ready!==offered(g,b.next.order).some(o=>!o.disabled)));
  assert.deepEqual(harbourServices(s),[]);
  order(g,'build.refuge');
  now=plan();
  assert.deepEqual([now.refuge.level,now.refuge.services,now.refuge.next.verb],[1,[BUILDINGS.refuge.steps[0].text],'Light the windows']);
  assert.equal(harbourServices(s)[0].open,true);
  s.harbour.forge=1;
  assert.equal(harbourServices(s)[1].open,false);
  assert.match(harbourServices(s)[1].why,/at sea/);
  const all=finished();
  assert.equal(harbourPlan(all.ship).at(-1).next.ready,true);
  assert.equal(offered(all,'build.').length,1);
  order(all,'build.lamp');
  assert.ok(harbourPlan(all.ship).every(b=>b.next===null && b.level===b.steps));
  assert.deepEqual(harbourPlan(all.ship).at(-1).services,[LAMP.text]);
});

test('a crew trained by the slipway hears nothing new after a win',()=>{
  // Fight six patrols in the Glass Reef with the hull that has never won.
  const notes=harbour=>{
    const g=rich(1),s=g.ship;
    s.harbour=harbour;
    s.season=1;
    order(g,'hull.1');
    const said=[];
    atSea(g);
    for(const m of g.world.chart.marks.filter(m=>m.type==='patrol' || m.type==='hunt').slice(0,6)) {
      Object.assign(s,{at:{...m.at},hull:20,wake:0,storm:false});
      g.player.position={...m.at};
      order(g,'mark.'+m.id);
      const {seed}=s.battle,play=(id,detail)=>order(g,'bells.'+id,{seed,round:s.battle.round,...detail});
      while(s.battle) {
        const {state,rig}=resume(s);
        if(state.outcome==='won') { play('claim',{mode:'silver'}); break; }
        s.hull=s.battle.bells.hull;
        const {slots,keep}=example(state,rig);
        play('play',{slots:slots.map(c=>c?.ship??c?.card??null),keep});
      }
      said.push(/ship roles|ship role|Veteran|veteran/.test(s.note));
    }
    assert.equal(s.hullWins[1],6);
    return said;
  };
  assert.deepEqual(notes(undefined),[false,true,false,false,true,false]);
  assert.deepEqual(notes({yard:2}),[false,false,false,false,false,false]);
});

test('one wanderer aboard speaks for each finished building, in the manner of the log',()=>{
  const g=finished(),s=g.ship;
  assert.deepEqual(harbourVoices(rich().ship),[]);
  assert.deepEqual(harbourVoices(s).map(v=>v.name),['Edda','Asha','Venn','Fenn','Tamsin']);
  s.harbour={beacon:2,yard:2,chart:1};
  s.sites=[];
  assert.deepEqual(harbourVoices(s).map(v=>[v.id,v.name]),[['beacon','Edda'],['yard','Bryn']]);
  const everyone=[];
  for(const aboard of [false,true]) {
    const all=finished().ship;
    all.harbour.lamp=true;
    if(aboard) all.isles={tide:{choice:'land',step:questAt('tide').land.route.length}};
    else all.sites=[];
    everyone.push(...harbourVoices(all));
  }
  assert.ok(everyone.some(v=>v.name==='Nell'),'Nell once she has come aboard');
  const words=[...everyone.map(v=>v.words),...harbourPlan(s).flatMap(b=>[b.name,...b.services,b.next?.text??'',b.next?.verb??''])];
  for(const line of words) assert.doesNotMatch(line,/  | ,|\.\.|['"]|—|\b(harbor|color|gray|honor)\b/,line);
});

test('the mended landmarks have their own names, models and light',()=>{
  const s={...rich().ship},sight=COAST_SIGHTS.lighthouse;
  assert.equal(isleSight(s,{id:'lighthouse',...sight}).name,sight.name);
  s.harbour={beacon:1,refuge:2};
  assert.equal(isleSight(s,{id:'lighthouse',...sight}).name,'Lighthouse');
  assert.match(isleSight(s,{id:'cottages',...COAST_SIGHTS.cottages}).line,/Nobody lives here/);
  assert.equal(isleSight(s,{id:'arch',...COAST_SIGHTS.arch}).name,'Sea arch');
  for(const [feature,levels,height] of [['lighthouse',3,2.2],['cottages',2,1.5]]) {
    const plain=buildModel('coast:'+feature).attributes.position.count;
    assert.equal(isleModel(feature,{[feature]:0}),null);
    for(let level=1;level<=levels;level++) {
      const {key,light}=isleModel(feature,{[feature]:level}),geo=buildModel(key);
      assert.equal(!!light,level>1,key);
      geo.computeBoundingBox();
      const {min,max}=geo.boundingBox;
      assert.ok(min.y>-.2 && max.y<height && Math.max(-min.x,max.x,-min.z,max.z)<.9,key);
      assert.ok(geo.attributes.position.count<plain*2.2,key+' stays about as light as the ruin');
      for(const name of ['aGlow','aMat','color','normal']) assert.ok(geo.attributes[name],key+' '+name);
      geo.dispose();
    }
  }
});

test('every card has its picture, and together they stay small',()=>{
  const folder=new URL('../assets/ui/reach/harbour/',import.meta.url),files=readdirSync(folder);
  const used=[rich().ship,finished().ship].flatMap(s=>harbourPlan(s).map(b=>b.picture+'.webp'));
  assert.deepEqual(used.filter(f=>!files.includes(f)),[]);
  const bytes=files.map(f=>statSync(new URL(f,folder)).size);
  assert.ok(Math.max(...bytes)<20000 && bytes.reduce((a,b)=>a+b,0)<150000);
});

test('the public game loads none of the harbour',()=>{
  const seen=new Set(),root=new URL('../src/',import.meta.url);
  const visit=url=>{
    if(seen.has(url.href)) return;
    seen.add(url.href);
    for(const [,path] of readFileSync(url,'utf8').matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+\.js)'/g)) visit(new URL(path,url));
  };
  visit(new URL('main.js',root));
  const loaded=[...seen].map(url=>url.slice(root.href.length)).filter(path=>/harbour|isleBeam/i.test(path));
  // The weather is shared with the sound of the sea, and needs the levels.
  assert.deepEqual(loaded,['data/harbourLevels.js']);
});

test('random play from a restored island keeps every rule and every save',()=>{
  for(const seed of ['slip','lens','bench']) {
    const g=rich(4);
    if(seed!=='slip') for(const id of BUILDING_IDS) finish(g,id,id==='yard' || seed==='lens'?1:2);
    const {seen}=voyage(g,{steps:120,seed});
    if(seed==='bench') assert.ok(Object.keys(seen).length>8);
  }
});

test('a refit earned through the slipway is kept when an update settles the save',()=>{
  const g=rich(5),s=g.ship;
  s.harbour={yard:2};
  s.hullWins=undefined;
  s.refits=s.fleet.reduce((all,i)=>all.with(i,1),Array(HULLS.length).fill(0));
  const settled=settleFleet(s,g.world,g.player.position);
  assert.ok(settled);
  assert.deepEqual((settled.ship??settled).refits,s.refits);
});

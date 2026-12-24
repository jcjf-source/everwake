/** The Drowned Reach's own words: each island opens and closes, each fortress
 * keeps one thing a keeper left, each wanderer gets an ending, and every line
 * fits the panel it is shown in on a phone. Wording is free to change. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchFixture, issueOrder as order } from '../tools/sim/shoreFixtures.mjs';
import { REGIONS, SEAS, ARCHIPELAGO, docksNeeded, flagship, inText, portName, regionOf, withThe } from '../src/data/archipelago.js';
import { STORIES } from '../src/data/islandStories.js';
import { CLOSINGS } from '../src/data/islandClosings.js';
import { KEEPER_NOTES, COAST_LINES, COAST_END, COAST_MORNING } from '../src/data/keeperNotes.js';
import { SEA_TALES } from '../src/data/seaTales.js';
import { QUESTS } from '../src/data/islandQuests.js';
import { SIGNALS } from '../src/data/seaSignals.js';
import { CONVOYS, FIGUREHEADS } from '../src/data/convoys.js';
import { LEGENDS } from '../src/data/legends.js';
import { COAST_SIGHTS } from '../src/data/reach.js';
import { BANNERS } from '../src/data/banners.js';
import { HULLS } from '../src/data/hulls.js';
import { OFFICERS } from '../src/data/company.js';
import { PARTS, SYSTEMS } from '../src/data/shipyard.js';
import { STATION_SKILLS } from '../src/data/stations.js';
import { ALL } from '../src/bells/catalogue.js';
import { FITTINGS, WEAPONS } from '../src/bells/equipment.js';
import { MODS } from '../src/bells/armoury.js';
import { ROLES } from '../src/bells/roles.js';
import { afterword, islandLine, lanternNotes } from '../src/data/wanderers.js';
import { objective, settleShore, siteOrders, fleetOrders } from '../src/systems/fleet.js';
import { islandPage } from '../src/ui/island.js';
import { lanternLog } from '../src/ui/islandJobs.js';
import { coastBook } from '../src/ui/firstChain.js';
import { seaTale, seaTales, taleLine } from '../src/ui/seaTale.js';
import { momentOf } from '../src/ui/worldFx.js';
import { describeEvent } from '../src/ui/clockText.js';
import { serializeGame } from '../src/systems/persistence.js';
import { mooring, port } from '../src/world/seaChart.js';

const {shipyard,resume,world:w}=launchFixture('headland');
const islands=REGIONS.flat();
const words=line=>line.split(/\s+/).length;
const strings=x=>typeof x==='string'?[x]:x && typeof x==='object'?Object.values(x).flatMap(strings):[];
function ashore(g,id,secure=false) {
  const s=g.ship;
  if(!s.taken.includes(id)) s.taken.push(id);
  if(!s.visits.includes(id)) s.visits.push(id);
  s.shore=id;s.at=mooring(w,id);
  g.player.position={...port(w,id).landing.land};
  g.memory.observe(g.player.position,g.memory.sight);
  if(secure) s.sites.push(id+'.1',id+'.2',id+'.3');
  return g;
}
const page=g=>islandPage(g,siteOrders(g),null,fleetOrders(g),rows=>rows.map(o=>o.label).join(' '),false);

test('every island opens with one line and closes with another that fits a phone',()=>{
  assert.equal(islands.length,42);
  const beyond=REGIONS.slice(1).flat();
  assert.deepEqual(Object.keys(CLOSINGS).sort(),beyond.slice().sort());
  for(const id of islands) {
    const {line,close}=STORIES[id];
    assert.ok(line && close && line!==close,id);
    // Four rows in the page, and a title's line over the map.
    for(const t of [line,close]) assert.ok(words(t)<=30 && t.length<=170,id+' '+words(t)+' '+t.length);
  }
  const closings=Object.values(CLOSINGS);
  assert.equal(new Set(closings).size,closings.length);
  // They are read as a set: no single way of starting may take it over.
  const starts={};
  for(const t of closings) {const first=t.split(' ')[0];starts[first]=(starts[first]??0)+1;}
  assert.ok(Math.max(...Object.values(starts).filter((n,i)=>Object.keys(starts)[i]!=='The'))<=9);
});

test('each fortress keeps one thing a keeper left, and nobody explains it',()=>{
  for(const row of REGIONS) {
    const [title,line]=KEEPER_NOTES[row.at(-1)];
    assert.ok(title && words(line)<=30 && line.length<=170,row.at(-1)+' '+words(line)+' '+line.length);
  }
  for(const id of REGIONS.slice(1).flatMap(r=>r.slice(0,-1))) assert.equal(KEEPER_NOTES[id],undefined);
  const told=[KEEPER_NOTES,SEA_TALES,COAST_LINES,COAST_END,COAST_MORNING,CLOSINGS].flatMap(strings).join(' ');
  assert.doesNotMatch(told,/Leviathan|because|coming to the light/);
});

test('each later sea has a title, three leads to its own outposts, a fortress line and an end',()=>{
  assert.equal(SEA_TALES[0],null);
  for(let sea=1;sea<REGIONS.length;sea++) {
    const {title,open,leads,fortress,end}=SEA_TALES[sea];
    assert.ok(title.length<=26,title);
    const ids=Object.keys(leads);
    assert.equal(ids.length,3);
    for(const id of ids) assert.ok(regionOf(id)===sea && !flagship(id),id);
    for(const t of [open,fortress,end,...Object.values(leads)]) assert.ok(words(t)<=26 && t.length<=140,t);
  }
});

test('the panel follows the docks held and stays in the Log once the chain falls',()=>{
  for(let sea=1;sea<6;sea++) {
    const g=shipyard(sea),s=g.ship,row=REGIONS[sea],tale=SEA_TALES[sea];
    order(g,'bells.join');
    assert.equal(taleLine(s,sea),tale.open);
    assert.ok(seaTale(g,sea).includes(tale.title));
    const first=Object.keys(tale.leads)[0];
    assert.ok(seaTales(g).includes(`data-lead="${first}.3"`));
    ashore(g,first,true);
    let log=seaTales(g);
    assert.ok(log.includes(STORIES[first].close) && !log.includes(tale.leads[first]));
    for(const id of row.slice(0,-1)) if(!s.sites.includes(id+'.3') && s.sites.filter(k=>k.endsWith('.3') && row.includes(k.split('.')[0])).length<docksNeeded(sea)) ashore(g,id,true);
    assert.equal(taleLine(s,sea),tale.fortress);
    assert.ok(seaTale(g,sea).includes(`data-lead="${row.at(-1)}.3"`));
    ashore(g,row.at(-1),true);
    assert.match(taleLine(s,sea),/^Challenge the .+ dock\.$/);
    // The keepers' traces are read together, in the first coast's book.
    assert.ok(coastBook(g,true).includes(KEEPER_NOTES[row.at(-1)][1]) && !seaTales(g).includes(KEEPER_NOTES[row.at(-1)][1]));
    s.chains=sea+1;
    log=seaTale(g,sea,true);
    assert.ok(log.startsWith('<details') && log.includes(tale.end) && log.includes(STORIES[first].close));
    assert.doesNotMatch(log,/undefined|NaN/);
  }
  // Nothing of a sea still sealed is given away.
  const g=shipyard(1);
  order(g,'bells.join');
  assert.ok(!seaTales(g).includes(SEA_TALES[2].title));
  assert.equal(seaTale(g,0),'');
});

test('securing an island tells its story apart from what it paid',()=>{
  for(const id of ['slag','tar','crown','kiln']) {
    const g=shipyard(regionOf(id)),s=g.ship;
    order(g,'bells.join');
    if(flagship(id)) for(const port of REGIONS[regionOf(id)].slice(0,-1)) ashore(g,port,true);
    ashore(g,id);
    assert.ok(page(g).indexOf(islandLine(s))>0);
    s.sites.push(id+'.1',id+'.2');
    s.raid=id+'.3';
    const [e,...rest]=settleShore(g,'won');
    assert.equal(rest.length,0);
    assert.equal(e.line,STORIES[id].close);
    assert.match(s.note,/secured\. \+\d+ silver/);
    assert.ok(!s.note.includes(e.line));
    const m=momentOf([e]);
    assert.deepEqual([m.title,m.line],[portName(id),e.line]);
    assert.ok(describeEvent(e).endsWith(e.line));
    // Straight under the island's name, and the opening has gone.
    const html=page(g);
    assert.match(html,/<\/h3>\s*<blockquote>/);
    assert.ok(html.includes(e.line) && !html.includes(STORIES[id].line));
    assert.equal(html.split(e.line).length,2,'said once');
    assert.equal(html.includes(KEEPER_NOTES[id]?.[1]??'—'),flagship(id));
    const back=resume(serializeGame(g));
    assert.equal(islandLine(back.ship),e.line);
  }
});

test('every wanderer has an ending, it stays on later tides, and nobody shares a parting line',()=>{
  const g=shipyard(6),s=g.ship;
  s.sites.push(...REGIONS[5].map(id=>id+'.3'));
  s.isles={tide:{choice:'land',step:QUESTS[0].land.route.length,haul:7}};
  assert.equal(lanternNotes(s).length,9);
  const before=lanternNotes(s);
  assert.match(lanternLog(s),/travel by yours/);
  s.finished=true;
  const after=lanternNotes(s);
  assert.ok(after.every((n,i)=>n.lit && n.words!==before[i].words));
  assert.doesNotMatch(lanternLog(s),/travel by yours/);
  for(const n of [...before,...after]) assert.ok(words(n.words)<=24,n.words);
  // One missing: Edda's line must not count nine.
  const eight=lanternNotes({...s,isles:undefined}),all=after.find(n=>n.name==='Edda').words;
  assert.equal(eight.length,8);
  assert.notEqual(eight.find(n=>n.name==='Edda').words,all);
  const next={...s,finished:false,season:1,chains:0,sites:[],isles:undefined,recruits:Object.keys(OFFICERS)};
  assert.ok(lanternNotes(next).every(n=>n.lit));
  const partings=Object.values(OFFICERS).filter(o=>o.port).map(o=>afterword(s,o.port));
  assert.ok(partings.every(t=>t && words(t)<=22));
  assert.equal(new Set(partings).size,6);
  assert.match(coastBook({...g,ship:{...s,bells:{}}},true),/six lamps/);
});

test('no order, page or name says “the The”, and seas and bosses take their article',()=>{
  assert.equal(inText('The Glass Sound'),'the Glass Sound');
  assert.equal(inText('Cinder Strait'),'Cinder Strait');
  assert.equal(withThe('The Timber Queen'),'the Timber Queen');
  assert.equal(withThe('Furnace of the East'),'the Furnace of the East');
  for(let sea=0;sea<6;sea++) for(const bells of [true,false]) {
    const g=shipyard(sea),s=g.ship,end=REGIONS[sea].at(-1);
    if(bells) order(g,'bells.join'); else delete s.bells;
    const seen=[objective(s),seaTales(g)];
    for(const id of REGIONS[sea]) {
      ashore(g,id);
      seen.push(objective(s),page(g));
      ashore(g,id,true);
      seen.push(objective(s),page(g),seaTales(g));
    }
    const text=seen.join('\n');
    assert.doesNotMatch(text,/\bthe the\b/i);
    assert.doesNotMatch(objective(s),/ The /);
    if(!s.bells || sea) assert.equal(objective(s),'Face '+withThe(SEAS[sea].boss)+' at '+withThe(portName(end))+' dock.');
  }
});

test('the story keeps British spelling and leaves the number of docks and sentries to the rules',()=>{
  const prose=[STORIES,CLOSINGS,KEEPER_NOTES,COAST_LINES,COAST_END,COAST_MORNING,SEA_TALES,QUESTS,SIGNALS,CONVOYS,LEGENDS,COAST_SIGHTS]
    .flatMap(strings);
  for(const t of prose) {
    assert.doesNotMatch(t,/\b(colors?|harbor|gray|armor|center|theater|plow|mold|jewelry|traveler|traveled|honor|favor|neighbor|rumor|(real|recogn|organ|memor|apolog|polar)ize[ds]?)\b/i,t);
    assert.doesNotMatch(t,/both sentries|four (islands|docks|outposts)/i,t);
    assert.doesNotMatch(t,/  | ,|\.\.|['"]/,t);
  }
});

test('the facts agree: six keepers and shut doors, and the dyers are not the keepers',()=>{
  assert.equal(REGIONS[0].length-1,6);
  assert.match(COAST_SIGHTS.cottages.line,/Six doors/);
  assert.match(LEGENDS[0].end,/Six doors swing open/);
  assert.doesNotMatch(LEGENDS[0].start,/keepers/);
  const mint=strings(QUESTS.find(q=>q.ruin==='mint')).concat(STORIES.mint.line).join(' ');
  assert.doesNotMatch(mint,/\bsix\b|seventh/i);
  assert.equal(ARCHIPELAGO.length,43);
});

test('one name, one thing, across the yard, the crew and the cards',()=>{
  const seen=new Map();
  const add=(name,what)=>{
    const key=name.toLowerCase();
    assert.ok(!seen.has(key) || seen.get(key)===what,name+' is '+seen.get(key)+' and '+what);
    seen.set(key,what);
  };
  for(const p of Object.values(PARTS)) add(p.name,'a fitting');
  for(const [name] of Object.values(SYSTEMS)) add(name,'a system');
  for(const m of MODS) add(m.name,'a treasure');
  for(const m of [...WEAPONS,...FITTINGS]) add(m.name,'a pair');
  for(const k of Object.values(STATION_SKILLS)) add(k.name,'a technique');
  for(const b of BANNERS) add(b.name,'a banner');
  for(const [name] of FIGUREHEADS) add(name,'a figurehead');
  for(const [name] of CONVOYS.flat()) add(name,'a convoy');
  for(const h of HULLS) {add(h.name,'a hull');add(h.role,'a hull label');}
  for(const o of Object.values(OFFICERS)) {add(o.name,'an officer');add(o.trade,'a trade');}
  for(const r of ROLES.flat()) add(r.name,'a role');
  for(const c of ALL) if(c.name) add(c.name,'a card'); // (the ship's own few are named by their order)
});

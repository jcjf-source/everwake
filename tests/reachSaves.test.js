import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { startAtHarbour } from '../tools/previewReach.js?orders';
import { createTurnSystem } from '../src/core/game.js';
import { gameSummary, glance, isLater, restoreGame, serializeGame } from '../src/systems/persistence.js';
import { REACH_KEY, SAVE_KEY, OTHER_KEY, backups, createSaveSlot, readSave, writeSave } from '../src/systems/saveSlot.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { asidePlace, checkSetAside, checkSlotRelicHere } from '../src/systems/deck.js';
import { bandIndexOf, wakeOf } from '../src/systems/wake.js';
import { siteOrders } from '../src/systems/fleet.js';
import { FOES, maxHull } from '../src/systems/naval.js';
import { capacity, PARTS } from '../src/data/shipyard.js';
import { harbourOpen, reachAccess, registerReach } from '../src/world/zones.js';
import * as coast from '../src/world/campaign.js';
import { createWorld } from '../src/world/world.js';
import { mooring, port } from '../src/world/seaChart.js';
import { resume } from '../src/bells/encounter.js';
import { shipFit } from '../src/bells/shipFit.js';
import { STATION_SKILLS } from '../src/data/stations.js';
import { example } from '../src/bells/example.js';
import { describeRelicRefused, relicRefusalNote } from '../src/ui/relicText.js';
import { describeSetAsideRefused } from '../src/ui/pouchText.js';
import * as say from '../src/ui/saveText.js';
import { saveLine, whereKept } from '../src/ui/voyageSave.js';
import { createConfirmPanel } from '../src/ui/savePanels.js';
import { launchFixture, issueOrder } from '../tools/sim/shoreFixtures.mjs';

const landfall=launchFixture();
const turns=createTurnSystem({reactions:createCombatReactions()});
const start=startAtHarbour('everwake');
const copy=x=>JSON.parse(JSON.stringify(x));
const save=g=>copy(serializeGame(g,{savedAt:'x'}));
// Each land is made once, whichever half of the save asks for it.
const lands=new Map();
const landOf=(seed,radius)=>lands.get(seed)??lands.set(seed,createWorld(seed,radius)).get(seed);
const of=g=>({makeWorld:(seed,radius)=>seed===g.world.seed?g.world:landOf(seed,radius),inactiveZone:g.inactiveZone});
const strict=(data,g=start)=>restoreGame(copy(data),of(g));
const mended=(data,g=start)=>restoreGame(copy(data),{...of(g),mend:true});
function act(g,a) {
  const r=turns.perform(g,a);
  assert.ok(r.ok,JSON.stringify(a)+' '+(r.error??r.reason));
  return r;
}
const order=(g,id,more)=>act(g,{type:'fleet',id,...more});
function fresh() {
  const r=strict(save(start));
  assert.ok(r.ok,r.error);
  order(r.game,'commission');
  // (The shore fixtures register the Reach with the older station rules.)
  if(!r.game.ship.bells) order(r.game,'bells.join');
  return r.game;
}
function volley(g) {
  const {seed,round}=g.ship.battle,{state,rig}=resume(g.ship);
  const plan=example(state,rig);
  order(g,'bells.play',{detail:{seed,round,slots:plan.slots.map(c=>c?.ship??c?.card??null),keep:plan.keep??null}});
}
function atSea(rounds=2) {
  const g=fresh();
  order(g,'cast');
  for(let i=0;i<10 && !g.ship.battle;i++) order(g,'sail',{to:mooring(g.world,'gulls')});
  assert.ok(g.ship.battle?.bells);
  for(let i=0;i<rounds;i++) volley(g);
  assert.ok(g.ship.battle);
  return g;
}
/** A fight with the sentries of an island, as the shore fixtures set one up. */
function ashore() {
  const g=landfall.shore(1,1);
  issueOrder(g,'site.1');
  assert.ok(g.battle && g.ship.raid);
  return g;
}
function store(text) {
  const held=new Map(text===undefined?[]:[[SAVE_KEY,text]]);
  return {held,full:false,getItem:k=>held.get(k)??null,removeItem:k=>held.delete(k),
    setItem(k,v) {
      if(this.full) throw Object.assign(new Error('full'),{name:'QuotaExceededError'});
      held.set(k,String(v));
    }};
}

// ------------------------------------------------------------------ the land's Wake

test('the first land’s Wake does nothing in the Reach and is still there on the way home',()=>{
  const strength=wake=>{
    const g=landfall.shore(1,1);
    g.expedition.wake=wake;
    issueOrder(g,'site.1');
    return g.battle.enemies().map(e=>[e.attack,e.charge]);
  };
  assert.deepEqual(strength(140),strength(0));
  const g=fresh();
  g.expedition.wake=81;
  assert.equal(wakeOf(g),0);
  assert.equal(bandIndexOf(g),0);
  assert.equal(strict(save(g)).game.expedition.wake,81);
  act(g,{type:'backToPass'});
  assert.equal(wakeOf(g),81);
  assert.equal(bandIndexOf(g),3);
});

test('a shore fight saved at the old strength goes on at today’s',()=>{
  const g=ashore(),data=save(g);
  data.expedition.wake=81;
  for(const e of data.battle.enemies) {e.attack+=3;if(e.charge) e.charge++;}
  const r=landfall.resume(data);
  assert.deepEqual(r.battle.enemies().map(e=>[e.attack,e.charge]),g.battle.enemies().map(e=>[e.attack,e.charge]));
  assert.equal(r.expedition.wake,81);
});

// ------------------------------------------------------------------ docks

test('relics and cards are changed beside the ship at any secure dock, and the refusals say so',()=>{
  const g=landfall.shore(1,3);
  g.player.relics=[{id:'hollowCoin',slotted:false}];
  const beach=port(landfall.world,g.ship.shore).landing.land;
  g.player.position={...beach};
  assert.equal(asidePlace(g),null,'the sentries still hold this one');
  assert.equal(checkSetAside(g,'slash',true).reason,'notDocked');
  assert.equal(checkSlotRelicHere(g,0,'hollowCoin',true).reason,'notDocked');
  g.ship.sites.push(g.ship.shore+'.3');
  assert.equal(asidePlace(g)?.kind,'dock');
  assert.ok(checkSetAside(g,'slash',true).ok);
  assert.ok(checkSlotRelicHere(g,0,'hollowCoin',true).ok);
  g.player.position={...landfall.world.chart.sites[g.ship.shore][3].at};
  assert.equal(asidePlace(g),null,'inland, away from the ship');
  g.ship.shore=null;
  assert.equal(asidePlace(g),null,'under sail');
  for(const text of [describeRelicRefused('notDocked'),relicRefusalNote('notDocked'),describeSetAsideRefused('notDocked')]) {
    assert.match(text,/secure/);
    assert.doesNotMatch(text,/camp|waystone|keep|lair/);
  }
  assert.equal(asidePlace(fresh())?.kind,'dock','and the quay at Lantern Isle');
});

// ------------------------------------------------------------------ limits that moved

test('a ship over today’s limits is brought within them, and paid for what goes',()=>{
  const g=fresh(),s=g.ship,bank=s.bank;
  const cases=[
    ['hull',d=>{d.hull++;},r=>assert.equal(r.hull,maxHull(r))],
    ['cargo',d=>{d.cargo=capacity(s)+7;},r=>{assert.equal(r.cargo,capacity(r));assert.equal(r.bank,bank+7);}],
    ['one fitting too many',d=>{d.slots=['oak','mist','barb'];},r=>{assert.deepEqual(r.slots,['oak','mist']);assert.ok(r.parts.includes('barb'));}],
    ['a fitting that is gone',d=>{d.parts.push('gyro');d.slots=['oak','gyro'];},r=>{assert.deepEqual(r.slots,['oak']);assert.ok(!r.parts.includes('gyro'));assert.ok(r.bank>bank);}],
    ['a fitting that moved to a later sea',d=>{d.parts.push('brace');},r=>assert.equal(r.bank,bank+PARTS.brace.price)],
    ['a rank',d=>{d.ranks.guns=4;},r=>{assert.equal(r.ranks.guns,2);assert.equal(r.bank,bank+16*7);}],
    ['a refit',d=>{d.kills=9;d.hullWins[0]=1;d.refits[0]=1;d.hull=20;},r=>{assert.equal(r.refits[0],0);assert.equal(r.bank,bank+25);}],
    ['repair kits',d=>{d.repairs=6;},r=>assert.equal(r.repairs,4)],
    ['the launch',d=>{d.launch=3;d.kills=40;},r=>{assert.equal(r.launch,1);assert.equal(r.bank,bank+52);}],
    ['retired gear and sockets',d=>{d.bells.levels.trebuchet=1;d.bells.mods.push('gyro');d.bells.learned.push('gone');},
      r=>{assert.deepEqual(r.bells.levels,{});assert.deepEqual(r.bells.mods,[]);assert.deepEqual(r.bells.learned,[]);}],
    ['a banner whose rank moved',d=>{d.banner=3;},r=>assert.equal(r.banner,null)],
    ['a prize that now comes later',d=>{d.claimed=[5];},r=>assert.deepEqual(r.claimed,[])],
    ['a last defeat it can no longer read',d=>{d.lastWatch={trip:1,enemy:{kind:'gone'}};},r=>assert.equal(r.lastWatch,undefined)],
    ['a landing party with no launch',d=>{d.party='gone';},r=>assert.equal(r.party,undefined)],
    ['a row from before a new hull',d=>{d.hullWins.pop();d.refits.pop();d.berths.pop();d.bells.builds.pop();},r=>assert.equal(r.berths.length,s.berths.length)],
  ];
  for(const [name,change,check] of cases) {
    const data=save(g);
    change(data.zones.drownedReach.ship);
    assert.equal(strict(data).ok,false,name+' is refused when a save is checked before it is written');
    const r=mended(data);
    assert.ok(r.ok,name+' '+r.error);
    assert.ok(!r.aside,name+' '+r.aside?.error);
    check(r.game.ship);
    const small=/^a (row|banner|prize|last|landing)/.test(name);
    if(!small) assert.ok(r.mended.length,'and the player is told: '+name);
    for(const line of r.mended??[]) assert.doesNotMatch(line,/undefined|NaN|null/,name);
    assert.ok(strict(save(r.game)).ok,name+' saves again');
  }
  assert.equal(mended(save(g)).mended,undefined,'a ship that fits is left alone');
});

test('station training bought for a card campaign is paid back once, and its techniques stay',()=>{
  const g=fresh(),s=g.ship;
  s.ranks.silks=1;
  s.ranks.felt=1;
  const data=save(g),old=data.zones?.drownedReach?.ship ?? data.zone?.ship ?? data.ship;
  assert.ok(old,'the ship in the save');
  old.stations={known:['wheel'],berths:s.berths.map((_,i)=>i===s.hullId?['wheel',null,null]:null)};
  assert.equal(strict(data).ok,false);
  const r=mended(data);
  assert.ok(r.ok,r.error);
  assert.equal(r.game.ship.stations,undefined);
  assert.equal(r.game.ship.bank,s.bank+STATION_SKILLS.wheel.price);
  assert.ok(shipFit(r.game.ship).skills.wheel);
  const again=mended(save(r.game));
  assert.equal(again.game.ship.bank,r.game.ship.bank);
});

test('a lookout who no longer sees as far does not cost the voyage',()=>{
  const g=fresh();
  order(g,'cast');
  const data=save(g),reach=data.zones.drownedReach;
  const sight=reach.sight;
  reach.sight+=9;
  assert.equal(strict(data).ok,false);
  let r=mended(data);
  assert.ok(r.ok && !r.aside,r.error??r.aside?.error);
  assert.equal(r.game.world.zoneId,'drownedReach');
  assert.ok(r.game.memory.sight<reach.sight && strict(save(r.game)).ok);
  // Sails above today’s limit are cut back, and so is what they let him see.
  reach.sight=sight+2;
  reach.ship.ranks.silks=5;
  r=mended(data);
  assert.ok(r.mended && !r.aside,r.aside?.error);
  assert.ok(strict(save(r.game)).ok);
  // The same with the captain in the first land.
  const up=fresh();
  act(up,{type:'backToPass'});
  const waiting=save(up);
  waiting.zones.drownedReach.sight=60;
  r=restoreGame(copy(waiting),{makeWorld:landOf,mend:true});
  assert.ok(r.ok && !r.aside,r.aside?.error);
  assert.ok(restoreGame(save(r.game),{makeWorld:landOf}).ok);
});

test('a waiting ship is settled too, and stays settled',()=>{
  const g=fresh();
  act(g,{type:'backToPass'});
  const data=save(g);
  data.zones.drownedReach.ship.hull+=5;
  const at={makeWorld:landOf,mend:true};
  const r=restoreGame(copy(data),at);
  assert.ok(r.ok && r.mended && !r.aside,r.error);
  assert.equal(JSON.parse(r.game.inactiveZone.json).ship.hull,g.ship?.hull??26);
  assert.equal(restoreGame(save(r.game),at).mended,undefined);
});

// ------------------------------------------------------------------ fights whose rules changed

test('a sea fight that replays differently starts over from its opening, without gain',()=>{
  const g=atSea(),data=save(g),{kind}=g.ship.battle,before=g.ship.battle.bells;
  const old=FOES[kind].hp;
  try {
    FOES[kind].hp+=6;
    assert.equal(strict(data).ok,false);
    const r=mended(data);
    assert.ok(r.ok && !r.aside,r.error??r.aside?.error);
    const s=r.game.ship;
    assert.equal(s.battle.round,1);
    assert.deepEqual(s.battle.bells.turns,[]);
    assert.equal(s.battle.hp,s.battle.maxHp);
    assert.deepEqual([s.hull,s.wake,s.damage],[before.hull,before.wake,before.damage]);
    assert.match(r.mended.join(),/starts over/);
    assert.match(s.note,/starts over/);
    volley(r.game);
    assert.ok(strict(save(r.game)).ok);
    // A fight from before the seal is given the same.
    delete data.zones.drownedReach.ship.battle.bells.seal;
    assert.equal(mended(data).game.ship.battle.round,1);
  } finally {FOES[kind].hp=old;}
  assert.equal(mended(save(g)).mended,undefined,'the same rules leave a fight where it was');
});

test('a forged or damaged sea fight never loads as a fight',()=>{
  const g=atSea(),{ship}=g;
  const forgeries=[
    s=>{s.hull=maxHull(s);},s=>{s.battle.hp=1;},s=>{s.wake=0;},s=>{s.battle.maxHp-=3;s.battle.hp=1;},
    s=>{s.battle.round=9;},s=>{s.battle.bells.turns.pop();},s=>{s.battle.bells.turns[0].slots=['broadside','broadside',null,null];},
    s=>{s.battle.bells.hull=maxHull(s);s.hull=maxHull(s);},s=>{s.battle.seed++;},s=>{s.battle.bells=null;},s=>{s.battle.kind='leviathan';},
  ];
  for(const [i,forge] of forgeries.entries()) {
    const data=save(g);
    forge(data.zones.drownedReach.ship);
    if(JSON.stringify(data.zones.drownedReach.ship)===JSON.stringify(ship)) continue;
    assert.equal(strict(data).ok,false,'forgery '+i);
    const r=mended(data);
    assert.ok(r.aside,'forgery '+i+' is not mended');
    assert.equal(r.game.world.zoneId,'firstLand');
    assert.equal(r.game.ship,undefined);
  }
});

test('a shore fight the rules have left behind is called off, with the sentries still there',()=>{
  const g=ashore(),raid=g.ship.raid;
  const older=save(g);
  // As a save from a game where these sentries were tougher and a card had another name.
  for(const e of older.battle.enemies) {e.maxHealth+=30;e.health=e.maxHealth;}
  for(const e of older.zones.drownedReach.enemies.transient) e[6]+=30;
  const gone=save(g);
  gone.battle.draw.push('aCardThatIsGone');
  for(const data of [older,gone]) {
    assert.equal(restoreGame(copy(data),of(g)).ok,false);
    const r=mended(data,g);
    assert.ok(r.ok && !r.aside,r.error??r.aside?.error);
    assert.equal(r.game.battle,null);
    assert.equal(r.game.ship.raid,null);
    assert.equal(r.game.player.health,g.player.health);
    assert.match(r.mended.join(),/sentries/);
    assert.ok(!r.game.ship.sites.includes(raid));
    assert.ok(siteOrders(r.game).find(t=>t.id===raid).nearby);
    issueOrder(r.game,'site.1');
    assert.ok(r.game.battle);
    assert.ok(restoreGame(save(r.game),of(g)).ok);
  }
  // Health that doesn't match the wanderer's, or a fight somewhere else, is not a change of rules.
  for(const forge of [d=>{d.battle.player.health--;},d=>{d.battle.origin.q++;}]) {
    const data=save(g);
    forge(data);
    assert.ok(mended(data,g).aside);
  }
});

// ------------------------------------------------------------------ a voyage that can't be read

test('an unreadable voyage never costs the first land, and is never lost',()=>{
  const g=atSea(),data=save(g);
  data.zones.drownedReach.ship.version=9;
  const text=JSON.stringify(data),reach=JSON.stringify(data.zones.drownedReach);
  assert.equal(strict(data).ok,false,'the plain check refuses it');
  const storage=store(text);
  const r=readSave(storage,of(g));
  assert.equal(r.status,'ok');
  assert.equal(r.game.world.zoneId,'firstLand');
  assert.equal(r.surfaced,true);
  assert.equal(r.aside.copied,true);
  assert.equal(storage.held.get(REACH_KEY),text);
  const news=say.voyageNews(r);
  assert.match(news.title,/could not be loaded/);
  assert.match(news.lines.join(' '),/put aside/);
  // A page dropped before it was read says it again.
  assert.ok(say.voyageNews(readSave(storage,of(g))));
  // Later turns carry the Reach's half along, unchanged, and the player is told once.
  act(r.game,{type:'wait'});
  assert.ok(writeSave(storage,r.game).ok);
  assert.equal(JSON.stringify(JSON.parse(storage.held.get(SAVE_KEY)).zones.drownedReach),reach);
  const again=readSave(storage,of(g));
  assert.equal(again.aside.known,true);
  assert.equal(say.voyageNews(again),null);
  assert.equal([...storage.held.keys()].length,2,'one copy, not one for each load');
  // A second voyage gets a place of its own.
  const second=copy(data);
  second.zones.drownedReach.ship.bank+=1;
  storage.held.set(SAVE_KEY,JSON.stringify(second));
  readSave(storage,of(g));
  assert.equal(storage.held.get(REACH_KEY),text);
  assert.ok(storage.held.has(REACH_KEY+'.2'));
  assert.equal(backups(storage).length,2);
});

test('with no room for a copy the voyage stays in the save, and the stair stays shut over it',()=>{
  const g=fresh();
  act(g,{type:'backToPass'});
  const data=save(g);
  data.zones.drownedReach.ship.version=9;
  const storage=store(JSON.stringify(data));
  storage.full=true;
  const r=readSave(storage,of(g));
  assert.equal(r.aside.copied,false);
  assert.match(say.voyageNews(r).lines.join(' '),/no room/);
  storage.full=false;
  const down=game=>{
    act(game,{type:'interact',at:game.world.pass.at});
    while(turns.perform(game,{type:'stairStep'}).ok);
    return turns.perform(game,{type:'enterHarbour'});
  };
  assert.equal(down(r.game).ok,false);
  const again=readSave(storage,of(g));
  assert.ok(down(again.game).ok,'once it is copied the stair opens on a new voyage');
  assert.equal(again.game.keptZone,undefined);
  assert.equal(JSON.parse(storage.held.get(REACH_KEY)).zones.drownedReach.ship.version,9);
  assert.ok(writeSave(storage,again.game).ok);
});

test('a first land that can’t be read is still refused',()=>{
  const data=save(fresh());
  data.zones.firstLand.memory=null;
  assert.equal(mended(data).ok,false);
  data.zones.drownedReach.ship.version=9;
  assert.equal(mended(data).ok,false);
});

// ------------------------------------------------------------------ the door

test('shutting the door hides the stair and leaves every voyage readable',()=>{
  const g=fresh(),data=save(g);
  const was={...reachAccess()};
  const open=on=>registerReach({...coast,createReachWorld:was.generate},was.preview,was.voyage,was.shore,was.storage,on);
  try {
    open(false);
    assert.equal(harbourOpen(),false);
    const r=mended(data);
    assert.ok(r.ok && !r.aside,r.error);
    assert.equal(r.game.world.zoneId,'drownedReach');
    order(r.game,'cast');
    order(r.game,'land');
    act(r.game,{type:'backToPass'});
    act(r.game,{type:'interact',at:r.game.world.pass.at});
    while(turns.perform(r.game,{type:'stairStep'}).ok);
    assert.equal(turns.perform(r.game,{type:'enterHarbour'}).ok,false);
    open(true);
    assert.ok(turns.perform(r.game,{type:'enterHarbour'}).ok);
    assert.equal(r.game.ship.trip,g.ship.trip+1);
  } finally {open(true);}
});

// ------------------------------------------------------------------ two tabs

test('a tab never writes over a save it has not seen',()=>{
  const g=fresh(),storage=store();
  const a=createSaveSlot(storage);
  assert.equal(a.read(of(g)).status,'empty');
  assert.ok(a.write(g).ok);
  assert.ok(a.write(g).ok,'nor asks about its own');
  const reload=createSaveSlot(storage);
  assert.equal(reload.read(of(g)).status,'ok');
  assert.equal(reload.newer(),null,'a reload sees what is there');
  assert.equal(a.newer(),null,'and so does a page brought back as it was');

  const b=createSaveSlot(storage),there=b.read(of(g)).game;
  order(there,'cast');
  assert.ok(b.write(there).ok);
  const newest=storage.held.get(SAVE_KEY);
  const blocked=a.write(g);
  assert.equal(blocked.ok,false);
  assert.equal(blocked.conflict,newest);
  assert.equal(storage.held.get(SAVE_KEY),newest,'nothing was written');

  // Keep this one: the other is put aside first.
  assert.ok(a.replace().ok);
  assert.ok(a.write(g).ok);
  assert.equal(storage.held.get(OTHER_KEY),newest);
  assert.equal(b.write(there).ok,false,'and now the other tab asks');
  // Load the other: this one is put aside.
  assert.ok(b.giveWay(there).ok);
  assert.equal(glance(storage.held.get(OTHER_KEY)).voyage.miles,there.ship.miles);
  assert.equal(createSaveSlot(storage).read(of(g)).status,'ok');

  // No room for the copy: nothing moves until the player says so.
  const c=createSaveSlot(storage);
  c.read(of(g));
  storage.held.set(SAVE_KEY,newest);
  storage.full=true;
  assert.equal(c.replace().ok,false);
  assert.ok(c.newer());
  c.claim();
  assert.equal(c.newer(),null);
  storage.full=false;
  // A cleared slot is no conflict: there is nothing to lose.
  storage.held.delete(SAVE_KEY);
  assert.ok(c.write(g).ok);
});

test('a second choice between tabs does not cost the game left behind by the first',()=>{
  const g=fresh(),storage=store();
  const slot=createSaveSlot(storage);
  assert.ok(slot.write(g).ok);
  const far=JSON.stringify({...save(g),savedAt:'far'}),near=JSON.stringify({...save(g),savedAt:'near'});
  for(const text of [far,near]) {
    storage.held.set(SAVE_KEY,text);
    assert.ok(slot.replace().ok);
    assert.ok(slot.write(g).ok);
  }
  const kept=backups(storage);
  assert.deepEqual(kept.map(b=>b.raw),[near,far]);
  assert.deepEqual(kept.map(b=>say.backupFileName(b.key)),['everwake-other-tab-save.json','everwake-other-tab-2-save.json']);
});

test('only the same game further on takes the place of this one unasked',()=>{
  const g=fresh(),here=glance(save(g));
  assert.ok(isLater(here,here));
  order(g,'cast');
  order(g,'sail',{to:mooring(g.world,'gulls')});
  const later=glance(save(g));
  assert.ok(isLater(here,later));
  assert.equal(isLater(later,here),false,'further back');
  assert.equal(isLater(here,{...later,seed:'another'}),false,'another world');
  assert.equal(isLater(here,null),false,'one that can’t be read');
});

test('another question waits until the one between two tabs is answered',async()=>{
  const part=()=>{
    const on={};
    return {on,open:false,classList:{toggle() {}},addEventListener(type,f) {on[type]=f;},replaceChildren() {},focus() {},
      showModal() {this.open=true;},close() {this.open=false;}};
  };
  const el=Object.fromEntries(['dialog','title','lines','confirm','cancel','exportFirst','message'].map(k=>[k,part()]));
  const panel=createConfirmPanel(el,{onExport() {}});
  const answers=[];
  const ask=(title,opts)=>panel.ask({title,lines:[],confirm:'Yes',cancel:'No'},opts).then(a=>answers.push([title,a]));
  const settled=()=>new Promise(r=>setTimeout(r));
  ask('tabs',{must:true});
  ask('import');
  await settled();
  assert.equal(el.title.textContent,'tabs');
  assert.deepEqual(answers,[],'nothing is answered for the player');
  el.confirm.on.click();
  await settled();
  assert.deepEqual(answers,[['tabs',true]]);
  assert.equal(el.title.textContent,'import');
  assert.ok(el.dialog.open);
  el.cancel.on.click();
  await settled();
  assert.deepEqual(answers.at(-1),['import',false]);
});

test('the question between two tabs says how far each has come',()=>{
  const g=fresh();
  const text=say.whichTab({here:glance(save(g)),there:glance(JSON.stringify({...save(g),savedAt:'2026-12-24T09:05:00Z'}))});
  assert.match(text.lines.join('\n'),/The other: turn \d+ · 0 of 6 chains · 0 nm · saved at .* 24 December/);
  assert.match(text.lines.join('\n'),/This one: turn \d+ · 0 of 6 chains · 0 nm\./);
  assert.equal(glance('{'),null);
  assert.doesNotMatch(say.whichTab({here:null,there:null}).lines.join(),/undefined|null/);
});

// ------------------------------------------------------------------ what the player reads

test('an import says what voyage the file holds and what it would replace',()=>{
  const g=landfall.shore(4,1),here=fresh();
  const text=say.confirmImport({current:gameSummary(here),incoming:gameSummary(g),notes:['A note.']});
  const all=text.lines.join('\n');
  assert.match(all,/Its voyage: 4 of 6 chains · tide 1 · [\d,]+ nm · [\d,]+ silver · Lantern Skiff\./);
  assert.match(all,/It also erases your voyage: 0 of 6 chains/);
  assert.match(all,/A note\./);
  assert.doesNotMatch(all,/Quiet|Surging/);
  const lost=say.importNews({aside:{error:'why'},surfaced:true}).join(' ');
  assert.match(lost,/Keep the file/);
  assert.doesNotMatch(lost,/put aside|download/i,'nothing is copied before the choice');
  assert.deepEqual(say.importNews({}),[]);
  assert.match(say.importNews({mended:['A change.']}).join(' '),/A change/);
  act(here,{type:'backToPass'});
  assert.equal(gameSummary(here).voyage.chains,0,'a ship waiting below counts too');
});

test('the Log says what the last save did',()=>{
  assert.equal(saveLine({state:'saved',turn:3}),whereKept());
  assert.match(whereKept(),/playtest/);
  assert.match(saveLine({state:'failed',error:'browser storage is full'}),/^Not saved: browser storage is full/);
  assert.match(say.hudSaveWarning({state:'elsewhere'}),/another tab/);
  const was={...reachAccess()};
  try {
    registerReach({...coast,createReachWorld:was.generate},null,was.voyage,was.shore,null,true);
    assert.doesNotMatch(whereKept(),/playtest|tab/i);
  } finally {registerReach({...coast,createReachWorld:was.generate},was.preview,was.voyage,was.shore,was.storage);}
});

// ------------------------------------------------------------------ real voyages, for good

const folder=new URL('./fixtures/reach/',import.meta.url);
test('every frozen voyage loads, plays on and saves again',()=>{
  const files=readdirSync(folder).filter(f=>f.endsWith('.json.gz'));
  assert.ok(files.length>=4);
  for(const file of files) {
    const text=gunzipSync(readFileSync(new URL(file,folder))).toString();
    const storage=store(text),slot=createSaveSlot(storage),r=slot.read();
    assert.equal(r.status,'ok',file+' '+r.error);
    assert.ok(!r.aside,file+' '+r.aside?.error);
    const {game}=r,{ship}=JSON.parse(text).zones.drownedReach;
    assert.equal(game.world.zoneId,'drownedReach',file);
    assert.equal(game.ship.chains,ship.chains,file);
    assert.deepEqual(game.ship.sites,ship.sites,file);
    assert.ok(game.ship.bank>=ship.bank,file);
    if(game.ship.battle) volley(game);
    else if(game.battle) act(game,{type:'battleBasic',kind:'endTurn'});
    else if(!game.scene && game.ship.raid===null && file.includes('harbour')) order(game,'cast');
    assert.ok(slot.write(game).ok,file);
  }
});

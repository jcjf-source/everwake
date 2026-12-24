/** Play random legal orders through the Reach and check the rules hold.
 * The other simulators follow a sensible captain. This one casts off in the
 * middle of a repair, cuts dives short, abandons escorts and swaps hulls.
 *
 *   node tools/sim/seaFuzz.mjs [--steps=400] [--runs=6] [--seed=name]
 *     [--ship] [--rules] [--stations] [save.json ...]
 *
 * Each named save is one starting point (`--samples` in fleet.mjs writes
 * a set). With none, every run starts at Lantern Isle. Between orders the
 * captain also forages, changes gear, relics and set-aside cards, and now
 * and then climbs the stair, plays on in the first land (perhaps falling
 * there) and comes back; --ship leaves all that out. After each order:
 *  - the save has to load, and to save again exactly as it was,
 *  - the loaded copy given the next order has to end in the same state,
 *  - a sea pass has to end on the hull, Wake, enemy and faults it forecast,
 *  - a sailed mile has to cost the hull and Wake the course showed,
 *  - an order shown as unavailable has to be refused and change nothing,
 *  - a wanderer has to have something to do, and the purse stay whole.
 * --rules also loads every third save in a game whose hulls, enemies and
 * clouds have changed: it has to be put right, never refused or put aside.
 * --stations starts on the older station rules. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { startAtHarbour } from '../previewReach.js';
import { createTurnSystem, setOut } from '../../src/core/game.js';
import { validateAction } from '../../src/core/actions.js';
import { createCombatReactions } from '../../src/systems/battleFlow.js';
import { slotOf } from '../../src/data/items.js';
import { parseSave, restoreGame, serializeGame } from '../../src/systems/persistence.js';
import { fleetOrders, moored, siteOrders, atYard } from '../../src/systems/fleet.js';
import { capacity, HULLS } from '../../src/data/shipyard.js';
import { CLOUD } from '../../src/bells/support.js';
import { questAt } from '../../src/data/islandQuests.js';
import { landPath, port } from '../../src/world/seaChart.js';
import { hexDistance, hexEquals, hexNeighbors } from '../../src/world/hex.js';
import { FOES, maxHull } from '../../src/systems/naval.js';
import { changeCourse, plan } from '../../src/ui/sailing.js';
import { resume, spoils } from '../../src/bells/encounter.js';
import { plot } from '../../src/bells/battle.js';
import { example } from '../../src/bells/example.js';
import { aboard, pick, shipCards } from '../../src/bells/cards.js';
import { MODS, MOUNTS, fittedDeck, modOwned, shipBook, sockets, stockOrder, validBuild } from '../../src/bells/armoury.js';
import { ALL, regular } from '../../src/bells/catalogue.js';
import { HULL_CARDS } from '../../src/bells/equipment.js';
import { ROLES } from '../../src/bells/roles.js';
import { roleProgress } from '../../src/bells/progression.js';
import { known } from '../../src/bells/rewards.js';
import { createRng, hashString } from '../../src/core/rng.js';
import { battleChoice, sceneChoice } from './policy.mjs';

const saveOf=g=>JSON.stringify(serializeGame(g,{savedAt:'fuzz'}));

/** Rebalance the game, as an update would. Returns the way back. */
function rebalance(rng) {
  const undo=[];
  const nudge=(row,key,by)=>{const old=row[key];undo.push(()=>{row[key]=old;});row[key]=Math.max(1,old+by);};
  const by=n=>Math.floor(rng.next()*(2*n+1))-n;
  for(const h of HULLS) {nudge(h,'health',by(6));nudge(h,'hold',by(5));if(h.slots<8) nudge(h,'slots',by(1));}
  for(const f of Object.values(FOES)) nudge(f,'hp',by(5));
  nudge(CLOUD,'mist',by(3));
  return ()=>undo.forEach(f=>f());
}

/** One captain's random voyage. Throws with the trail on the first fault.
 * `roam` adds the wanderer's own actions and trips up the stair. */
export function voyage(game,{steps=400,seed='sea',fork=3,roam=false,rules=false}={}) {
  const rng=createRng(hashString(String(seed)));
  const some=list=>list[Math.floor(rng.next()*list.length)];
  const odds=p=>rng.next()<p;
  const turns=createTurnSystem({reactions:createCombatReactions()});
  const trail=[],seen={};
  let count=0,checks=0;
  const fail=why=>{throw Error(why+' · '+game.ship?.note+'\n'+trail.slice(-9).map(a=>JSON.stringify(a)).join('\n'));};
  const reload=()=>{
    const data=serializeGame(game,{savedAt:'fuzz'});
    const r=restoreGame(JSON.parse(JSON.stringify(data)),{makeWorld:()=>game.world,inactiveZone:game.inactiveZone});
    if(!r.ok) fail('The save was refused: '+r.error);
    if(saveOf(r.game)!==JSON.stringify(data)) fail('The save came back different');
    return r.game;
  };
  // The same save, opened after an update.
  function updated() {
    const data=JSON.parse(saveOf(game)),back=rebalance(rng);
    try {
      const at={makeWorld:()=>game.world,inactiveZone:game.inactiveZone,mend:true};
      const r=restoreGame(data,at);
      if(!r.ok) fail('An update locked the save: '+r.error);
      if(r.mended) seen.mended=(seen.mended??0)+1;
      const again=restoreGame(JSON.parse(saveOf(r.game)),{makeWorld:()=>game.world,inactiveZone:r.game.inactiveZone});
      if(!again.ok) fail('A save put right was refused: '+again.error);
    } finally {back();}
  }
  let copy=null;
  function act(a) {
    trail.push(a);
    const key=a.type==='fleet'?a.id.split('.').slice(0,2).join('.').replace(/\d+$/,'#'):a.kind??a.type;
    seen[key]=(seen[key]??0)+1;
    const r=turns.perform(game,a);
    if(!r.ok) fail('Refused '+JSON.stringify([a,r.reason,r.error]));
    if(copy) {
      const twin=turns.perform(copy,a);
      if(!twin.ok || saveOf(copy)!==saveOf(game)) fail('The loaded copy played on differently');
    }
    const s=game.ship;
    if(s) {
      for(const k of ['bank','cargo','pearls','wake','hull','repairs']) if(!Number.isInteger(s[k]??0) || s[k]<0) fail('Bad '+k+' '+s[k]);
      if(s.cargo>capacity(s) || s.hull>maxHull(s)) fail('Over the limit');
    }
    // A mile or a footstep changes little. Check one in five of them.
    const step=a.type==='move' || a.id==='sailStep';
    count+=step?.2:1;
    copy=null;
    if(step && !odds(.2) && !s?.battle && !s?.convoy) return;
    const next=reload();
    if(++checks%fork===0) copy=next;
    if(rules && checks%3===0) updated();
  }
  const fleet=(id,more)=>act({type:'fleet',id,...more});

  function pass() {
    const s=game.ship,b=s.battle,ctx=resume(s);
    const order=(id,detail)=>fleet('bells.'+id,{detail:{seed:b.seed,round:b.round,...detail}});
    if(ctx.state.outcome==='won') {
      const {options,gear}=spoils(s,ctx),bank=s.bank;
      const mode=some(['learn','bring','silver',...(gear?['gear']:[])]);
      return order('claim',mode==='silver'?{mode}:{mode,id:mode==='gear'?gear.id:some(options)});
    }
    if(odds(.02)) return order('flee');
    const {state,rig}=ctx;
    if(!state.deck.traded && odds(.15)) return order('trade',{card:some(state.deck.hand)});
    let best=null;
    if(odds(.65)) best=plot(state,example(state,rig),rig);
    for(let i=0;!best && i<30;i++) {
      const pool=[...state.deck.hand.map(pick),...shipCards(state).map(aboard)];
      const slots=[0,1,2,3].map(()=>odds(.75)?pool.splice(Math.floor(rng.next()*pool.length),1)[0]??null:null);
      const left=pool.filter(c=>c.card);
      const p=plot(state,{slots,keep:left.length && odds(.4)?some(left).card:null},rig);
      if(p && !p.reason) best=p;
    }
    if(!best) best=plot(state,{slots:[null,null,null,null],keep:null},rig);
    const {next}=best,hull=s.hull,foe=b.hp,kills=s.kills,losses=s.losses;
    if(hull+best.heal-best.taken!==next.hp && next.hp) fail('Take and repair do not add up');
    if(foe-best.dealt+best.growth+best.regrown!==next.foe) fail('Deal does not add up');
    order('play',{slots:best.order.slots.map(c=>c?.ship??c?.card??null),keep:best.order.keep});
    if(next.outcome==='lost') {
      if(s.battle || s.losses!==losses+1 || s.shore!=='harbour') fail('Sank on the forecast, not at sea');
    } else if(next.outcome==='dived') {
      if(s.battle || !s.surfaced || s.hull!==next.hp || s.hull<1 || s.losses!==losses || s.kills!==kills) fail('The Leviathan broke its forecast');
      seen[s.surfaced]=(seen[s.surfaced]??0)+1;
    } else if(s.hull!==next.hp || s.wake!==next.wake || s.battle.hp!==next.foe ||
      ['helm','guns','bow'].some((id,i)=>s.damage[i]!==next.faults.includes(id)) || s.kills!==kills) fail('The pass broke its forecast');
  }
  function sail() {
    const s=game.ship,w=game.world;
    const marks=w.chart.marks.filter(m=>m.sea<=s.chains && !s.taken.includes(m.id));
    const ports=w.islands.filter(p=>p.id==='harbour' || s.taken.includes(p.id));
    const near=marks.filter(m=>hexDistance(m.at,s.at)<30);
    const to=odds(.3)?some(ports).landing.water:some(near.length && odds(.8)?near:marks)?.at;
    let p=to && plan(game,to);
    if(!p) return false;
    if(p.water.other && odds(.4)) p=changeCourse(game,p)??p;
    const last=1+Math.floor(rng.next()*p.path.length),hull=s.hull,losses=s.losses;
    for(const [i,at] of p.path.entries()) {
      fleet('sailStep',{to:at,destination:p.destination});
      if(s.battle || s.shore || i+1===last && last<p.path.length*.7) break;
      if(i+1===p.stopIn) break;
    }
    if(s.shore) {
      if(!p.foundered || s.losses!==losses+1) fail('Lost the ship on a safe course');
    } else if(hexEquals(s.at,p.path[p.stopIn-1])) {
      if(s.hull!==hull-p.water.harm || s.wake!==p.arrival.wake || s.storm!==p.arrival.storm) fail('The passage broke its forecast');
      if(!!s.battle!==!!p.intercept) fail('The interception broke its forecast');
    } else if(s.battle) fail('An unannounced interception');
    return true;
  }
  function walk() {
    const s=game.ship,w=game.world;
    const goals=siteOrders(game).map(t=>t.at);
    const q=questAt(s.shore);
    if(q) goals.push(w.chart.inland[s.shore].at);
    goals.push(port(w,s.shore).landing.land);
    const path=landPath(game,some(goals));
    if(!path) fail('No way across the island');
    for(const to of path.slice(1)) act({type:'move',to});
  }
  function yard() {
    const s=game.ship;
    if(!s.bells) return false;
    if(odds(.4)) {
      const item=stockOrder(s,some([...MOUNTS,...MODS]).id);
      if(!item || item.locked || item.price>s.bank) return false;
      fleet('bells.buy',{detail:{id:item.id,price:item.price}});
      return true;
    }
    const log=shipBook(s),cards=ALL.filter(c=>regular(c.id) && known(log,c.id)).map(c=>c.id);
    const base=fittedDeck(s),build={...base,cards:base.cards.map(id=>odds(.4)?some(cards):id),
      mods:MODS.filter(m=>modOwned(s,m) && odds(.6)).map(m=>m.id).slice(0,sockets(s))};
    const legends=ALL.filter(c=>c.rarity==='legendary' && known(log,c.id));
    build.legend=legends.length && odds(.7)?some(legends).id:null;
    if(odds(.4)) build.tuned=some(HULL_CARDS[s.hullId].cards).id;
    const role=some(ROLES[s.hullId]),training=roleProgress(s,role);
    if(build.tuned && training.available && odds(.5) && s.bank>=training.cost) {
      build.role=role.id;
      build.post=training.veteran && odds(.5)?role.veteran:role.post;
    }
    delete build.price;
    if(build.role) {const {cost}=roleProgress(s,ROLES[s.hullId].find(r=>r.id===build.role));if(cost) build.price=cost;}
    if((build.price??0)>s.bank || !validBuild(s,build,s.hullId,true)) return false;
    fleet('bells.outfit',{detail:build});
    return true;
  }
  /** Something a wanderer might press. Refused, it has to change nothing. */
  function forage() {
    const p=game.player,items=Object.keys(p.inventory.items);
    const near=[p.position,...hexNeighbors(p.position)];
    const cards=[...new Set([...(p.deck?.techniques??[]),...(p.deck?.aside??[]),'slash','guard','brace'])];
    const at=type=>()=>({type,at:some(near)});
    const wait={type:'wait'};
    const a=some([
      ...['gather','interact','probe','secureInsight','recoverRemains','searchLead'].map(at),()=>wait,
      ()=>items.length?{type:'use',item:some(items)}:wait,
      ()=>{const gear=items.filter(slotOf);return gear.length?{type:'equip',item:some(gear)}:wait;},
      ()=>({type:'unequip',slot:some(['weapon','armour','offhand','charm','tool'])}),
      ()=>{
        const index=Math.floor(rng.next()*(p.relics?.length??0)),r=p.relics?.[index];
        return r?{type:'slotRelic',index,relic:r.id,slotted:!r.slotted}:wait;
      },
      ()=>({type:'setAside',card:some(cards),aside:odds(.6)}),
      ()=>{const index=Math.floor(rng.next()*(p.pouch?.length??0)),c=p.pouch?.[index];return c?{type:'dropCard',index,card:c.id}:wait;},
      ()=>({type:'move',to:some(near)}),
      ...['return','camp','enterHarbour','stairStep','interiorLeave'].map(type=>()=>({type})),
    ])();
    if(validateAction(game,a).ok) return act(a);
    const before=saveOf(game);
    if(turns.perform(game,a).ok || saveOf(game)!==before) fail('A refused action changed the game '+JSON.stringify(a));
  }
  const busy=()=>game.expedition.status==='active' && (game.battle || game.scene && game.scene.id!=='stairDescent');
  /** Down the stair, or false where it can't be reached: inside a cave, or
   * an enemy on the step. */
  function descend() {
    for(let n=0;n<400 && busy();n++) act(game.battle?battleChoice(game,{spend:'free'}):sceneChoice(game,{picks:'rarest'}));
    copy=null; // (what follows is done to this game directly)
    if(game.expedition.status!=='active') {
      seen.ended=(seen.ended??0)+1;
      const r=setOut(game,{});
      if(!r.ok) fail('Could not set out: '+r.reason);
    }
    if(game.interior) return false;
    // Stand in for the walk back across the land.
    const {pass}=game.world;
    game.player.position={...pass.foot};
    if(game.enemies.at(pass.foot)) return false;
    if(game.scene?.id!=='stairDescent') act({type:'interact',at:pass.at});
    while(validateAction(game,{type:'stairStep'}).ok) act({type:'stairStep'});
    act({type:'enterHarbour'});
    return true;
  }
  /** Up the stair, a few turns in the first land, and down again. */
  function climb() {
    const before=JSON.stringify(game.ship);
    act({type:'backToPass'});
    for(let n=Math.floor(rng.next()*14);n>0 && !busy() && game.expedition.status==='active';n--) forage();
    if(!descend()) return false;
    if(JSON.stringify(game.ship)!==before) fail('The ship changed while its captain was away');
    return true;
  }
  // A save from the first land starts with the way down.
  if(!game.world.harbour && !descend()) fail('No way down from this save');
  while(count<steps) {
    const s=game.ship;
    if(roam && odds(.12)) {forage();continue;}
    if(roam && s?.shore==='harbour' && !game.battle && !game.scene && !s.battle && odds(.06) && validateAction(game,{type:'backToPass'}).ok) {
      if(!climb()) break;
      continue;
    }
    if(roam && s && !s.bells && odds(.01) && validateAction(game,{type:'fleet',id:'bells.join'}).ok) {fleet('bells.join');continue;}
    if(game.battle) {
      // An enemy with a hold on the captain refuses this one, and rightly.
      const flee={type:'battleBasic',kind:'flee'};
      act(odds(.015) && validateAction(game,flee).ok?flee:battleChoice(game,{spend:'free'}));
      continue;
    }
    if(game.scene) {act(sceneChoice(game,{picks:'rarest'}));continue;}
    if(s?.battle?.bells) {pass();continue;}
    const all=fleetOrders(game),ready=all.filter(o=>!o.disabled);
    if(!ready.length && !(s && s.shore)) fail('Nothing to do');
    const no=all.filter(o=>o.disabled);
    if(no.length && odds(.2)) {
      const before=saveOf(game),a={type:'fleet',id:some(no).id};
      if(turns.perform(game,a).ok || saveOf(game)!==before) fail('Accepted a disabled order '+a.id);
    }
    if(s && !s.shore && !s.dive && !s.battle && odds(.5) && sail()) continue;
    if(s?.shore && s.shore!=='harbour' && !s.below && odds(.55)) {walk();continue;}
    if(s && atYard(game) && odds(.3) && yard()) continue;
    if(s?.shore==='harbour' && !moored(game)) {
      const path=landPath(game,port(game.world,'harbour').landing.land);
      if(path?.length>1) {for(const to of path.slice(1)) act({type:'move',to});continue;}
    }
    // Rare orders end a voyage. The yard's long menus crowd out the sea.
    const weight=o=>/^(tow|abandon|withdraw|dive\.cut|below\.(leave|restart))/.test(o.id)?.02:
      /^(swap|hone|cut|etch|passage|pilot|bounty|prow|banner|mate|ashore)/.test(o.id)?.06:
      /^(part|raise|train|hull|carve|party|season)/.test(o.id)?.25:
      /^(mark|site|quest|answer|defend|boss|below|cast|escort|land|swear|claim|dive)/.test(o.id)?5:1;
    let roll=rng.next()*ready.reduce((n,o)=>n+weight(o),0);
    const order=ready.find(o=>(roll-=weight(o))<=0)??ready.at(-1);
    fleet(order.id);
  }
  return {checks,seen,ship:game.ship};
}

if(import.meta.url===pathToFileURL(process.argv[1]??'').href) {
  const option=(name,def)=>process.argv.find(a=>a.startsWith('--'+name+'='))?.split('=')[1]??def;
  const roam=!process.argv.includes('--ship'),rules=process.argv.includes('--rules');
  const steps=Number(option('steps',400)),runs=Number(option('runs',6)),seed=option('seed','sea');
  const files=process.argv.slice(2).filter(a=>!a.startsWith('--'));
  const total={},faults=new Map();
  let checks=0;
  const world={};
  for(const file of files.length?files:['']) for(let i=0;i<runs;i++) {
    let game;
    if(file) {
      const raw=readFileSync(file),text=file.endsWith('.gz')?gunzipSync(raw).toString():raw.toString();
      const r=parseSave(text,world.w && world.file===file?{makeWorld:(...a)=>world.w,inactiveZone:world.z}:{mend:true});
      if(!r.ok) throw Error(file+' '+r.error);
      game=r.game;
    } else {
      game=startAtHarbour(seed+i);
      const turns=createTurnSystem();
      turns.perform(game,{type:'fleet',id:'commission'});
      if(!process.argv.includes('--stations')) turns.perform(game,{type:'fleet',id:'bells.join'});
    }
    try {
      const {checks:n,seen}=voyage(game,{steps,roam,rules,seed:[seed,file,i].join('/')});
      checks+=n;
      for(const [k,times] of Object.entries(seen)) total[k]=(total[k]??0)+times;
    } catch(e) {
      const key=e.message.split(' · ')[0].slice(0,90);
      if(!faults.has(key)) faults.set(key,[0,file+' run '+i+'\n'+e.stack.split('\n').slice(0,14).join('\n')]);
      faults.get(key)[0]++;
    }
  }
  console.log(checks,'saves checked',JSON.stringify(total));
  for(const [n,text] of faults.values()) console.log('\nFAULT ×'+n,text);
  if(faults.size) process.exitCode=1;
}

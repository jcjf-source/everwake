import { watchEffects } from './support.js';
import { phaseCeiling, phaseOf, threshold } from './rivals.js';
import { warning, countered, followUp } from './tactics.js';
import { boardReach, boardReady, PARTY_IDS } from './boarding.js';
import { gearFields, sourceFor } from './equipment.js';
import { pack } from './loadouts.js';
import { comboTracker, grantsGuard } from './combos.js';
import { INDEX, signatureFor, legendary } from './catalogue.js';
import { HULLS } from '../data/hulls.js';
import { COAST, DRIFTWOOD, GLASS, CINDER, VERDIGRIS, MOURNING, ECHO, TOLL,
  reefCover, shelterSide, raftUp, timberLoss, regrowth, tollDue } from '../data/seaRules.js';
import { deployment, crewFor, limitFor, storm, quiet } from './crossing.js';
import { angle, DEG, distance, helm } from './geometry.js';
import { BELLS, CREW, FAULT, STATIONS, commands, shipCards, nextOpen, place } from './cards.js';
import { deal, endTurn, kind } from './deck.js';
import { leg, aim, brig, collision, corsair, inside, passage, pursuit, threat } from './navigation.js';
import { cardPass } from './cardPass.js';
import { autoStart } from './autoSail.js';

export const HULL=36, ENEMY=46, CHASE=270, BOW_HIT=6;
export function start({level=1,...setup}={},poses={player:brig(),enemy:corsair()}) {
  if(setup.signature && !signatureFor(setup.signature,setup.hullId) || setup.legend && !legendary(setup.legend))
    throw Error('Incompatible ship cards');
  const fleet=setup.sea!=null;
  const ship=fleet?deployment(setup):{};
  const deck=deal(fleet?pack(setup):setup);
  if(!fleet && deck.cards.some(k=>!INDEX[kind(k)] || sourceFor(INDEX[kind(k)])) ||
    deck.cards.some(k=>INDEX[kind(k)]?.rarity==='signature' && !signatureFor(kind(k),setup.hullId)) ||
    deck.cards.filter(k=>legendary(kind(k))).length>1 ||
    deck.cards.filter(k=>signatureFor(kind(k),setup.hullId)).length>1) throw Error('Incompatible ship cards');
  return {
    mode:'bells',round:1,...(setup.cardOrders?autoStart(poses):poses),hp:31,foe:ENEMY+6*(level-1),
    deck,level,maxFoe:ENEMY+6*(level-1),
    wake:42,faults:['guns'],outcome:null,
    ...ship,...gearFields(setup),
    ...(setup.cardOrders?{cardOrders:true}:{}),
    ...(setup.signature===undefined?{}:{signature:setup.signature}),
    ...(setup.legend?{legend:setup.legend}:{}),
  };
}

function validate(state,order) {
  if(!state || state.outcome || !order || typeof order!=='object' || 'course' in order ||
     !Array.isArray(order.slots) || order.slots.length!==4) return false;
  const available=new Set(state.deck.hand),ship=new Set(shipCards(state));
  let boarding=false;
  if(order.keep!=null && !available.delete(order.keep)) return false;
  for(const slot of order.slots) {
    if(slot===null) continue;
    if(!slot || typeof slot!=='object') return false;
    if(slot.ship!==undefined) {
      if(slot.card!==undefined || slot.id!==slot.ship || !ship.delete(slot.id)) return false;
      if(PARTY_IDS.includes(slot.id)) {
        if(boarding) return false;
        boarding=true;
      }
    } else if(!available.delete(slot.card) || kind(slot.card)!==slot.id) return false;
  }
  return true;
}

// Assign crew and resolve repairs in bell order. A furnace blast may
// disable a gun before the next card needs it.
function watch(state,hands,shots) {
  const faults=new Set(state.faults);
  let used=0,hp=state.hp,trim=0,at=state.player,away=null;
  return (item,index,cmd,target,holding)=>{
    const id=item?.id;
    const e={index,t:(index+1)/4,id,item,cmd,error:'',crew:'',fixed:[],heal:0,target};
    if(cmd) {
      e.crew=hands.slice(used,used+cmd.cost).padEnd(cmd.cost,'?');
      used+=cmd.cost;
      if(used>hands.length) e.error='Need '+(used-hands.length)+' more crew';
      else if(away && cmd.station===away) e.error=STATIONS[away]+' crew away · fire before boarding';
      else if(cmd.bend && faults.has('helm')) e.error='Jammed helm · repair first';
      else if(faults.has(cmd.station) && !(cmd.station==='guns' && state.fit?.gear.chainmail)) e.error=FAULT[cmd.station]+' '+STATIONS[cmd.station].toLowerCase()+' · repair first';
      else if(id==='patch' && !faults.size) e.error='All stations repaired';
      else if(cmd.fix) {
        e.fixed=Object.keys(STATIONS).filter(id=>faults.has(id)).slice(0,cmd.fix);
        e.fixed.forEach(s=>faults.delete(s));
        e.heal=Math.min((state.maxHull??HULL)-hp,cmd.heal);
        hp+=e.heal;
      }
    }
    const move=leg(e.error?null:cmd,trim);
    trim=move.trim;
    if(!state.cardOrders) at=helm(at,move.bend,move.run)(1);
    if(cmd?.board && !e.error) {
      if(holding) e.error='Enemy broke off · recall boarders';
      else if(state.cardOrders) {
        if(!boardReady(state,shots)) e.error='Land a weapon hit before boarding';
      } else {
        const reach=boardReach(state);
        e.gap=Math.ceil(distance(at,target));
        if(e.gap>reach) e.error=e.gap+' m apart · board within '+reach+' m';
      }
      if(!e.error) away=cmd.station;
    }
    return {e:{...e,at,bend:move.bend,turn:move.bend,run:move.run,hp,used},faults};
  };
}

// A single deterministic forecast feeds the cards, map, playback and
// committed state. Plotting never spends a card or advances the enemy.
export function plot(state,order,rig) {
  if(!validate(state,order) || state.voyage && !state.campaign && Object.values(rig).filter(Boolean).length>limitFor(state)) return null;
  const {sea,round}=state,hull=HULLS[state.hullId];
  const kit=commands(rig,state);
  const hands=hull?crewFor(state):CREW;
  const shots=[],events=[];
  const assign=watch(state,hands,shots);
  const route=state.cardOrders?null:pursuit(state);
  if(!state.cardOrders && !route) return null;
  const windup=warning(state,phaseOf(state));
  const marks=state.rival?.strike && followUp(state);
  const combos=comboTracker(state);
  const watchKit=state.fit && watchEffects(state,combos.carry);
  // The surfacing (systems/surfacing.js) ends after a few turns, and neither side goes down in it.
  const {hold=0}=state;
  const floor=Math.max(hold?1:0,threshold(state));
  let bonus=state.carry?.bonus??0,guard=(hull?.guard??0)+(state.carry?.guard??0);
  if(round===1 && state.fit) guard+=state.fit.guard;
  let wind=0,wake=state.wake,foe=state.foe,breaches=0,echo=0;
  let stilled=false,absorbed=null,cover=0,turned=false,boarding=null,thorns=0;
  const trait=state.rival?.trait;
  for(const [index,item] of order.slots.entries()) {
    const startingGuard=guard;
    const c=combos.before(kit[item?.id],index,wake,guard);
    const {e,faults}=assign(item,index,c,route?.((index+1)/4),foe<=floor);
    events.push(e);
    e.before=bonus;
    if(!e.error && c) {
      if(!state.cardOrders && sea===COAST && c.bend && !turned) {
        turned=true;
        if((c.bend<0?'left':'right')===shelterSide(round)) {
          cover=reefCover(quiet(state));
          guard+=cover;
        }
      }
      if(c.board) {
        boarding=e;
        e.dealt=Math.min(foe-floor,c.harm);
        foe-=e.dealt;
        e.sunk=foe===0;
        if(floor && foe===floor) e.phaseBreak=true;
      } else if(c.power && foe>floor) {
        const shot=state.cardOrders?{hits:true,rake:bonus>0,damage:c.power+bonus,miss:''}:aim(e.at,e.target,c,bonus);
        if(shot.hits && c.station==='bow') {
          if(shot.rake) shot.damage+=(hull?.precision??0)+(c.stern??0);
          wake=Math.max(0,wake-(hull?.drain??0));
          if(sea===GLASS) stilled=true;
        }
        if(shot.hits && marks) wake=marks.hit(e,shot,wake);
        if(shot.hits && watchKit) ({guard,wake}=watchKit.firing(e,shot,wake,guard,foe,faults));
        if(shot.hits && sea===DRIFTWOOD && absorbed==null && raftUp(round,quiet(state))) {
          absorbed=timberLoss(shot.damage);
          if(state.fit?.mods.plating) e.raft=absorbed;
          shot.damage-=absorbed;
        }
        if(e.id==='guns' && sea===CINDER && !storm(state)) {
          e.flood=true;
          faults.add('guns');
        }
        e.shot=shot;
        e.dealt=Math.min(foe-floor,shot.damage);
        foe-=e.dealt;
        e.sunk=foe===0;
        if(floor && foe===floor) e.phaseBreak=true;
        if(trait?.thorns && !shot.rake && foe>floor) thorns+=trait.thorns;
        shots.push(e);
        if(shot.hits) {
          bonus=c.hit?.bonus??0;
          guard+=c.hit?.guard??0;
        }
      } else if(c.power) {
        e.cancelled=true;
      }
      bonus+=c.bonus||0;
      wind+=c.shield||0;
      guard+=c.guard||0;
      if(state.cardOrders && sea===COAST && !cover && grantsGuard(e)) {
        cover=reefCover(quiet(state));
        guard+=cover;
        e.cover=cover;
      }
      e.echo=sea===GLASS && !stilled && c.noise>0?ECHO:0;
      if(!e.cancelled) {
        wake=Math.max(0,wake+(c.noise||0)+e.echo);
        echo+=e.echo;
      }
      if(watchKit) ({guard,wake,bonus}=watchKit.bell(e,guard,wake,bonus,faults));
      if(wake>=100) {
        if(state.fit?.still) wake=99;
        else {breaches++;wake=28;e.breach=true;}
      }
    }
    combos.after(e);
    if(state.cardOrders) e.guardGain=guard-startingGuard;
    guard+=wind;
    Object.assign(e,{wake,foe,guard,bonus,faults:Object.keys(STATIONS).filter(id=>faults.has(id))});
  }
  // Card combat is settled before plotting either ship. The renderer
  // gets a real voyage for every sequence, including a free preview.
  const {sail,enemy,incoming}=route?
    {sail:passage(state.player,events),enemy:route,incoming:threat(state,route)}:cardPass(state,events);
  const end=sail(1);
  const contact=route?collision(sail,enemy):null;
  const last=events[3];
  const dealt=state.foe-foe;
  const transition=!!floor && foe===floor;
  const growth=foe && !transition && sea===VERDIGRIS?
    regrowth(last.faults.length,phaseCeiling(state)-foe):0;
  // The vines and the hydra share the ceiling of the present phase.
  const regrown=foe && !transition && trait?.regrow && shots.filter(e=>e.dealt).length<trait.hits?
    Math.min(trait.regrow,phaseCeiling(state)-foe-growth):0;
  foe+=growth+regrown;
  const ringing=!!foe && sea===MOURNING && tollDue(round,wake);
  const toll=ringing && last.used>=hands.length?TOLL:0;
  const cut=!!boarding?.cmd.suppress;
  // Card fights can only stop a strike on the turn it falls. Cutting the
  // stays still silences the ordinary attack during the warning.
  const interrupted=!!foe && !transition && !!windup && (windup.ready || !state.cardOrders) && (cut || countered(windup,{events,shots,wake,breaches}));
  if(interrupted && state.fit?.mods.dirge) {
    combos.carry.bonus=(combos.carry.bonus??0)+8;
    combos.carry.assist=(combos.carry.assist??0)+1;
    (last.salvage??=[]).push('dirge');
  }
  const stopped=cut || !!windup?.ready && interrupted;
  const danger=state.cardOrders?!!foe && !transition && !stopped:inside(incoming,end);
  const chase=!state.cardOrders && !stopped && !danger && distance(end,incoming.at)<=(state.reach??CHASE);
  const blast=!foe || transition || stopped?0:danger?incoming.power:chase?state.bow??BOW_HIT:0;
  if(watchKit) guard=watchKit.protect(blast,danger,guard,last.faults);
  const drag=state.campaign && foe?Math.max(0,round-12):0;
  const hurt=Math.max(0,blast-guard),loss=hurt+toll+9*breaches+drag+thorns;
  const faults=last.faults.slice();
  const damage=hurt && danger?incoming.station:null;
  if(damage && !faults.includes(damage)) faults.push(damage);
  const {heal:extra,taken:struck}=watchKit?.finish(last.hp,loss,faults)??{heal:0,taken:loss};
  const taken=hold?Math.min(struck,last.hp+extra-1):struck;
  const hp=Math.max(0,last.hp+extra-taken);
  const outcome=hp===0?'lost':!foe?'won':hold && round>=hold?'dived':null;
  const next={...state,round:state.round+1,player:end,enemy:incoming.at,hp,foe,wake,faults,outcome,
    deck:outcome?state.deck:endTurn(state.deck,order)};
  if(watchKit) {
    next.used=watchKit.used;
    if(struck<loss) next.saved=true;
    if(state.tender) {
      const danger=foe && !transition && !stopped && guard<3 && last.used>=hands.length;
      next.tender={...state.tender,hp:Math.max(0,state.tender.hp-(danger?state.tender.harm:0))};
    }
  }
  if(Object.keys(combos.carry).length) next.carry=combos.carry;
  else delete next.carry;
  if(windup && !windup.ready && !interrupted && !transition && !outcome) next.primed=true;
  else delete next.primed;
  if(marks?.next && !transition && !outcome) next.mark=marks.next;
  else delete next.mark;
  if(boarding) next.boarded=true;
  const invalid=events.find(e=>e.error);
  const trapped=!state.cardOrders && !outcome && !invalid && contact===null && distance(end,incoming.at)<400 && !pursuit(next);
  const reason=invalid?BELLS[invalid.index]+' · '+invalid.error:contact!==null?'Hull collision · move a turn card':
    trapped?'No room for the next pass · change a card':'';
  return {state,order,rig,sail,enemy,events,end,shots,incoming,next,kit,
    collision:contact,trapped,reason,danger,chase,damage,blast,hurt,taken,guard,breach:breaches>0,breaches,echo,
    hands,toll,drag,thorns,ringing,growth,regrown,stilled,absorbed,cover,windup,interrupted,stopped,boarding,autoGuard:guard-last.guard,
    sunk:!foe,dealt,heal:last.hp+extra-state.hp,used:last.used,transition,calls:watchKit?.calls??[],
    length:events.reduce((n,e)=>n+e.run,0),turn:Math.round(angle(end.h-state.player.h)/DEG)};
}

export function resolve(state,order,rig) {
  const p=plot(state,order,rig);
  return p && !p.reason?p.next:null;
}

// A tap takes the next empty bell. For a weapon, prefer the first open
// bell that actually connects. A deliberate drop always picks its own
// bell. A boarding party needs a clear crossing with its station free.
// Inspection and play both use the same choice.
export function suggest(p,item,drop) {
  const {state,order,rig,focus=0}=p;
  const start=drop??nextOpen(order,focus);
  if(start<0) return null;
  let first;
  for(let n=0;n<4;n++) {
    const i=(start+n)%4;
    if(n && order.slots[i]) continue;
    const next=place(order,i,item);
    const trial=plot(state,next.order,rig);
    if(!trial) return null;
    trial.focus=i;
    const option={...next,trial};
    if(!first) first=option;
    const card=p.kit[item.id];
    if(state.cardOrders || drop!==undefined || !card.board && !card.power) return option;
    if(!trial.reason && (card.board || trial.events[i].shot?.hits)) return option;
  }
  return first;
}

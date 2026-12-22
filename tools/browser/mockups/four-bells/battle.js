import { angle, clamp, DEG, distance } from '../sea-duel/courses.js';
import { BELLS, CREW, FAULT, STATIONS, commands } from './cards.js';
import { deal, endTurn, kind } from './deck.js';
import { STEER, STRIDE, aim, brig, collision, corsair, inside, passage, pursuit, threat } from './navigation.js';

export const HULL=36, ENEMY=46, CHASE=270;
export const start=({level=1,...setup}={})=>({
  mode:'bells',round:1,player:brig(),enemy:corsair(),hp:31,foe:ENEMY+6*(level-1),
  deck:deal(setup),level,maxFoe:ENEMY+6*(level-1),
  wake:42,faults:['guns'],outcome:null,
});

function validate(state,order,limit) {
  if(!state || state.outcome || !order || !Number.isInteger(order.course) ||
     Math.abs(order.course)>limit || !Array.isArray(order.slots) || order.slots.length!==4) return false;
  const available=new Set(state.deck.hand);
  if(order.keep!=null && !available.delete(order.keep)) return false;
  let fired=false;
  for(const slot of order.slots) {
    if(slot===null) continue;
    if(!slot || typeof slot!=='object') return false;
    if(slot.id==='patch' && !slot.card && Object.hasOwn(STATIONS,slot.station)) continue;
    if(slot.id==='iron' && !slot.card && !fired) {fired=true;continue;}
    if(!available.delete(slot.card) || kind(slot.card)!==slot.id) return false;
  }
  return true;
}

function assignments(state,order,kit,limit) {
  const faults=new Set(state.faults);
  let used=0,hp=state.hp,trim=0;
  return order.slots.map((item,index)=>{
    const id=item?.id,cmd=kit[id];
    const event={index,t:(index+1)/4,id,item,cmd,error:'',crew:'',fixed:[],heal:0};
    if(cmd) {
      event.crew=CREW.slice(used,used+cmd.cost).padEnd(cmd.cost,'?');
      used+=cmd.cost;
      const station=cmd.station;
      if(used>CREW.length) event.error='Need '+(used-CREW.length)+' more crew';
      else if(faults.has(station)) event.error=FAULT[station]+' '+STATIONS[station].toLowerCase()+' · repair first';
      else if(id==='patch' && !faults.has(item.station)) event.error=STATIONS[item.station]+' already sound';
      else {
        if(cmd.fix) {
          event.fixed=id==='patch'?[item.station]:[...faults].slice(0,cmd.fix);
          event.fixed.forEach(s=>faults.delete(s));
          event.heal=Math.min(HULL-hp,cmd.heal);
          hp+=event.heal;
        }
        trim+=cmd.extra||0;
      }
    }
    const helm=faults.has('helm')?15:limit;
    const turn=event.error?0:cmd?.bend||0;
    const bend=clamp(order.course,-helm,helm)/4+turn;
    return {...event,bend,turn,limit:helm,run:clamp(STRIDE+trim,18,72),hp,faults:[...faults],used};
  });
}

// A single deterministic forecast feeds the cards, map, playback and
// committed state. Plotting never spends a card or advances the enemy.
export function plot(state,order,rig) {
  const limit=STEER(rig);
  if(!validate(state,order,limit)) return null;
  const kit=commands(rig);
  const events=assignments(state,order,kit,limit);
  const sail=passage(state.player,events),enemy=pursuit(state);
  if(!enemy) return null;
  const incoming=threat(state,enemy);
  const end=sail(1);
  const contact=collision(sail,enemy);
  let bonus=0,guard=0,wake=state.wake,foe=state.foe,breach=false;
  const shots=[];
  for(const e of events) {
    e.at=sail(e.t);
    e.target=enemy(e.t);
    e.before=bonus;
    const c=e.cmd;
    if(!e.error && c) {
      if(c.power && foe>0) {
        const shot=aim(e.at,e.target,e.id,c,bonus);
        e.shot=shot;
        e.dealt=Math.min(foe,shot.damage);
        foe-=e.dealt;
        e.sunk=foe===0;
        shots.push(e);
        if(shot.hits) bonus=0;
      } else if(c.power) {
        e.cancelled=true;
      }
      bonus+=c.bonus||0;
      guard+=c.guard||0;
      if(!e.cancelled) wake=Math.max(0,wake+(c.noise||0));
      if(wake>=100) {breach=true;wake=28;e.breach=true;}
    }
    Object.assign(e,{wake,foe,guard});
  }
  const last=events[3];
  const danger=inside(incoming,end);
  const chase=!danger && distance(end,incoming.at)<=CHASE;
  const blast=!foe?0:danger?incoming.power:chase?3:0;
  const hurt=Math.max(0,blast-guard),taken=hurt+(breach?9:0);
  const hp=Math.max(0,last.hp-taken);
  const faults=last.faults.slice();
  const damage=hurt && danger?incoming.station:null;
  if(damage && !faults.includes(damage)) faults.push(damage);
  const outcome=hp===0?'lost':!foe?'won':null;
  const next={...state,round:state.round+1,player:end,enemy:incoming.at,hp,foe,wake,faults,outcome,
    deck:outcome?state.deck:endTurn(state.deck,order)};
  const invalid=events.find(e=>e.error);
  const trapped=!outcome && !invalid && contact===null && distance(end,incoming.at)<400 && !pursuit(next);
  const reason=invalid?BELLS[invalid.index]+' · '+invalid.error:contact!==null?'Hull collision · steer clear':
    trapped?'No room for the next pass · turn away':'';
  return {state,order,rig,sail,enemy,events,end,shots,incoming,next,kit,limit,
    collision:contact,trapped,reason,danger,chase,damage,blast,hurt,taken,guard,breach,
    sunk:!foe,dealt:state.foe-foe,heal:last.hp-state.hp,used:last.used,
    length:events.reduce((n,e)=>n+e.run,0),turn:Math.round(angle(end.h-state.player.h)/DEG)};
}

export function resolve(state,order,rig) {
  const p=plot(state,order,rig);
  return p && !p.reason?p.next:null;
}

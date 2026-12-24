import { isInt, isPlain } from '../systems/saveValues.js';
import { FOES, maxHull } from '../systems/naval.js';
import { callSign, engagement } from '../systems/seaReadiness.js';
import { convoyDamage } from '../data/convoys.js';
import { SEAS } from '../data/archipelago.js';
import { hashInts, hashString } from '../core/rng.js';
import { seaMark } from '../world/seaLife.js';
import { DEG } from './geometry.js';
import { plot, start } from './battle.js';
import { brig, corsair } from './navigation.js';
import { pick, aboard, initial } from './cards.js';
import { ABOARD, INDEX } from './catalogue.js';
import { trade } from './deck.js';
import { fittedDeck, MOUNTS, RELICS, rigOf, setupFor, shipBook, stockOrder } from './armoury.js';
import { shipFit } from './shipFit.js';
import { collectVictory, victory } from './rewards.js';
import { phaseOf, rivalFor } from './rivals.js';
import { TACTICS } from './tactics.js';
import { holdOf, scarred } from '../systems/surfacing.js';
import { PARTY_IDS } from './boarding.js';

const stations=['helm','guns','bow'];
const faults=damage=>stations.filter((id,i)=>damage[i]);
const mask=state=>stations.map(id=>state.faults.includes(id));
const gearIds=MOUNTS.map(p=>p.id);

// Written into the fight with every order. On loading, a replay that ends
// elsewhere has two causes: the file was changed, or the rules were. An
// intact seal says the numbers are the ones the game wrote, so it was the
// rules, and the fight can start over (systems/fleetSettle.js). It is no
// lock. A forger who works it out gains only the opening they already had.
export function sealOf(s) {
  const b=s.battle,{type,tactics,hull,wake,damage,tender,turns,trade}=b.bells;
  return hashString(JSON.stringify([b.kind,b.sea,b.rank,b.boss,b.seed,b.round,b.phase,b.hp,b.maxHp,
    type,tactics??0,hull,wake,damage,tender,turns,trade,s.hull,s.wake,s.damage,s.convoy?.hp??null]));
}

// Only the opening condition, a compact sequence of decisions and the
// current projected totals are saved. Rebuild every card, arc and effect
// on restore. There is no client-supplied damage or victory action.
export function makeContact(s,mark,seed) {
  const {rank,boss,ease}=engagement(s,mark);
  mark={...mark,ease};
  const {sea,kind,type}=mark;
  const rival=rivalFor(mark,rank,boss,callSign(mark),FOES[kind].hp);
  rival.hp=scarred(s,type,rival.hp);
  const battle={kind,sea,rank,boss,seed,round:1,phase:0,hp:rival.hp,maxHp:rival.hp,
    bells:{type,tactics:TACTICS,hull:s.hull,wake:s.wake,damage:s.damage.slice(),
      tender:type==='convoy'?s.convoy.hp:null,turns:[],trade:null}};
  battle.bells.seal=sealOf({...s,battle});
  return battle;
}

export function opening(s) {
  const b=s.battle,log=b.bells;
  const mark={type:log.type,kind:b.kind,sea:b.sea};
  const {ease}=engagement(s,mark);
  const rival=rivalFor({...mark,ease},b.rank,b.boss,callSign(mark),FOES[b.kind].hp,log.tactics??0);
  const sea=Math.min(b.sea,SEAS.length-1);
  const build=fittedDeck(s),fit=shipFit(s,build);
  const setup=setupFor(s,sea,b.seed,build);
  setup.cardOrders=!!rival.cardOrders;
  rival.hp=scarred(s,log.type,rival.hp);
  const poses={player:brig(),enemy:corsair()};
  // Vary the opening view with the contact seed. On legacy saves the
  // exact starting angle is also required to reproduce an earlier shot.
  if(s.quarry!=='gulls' || s.season) {
    const left=(b.seed&1)===1;
    poses.enemy.x+=((b.seed>>>1)%49)-16+(s.quiet?25:s.storm?-7:0);
    poses.enemy.z+=((b.seed>>>8)%67)-33;
    poses.enemy.h+=(((b.seed>>>15)%27)-13)*DEG;
    if(left) {
      for(const point of [poses.enemy,poses.player]) {point.x=-point.x;point.h=Math.PI-point.h;}
      if(!setup.cardOrders) rival.turn*=-1;
    }
  }
  const state={...start(setup,poses),campaign:true,fit,rival,hp:log.hull,maxHull:maxHull(s),wake:log.wake,
    faults:faults(log.damage),maxFoe:rival.hp,foe:rival.hp,firepower:rival.power-Number(s.mate==='venn'),
    ...(!setup.cardOrders?{bow:rival.bow,reach:rival.reach}:{}),...(fit.mods.eye?{carry:{assist:1}}:{})};
  if(holdOf(s)) state.hold=holdOf(s);
  if(log.tender!==null) state.tender={hp:log.tender,harm:convoyDamage(s.convoy)};
  return {state,rig:rigOf(build),history:[]};
}
function resolveTurn(ctx,turn) {
  if(!isPlain(turn) || !Array.isArray(turn.slots) || turn.slots.length!==4 ||
    !turn.slots.every(id=>id===null || typeof id==='string') ||
    turn.keep!==null && typeof turn.keep!=='string') return null;
  const slots=turn.slots.map(id=>id===null?null:
    ABOARD.includes(id)||PARTY_IDS.includes(id)?aboard(id):pick(id));
  const pass=plot(ctx.state,{slots,keep:turn.keep},ctx.rig);
  return pass && !pass.reason?pass:null;
}
function exchange(ctx,id) {
  if(id===null) return true;
  if(typeof id!=='string' || ctx.state.outcome) return false;
  const deck=trade(ctx.state.deck,initial(),id);
  if(!deck) return false;
  ctx.state={...ctx.state,deck};
  return true;
}
export function resume(s) {
  const log=s.battle.bells;
  const ctx=opening(s);
  for(const turn of log.turns) {
    if(!isPlain(turn) || !exchange(ctx,turn.trade)) return null;
    const pass=resolveTurn(ctx,turn);
    if(!pass || ['lost','dived'].includes(pass.next.outcome)) return null;
    ctx.history.push(pass);
    ctx.state=pass.next;
  }
  return exchange(ctx,log.trade)?ctx:null;
}

export function contactFits(s,w) {
  const b=s.battle,log=b.bells;
  // Rebuild old contacts with the pursuit and hit rules they started on.
  if(!isPlain(log) || ![undefined,1,2,TACTICS].includes(log.tactics) || !isInt(log.hull,1,maxHull(s)) || !isInt(log.wake,0,99) ||
    !Array.isArray(log.damage) || log.damage.length!==3 || !log.damage.every(d=>typeof d==='boolean') ||
    !Array.isArray(log.turns) || log.turns.length>256 || b.round!==log.turns.length+1) return false;
  const mark=seaMark(w,s,s.quarry);
  const type=mark?.type==='signal'?'guard':mark?.type??({guardian:'boss',pursuit:'hunt',convoy:'convoy',shadow:'shadow'})[s.quarry];
  if(!['guard','hunt','boss','legend','convoy','abyss','shadow'].includes(log.type) || type!==log.type || !isInt(b.sea,0,6) || !isInt(b.seed,0,0xffffffff)) return false;
  if(type==='convoy'?!s.convoy || !isInt(log.tender,1,17):log.tender!==null) return false;
  const seedAt=mark?.at??s.at;
  if(b.seed!==hashInts(w.seedNumber,seedAt.q,seedAt.r,s.trip+s.kills)) return false;
  if(s.quarry==='pursuit' && !SEAS[b.sea]?.foes.includes(b.kind)) return false;
  const {rank,boss}=engagement(s,{type,sea:b.sea});
  if(rank!==b.rank || boss!==b.boss) return false;
  const ctx=resume(s),st=ctx?.state;
  return !!st && st.hp===s.hull && st.wake===s.wake && st.foe===b.hp && st.maxFoe===b.maxHp &&
    phaseOf(st)===b.phase && mask(st).every((d,i)=>s.damage[i]===d) &&
    (!st.tender || st.tender.hp===s.convoy.hp);
}

// One choice per contact. The guaranteed boss relic and learned mastery
// are separate from the choice between a card, hardware and silver.
export function spoils(s,ctx=resume(s)) {
  const award=victory(shipBook(s),ctx.state,ctx.history);
  if(!award) return null;
  const b=s.battle;
  const start=b.seed%gearIds.length;
  const gear=gearIds.slice(start).concat(gearIds.slice(0,start))
    .map(id=>stockOrder(s,id)).filter(g=>g && !g.locked).sort((a,b)=>a.step-b.step)[0];
  const relic=s.quarry==='guardian'?RELICS[b.sea]:null;
  return {...award,gear,relic,coins:5+award.sea*3,repeat:!!relic && s.bells.mods.includes(relic.id)};
}
function prizeOK(award,choice) {
  if(!isPlain(choice)) return false;
  if(choice.mode==='silver') return true;
  if(choice.mode==='gear') return !!award.gear && choice.id===award.gear.id;
  return ['learn','bring'].includes(choice.mode) && award.options.includes(choice.id);
}

export function checkDuel(s,{id,detail}) {
  const b=s.battle;
  if(!isPlain(detail) || detail.round!==b.round || detail.seed!==b.seed) return false;
  const ctx=resume(s);
  if(!ctx) return false;
  if(ctx.state.outcome==='won') return id==='bells.claim' && prizeOK(spoils(s,ctx),detail);
  switch(id) {
    case 'bells.flee': return true;
    case 'bells.trade': return typeof detail.card==='string' && exchange(ctx,detail.card);
    case 'bells.play': return !!resolveTurn(ctx,detail);
    default:return false;
  }
}
function claim(s,choice,ctx) {
  const book=s.bells,award=spoils(s,ctx);
  const card=['learn','bring'].includes(choice.mode)?choice.id:null;
  const log=collectVictory(shipBook(s),award,card);
  book.clears=log.clears;
  book.learned=log.learned;
  book.bonus=choice.mode==='bring'?card:null;
  const earned=award.gifts.map(id=>INDEX[id].name);
  if(award.relic && !award.repeat) {
    book.mods.push(award.relic.id);
    earned.push(award.relic.name);
  }
  if(card) earned.push(ctx.history.at(-1).kit[card].name+(book.bonus?' in the next hand':' learned'));
  if(choice.mode==='gear') {
    book.levels[award.gear.id]=award.gear.step;
    earned.push(award.gear.name+' salvaged');
  }
  if(choice.mode==='silver') {s.bank+=award.coins;earned.push('+'+award.coins+' silver');}
  return earned.join(' · ')+'.';
}

export function sailBells(s,{id,detail}) {
  const b=s.battle,log=b.bells;
  if(id==='bells.trade') {
    log.trade=detail.card;
    log.seal=sealOf(s);
    s.note='Card traded. Another trade opens next turn.';
    return {};
  }
  if(id==='bells.flee') {
    if(log.type==='shadow') return {outcome:'left'};
    s.bells.bonus=null;
    return {outcome:'fled'};
  }
  const ctx=resume(s);
  if(id==='bells.claim') return {outcome:'won',loot:claim(s,detail,ctx)};
  const pass=resolveTurn(ctx,detail);
  log.turns.push({slots:detail.slots.slice(),keep:detail.keep,trade:log.trade});
  log.trade=null;
  const next=pass.next;
  b.hp=next.foe;
  b.round=next.round;
  b.phase=phaseOf(next);
  s.hull=next.hp;
  s.wake=next.wake;
  s.damage=mask(next);
  if(next.tender) s.convoy.hp=next.tender.hp;
  s.note='Dealt '+pass.dealt+' · Took '+pass.taken+' · '+next.wake+' Wake.';
  // (Nothing is spent on it: a bonus card is still there for the next fight.)
  if(next.outcome==='dived') return {outcome:'dived'};
  if(next.outcome!=='lost') {log.seal=sealOf(s);return {};}
  s.bells.bonus=null;
  return {outcome:'sunk',hits:{fire:pass.hurt,crest:0,special:9*pass.breaches,
    drag:pass.drag,flood:0,chain:0,toll:pass.toll,...(pass.thorns?{thorns:pass.thorns}:{})},hull:pass.state.hp+pass.heal,
    ...(pass.windup?.ready && pass.hurt?{strike:pass.windup.counter}:{})};
}

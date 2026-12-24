/** What to do next in the Reach, one step at a time, from the quay to the
 * Leviathan. On land it is the compass card, with the look and the × of the
 * first land's first tasks (ui/firstTask.js). At sea the compass already says
 * it. Read from the ship, the moorings and the unfinished sites, so there is
 * no step to go stale. The lit button of the action row follows the same step. */
import { REGIONS, SEAS, docksNeeded, flagship, inWords, portName } from '../data/archipelago.js';
import { moored, siteOrders } from '../systems/fleet.js';
import { deedTask } from '../systems/deeds.js';
import { coastPorts, sentriesToGo, siteToTake } from '../systems/firstChain.js';
import { canTune } from '../bells/tuning.js';
import { fittedDeck } from '../bells/armoury.js';
import { cleared, port } from '../world/seaChart.js';
import { hexDistance } from '../world/hex.js';
import { wayTo } from './bearings.js';
import { bearing, nameAt } from './sailing.js';

// Names that carry their own article take a small one inside a line.
const inLine=name=>name.replace(/^The /,'the ');
const boss=sea=>'the '+SEAS[sea].boss.replace(/^The /,'');
const crown=()=>inLine(portName(REGIONS[0].at(-1)));
/** A note for each new kind of step, told once (ui/hints.js). `about` is the
 * step or the course that brought it up. */
const NOTES={
  quay:()=>['wake','Break the first chain','Something is chained under this sea, and the chains are your way on. Take '+
    inWords(docksNeeded(0))+' islands, then '+crown()+'. First, choose a ship at the Shipyard.'],
  course:(game,{label,guard})=>['find','Follow the gold line','Tap Sail. The ship stops by itself when something happens.'+
    (guard?' A sea beast guards '+label+': you will fight it with cards.':'')],
  beach:({ship:s})=>['fight','Take this island',(sentriesToGo(s)===1?'Beat a sentry, marked 1 or 2,':'Beat the two sentries, marked 1 and 2,')+
    ' then the guard at 3. Tap a mark to walk to it. Supplies first, if you like.'],
  dock:()=>['insight','This dock is yours','Your cargo is now silver and your crew is healed. Improve one ship card for free, then sail for the next island. '+
    inWords(docksNeeded(0)).replace(/^./,c=>c.toUpperCase())+' open '+crown()+'.'],
};
export function reachHint(game,about) {
  const [glyph,title,text]=NOTES[about.hint](game,about);
  return {glyph,title,text,onMap:true};
}

const beaten=(s,n)=>({...s,sites:s.sites.concat(s.shore+'.'+n)});

/** The step ashore on an island whose dock is not yet the captain's. */
function siteStep(game,skip) {
  const s=game.ship;
  let n=siteToTake(s);
  if(n===0 && skip('supplies')) n=siteToTake(beaten(s,0));
  const site=siteOrders(game)[n];
  const at=site.at,base={at,site:n,nearby:site.nearby};
  if(!n) return {...base,quest:'supplies',label:'Search the '+site.name.replace(/^The /,''),note:'Supplies'};
  if(n===3) return {...base,quest:'guard',label:flagship(s.shore)?'Beat the captain':'Beat the last guard',note:'Opens the dock'};
  const after=siteToTake(beaten(s,n));
  return {...base,quest:'sentry'+n,label:'Beat sentry '+n,note:n===1 && deedTask(game)?'Or do the deed there':'Then '+(after===3?'the last guard':'sentry '+after)};
}

/** The step at a dock with the next one open: where to sail, and what for. */
function sailStep(game) {
  const {world:w,ship:s}=game,sea=s.chains;
  if(s.finished) return null;
  const end=REGIONS[sea]?.at(-1);
  if(end && cleared(s,end) && !s.bounty && !s.convoy) {
    return s.shore===end?{quest:'boss',label:'Break the chain',note:'Face '+boss(sea)+', at the dock',page:'deck'}:
      {quest:'cast',label:'Face '+boss(sea),note:'Cast off for '+inLine(portName(end)),mark:end};
  }
  const to=bearing(game),name=to && nameAt(w,s,to);
  const go={quest:'cast',note:'Cast off for '+(name && inLine(name)),mark:to && to.q+','+to.r};
  if(s.convoy) return {...go,label:'Bring the convoy in'};
  if(s.bounty) return {...go,label:'Hunt your bounty'};
  if(!end) return {...go,label:'Slay the Leviathan'};
  const docks=REGIONS[sea].slice(0,-1).filter(id=>cleared(s,id)).length,need=docksNeeded(sea);
  if(docks>=need) return {...go,label:'Take '+inLine(portName(end)),note:'Cast off · The last island here'};
  return {...go,label:!sea && !docks && !s.season?'Take your first island':'Take island '+(docks+1)+' of '+need};
}

/** The next step on land, or null: at sea, in a fight or a dive, and once the
 * Leviathan is dead. `skip` says which optional steps were put away. */
export function reachStep(game,skip=()=>false) {
  const {world:w,ship:s}=game;
  if(!w.harbour || !w.chart) return null;
  if(!s) return {quest:'ship',key:'ship',label:'Choose your ship',note:'Two are free',at:w.harbour,page:'deck',hint:'quay'};
  if(!s.shore || s.battle || s.dive || s.below) return null;
  const home=s.shore==='harbour',island=home?'':s.shore+(s.season?'.'+s.season:'');
  const skipped=quest=>skip('reach.'+quest+'.'+island);
  const dock=home?w.harbour:port(w,s.shore).landing.land;
  let step;
  if(!home && !cleared(s,s.shore)) step={...siteStep(game,skipped),hint:'beach'};
  else if(!moored(game)) step={quest:'back',label:'Back to your ship',note:home?'At the quay':'Your dock',at:s.at,dock};
  else if(!s.chains && !s.season && canTune(s) && !fittedDeck(s).tuned && !skipped('tune'))
    step={quest:'tune',label:'Improve a ship card',note:'Free, at the dock',at:dock,hint:coastPorts(s).length===1?'dock':undefined};
  else {
    step=sailStep(game);
    if(!step) return null;
    step.at=dock;
  }
  return {...step,key:step.quest+'.'+(step.mark??island)};
}

/** That step as a destination for the compass card. */
export function reachTask(game,skip) {
  const step=reachStep(game,skip);
  if(!step) return null;
  const from=game.player.position,end=step.dock??step.at;
  // Every other step at a dock comes up only for a crew already standing there.
  const here=step.site!==undefined?step.nearby:step.quest==='ship'?hexDistance(from,end)<=2:step.quest!=='back';
  return {...step,id:'reach/'+step.key,kind:'task',quest:'reach.'+step.key,at:{q:end.q,r:end.r},
    detail:here?step.note:wayTo(from,end).replace(' to the ',' ')+' · '+step.note,
    mapped:true,distance:hexDistance(from,end)};
}

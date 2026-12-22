import { legendary, isPrize, signatureFor } from './catalogue.js';
import { ordinary, validPack } from './loadouts.js';
import { fittings, REFITS } from './cards.js';
import { deployment, finalSea, limitFor } from './crossing.js';
import { recruit, kind } from './deck.js';

// A stop keeps earned cards and the exact opening. Trials and the lesson
// have their own decks and never change the voyage checkpoint.
export const firstLeg=()=>({voyage:true,sea:0,hullId:0,approach:'full'});
export function nextLeg(state,prize) {
  if(!state.voyage || state.outcome!=='won' || finalSea(state)) return null;
  const cards=ordinary(state.deck.cards);
  const deck=prize?recruit(cards,prize):{cards,opening:[]};
  if(!deck) return null;
  const {sea,hullId,approach}=state;
  const next={voyage:true,sea:sea+1,hullId,approach,...deck,seed:state.deck.seed};
  if(state.signature!==undefined) next.signature=state.signature;
  if(state.legend) next.legend=state.legend;
  return next;
}

export function fitRig(setup,rig) {
  const fitted=fittings();
  let free=limitFor(setup);
  for(const {id} of REFITS) if(rig[id] && free>0) {
    fitted[id]=true;
    free--;
  }
  return fitted;
}

// Restore only known fields, card copies and combinations that can be
// earned. Browsers may disallow session storage for a local HTML file.
export function restore(value) {
  try {
    const {setup,rig}=JSON.parse(value);
    const {hullId,sea,approach,seed,cards,opening,signature,legend}=setup;
    const leg={voyage:true,sea,hullId,approach};
    deployment(leg);
    if(seed!=null) {
      if(!Number.isInteger(seed) || seed<0 || seed>0xffffffff) return null;
      leg.seed=seed;
    }
    if(cards!=null) {
      if(!validPack(cards,sea)) return null;
      leg.cards=cards;
    }
    if(signature!==undefined) {
      if(signature!==null && !signatureFor(signature,hullId)) return null;
      leg.signature=signature;
    }
    if(legend!=null) {
      if(!legendary(legend)) return null;
      leg.legend=legend;
    }
    if(opening!=null) {
      if(!Array.isArray(opening) || opening.length>1 || opening.length && (!cards ||
        !isPrize(kind(opening[0])) || cards.at(-1)!==opening[0])) return null;
      leg.opening=opening;
    }
    return {setup:leg,rig:fitRig(leg,rig)};
  } catch {
    return null;
  }
}

const KEY='everwake.fourBells.voyage.1';
export function loadVoyage() {
  try {return restore(sessionStorage.getItem(KEY));} catch {return null;}
}
export function saveVoyage(stop) {
  try {
    if(stop) sessionStorage.setItem(KEY,JSON.stringify(stop));
    else sessionStorage.removeItem(KEY);
  } catch { /* The in-memory stop still works. */ }
}

import { INDEX, ORIGINAL, OPENERS, LESSON_REWARDS, isPrize, legendary } from './catalogue.js';
import { roleFor } from './roles.js';
// A card's key is the identity of this particular copy. Two broadsides
// can coexist in a hand, be kept separately and fire on different bells.
export const SIZE=5;
export const OPENING=OPENERS;
export const STARTER=ORIGINAL;
export const SPOILS=LESSON_REWARDS;
export const kind=key=>key.split(':')[0];

function shuffle(cards,seed) {
  const pile=cards.slice();
  for(let i=pile.length-1;i>0;i--) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const j=Math.floor(seed/4294967296*(i+1));
    [pile[i],pile[j]]=[pile[j],pile[i]];
  }
  return {pile,seed};
}

export function deal({cards=STARTER,seed=179,opening=OPENING,campaign,hullId,role}={}) {
  const supplied=campaign && roleFor(hullId,role)?.card.id;
  if(!Array.isArray(cards) || cards.some(k=>typeof k!=='string' ||
      k!==supplied && (!Object.hasOwn(INDEX,kind(k)) || INDEX[kind(k)].rarity==='ship')) ||
     new Set(cards).size!==cards.length || cards.length<SIZE ||
     !Array.isArray(opening) || opening.length>SIZE || new Set(opening).size!==opening.length || opening.some(k=>!cards.includes(k))) {
    throw new Error('Invalid starting deck');
  }
  const shuffled=shuffle(cards.filter(k=>!opening.includes(k)),seed);
  const pile=[...opening,...shuffled.pile];
  return {cards:cards.slice(),hand:pile.slice(0,SIZE),draw:pile.slice(SIZE),discard:[],
    seed:shuffled.seed,cycles:0,traded:false};
}

// Draw from the top. A reshuffle only occurs when a card is needed,
// and skips anything in the captain's hand or held for the next turn.
function fill(deck,hand,discard) {
  let {draw,seed,cycles}=deck;
  while(hand.length<SIZE) {
    if(!draw.length) {
      if(!discard.length) break;
      const pack=shuffle(discard,seed);
      draw=pack.pile;
      seed=pack.seed;
      discard=[];
      cycles++;
    }
    const count=Math.min(draw.length,SIZE-hand.length);
    hand.push(...draw.slice(0,count));
    draw=draw.slice(count);
  }
  return {...deck,hand,discard,draw,seed,cycles};
}

export const inHand=(deck,order)=>deck.hand.filter(k=>!order.slots.some(item=>item?.card===k));
export const unplayed=(deck,order)=>inHand(deck,order).filter(k=>k!==order.keep);

export function trade(deck,order,card) {
  if(deck.traded || !unplayed(deck,order).includes(card)) return null;
  const hand=deck.hand.filter(k=>k!==card);
  if(!deck.draw.length && !deck.discard.length) return null;
  const fresh=fill(deck,hand,deck.discard);
  return {...fresh,discard:[...fresh.discard,card],traded:true};
}

export function endTurn(deck,order) {
  const spent=order.slots.flatMap(o=>o?.card?[o.card]:[]);
  const burnt=spent.filter(k=>legendary(kind(k)));
  const discard=[...deck.discard,...spent.filter(k=>!burnt.includes(k)),...unplayed(deck,order)];
  const next=fill(deck,order.keep?[order.keep]:[],discard);
  if(burnt.length) next.burnt=[...(deck.burnt??[]),...burnt];
  return {...next,traded:false};
}

export function recruit(cards,id) {
  if(!isPrize(id)) return null;
  const amount=cards.filter(key=>kind(key)===id).length;
  const card=amount?id+':'+(amount+1):id;
  return {cards:[...cards,card],opening:[card]};
}

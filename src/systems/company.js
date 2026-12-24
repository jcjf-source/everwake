import { works } from '../data/harbourLevels.js';
import { mateText } from '../bells/shipText.js';
import { OFFICERS, mate, shoreMate, recruited, drills } from '../data/company.js';
import { portName } from '../data/archipelago.js';
import { cardAs } from '../data/battleCards.js';
import { honeable, cuttable, cardNameIn, takeDeckChoice, isHoned } from './deck.js';
import { berthOrder } from './shipyard.js';
import { PARTIES, LAUNCH, launchLimit, partyOf } from '../data/launch.js';

// Exchange hands with the ship at its landing. Resupply and refits still
// require a secure yard. Starting a fight locks in the party on the beach.
export function partyOrders(s) {
  if (!s.launch) return [];
  return Object.entries(PARTIES).map(([id,party])=>{
    const active=party===partyOf(s);
    return berthOrder('party.'+id,party.name,active?'Ashore':'Embark',active);
  });
}

export function companyOrders(game) {
  const s=game.ship;
  const orders=Object.entries(OFFICERS).map(([id,t])=>{
    const hired=recruited(s,id);
    const active=mate(s)===id;
    return berthOrder('mate.'+id,t.name,active?'First mate':hired?'Appoint':'Secure '+portName(t.port),active||!hired);
  });
  if(works(s,'refuge')>1) for(const [id,t] of Object.entries(OFFICERS)) {
    const active=shoreMate(s)===id;
    orders.push(berthOrder('ashore.'+id,t.name,active?'Leads ashore':recruited(s,id)?'Send ashore':'Secure '+portName(t.port),active||!recruited(s,id)));
  }
  const tier=s.launch??0;
  const next=LAUNCH[tier];
  if (next) {
    const locked=tier>=launchLimit(s);
    const cost=next.silver+' silver · '+next.drills+(next.drills===1?' drill':' drills');
    orders.push(berthOrder('launch','Fit '+next.name,locked?'Break chain '+tier:cost,locked || s.bank<next.silver || drills(s)<next.drills));
  }
  orders.push(...partyOrders(s));
  for (const [op,keys] of [['hone',honeable(game)],['cut',cuttable(game)]]) {
    for (const id of keys) {
      const card=cardAs(id,op==='hone' || isHoned(game,id));
      orders.push(berthOrder(op+'.'+id,cardNameIn(game,id),card.about,drills(s)<1));
    }
  }
  return orders;
}
export function crewCommand(game,id) {
  const [op,key]=id.split('.');
  const s=game.ship;
  if (op==='launch') {
    const tier=s.launch??0;
    const next=LAUNCH[tier];
    s.bank-=next.silver;
    s.launch=tier+1;
    s.note='Launch '+s.launch+' · '+next.name+'. '+next.benefit;
    return;
  }
  if (op==='party') {
    s.party=key;
    s.note=partyOf(s).name+' will lead the next fight ashore.';
    return;
  }
  if (op==='ashore') {
    s.shoreMate=key;
    s.note=OFFICERS[key].name+' leads the landing party. '+OFFICERS[key].land;
    return;
  }
  if (op==='mate') {
    s.mate=key;
    s.note=OFFICERS[key].name+' is your first mate. '+mateText(s,key);
    return;
  }
  const name=cardNameIn(game,key);
  takeDeckChoice(game,{[op]:key});
  s.trained=(s.trained??0)+1;
  s.note=(op==='hone'?'Honed ':'Cut ')+name+'. '+drills(s)+' drills left.';
}

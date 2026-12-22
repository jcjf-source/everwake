import { OFFICERS, mate, recruited, drills } from '../data/company.js';
import { portName } from '../data/archipelago.js';
import { cardAs } from '../data/battleCards.js';
import { honeable, cuttable, cardNameIn, takeDeckChoice, isHoned } from './deck.js';
import { berthOrder } from './shipyard.js';
import { PARTIES, LAUNCH, launchLimit, partyOf } from '../data/launch.js';

export function companyOrders(game) {
  const s=game.ship;
  const orders=Object.entries(OFFICERS).map(([id,t])=>{
    const hired=recruited(s,id);
    const active=mate(s)===id;
    return berthOrder('mate.'+id,t.name,active?'First mate':hired?'Appoint':'Secure '+portName(t.port),active||!hired);
  });
  const tier=s.launch??0;
  const next=LAUNCH[tier];
  if (next) {
    const locked=tier>=launchLimit(s);
    const cost=next.silver+' silver · '+next.drills+(next.drills===1?' drill':' drills');
    orders.push(berthOrder('launch','Fit '+next.name,locked?'Break chain '+tier:cost,locked || s.bank<next.silver || drills(s)<next.drills));
  }
  if(tier) for (const [id,party] of Object.entries(PARTIES)) {
    const active=party===partyOf(s);
    orders.push(berthOrder('party.'+id,party.name,active?'Aboard':'Embark',active));
  }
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
    s.note=partyOf(s).name+' will lead the next landing.';
    return;
  }
  if (op==='mate') {
    s.mate=key;
    s.note=OFFICERS[key].name+' is your first mate. '+OFFICERS[key].sea;
    return;
  }
  const name=cardNameIn(game,key);
  takeDeckChoice(game,{[op]:key});
  s.trained=(s.trained??0)+1;
  s.note=(op==='hone'?'Honed ':'Cut ')+name+'. '+drills(s)+' drills left.';
}

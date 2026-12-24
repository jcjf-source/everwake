import { bankText, TRIGGERS } from './combos.js';
import { POSTS } from './roles.js';

// Keep the same physical cards, tuning and gear ranks as the sailing rules.
// Only the freshly prepared kit is changed. A bend tags a helm order for
// the Deck hand and equipment. It never sets the course or tests a shot.
const changes={
  left:{name:'Take shelter'},
  right:{name:'Rally',bonus:4},
  port:{name:'Hold fast',guard:3},
  star:{name:'Press on',bonus:5,noise:-6},
  charge:{bonus:7},
  slip:{guard:8},
  run:{guard:3},
  ghost:{guard:4},
  wick:{stern:6},
  steelBolt:{stern:2},
  backwind:{assist:1},
  redTack:{guard:5},
  lee:{guard:11},
  weather:{guard:9},
  keelTurn:{guard:5},
  fog:{guard:8},
  blast:{bonus:6},
  lastLight:{guard:7},
  smuggler:{bonus:4},

  // A repair, a guard card or a spare hand has to earn the bell a weapon
  // would have used. Half add to the next hit, half add guard.
  pump:{bonus:4},
  bucket:{bonus:4},
  quench:{bonus:4},
  flotsam:{bonus:4},
  relief:{bonus:4},
  salvors:{bonus:4},
  felt:{bonus:5},
  mend:{guard:4},
  stitch:{guard:5},
  salvage:{guard:6},
  graft:{guard:5},
  coolant:{guard:4},
  screen:{guard:9},
  boiler:{guard:10},
  haze:{guard:7},
  timbers:{guard:7,next:{guard:6}},
  firstLight:{guard:8},
  reefWall:{guard:8},
  bark:{guard:9},
};
// Cutting the stays works differently now that a strike has one answer turn.
const texts={
  cutRig:'Bow crew cut the rigging. Deal 4 and cancel enemy fire this turn, a charged strike included. A strike due next turn still comes.',
};

export function prepareOrderCards(kit,hull,fit,flood) {
  kit.left.guard+=6;
  delete kit.right.guard;
  if(!kit.dive.tuned) kit.dive.guard=3;
  for(const c of Object.values(kit)) {
    Object.assign(c,changes[c.id]);
    if(texts[c.id]) c.text=texts[c.id];
    if(!c.power && c.school!=='helm' && c.when!=='turned' && c.id!=='brace' && !changes[c.id]) continue;
    delete c.range;
    delete c.half;
    delete c.extra;
    if(c.station==='helm') {
      c.bend=true;
      c.suit=c.guard?'Guard':'Crew';
      c.icon=c.guard?'brace':'bell';
    } else delete c.bend;
    describe(c,hull,fit,flood && c.id==='guns');
  }
}

// Both card faces and the expanded explanation use the equipped numbers.
// Guard and damage from hits are unconditional in this ruleset.
function describe(c,hull,fit,flood) {
  const face=[],detail=[];
  const add=(label,text)=>{face.push(label);detail.push(text+'.');};
  const bow=c.station==='bow';
  const boosted=(c.stern??0)+(bow?hull?.precision??0:0)+(fit?.stern??0);
  const guard=(c.guard??0)+(c.hit?.guard??0);
  const bonus=c.bonus??c.hit?.bonus;
  const assist=c.assist??c.hit?.assist;
  const bank=c.next??c.hit?.next;
  if(c.power) add(c.power+' hit','Deal '+c.power+' damage');
  if(c.fix) add('Fix '+['one','two','all'][c.fix-1]+' · +'+c.heal+' hull','Fix '+['one station','two stations','all stations'][c.fix-1]+' and restore '+c.heal+' hull');
  if(guard) add(guard+' guard','Gain '+guard+' guard');
  if(c.shield) add(c.shield+' per bell','Gain '+c.shield+' more each bell from now on');
  if(bonus) add('Next hit +'+bonus,'Next hit this turn +'+bonus+' damage');
  if(c.power && boosted) add('Boosted +'+boosted,'Boosted +'+boosted+' damage');
  if(assist) add('Assist','Next paid order costs 1 less crew');
  if(c.silence) add('Silence '+c.silence,'Silence '+c.silence+' loud shot'+(c.silence===1?'':'s')+' this turn');
  if(bank) {
    const rewards=[bank.guard && bank.guard+' guard',bank.bonus && '+'+bank.bonus+' damage on your first hit',
      bank.assist && bank.assist+' crew assist'+(bank.assist===1?'':'s')].filter(Boolean);
    add('Bank '+bankText(bank),'Next turn, gain '+rewards.join(' and '));
  }
  if(c.when) {
    const t=c.then;
    const trigger=c.when==='turned'?'After guard':TRIGGERS[c.when];
    const condition=c.when==='storm'?'In a squall':c.when==='fixed'?'After fixing a fault':
      c.when==='hot' || c.when==='quiet'?'At '+trigger:
      c.when==='guarded'?'With '+trigger:
      c.when==='first' || c.when==='last'?'At '+trigger:trigger;
    if(t.power) add(trigger+' +'+t.power,condition+', deal '+t.power+' more');
    if(t.guard) add(trigger+' +'+t.guard+' guard',condition+', gain '+t.guard+' more guard');
    if(t.bonus) add(trigger+' +'+t.bonus,condition+', add '+t.bonus+' more damage to your next hit');
    if(t.assist) {
      const n=t.assist+' assist'+(t.assist===1?'':'s');
      add(trigger+' '+n,condition+', gain '+n);
    }
    if(t.heal) add(trigger+' +'+t.heal+' hull',condition+', restore '+t.heal+' more hull');
    if(t.noise) add(trigger+' −'+(-t.noise)+' Wake',condition+', shed '+(-t.noise)+' Wake');
    if(t.cost) add(trigger+' −1 crew',condition+', spend 1 less crew');
  }
  if(flood) add('Flood guns','Floods the guns');
  // Weapons have a separate Wake line that changes with silenced shots.
  if(c.noise<0 && !c.power) detail.push('Shed '+(-c.noise)+' Wake.');
  if(bow && hull?.drain) detail.push('Shed '+hull.drain+' extra Wake.');
  c.effect=face.join(' · ');
  c.text=detail.join(' ');
}

const styles={
  0:'Shed Wake and boost your bow shots.',
  1:'Build guard, then fire Crossfire for extra damage.',
  ballista:'Quiet bow shots. Boost Steel bolt or gain guard with Net bolt.',
  cannon:'Heavy volleys. Budget crew and watch your Wake.',
  swivels:'Two cheap shots. Chain hits for extra damage.',
  sails:'Gain guard and free crew or boost your next hit.',
  hunter:'Shed Wake and strike hard in quiet water.',
  corsair:'Gain guard and silence a shot. A Deck hand lets you board before firing.',
  outrider:'Build guard to set up your guns.',
  knife:'Gain guard with a quiet bow hit.',
  lancer:'Boost a heavy bow hit for extra damage.',
  whalerDeck:'Power up your next hit and save guard for next turn.',
  squall:'The Deck hand helps fire Squall wheel. Gain guard in storms.',
  smuggler:'Silence the battery and boost your next hit.',
  night:'Open quietly for a punishing salvo.',
  starlight:'Follow a broadside with a quiet bow hit.',
  admiralty:'Gain guard and bring reinforcements on watch.',
};
export const orderStyle=part=>styles[part.id]??part.style;
const work={deck:'helm cards and boarding',guns:'gun attacks',yard:'repairs and cards from the Guard school'};
export const orderWork=post=>work[post]??POSTS[post].work;
const refits={
  winch:{short:'Harpoon +3',effect:'Harpoon deals 3 more damage.'},
  tiller:{short:'Shelter +3 guard',effect:'Take shelter grants 9 guard instead of 6.'},
};
export const orderRefit=item=>refits[item.id]?{...item,...refits[item.id]}:item;

// A hybrid appears under both things it does. These choices sit beside
// the ship's schools, which still matter for hull perks and crew posts.
export const orderFilters={
  attack:{name:'Attack',matches:c=>!!c.power},
  defence:{name:'Defence',matches:c=>!!(c.guard || c.shield || c.hit?.guard || c.then?.guard || c.next?.guard)},
  buff:{name:'Buff',matches:c=>!!(c.bonus || c.assist || c.silence || c.next || c.hit?.bonus ||
    c.hit?.assist || c.hit?.next || c.then?.assist || c.then?.bonus)},
};

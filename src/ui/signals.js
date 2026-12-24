import { SEAS, inText, portName, regionOf } from '../data/archipelago.js';
import { SIGNAL_LIST, SIGNALS, HAIL_RANGE, pendingHand } from '../data/seaSignals.js';
import { MOUNTS, QUALITY, fittedDeck, rigOf } from '../bells/armoury.js';
import { commands } from '../bells/cards.js';
import { shipFit } from '../bells/shipFit.js';
import { INDEX } from '../bells/catalogue.js';
import { completed, signalPrize, signalPay, charted, hails } from '../systems/seaSignals.js';
import { waterAt } from '../world/seaRegions.js';
import { hexDistance } from '../world/hex.js';
import { moored } from '../systems/fleet.js';

const names={skiff:'Stranded wanderer',stores:'Drifting stores',gate:'False lights'};
const lamp=`<svg viewBox="0 0 36 44" aria-hidden="true">
  <path d="M15 7V5a3 3 0 0 1 6 0V7L27 13H9L15 7M10 16L12 32L9 37H27L24 32L26 16Z" fill="#342335" stroke="#ffd680" stroke-width="2"/>
  <path d="M13 17L15 30H21L23 17Z" fill="#fba040"/><path d="M18 18Q11 28 18 29Q24 28 18 18" fill="#fff3b2"/>
  <path d="M6 16L2 14M30 16L34 14M4 24H1M32 24H35M7 31L3 33M29 31L33 33" stroke="#f9c478" stroke-width="1.7"/>
</svg>`;

/** Said as the first light of all comes alongside. */
export const firstLight=m=>'A light on the water.'+(m?.model==='skiff'?' Someone is waving.':'');

export function signalButton(game) {
  const {ship:s}=game;
  if(!s.bells) return '';
  const nearby=hails(game.world,s)[0];
  const total=Object.keys(s.signals??{}).length;
  const watch=pendingHand(s);
  return `<button class="signal-link" data-tab="signals">${lamp}<span>
    <strong>${nearby?'Hail · '+nearby.name:'Signals at sea · '+total+'/'+SIGNAL_LIST.length}</strong>
    <small>${watch?'Next fight · +1 crew and +4 guard on turn one':'Lost wanderers, drifting stores and false lights'}</small></span>
    <span aria-hidden="true">›</span></button>`;
}

function benefit(s,m) {
  const v=s.signals[m.id];
  if(v.choice==='guide') return v.site?'Guide used · '+portName(v.site.split('.')[0]):'Guide aboard · Choose a sentry at a local beach';
  if(v.choice==='watch') return v.used?'Watch served':'Next fight · +1 crew and +4 guard on turn one';
  if(v.choice==='haul' && v.grade!==undefined) {
    const item=MOUNTS.find(p=>p.id===m.gear);
    return QUALITY[v.grade]+' '+item.name+' · '+item.cards.map(c=>c.name).join(' + ');
  }
  if(['haul','fight','ferry'].includes(v.choice)) return '+'+signalPay(m.sea)+' silver';
}

function receipt(s,m) {
  const {choice,prize}=s.signals[m.id];
  const effect=benefit(s,m);
  const card=prize && prize!=='silver' && commands(rigOf(fittedDeck(s)),{
    cardOrders:true,hullId:s.hullId,fit:shipFit(s),sea:m.sea,
  })[prize];
  return `<p>${m.ends[choice]}</p>${effect?'<b>'+effect+'</b>':''}
    ${prize?`<div class="signal-prize">
      <small>${SEAS[m.sea].name} · 3/3 signals</small>
      ${card?`<strong>${card.name} learned · ${card.cost} crew</strong>
        <p>${card.text}</p><small>Fit this rare card at a dock in Captain’s deck → Orders.</small>`:
        '<strong>+20 silver · Both rare cards known</strong>'}
    </div>`:''}`;
}

function reply(s,m) {
  const v=s.signals[m.id];
  const use=benefit(s,m);
  const prize=v.prize==='silver'?'+20 silver':INDEX[v.prize]?.name;
  return `<div class="signal-record"><strong>${m.name}</strong>
    <p>${m.ends[v.choice]}</p>${use?'<small>'+use+'</small>':''}
    ${prize?'<small>Three signals · '+prize+'</small>':''}</div>`;
}

export function signalPage(game,menu,buttons,result,steer,region) {
  const {world:w,ship:s}=game;
  const close=hails(w,s);
  const done=result && s.signals?.[result] && SIGNAL_LIST.find(m=>m.id===result);
  const here=close.map(m=>`<section class="signal-now">
    <small>${names[m.model]} · ${SEAS[m.sea].name}</small>
    <h3>${m.name}</h3><p>${m.line}</p>
    <div class="fleet-grid">${buttons(menu.filter(o=>o.id.startsWith('answer.'+m.id+'.')))}</div>
    <button data-close>Leave it for later</button></section>`).join('');
  const away=!s.shore || moored(game);
  const dist=m=>hexDistance(s.at,m.at);
  const marks=w.chart.marks.filter(m=>m.type==='signal' && m.sea<=s.chains);
  const hereSea=region??close[0]?.sea??(done?done.sea:s.shore?regionOf(s.shore):waterAt(w,s));
  const coasts=SEAS.slice(0,s.chains+1).map((sea,i)=>{
    const count=completed(s,i);
    const rare=signalPrize(s,i);
    const list=marks.filter(m=>m.sea===i && !s.signals?.[m.id] && !close.includes(m)).sort((a,b)=>dist(a)-dist(b));
    return `<details class="legend" ${i===hereSea?'open':''}>
      <summary>${sea.name} · ${count}/3</summary>
      ${count<3?'<p>Answer all three · '+(rare?'Learn '+rare.name+' (rare)':'+20 silver')+'</p>':''}
      <div class="signal-routes">${list.map(m=>{
        const seen=charted(game,m);
        const label=seen?(!away?'Return to your ship':s.shore?'Cast off &amp; plot':'Plot course')+' · ~'+dist(m)+' nm':
          'Look between '+inText(portName(m.a))+' and '+inText(portName(m.b));
        return `<button data-signal-course="${m.id}" ${seen&&away?'':'disabled'}>
          <strong>${seen?m.name:names[m.model]}</strong><small>${label}</small></button>`;
      }).join('')}</div>
      ${SIGNALS[i].filter(m=>s.signals?.[m.id]).map(m=>reply(s,m)).join('')}
    </details>`;
  }).join('');
  return `${done?`<section class="signal-now"><small>Signal answered</small><h3>${done.name}</h3>
      ${receipt(s,done)}
      <div class="fleet-grid">${steer}<button data-close>Back to map</button></div></section>`:here}
    <h3>Signals at sea</h3>
    <p>Choose Sail &amp; hail to pause by a passing light. Within ${HAIL_RANGE} nm, hail it directly from the map or Waterline. A secure outpost reveals all three lights in its sea.</p>
    ${coasts}`;
}

export function guidePage(game,menu,mission) {
  const offers=menu.filter(o=>o.id.startsWith('guide.'));
  if(!offers.length) return '';
  return `<div class="signal-guide"><strong>A guide knows a path inland</strong>
    <p>Bypass one sentry in ${inText(SEAS[regionOf(game.ship.shore)].name)}, and the last guard will fight. Give up its cargo and the chance to swear an oath here.</p>
    <div class="fleet-grid">${offers.map(o=>`<button data-order="${o.id}">${o.label}<small>${mission[Number(o.id.at(-1))].name}</small></button>`).join('')}</div></div>`;
}

import { HULLS, PARTS, hullOf, knots, crewOf, capacity } from '../data/shipyard.js';
import { maxHull } from '../systems/naval.js';
import { shipAtBerth, chainsForHull, refitProgress } from '../systems/shipyard.js';
import { drawSkiff } from '../render/skiffStage.js';
import { shipArt } from '../render/voyageArt.js';
import { drawVisitor } from '../render/navalStage.js';

const names=['First command','Shoal runner','Monster hunter','Squall runner','Line of battle','Long passage','Abyssal flagship'];
const stories=[
  'Her lantern burned through the night the coast went under. Turn her bow into the marked lane before you fire.',
  'She can cross a reef on a handspan of water. Slip a station clear of red fire and keep your crew at the guns.',
  'Her first catch dragged a mile of chain out of the sound. Bring a second bolt and hunt in silence.',
  'The rigging sings before the storm arrives. Take the extra hand at the guns or send them below to patch a leak.',
  'Old furnace doors line her keel. Let the armour take the first blow while the crew prepares a broadside.',
  'The watch bill still carries names from before the flood. The extra hand can brace after two volleys.',
  'The wheel turns in time with the eclipse. Her eight sockets were cut to carry the spoils of all six seas.',
];

export function comparison(s,ship) {
  const speed=boat=>Number(knots(boat).toFixed(1));
  return [['Hull',maxHull],['Crew',crewOf],['Slots',boat=>hullOf(boat).slots],['Hold',capacity],['Knots',speed]]
    .map(([name,read])=>{
      const value=read(ship);
      return {name,value,change:Number((value-read(s)).toFixed(1))};
    });
}

const chainCount=n=>n+' chain'+(n===1?'':'s');
function priceText(s,i,o) {
  if(s.hullId===i) return 'In command';
  if(s.cargo>capacity(s,i)) return 'Unload cargo first';
  if(s.fleet.includes(i)) return 'Take command';
  const need=chainsForHull(i);
  if(s.chains<need) return 'Break '+chainCount(need)+' · '+HULLS[i].price+' silver';
  return o.disabled ? HULLS[i].price+' silver · '+(HULLS[i].price-s.bank)+' short' : 'Buy and command · '+HULLS[i].price+' silver';
}

function progress(ship,menu) {
  const {wins,grade,price,goal}=refitProgress(ship);
  const refit=menu.find(o=>o.id==='refit');
  if(!goal) return '<p class="fully-built">All 8 fitting slots open · '+wins+' wins on this hull</p>';
  const need=ship.chains<grade?' · Break '+chainCount(grade):'';
  return `<div class="keel-progress">
    <div><strong>Refit ${grade+1}</strong> <span>${wins}/${goal} wins${need}</span></div>
    <meter aria-label="Naval wins towards next refit" min="0" max="${goal}" value="${Math.min(wins,goal)}"></meter>
    <small>+7 hull · +1 slot · +4 hold · +1 knot</small>
    ${refit?`<button data-order="refit" ${refit.disabled?'disabled':''}>Expand for ${price} silver</button>`:''}</div>`;
}

/** Clicking a portrait is inspection only. The separate order below the
 * comparison is the only place where a hull can be bought or changed. */
export function shipwright(s,menu,i) {
  const ship=shipAtBerth(s,i),h=hullOf(ship),active=s.hullId===i,owned=s.fleet.includes(i);
  const hullOrders=menu.filter(o=>o.id.startsWith('hull.'));
  const action=hullOrders[i];
  const price=priceText(s,i,action);
  const stats=comparison(s,ship).map(({name,value,change})=>
    `<div><dt>${name}</dt><dd>${value}${change?`<small class="${change>0?'gain':'expense'}">${change>0?'+':''}${change}</small>`:''}</dd></div>`).join('');
  const layout=ship.slots.map(id=>PARTS[id].name).join(' · ')||'No fittings';
  const slide=by=>(i+by+HULLS.length)%HULLS.length;
  return `<div class="drydock">
    <div class="yard-heading">
      <button data-inspect="${slide(-1)}" data-cycle="-1" aria-label="Previous ship">‹</button>
      <div aria-live="polite"><small>${i+1} / ${HULLS.length} · ${names[i]}</small><h3>${h.name}</h3></div>
      <button data-inspect="${slide(1)}" data-cycle="1" aria-label="Next ship">›</button>
    </div>
    <div class="hull-perk">${h.perk}</div>
    <dl class="yard-stats">${stats}</dl>
    ${active ? progress(ship,menu) :
      `<p class="compared">Compared with ${hullOf(s).name}${s.quiet?' under quiet sail':''}</p>
      <button class="commission" data-order="${action.id}" ${action.disabled?'disabled':''}>${price}</button>`}
    <p class="yard-fittings"><b>${active?'Aboard':owned?'In this berth':'Inherited'} · ${ship.slots.length}/${h.slots}</b> ${layout}</p>
    <p class="hull-lore">${stories[i]}</p>
    <div class="sea-title">Inspect a hull</div>
    <div class="yard-list">${hullOrders.map((o,j)=>`
      <button data-inspect="${j}" aria-pressed="${j===i}">
        <canvas width="330" height="202" aria-hidden="true"></canvas>
        <strong>${o.label}</strong><small>${j===s.hullId?'In command':s.fleet.includes(j)?'Berthed':HULLS[j].price+' silver'}</small>
      </button>`).join('')}</div>
    <p>Systems carry over. Each ship keeps its own fittings and refits. A new hull takes your current fittings in slot order.</p>
  </div>`;
}

export function paintHulls(pages,s) {
  pages.querySelectorAll('.yard-list canvas').forEach((canvas,hullId)=>{
    const c=canvas.getContext('2d');
    c.translate(165,180);
    const ship=shipAtBerth(s,hullId);
    const painted=hullId ? drawVisitor(c,0,0,308,164,{ship,turn:0,flash:.3}) : drawSkiff(c,0,0,70,{ship,pace:.3});
    if (!painted) {
      c.scale(.88,.85);
      shipArt(c,0,null,false,ship);
    }
  });
}

export function yardView(s,i,turn,threeD) {
  const label=i===s.hullId?'In command':s.fleet.includes(i)?'At berth':'Inspection';
  const angles=threeD?[[0,'Starboard'],[.5,'Bow'],[1,'Port']]:[[0,'Starboard'],[1,'Port']];
  return `<small>${label} · Shipwright</small><h2>${HULLS[i].name}</h2>
    <div class="yard-turn" role="group" aria-label="Inspect ship">
    ${angles.map(([angle,name])=>`<button data-aspect="${angle}" aria-pressed="${turn===angle}">${name}</button>`).join('')}</div>`;
}

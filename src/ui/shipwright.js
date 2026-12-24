import { hullTraits } from '../bells/crossing.js';
import { orderStyle, orderWork } from '../bells/orderCards.js';
import { equipment } from '../bells/equipment.js';
import { fittedDeck, sockets } from '../bells/armoury.js';
import { POSTS, ROLES, roleFor } from '../bells/roles.js';
import { hullTraining, nextUnownedTier, roleProgress, SPECIALISE_WINS, VETERAN_WINS } from '../bells/progression.js';
import { INDEX } from '../bells/catalogue.js';
import { HULLS, PARTS, hullOf, knots, crewOf, capacity } from '../data/shipyard.js';
import { TIERS, tierOf, tierHulls } from '../data/hulls.js';
import { maxHull } from '../systems/naval.js';
import { shipAtBerth, chainsForHull, refitProgress } from '../systems/shipyard.js';
import { drawSkiff, skiffAhead, skiffReady } from '../render/skiffStage.js';
import { shipArt } from '../render/voyageArt.js';
import { drawVisitor, visitorsAhead, visitorsReady } from '../render/navalStage.js';

const stories=[
  'Her lantern burned through the night the coast went under. Turn her bow into the marked lane before you fire.',
  'She can cross a reef on a handspan of water. Slip a station clear of red fire and keep your crew at the guns.',
  'Her first catch dragged a mile of chain out of the sound. Bring a second bolt and hunt in silence.',
  'The rigging sings before the storm arrives. Carry the squall into battle to crew both guns and still have a hand to brace.',
  'Old furnace doors line her keel. Let the armour take the first blow while the crew prepares a broadside.',
  'The watch bill still carries names from before the flood. The guns speak through silk while the hold fills with plunder.',
  'The wheel turns in time with the eclipse. Her eight berths were cut to carry the spoils of all six seas.',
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
  if(!HULLS[i].price) return 'Take command · Free starter';
  const need=chainsForHull(i);
  if(s.chains<need) return 'Break '+chainCount(need)+' · '+HULLS[i].price+' silver';
  return o.disabled ? HULLS[i].price+' silver · '+(HULLS[i].price-s.bank)+' short' : 'Buy and command · '+HULLS[i].price+' silver';
}

// Silver put into a hull does not follow the captain to the next one.
function dearer(ship) {
  const next=nextUnownedTier(ship);
  return !next || next.chains>ship.chains+1?'':next.chains>ship.chains?' '+next.label+' opens at the next chain.':' '+next.label+' is open now.';
}
function progress(ship,menu) {
  const {wins,grade,price,goal}=refitProgress(ship);
  const refit=menu.find(o=>o.id==='refit');
  if(!goal) return '<p class="fully-built">All 8 fitting slots open · '+wins+' wins on this hull</p>';
  const need=ship.chains<grade?' · Break '+chainCount(grade):'';
  const socket=ship.bells && hullOf(ship).slots%2===1?' · +1 treasure place':'';
  const next=nextUnownedTier(ship);
  const left=ship.bank-price;
  const after=ship.bells && refit && left>=0 && next?
    `<small>After refit · ${left} silver · ${next.label} costs ${next.price}${left<next.price?' ('+(next.price-left)+' short)':''}</small>`:'';
  return `<div class="keel-progress">
    <div><strong>Refit ${grade+1}</strong> <span>${wins}/${goal} wins${need}</span></div>
    <meter aria-label="Naval wins towards next refit" min="0" max="${goal}" value="${Math.min(wins,goal)}"></meter>
    <small>+7 hull · +1 slot · +4 hold · +1 knot${socket}</small>
    <small>Stays with this ship.${dearer(ship)}</small>${after}
    ${refit?`<button data-order="refit" ${refit.disabled?'disabled':''}>Refit for ${price} silver</button>`:''}</div>`;
}

const tierPrice=(s,t)=>s.chains<t.chains?'Break '+chainCount(t.chains):t.price?t.price+' silver':'Free';
const berthLabel=(s,h)=>h.id===s.hullId?'In command':s.fleet.includes(h.id)?'Berthed':h.price?h.price+' silver':'Free starter';

// The first dock is also the starter picker. Cast off always uses the
// selected boat. Returning captains get a shortcut to newly opened hulls.
function trait(s) {
  return s.bells?hullTraits({cardOrders:true,hullId:s.hullId}):hullOf(s).perk;
}
function blueprint(ship) {
  const build=fittedDeck(ship);
  const [hull,weapon,fitting]=equipment({...build,hullId:ship.hullId});
  const role=roleFor(ship.hullId,build.role);
  return `<div class="hull-deck">
    <b>Hull cards</b> ${hull.cards.map(c=>c.name+(build.tuned===c.id?' · Tuned':'')).join(' + ')}
    ${role?`<div><b>${role.name}</b> · ${POSTS[build.post].name} posted</div>`:''}
    <div>${weapon.name} · ${fitting.name}</div>
    <div>${build.signature?INDEX[build.signature].name:'No signature'} · ${build.mods.length}/${sockets(ship)} treasures</div>
  </div>`;
}

function branches(ship,active) {
  const build=fittedDeck(ship);
  const choices=ROLES[ship.hullId];
  const {price,wins,chains,veteran}=hullTraining(ship);
  const training=veteran?'Veteran posts unlocked':
    'Veteran posts open at '+VETERAN_WINS+' wins'+(ship.season?'':' and '+chainCount(chains));
  const count=choices.filter(r=>roleProgress(ship,r).owned).length;
  const priceTag=count===choices.length?'All owned':price+' silver each';
  return `<details class="hull-roles">
    <summary>Ship roles · ${count}/3 owned · ${priceTag}</summary>
    <p>Secure an outpost, tune a card and win ${SPECIALISE_WINS} battles on this hull. Your other hull card changes with the role.
      Post one sailor to save 1 crew on each matching order.</p>
    ${choices.map(role=>{
      const {owned}=roleProgress(ship,role),post=POSTS[role.post];
      const state=build.role===role.id?'Fitted':owned?'Owned':role.card.name;
      return `<div><strong>${role.name} · ${state}</strong>
        <span>${owned?role.card.name+' · ':''}${orderStyle(role)}</span>
        <small>${post.name} · ${orderWork(role.post)}　/　Veteran · ${POSTS[role.veteran].name}</small></div>`;
    }).join('')}
    <p>${wins} ${wins===1?'win':'wins'} here · ${training}.</p>
    ${active?`<button data-crew-deck="${build.tuned?'roles':'tune'}">${build.tuned?'Compare roles and try at sea':'Inspect hull tuning'} ›</button>`:''}
  </details>`;
}

// The first two in words nobody has to have sailed to follow.
const plainly=['Few, heavy hits.','Tougher, with more room for cargo.'];
export function dockHulls(s,menu,plain=false) {
  const current=tierOf(s.hullId);
  const open=TIERS.findLast(t=>t.chains<=s.chains);
  if(!s.miles && !s.season && current.tier===1) {
    return `<div class="yard-pick">
      <div class="yard-band"><strong>Choose a starter</strong><span>Tier I · Both free</span></div>
      <div class="yard-list">${tierHulls(1).map(h=>{
        const o=menu.find(o=>o.id==='hull.'+h.id);
        return `<button data-order="${o.id}" aria-pressed="${h.id===s.hullId}" ${o.disabled?'disabled':''}>
          <canvas width="330" height="202" aria-hidden="true" data-portrait="${h.id}"></canvas>
          <strong>${h.name}</strong><span>${plain?plainly[h.id]+' '+maxHull(shipAtBerth(s,h.id))+' hull.':h.role+' · '+h.slots+' slots'}</span>
          ${s.bells && !plain?'<span class="hull-cards">'+equipment({hullId:h.id})[0].cards.map(c=>c.name).join(' + ')+'</span>':''}
          <small>${h.id===s.hullId?'In command':o.disabled?o.hint:'Take command'}</small></button>`;
      }).join('')}</div>
      <p aria-live="polite">${plain?'You can change ships for free at any dock you hold.':trait(s)}</p>
    </div>`;
  }
  const available=open.tier>current.tier;
  const id=available?tierHulls(open.tier)[0].id:s.hullId;
  return `<p>${current.label} · ${knots(s)} knots · ${trait(s)}</p>
    <button class="yard-shortcut" data-tab="ships" data-berth="${id}">${available?'Inspect '+open.label+' · '+open.price+' silver':'Compare hulls · '+hullOf(s).role}</button>`;
}

function showTiers(s,i) {
  return `<div class="yard-tiers" role="group" aria-label="Inspect a tier">${TIERS.map(t=>{
    const hulls=tierHulls(t.tier);
    const target=hulls.find(h=>h.id===s.hullId)??hulls[0];
    return `<button data-inspect="${target.id}" data-tier="${t.tier}" aria-pressed="${HULLS[i].tier===t.tier}">
      <b>${t.label}</b><small>${tierPrice(s,t)}</small></button>`;
  }).join('')}</div>`;
}

function portraits(s,i) {
  return TIERS.map(t=>`<section class="yard-group">
    <div class="yard-band"><strong>${t.label} · ${t.name}</strong><span>${tierPrice(s,t)}</span></div>
    <div class="yard-list">${tierHulls(t.tier).map(h=>`
      <button data-inspect="${h.id}" aria-pressed="${h.id===i}">
        <canvas width="330" height="202" aria-hidden="true" data-portrait="${h.id}"></canvas>
        <strong>${h.name}</strong><span>${h.role}</span><small>${berthLabel(s,h)}</small>
      </button>`).join('')}</div>
  </section>`).join('');
}

/** Clicking a portrait is inspection only. The separate order below the
 * comparison is the only place where a hull can be bought or changed. */
export function shipwright(s,menu,i) {
  const ship=shipAtBerth(s,i),h=hullOf(ship),active=s.hullId===i,owned=s.fleet.includes(i);
  const action=menu.find(o=>o.id==='hull.'+i);
  const price=priceText(s,i,action);
  const stats=comparison(s,ship).map(({name,value,change})=>
    `<div><dt>${name}</dt><dd>${value}${change?`<small class="${change>0?'gain':'expense'}">${change>0?'+':''}${change}</small>`:''}</dd></div>`).join('');
  const layout=ship.slots.map(id=>PARTS[id].name).join(' · ')||'No fittings';
  const slide=by=>(i+by+HULLS.length)%HULLS.length;
  return `<div class="drydock">
    ${showTiers(s,i)}
    <div class="yard-heading">
      <button data-inspect="${slide(-1)}" data-cycle="-1" aria-label="Previous ship">‹</button>
      <div aria-live="polite"><small>${tierOf(i).label} · ${h.role}</small><h3>${h.name}</h3></div>
      <button data-inspect="${slide(1)}" data-cycle="1" aria-label="Next ship">›</button>
    </div>
    <div class="hull-perk">${trait(ship)}</div>
    ${s.bells?blueprint(ship):''}
    <dl class="yard-stats">${stats}</dl>
    ${active ? progress(ship,menu) :
      `<p class="compared">Compared with ${hullOf(s).name}${s.quiet?' under quiet sail':''}</p>
      <button class="commission" data-order="${action.id}" ${action.disabled?'disabled':''}>${price}</button>`}
    ${s.bells?branches(ship,active):''}
    <p class="yard-fittings"><b>${active?'Aboard':owned?'In this berth':'Inherited'} · ${ship.slots.length}/${h.slots}</b> ${layout}</p>
    <p class="hull-lore">${s.bells && i<2?stories[i].split('. ')[0]+'. '+equipment({hullId:i})[0].style:stories[i]}</p>
    ${portraits(s,i)}
    <p>Systems carry over. Each ship keeps its ${s.bells?'deck, treasures, ':''}fittings${s.bells?'':', station techniques'} and refits. A new hull takes your current fittings in slot order.</p>
  </div>`;
}

/** The ships' portraits. The first of a visit wait for their shaders, which are built on the side: the page is there
 * at once and each portrait comes to its place when it can. */
export function paintHulls(pages,s) {
  pages.querySelectorAll('.yard-list canvas').forEach(canvas=>{
    const hullId=Number(canvas.dataset.portrait),ship=shipAtBerth(s,hullId);
    const paint=()=>{
      const c=canvas.getContext('2d');
      c.translate(165,180);
      const painted=hullId ? drawVisitor(c,0,0,308,164,{ship,turn:0,flash:.3}) : drawSkiff(c,0,0,70,{ship,pace:.3});
      if (!painted) {
        c.scale(.88,.85);
        shipArt(c,0,null,false,ship);
      }
    };
    if(hullId?visitorsReady():skiffReady()) paint();
    // (The page may have been drawn again meanwhile, with canvases of its own, or closed.)
    else (hullId?visitorsAhead(ship):skiffAhead({ship,pace:.3})).then(()=>{ if(canvas.checkVisibility?.() ?? canvas.isConnected) paint(); });
  });
}

export function yardView(s,i,turn,threeD) {
  const label=i===s.hullId?'In command':s.fleet.includes(i)?'At berth':'Inspection';
  const angles=threeD?[[0,'Starboard'],[.5,'Bow'],[1,'Port']]:[[0,'Starboard'],[1,'Port']];
  return `<small>${label} · ${tierOf(i).label}</small><h2>${HULLS[i].name}</h2>
    <div class="yard-turn" role="group" aria-label="Inspect ship">
    ${angles.map(([angle,name])=>`<button data-aspect="${angle}" aria-pressed="${turn===angle}">${name}</button>`).join('')}</div>`;
}

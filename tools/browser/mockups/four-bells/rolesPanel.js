import { HULLS } from '../../../../src/data/hulls.js';
import { maxHull } from '../../../../src/systems/naval.js';
import { POSTS, ROLES, roleFor } from '../../../../src/bells/roles.js';
import { orderStyle, orderWork } from '../../../../src/bells/orderCards.js';
import { hullTraining, nextUnownedTier, roleCost, roleProgress, SPECIALISE_WINS, VETERAN_WINS } from '../../../../src/bells/progression.js';
import { HULL_CARDS, equipment } from '../../../../src/bells/equipment.js';
import { crewFor } from '../../../../src/bells/crossing.js';
import { pack } from '../../../../src/bells/loadouts.js';
import { deal, kind } from '../../../../src/bells/deck.js';
import { shipFit } from '../../../../src/bells/shipFit.js';
import { afloat, draftKit, deckChoice } from './workshop.js';
import { face } from './hand.js';
import { art } from './art.js';

export function withRole(draft,role) {
  if(role && draft.role===role.id) return draft;
  return {...draft,role:role?.id,post:role?.post};
}

// A comparison uses the actual deck, post, equipment grades and approach.
// Only guaranteed draws are shown. The sea still decides the shuffled cards.
export function forecastBuild(ship,draft) {
  const kit=draftKit(ship,draft),fit=shipFit(ship,draft);
  const deck=pack(draft);
  const free=crewFor({...draft,fit,hp:ship.hull,maxHull:maxHull(ship),round:1}).length;
  const cards=deal(deck).hand.map((key,i)=>i<deck.opening.length?kit[kind(key)]:null);
  const saved=deck.cards.filter(key=>kit[kind(key)].staffed);
  return {free,cards,saved,total:deck.cards.length};
}

export const trialKey=(ship,build)=>JSON.stringify([deckChoice(build),ship.bells.levels]);

function resultText(result) {
  if(!result) return '';
  const outcome=result.outcome==='won'?'Victory':result.outcome==='lost'?'Defeat':'Left early';
  const turns=result.rounds+(result.rounds===1?' turn':' turns');
  const breaches=result.breaches?` · ${result.breaches} breach${result.breaches===1?'':'es'}`:'';
  const stops=result.interrupts?` · ${result.interrupts} interrupt${result.interrupts===1?'':'s'}`:'';
  return `<div class="trial-result"><b>${outcome} · ${result.foe}</b> · ${turns} · Dealt ${result.dealt} · Took ${result.taken} ·
    ${result.used} crew spent · ${result.saved} saved by post · ${result.hull} hull left · ${result.wake} Wake${breaches}${stops}</div>`;
}

function line(ship,build,label,trials) {
  const {free,cards,saved,total}=forecastBuild(ship,build);
  const role=roleFor(build.hullId,build.role);
  const pair=equipment(build)[0].cards.map(c=>c.name).join(' + ');
  return `<div class="compare-build">
    <div class="pair-title"><small>${label}</small><b>${role?.name??'Standard'}</b><span>${pair}</span></div>
    <div class="post-count"><b>${free} free${role?' + 1 '+POSTS[build.post].name:''}</b>
      <span>${role?saved.length+'/'+total+' deck cards cost less':'No one posted'}</span></div>
    <div class="role-opening">${cards.map(c=>c?
      `<span class="${c.staffed?'reduced':''}" title="${c.name} · ${c.text}"><b>${c.cost}</b>${c.name}</span>`:
      '<span>At sea</span>').join('')}</div>
    ${resultText(trials?.get(trialKey(ship,build)))}
  </div>`;
}

function finances(ship,draft) {
  const cost=roleCost(ship,draft);
  const left=ship.bank-cost;
  const tier=nextUnownedTier(ship);
  if(left<0) return `<b class="shortfall">${-left} more silver needed</b> · Preview for free.`;
  const target=tier?` · ${tier.label} costs ${tier.price}${left<tier.price?' ('+(tier.price-left)+' short)':''}`:'';
  return `<b>${left} silver${cost?' left after saving':''}</b>${target}`;
}

export function rolesPanel(ship,draft,original,pinned,trials) {
  const h=HULLS[ship.hullId],roles=ROLES[h.id],role=roleFor(h.id,draft.role);
  const {wins,chains,veteran,available}=hullTraining(ship);
  const tuned=HULL_CARDS[h.id].cards.find(c=>c.id===draft.tuned);
  const other=HULL_CARDS[h.id].cards.find(c=>c!==tuned);
  const ready=available && !!tuned;
  const gate=!tuned?'Tune a hull card first':!available?`Win ${SPECIALISE_WINS-wins} more on this hull`:'';
  const choices=roles.map(r=>{
    const active=r===role;
    const preview=active?draft:withRole(draft,r);
    const {owned,price}=roleProgress(ship,r);
    const kit=draftKit(ship,preview);
    const post=POSTS[preview.post];
    const sold=owned || !afloat(ship);
    const priceText=owned?'Owned':sold?price+' silver':'Bought at a dock';
    return `<button data-role="${r.id}" class="role-card post-${preview.post}" aria-pressed="${active}" ${ready && sold?'':'disabled'}>
      <span class="role-face">${face(r.card.id,kit)}</span>
      <span class="role-copy">
        <strong>${r.name}</strong>
        <span>${orderStyle(r)}</span>
        <span class="role-rules">${r.card.name} · ${kit[r.card.id].text}</span>
        <b>${post.name} · −1 crew</b>
        <span>${orderWork(preview.post)}</span>
        <em>${active?'Selected':ready && sold?'Try':'Locked'} · ${priceText}</em>
      </span></button>`;
  }).join('');
  const need=[wins<VETERAN_WINS?`${wins}/${VETERAN_WINS} wins`:'',
    !ship.season && ship.chains<chains?`${ship.chains}/${chains} chains`:''].filter(Boolean).join(' + ');
  const postChoice=post=>{
    const alt=role.veteran===post,locked=alt && !veteran;
    return `<button data-post="${post}" aria-pressed="${post===draft.post}" ${locked?'disabled':''}>
      <b>${POSTS[post].name}${alt?' · Veteran':''}</b><span>${locked?need:'−1 per order · '+orderWork(post)+(post==='deck'?' · Board before firing':'')}</span></button>`;
  };
  return `<section class="roles-panel">
    <header class="roles-mast">
      <div><small>${h.name} · ${wins} ${wins===1?'victory':'victories'}</small><h3>Choose a role</h3></div>
      <div><button id="roleTuning">${tuned?tuned.name+' tuned · Change':'Tune a hull card'} ›</button>
      <button id="backToShip">Ship &amp; gear ›</button></div>
    </header>
    <p>${gate?'<b>'+gate+'.</b> ':''}${tuned?'Keep '+tuned.name+'. Replace '+other.name:'Replace the untuned card'} and post one sailor. They save 1 crew on <b>each</b> matching order.</p>
    <div class="role-options">${choices}</div>
    <div class="post-pick" role="group" aria-label="Crew post">
      <button id="noRole" aria-pressed="${!role}"><b>Standard</b><span>Original pair · All hands free</span></button>
      ${role?postChoice(role.post)+postChoice(role.veteran):
        '<p>Choose a role to see its two crew posts. Buy it once and swap back for free at any secure dock.</p>'}
    </div>
    <div class="compare-head"><h4>Opening hand <span>· Crew cost per card</span></h4>
      <div>${role?'<button id="postOrders">Cheaper orders ›</button>':''}
      ${pinned?'<button id="clearPin">Unpin</button><button id="swapBuilds">Swap builds</button>':
        `<button id="pinBuild">${art('anchor')} Pin preview</button>`}
      <button id="trialBuild" title="Test the preview against the same enemy for free. No damage, loot or silver carries over.">${art('sail')} Free sea trial</button></div>
    </div>
    <div class="build-lines" aria-live="polite">${line(ship,pinned??original,pinned?'Pinned':'Saved',trials)}${line(ship,draft,'Preview',trials)}</div>
    <p class="role-budget">${finances(ship,draft)} <span>Each role is a one-time purchase for this ship.</span></p>
  </section>`;
}

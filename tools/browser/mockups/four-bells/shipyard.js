import { gearSummary } from './outfit.js';
import { library } from './library.js';
import { pickHull, sizeOf } from '../../../../src/bells/loadouts.js';
import { DEEDS, known } from '../../../../src/bells/rewards.js';
import { TIERS, HULLS, tierHulls, tierOf } from '../../../../src/data/hulls.js';
import { SEAS } from '../../../../src/data/archipelago.js';
import { SEA_RULES } from '../../../../src/data/seaRules.js';
import { APPROACHES, RIVALS, HULL_TRAITS, crossingAdvice, crewFor, limitFor } from '../../../../src/bells/crossing.js';
import { firstLeg, fitRig } from './voyage.js';
import { commands, fittings, REFITS } from '../../../../src/bells/cards.js';
import { kind } from '../../../../src/bells/deck.js';
import { portrait } from './profiles.js';
import { get } from './hud.js';
import { art } from './art.js';

const seas=SEAS.map(s=>s.name.replace(/^The /,''));
const berth=h=>`<button data-hull="${h.id}" title="${HULL_TRAITS[h.id]}">
  ${portrait(h.id)}<strong>${h.name}</strong><span>${h.role}</span></button>`;
const selected=(button,active)=>button.setAttribute('aria-pressed',String(active));

export function shipyard(open,close,{setup,rig,stop,depart,log,trial=false,restart=false,arriving=false,browse=false,outfit=false,notice=''}) {
  const route=!restart && stop?{...stop.setup}:firstLeg();
  const {sea,hullId,approach}=route;
  const test=setup.sea!=null && !setup.voyage?{...setup}:{sea,hullId,approach,voyage:false};
  const testRig=setup.sea!=null && !setup.voyage?{...rig}:fittings();
  const earned=!restart && stop?{...stop.rig}:fittings();
  // A new hull brings its first signature. Preserve the precise deck
  // of a checkpoint made before signatures existed.
  if(restart || !stop) Object.assign(route,pickHull(route,route.hullId));
  if(setup.voyage || setup.sea==null) Object.assign(test,pickHull(test,test.hullId));
  let pick=trial?test:route;
  const unlock=arriving && TIERS.find(t=>t.chains===route.sea);
  open(unlock?unlock.label+' ships unlocked':arriving?'Choose a ship for '+seas[route.sea]:'Choose your ship',`
    <div class="modes" role="group" aria-label="Sailing mode">
      <button id="voyage">${art('seal')}${stop && !restart?'Voyage · '+(route.sea+1)+'/6':'Six-sea voyage'}</button>
      <button id="trials">${art('target')}Sea trials</button>
      <span id="modeNote"></span>
    </div>
    <div class="fleetLayout">
      <div class="berths">
        ${TIERS.map(t=>`<div class="tier">
          <h3>${t.label} <span>${t.name}</span><small data-tier="${t.tier}"></small></h3>
          <div class="boats">${tierHulls(t.tier).map(berth).join('')}</div>
        </div>`).join('')}
        <div class="brief shipBrief" aria-live="polite">
          <div><b id="chosenShip"></b><span id="shipFigures"></span></div>
          <p id="trait"></p>
          <button id="chooseGear" title="Inspect hull, change equipment and preview the opening hand"></button>
          <button id="aboardSpecial"></button>
        </div>
      </div>
      <div class="waters">
        <h3 id="nextWater"></h3>
        <div class="seaList">${seas.map((name,i)=>`<button data-sea="${i}" style="--tint:${SEAS[i].colour}">${name}</button>`).join('')}</div>
        <div class="brief" id="seaBrief" aria-live="polite">
          <div><b id="phenomenon"></b><span id="opponent"></span></div>
          <p id="seaHelp"></p><span id="challenge"></span>
        </div>
        <h3>Approach <span>Opening Wake</span></h3>
        <div class="approaches">${APPROACHES.map(a=>`<button data-approach="${a.id}">
          ${art({full:'sail',quiet:'anchor',storm:'storm'}[a.id])}<b>${a.name}</b>
          <span>${a.text}</span><em>${a.wake}</em>
        </button>`).join('')}</div>
        <div id="fitNote" aria-live="polite"></div>
        <div id="fitChoices" role="group" aria-label="Fit upgrades before departure">
          ${REFITS.map(r=>`<button data-refit="${r.id}" title="${r.name}" aria-label="${r.name} · ${r.short}">
            ${art(r.icon)}<span>${r.short}</span></button>`).join('')}
        </div>
      </div>
    </div>`,
    '<span id="leaving"></span><button id="cancel">Cancel</button><button id="extras">Build deck</button><button id="depart" class="primary">Set sail</button>');
  get('dialog').classList.add('gallery','yard');
  const page=get('page');
  const all=selector=>page.querySelectorAll(selector);
  const draft=()=>pick.voyage?earned:testRig;
  const rigFor=()=>fitRig(pick,draft());

  function show() {
    const {sea,hullId,approach,voyage}=pick;
    const ship=HULLS[hullId],rival=RIVALS[sea],kit=commands(rigFor(),pick);
    selected(get('voyage'),voyage);
    selected(get('trials'),!voyage);
    const prize=arriving && route.opening?.[0];
    get('modeNote').textContent=notice || (voyage?prize?
      kit[kind(prize)].name+' is in your next hand.':'Win duels to earn cards, ships and refits.':
      'Any ship, any sea. Your voyage stays safe.');
    for(const b of all('[data-hull]')) {
      const id=+b.dataset.hull;
      selected(b,id===hullId);
      b.disabled=voyage && tierOf(id).chains>sea;
    }
    for(const t of TIERS) {
      const note=page.querySelector('[data-tier="'+t.tier+'"]');
      const locked=voyage && t.chains>sea;
      note.textContent=locked?'Win '+t.chains+' duels':voyage && t.chains===sea && sea?'New':'';
      note.classList.toggle('locked',locked);
    }
    get('chosenShip').textContent=ship.name;
    const hands=crewFor({...pick,round:1}).length;
    get('shipFigures').textContent=ship.health+' hull · '+hands+' crew'+(approach==='quiet'?' on turn 1':'');
    get('trait').textContent=HULL_TRAITS[hullId];
    get('chooseGear').innerHTML=gearSummary(pick,kit);
    const special=[pick.signature,pick.legend].filter(Boolean).map(id=>kit[id].name);
    get('aboardSpecial').textContent=special.length?'Specials · '+special.join(' + ')+' ›':'Choose a signature ›';
    get('challenge').hidden=!voyage;
    get('challenge').textContent=(known(log,DEEDS[sea].id)?'Learned · ':'Legend · ')+
      kit[DEEDS[sea].id].name+' · '+DEEDS[sea].goal;
    get('nextWater').textContent=voyage?'Sea '+(sea+1)+' of '+SEAS.length+' · '+seas[sea]:'Choose a sea';
    for(const b of all('[data-sea]')) {
      const i=+b.dataset.sea;
      selected(b,i===sea);
      b.disabled=voyage;
      b.classList.toggle('cleared',voyage && i<sea);
      b.title=SEA_RULES[i].name+' · '+crossingAdvice(i,approach);
    }
    get('seaBrief').style.setProperty('--tint',SEAS[sea].colour);
    get('phenomenon').textContent=SEA_RULES[sea].name;
    get('opponent').textContent=rival.name+' · '+rival.hp+' hull';
    get('seaHelp').textContent=crossingAdvice(sea,approach);
    for(const b of all('[data-approach]')) selected(b,b.dataset.approach===approach);
    const fit=rigFor(),count=limitFor(pick);
    const used=REFITS.filter(r=>fit[r.id]).length;
    get('fitChoices').hidden=!count;
    const help=used===count?'Remove a refit to swap':used?'Choose '+(count-used)+' more':'Choose up to '+count;
    get('fitNote').innerHTML=count?
      `<b>${used}/${count} refits</b> · ${help}`:
      '<b>First refit</b> · Defeat the Reef Hound to open a slot.';
    for(const b of all('[data-refit]')) {
      const on=fit[b.dataset.refit];
      selected(b,on);
      b.disabled=!on && used>=count;
    }
    get('leaving').textContent=voyage && stop && !restart?
      arriving?'Next duel':setup.voyage?'Restarts this sea':'Resume voyage':
      voyage && stop?'Replaces your voyage':'New duel';
    get('extras').textContent='Build deck · '+sizeOf(pick);
    get('depart').textContent=voyage?'Set sail':'Start trial';
  }

  get('voyage').onclick=()=>{pick=route;show();};
  get('trials').onclick=()=>{pick=test;show();};
  for(const b of all('[data-hull]')) b.onclick=()=>{Object.assign(pick,pickHull(pick,+b.dataset.hull));show();};
  for(const b of all('[data-sea]')) b.onclick=()=>{pick.sea=+b.dataset.sea;show();};
  for(const b of all('[data-approach]')) b.onclick=()=>{pick.approach=b.dataset.approach;show();};
  for(const b of all('[data-refit]')) b.onclick=()=>{
    const fit=rigFor(),id=b.dataset.refit;
    // Changing berth is reversible. Only editing a refit or sailing
    // commits the lower capacity of a smaller ship.
    Object.assign(draft(),fit,{[id]:!fit[id]});
    show();
  };
  const edit=tab=>library(pick,draft(),log,draft=>{Object.assign(pick,draft);show();},tab);
  get('chooseGear').onclick=()=>edit('gear');
  get('extras').onclick=()=>edit('gear');
  get('aboardSpecial').onclick=()=>edit('signature');
  get('cancel').onclick=close;
  get('depart').onclick=()=>{close();depart(pick,rigFor());};
  show();
  if(browse || outfit) edit(outfit?'gear':'any');
}

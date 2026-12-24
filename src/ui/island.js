import { mateText } from '../bells/shipText.js';
import { guidePage } from './signals.js';
import { islandJob } from './islandJobs.js';
import { deedTask } from '../systems/deeds.js';
import { islandTask } from '../systems/islandJourneys.js';
import { keeperEntry, shoreHint } from './firstChain.js';
import { hasDock, onCoast, siteToTake } from '../systems/firstChain.js';
import { landPath, port } from '../world/seaChart.js';
import { SEAS, regionOf, portName } from '../data/archipelago.js';
import { BANNERS, sworn } from '../data/banners.js';
import { PARTIES, skillCount } from '../data/launch.js';
import { OFFICERS, shoreMate, landingRules } from '../data/company.js';
import { STORIES, oathAt } from '../data/islandStories.js';
import { afterword, islandLine, stranded } from '../data/wanderers.js';
import { moored } from '../systems/fleet.js';
import { prepareParty } from '../systems/landing.js';
import { beachOfficers } from './harbour.js';

export function islandSight(foe,place,guest) {
  if(guest || place) return `<div class="shore-guard">
    <small>${guest?'Wanderer · '+guest.trade:place.ruin?'Ruin':'Dungeon'}</small><h2>${guest?.name??place.name}</h2>
    ${foe?`<div class="shore-summary"><button data-guard="${foe.key}" data-step="1">Scout defenders</button></div>`:''}
  </div>`;
  const {site,d,captain,guard,count,next,prev}=foe;
  const cycle=(target,move)=>`<button data-guard="${target}" data-step="${move}"
    aria-label="${move===1?'Next':'Previous'} defender">${move===1?'›':'‹'}</button>`;
  return `<div class="shore-guard">
    <small>${captain?'Captain':site.name} · ${guard} / ${count}</small>
    <h2 aria-live="polite">${d.name}</h2>
    ${count===1?'':cycle(prev,-1)+cycle(next,1)}
    <div class="shore-summary">
      <b>${foe.health} health　·　${foe.attack} attack　·　${d.defense} armour</b>
      <p>${d.behaviour}</p>
    </div></div>`;
}

function partySheet(s,foe,dock,menu,open) {
  const {d}=foe;
  const p=prepareParty(s,foe),officer=OFFICERS[shoreMate(s)];
  const roles=Object.entries(PARTIES).map(([key,role])=>{
    const order=menu.find(o=>o.id==='party.'+key);
    const isCurrent=role.name===p.party;
    const change=order && !isCurrent?`<button data-order="${order.id}">Send ${role.name.toLowerCase()}</button>`:'';
    return `<article><b>${role.name}${isCurrent?' · Ashore':''}</b>
      <ul>${role.skills.slice(0,skillCount(s)).map(([text])=>'<li>'+text+'</li>').join('')}</ul>${change}</article>`;
  }).join('');
  const perks=landingRules(s);
  return `<div class="shore-company">
    <div><strong>${p.party}</strong><small>Launch ${p.tier} · Rank ${p.rank}</small></div>
    ${p.advice?`<p class="${p.low?'unready':''}">${p.advice}</p>`:''}
    <details class="shore-tactics" ${open?'open':''}>
      <summary>${p.tier && dock?'Tactics & change party':'Tactics & landing party'}</summary>
      <h4>${foe.site.name} · ${d.name}</h4>
      <p class="compact-tip">${d.behaviour}</p>
      ${d.staged?'<p>'+d.staged.join(' → ')+'</p>':''}
      ${d.trait?.about?`<p><b>${d.trait.name}</b> · ${d.trait.about}</p>`:''}
      ${d.unbowed?`<p>Unbowed · At most ${d.unbowed} damage per round.${d.unbowedRage?' Hitting the limit gives it +'+d.unbowedRage+' Rage.':''} Block cannot carry over.</p>`:''}
      <h4>${officer.name} · ${officer.trade}</h4>
      <p>${officer.rules.keepBlock && d.unbowed?'The captain prevents her crew keeping Block.':officer.land} Open with ${perks.startWard} Ward. Guard +${perks.guardPlus} · Block +${perks.blockPlus} · Glow +${perks.glowStart}.</p>
      ${p.tier?`<p>${dock?'Change hands here. Your first mate stays.':'Walk back to the ship to change parties.'}</p>${roles}`:
        '<p>Fit the launch at a secure dock for 12 silver and one drill. Choose a shield crew, boarding hooks or lamp divers.</p>'}
    </details>
  </div>`;
}

export function meetWanderer(s,site) {
  const guest=stranded(s);
  if(!guest) return '';
  const found=site.nearby;
  return `<aside class="isle-job" style="--tint:#a8dcec">
    <small>Unlit lantern · ${site.name}</small><h4>${guest.name} · ${guest.trade}</h4>
    ${found?`<blockquote>${guest.words}</blockquote>
      <p>Open the dock to bring ${guest.name} aboard. Appoint as first mate under Crew.</p>
      <small>At sea · ${mateText(s,guest.key)}<br>Ashore · ${guest.land}</small>`:
      `<p>${islandLine(s)}</p><button data-walk="0">Walk to ${guest.name}</button>`}
  </aside>`;
}

/** The island's own words, under its name: how it opens, then how it closes,
 * whoever came aboard here, and at a fortress what a keeper left. */
function tale({ship:s,world:w},mission) {
  if(stranded(s) && !mission[0].nearby) return ''; // (the wanderer's card says it)
  const after=mission[3]?.done?afterword(s):'';
  return `<blockquote>${islandLine(s)??port(w,s.shore).line}${after?'<br>'+after:''}</blockquote>`+
    (regionOf(s.shore)?keeperEntry(s,s.shore):'');
}

/** The deed that does instead of the first sentry: what it is, what it costs and what it gives, before it is done. */
function deedCard(game) {
  const t=deedTask(game);
  if(!t) return '';
  return `<section class="isle-job" style="--tint:#d8b27b">
    <small>Deed · ${t.site.name}</small><h4>${t.title}</h4>
    <blockquote>${t.deed.ask}</blockquote>
    <p>Do this instead of fighting the ${t.foe}. The last guard will then fight.</p>
    <p><b>Cost</b> · ${t.cost}<br><b>Gain</b> · ${t.gift}</p>
    <button ${t.nearby?'data-order="deed"'+(t.blocked?' disabled':''):'data-walk="1"'}>${t.nearby?t.title:'Walk to '+t.site.name}${
      t.nearby&&t.blocked?'<small>You need more than '+t.cost+'</small>':''}</button>
  </section>`;
}

export function islandPage(game,mission,foe,menu,buttons,open) {
  const {ship:s,world:w,player}=game;
  const dock=moored(game),story=STORIES[s.shore];
  const offered=menu.find(o=>o.id==='swear');
  const untested=!mission.some(t=>t.done);
  const region=regionOf(s.shore);
  const bonus=25+region*5;
  const oath=story?`<p><b>Oath · ${story.oath}.</b> ${oathAt(s.shore).text}. Open this dock for ${bonus} bonus silver and an honour for ${BANNERS[region].name}.</p>`:'';
  const focus=siteToTake(s);
  // The way on comes first, in sight. A job is on top only where it can be done. A deed is the other way past the
  // first sentry, so it stands right under the fight it would save.
  const atJob=!!islandTask(game)?.nearby;
  // (The spot to take next leads: on a small phone the third row is below the fold.)
  const spots=mission.filter(t=>t.index===focus).concat(mission.filter(t=>t.index!==focus)).map(t=>{
    if (t.index===0 && offered) return '';
    const steps=t.nearby || t.needs || t.done ? 0 : landPath(game,t.at)?.length-1;
    const label=t.done?'Secured':t.needs?'Locked':t.nearby?t.index?'Fight':'Search':'Walk · '+steps;
    const action=t.nearby?'data-order="site.'+t.index+'"':'data-walk="'+t.index+'"';
    return `<button ${action} ${t.done||t.needs?'disabled':''} class="${foe?.site===t?'shore-subject':''} ${t.index===focus?'coast-course':''}">
      <small>${label}</small><strong>${t.index?t.index+' · ':''}${t.name}</strong><small>${t.hint}</small></button>`;
  }).join('');
  return `<div class="shore-plans">
    <small>${SEAS[region].name} · ${dock?'At the ship':'Inland'} · ${player.health}/${player.maxHealth} health</small>
    <h3>${portName(s.shore)}</h3>
    ${mission[3].done?tale(game,mission):''}
    ${atJob?islandJob(game):''}
    ${shoreHint(game,mission,dock)}
    ${sworn(s)?oath+buttons(menu.filter(o=>o.id==='withdraw')):untested&&story?
      (offered?'<div class="fleet-grid">'+'<button class="coast-course" data-order="site.0"><strong>Take supplies</strong><small>+1 repair kit. Heals up to 20.</small></button>'+
        buttons([{...offered,label:'Swear an oath',hint:oathAt(s.shore).text+'. +'+bonus+' silver if you win here.'}])+'</div>':
      onCoast(s)?'':'<p>Visit '+story.names[0]+' before either sentry for supplies or a harder oath.</p>'):''}
    <div class="fleet-grid">${spots}</div>
    ${deedCard(game)}
    ${meetWanderer(s,mission[0])}
    ${atJob?'':islandJob(game)}
    ${guidePage(game,menu,mission)}
    ${foe && (hasDock(s) || !s.bells)?partySheet(s,foe,dock,menu,open):''}
    ${beachOfficers(s,menu)}
    <div class="fleet-grid">${dock ? buttons(menu.filter(o=>['cast','boss','rest'].includes(o.id))) : onCoast(s) && mission[3].done?'':'<button data-walk="dock">Walk back to ship</button>'}
    <button data-close>Explore on foot</button></div>
    ${mission[3].done?'':tale(game,mission)}</div>`;
}

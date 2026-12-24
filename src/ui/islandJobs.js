/** Shore orders and the captain’s record share the same route and costs. */
import { QUESTS, progressAt, earned, cacheSilver } from '../data/islandQuests.js';
import { SEAS, inText, portName } from '../data/archipelago.js';
import { sworn } from '../data/banners.js';
import { cleared, landPath } from '../world/seaChart.js';
import { islandTask, routeRequirement } from '../systems/islandJourneys.js';
import { sentriesToGo } from '../systems/firstChain.js';
import { moored } from '../systems/fleet.js';
import { lanternNotes, nellAboard } from '../data/wanderers.js';
import { BUILDINGS, LAMP } from '../data/harbour.js';
import { harbourVoices } from '../data/harbourVoices.js';

// A route that makes you beat a sentry leaves none that has to be bypassed.
const bypassed=(s,q,job)=>!sworn(s) && sentriesToGo(s,q.ruin) && !s.sites.includes(q.ruin+'.'+job.pass)
  && !job.route.some(r=>r.test==='guard' && !s.sites.includes(q.ruin+'.'+r.at));

// The glass catches a little of the player's light. The wick stays dark.
const lantern=(lit=false)=>`<svg class="cold-lantern" viewBox="0 0 64 92" aria-hidden="true" fill="none" stroke-linejoin="round" stroke-linecap="round">
  <path stroke="#9a7760" stroke-width="3" d="M26 18C6 -1 59 -2 38 18M16 39L9 32 11 26M48 39L55 32 53 26"/>
  <path fill="#171927" stroke="#876347" stroke-width="2" d="M14 31H50L46 74H18Z"/>
  <path fill="${lit?'#e98a3c':'#36505b'}" d="M19 36H45L42 68H22Z"/>
  <path fill="${lit?'#ffd68a':'#172536'}" d="M20 43L40 36H45L42 68H22Z"/>
  <path stroke="#afc8c4" d="M43 43L33 51 34 55 27 58M33 51L27 48 25 42M22 40V48"/>
  <path stroke="#a78463" stroke-width="2" d="M30 66V61L33 59M26 68H37"/>
  <path fill="#3a2c2a" stroke="#bb9469" stroke-width="2" d="M8 32L23 21 24 16H40L41 21 56 32ZM19 72H45L52 82H12Z"/>
  <path stroke="#d8b27b" stroke-width="2" d="M21 27L27 23M25 19H36M15 35L20 71M49 35L44 71M19 79H32"/>
</svg>`;

export function lanternLog(s) {
  const notes=lanternNotes(s);
  const lit=notes.every(n=>n.lit);
  return `<details class="isle-job lantern-log" style="--tint:#94b4b9">
    <summary>${lantern(lit)} <strong>By your light</strong><br>Wanderers aboard</summary>
    <p>${lit?'They came this far by your light. On the first morning their own lanterns caught.':
      'They made it this far before their lanterns lost their glow. Now they travel by yours.'}</p>
    ${notes.map(n=>`<b>${n.name} · ${portName(n.port)}</b><blockquote>${n.words}</blockquote>`).join('')}
    ${harbourVoices(s).map(v=>`<b>${v.name} · ${(BUILDINGS[v.id]??LAMP).name}</b><blockquote>${v.words}</blockquote>`).join('')}
  </details>`;
}

function stopName(w,q,at) {
  return at==='boat'?'Ship':at==='ruin'?q.landmark:w.chart.sites[q.ruin][at].name;
}

function offer(game,q,choice) {
  const {world:w,ship:s}=game;
  const job=q[choice];
  const costs=job.route.map(r=>routeRequirement(game,q,r)).filter(r=>r.cost);
  const bypass=bypassed(s,q,job);
  return `<button class="isle-promise" data-order="quest.${choice}">
    <small>${choice==='land'?'Landing party':'Ship'} · ${job.favour}</small>
    <strong>${job.title}</strong><span>${job.perk}.</span>
    ${costs.map(({site,cost})=>`<small>${site.name} · ${cost}.</small>`).join('')}
    <small>${job.route.map(r=>stopName(w,q,r.at)).join(' → ')}${bypass?'<br>Bypass '+stopName(w,q,job.pass):''}</small>
  </button>`;
}

function toIsland(game,id) {
  const {ship:s}=game;
  if(s.shore===id) return '<button data-tab="island">Island orders</button>';
  if(s.shore && !moored(game)) return '<button data-walk="dock">Walk back to ship</button>';
  return `<button data-lead="${id}.0">${s.shore?'Cast off · ':''}Plot ${inText(portName(id))}</button>`;
}

export function islandJob(game) {
  const t=islandTask(game);
  if(!t) return '';
  const {world:w,ship:s}=game;
  const {q,place,record,job,ruin,stop,site,at,name,cost,blocked,nearby}=t;
  const {choice,step,haul}=record;
  const reward=earned(s,q);
  const walk=()=>`<button data-walk="task">Walk to ${inText(name)} · ${landPath(game,at).length-1}</button>`;
  const go=id=>`<p>Next · ${portName(id)} — ${id===q.ruin?q.landmark:q.dungeon}.</p>${toIsland(game,id)}`;
  let body='';
  if(reward) body=`<p>${job.end}</p><b>${job.favour}</b> · ${job.perk}.`;
  if(ruin && !reward) {
    if(!choice) {
      body=nearby
        ? `<blockquote>${q.trace}</blockquote><p>Choose one promise for this tide. ${haul?'You have the '+q.relic+'. Complete the route to earn your reward.':'Complete the route and recover the '+q.relic+' at '+inText(portName(q.deep))+'.'}</p>
           <div class="isle-choices">${offer(game,q,'land')}${offer(game,q,'sea')}</div>`
        : `<p>${q.clue}${haul?' Bring the '+q.relic+' here.':''}</p>${walk()}`;
    } else if(stop) {
      const duel=site && cost && nearby?`<button data-order="site.${site.index}">Fight at ${name}</button>`:'';
      body=`<p>${job.title} · ${step+1}/${job.route.length}<br><b>${stop.action}</b> · ${name}</p>
        ${cost?`<p>${cost}.${t.test==='kit'?' Kits · '+s.repairs:''}</p>`:''}
        ${nearby?`<div class="isle-choices">${blocked?'':`<button data-order="quest.step">${stop.action}</button>`}${duel}</div>`:walk()}`;
    } else body=`<p>${job.title} · Done. Find the ${q.relic} to earn ${job.favour}.</p>${go(q.deep)}`;
    if(!cleared(s,q.ruin) && (!job || stop)) {
      if(sworn(s)) body+='<small>Oath active · Fight both sentries.</small>';
      else if(job && bypassed(s,q,job)) {
        body+=`<small>Bypass ${stopName(w,q,job.pass)} by finishing this route.</small>`;
      } else if(!job && nearby && sentriesToGo(s)) body+='<small>Bypassing a fight gives up its loot and healing.</small>';
    }
  } else if(!ruin) {
    if(!reward) body=haul?`<p>Recovered the ${q.relic}.</p>${go(q.ruin)}`:
      `<p>Recover the <b>${q.relic}</b>. Its story begins at ${inText(q.landmark)} on ${inText(portName(q.ruin))}.</p>`;
    if(haul!==7 || !reward) {
      body+=`<p>${haul?'Hidden finds · '+countFinds(haul)+'/2':'Hidden inside · '+cacheSilver(q)+' silver and 2 pearls'}.</p>
        ${nearby?`<button data-order="quest.enter">${haul?'Revisit':'Enter'} ${inText(q.dungeon)}</button>`:walk()}`;
    }
    if(!cleared(s,q.deep) && (sworn(s) || sentriesToGo(s,q.deep) && !haul)) body+=`<small>${sworn(s)?'Oath active · Fight both sentries.':'Bring out the relic to bypass sentry 1. The last guard will then fight.'}</small>`;
  }
  return `<section class="isle-job" style="--tint:${SEAS[q.region].colour}">
    <small>${ruin?'Ruin':'Dungeon'} · ${place.name}${reward?' · Fulfilled':''}</small>
    ${q.ruin==='tide' && ruin && !nellAboard(s)?lantern():''}
    <h4>${q.title}</h4>${body}
    ${q.ruin==='tide' && nellAboard(s)?'<p>Nell is aboard. Read <b>By your light</b> in the Log.</p>':''}
  </section>`;
}

const countFinds=n=>Number(!!(n&1))+Number(!!(n&2));
export const questCount=s=>QUESTS.filter(q=>earned(s,q)).length;
export function islandLog(game) {
  const {world:w,ship:s}=game;
  const count=QUESTS.reduce((n,q)=>n+countFinds(progressAt(s,q).haul),0);
  const entries=QUESTS.map(q=>{
    const sea=SEAS[q.region];
    if(q.region>s.chains) return `<p>${sea.name} · Break chain ${q.region} to sail here.</p>`;
    const {choice,step,haul}=progressAt(s,q);
    const job=q[choice],stop=job?.route[step];
    const title=stop?stop.action+' · '+stopName(w,q,stop.at):choice?'Route complete':'Investigate the ruins';
    return `<article class="isle-job" style="--tint:${sea.colour}">
      <small>${sea.name}${earned(s,q)?' · Fulfilled':''}</small><h4>${q.title}</h4>
      ${job?`<p>${job.title} · ${step}/${job.route.length} stops<br>
        <b>${earned(s,q)?'Active':'Reward'} · ${job.favour}</b> — ${job.perk}.</p>`:''}
      <div class="isle-choices">
        <div><b>${q.landmark}</b><p>${portName(q.ruin)}<br>${title}</p>${!choice || stop?toIsland(game,q.ruin):''}</div>
        <div><b>${q.dungeon}</b><p>${portName(q.deep)}<br>${haul?'Relic found · '+countFinds(haul)+'/2 caches':q.relic}</p>${haul!==7?toIsland(game,q.deep):''}</div>
      </div></article>`;
  });
  return `<h3>Island stories</h3><p>${questCount(s)}/6 promises kept · ${count}/12 hidden caches</p>
    <p>Explore the ruins and the dungeon in either order. Your choice lasts until the next tide.</p>
    ${entries.join('')}<button data-tab="log">Back to log</button>`;
}

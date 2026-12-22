import { PARTIES, LAUNCH, partyOf, launchLimit, skillCount } from '../data/launch.js';
import { drills, renown, landingRank } from '../data/company.js';

const crest={
  shields:'M3 5L12 2L21 5V13L12 22L3 13ZM12 2V22 M4 9H20',
  lamps:'M8 5A4 4 0 1 1 16 5M7 6H17L20 9L17 19H7L4 9ZM3 9H21 M6 22H18M12 10L10 15L12 17L14 15Z',
  hooks:'M8 6L18 16A4 4 0 1 0 21 13L17 13 M16 6L6 16A4 4 0 1 1 3 13L7 13 M5 3L9 5L7 7ZM19 3L15 5L17 7Z',
};
const badge=key=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+crest[key]+'"/></svg>';

export function launchButton(s) {
  const tier=s.launch??0, next=LAUNCH[tier];
  const ready=next && tier<launchLimit(s) && drills(s)>=next.drills && s.bank>=next.silver;
  return `<button class="launch-button" data-tab="launch">${badge(s.party??'shields')}
    <span><strong>Landing party · Launch ${tier}/6</strong>
    <small>${ready?'Upgrade available · '+next.name:tier?partyOf(s).name+' · Rank '+landingRank(s)+' ashore':'Spend silver and drills to equip the crew'}</small></span>
  </button>`;
}

// A plan view of the launch. One lit pair of oars per refit.
function boat(tier) {
  const oars=LAUNCH.map((_,i)=>{
    const oar='<path d="M7 4L-8 31L-11 32L-15 41L-12 43L-6 35L-7 32L8 4Z"/>';
    return `<g transform="translate(${66+29*i} 46)" fill="${i<tier?'#f7b776':'#46303a'}" stroke="${i<tier?'#ffd3a1':'#916257'}" stroke-width=".8">
      <path d="M-3 -14H3V14H-3Z"/>${oar}<g transform="scale(1 -1)">${oar}</g>
    </g>`;
  }).join('');
  return `<svg class="launch-drawing" viewBox="0 0 288 92" aria-hidden="true">
    <path d="M6 30H72L16 35M22 45H104L6 49M10 57H61L18 62" fill="#984239"/>
    <path d="M29 31Q103 22 213 28Q244 30 275 46Q246 64 213 64Q105 70 29 61Z" stroke="#dea47a" stroke-width="2" fill="#662c2b"/>
    <path d="M35 35Q210 16 263 46Q210 76 35 57Z" fill="#23121a" stroke="#ac6343"/>
    <path d="M39 42H247M39 50H247M48 34V58M230 36V56" stroke="#8e4836" fill="none"/>
    <path d="M241 33L274 46L241 59ZM32 31L46 35V57L32 61Z" fill="#c07347" stroke="#ffcf8c"/>
    ${oars}
    <path d="M232 46L245 40L258 46L245 52Z" fill="#ffdc91" stroke="#903938"/>
    <circle cx="245" cy="46" r="4" fill="#4a0d25"/>
    <circle cx="245" cy="46" r="1.5" fill="#f09c57"/></svg>`;
}

export function launchPage(s,menu) {
  const tier=s.launch??0, next=LAUNCH[tier], active=skillCount(s);
  const buy=menu.find(o=>o.id==='launch');
  const skill=(label,stage)=>`<li class="${stage<active?'aboard':'waiting'}"><b>${stage<active?'◆':'L'+(2*stage+1)}</b> ${label}</li>`;
  const roster=Object.entries(PARTIES).map(([key,party])=>{
    const current=tier>0 && partyOf(s)===party;
    const order=tier && !current?`<button data-order="party.${key}">Embark ${party.name.toLowerCase()}</button>`:'';
    return `<article class="landing-role ${current?'selected':''}">
      <h4>${badge(key)}${party.name}${current?'<b>Aboard</b>':''}</h4>
      <ul>${party.skills.map(([text],i)=>skill(text,i)).join('')}</ul>${order}</article>`;
  }).join('');
  return `<div class="launch-book">
    <div class="launch-heading"><h3>Ship’s launch</h3><button data-tab="crew">Crew</button></div>
    <div class="launch-plan">
      <div><span>Launch ${tier}/6</span><b>${drills(s)} drills</b></div>${boat(tier)}
      <div><span>Company ${renown(s)}</span><b>Rank ${landingRank(s)} ashore</b></div>
    </div>
    ${next?`<button data-order="launch" ${buy.disabled?'disabled':''}>
      <strong>${tier+1} · ${buy.label}</strong><b>${buy.hint}</b><span>${next.benefit}</span></button>`:
      '<p>Fully crewed. Play and keep one extra card per turn.</p>'}
    <p>Each refit carries another rank of the company ashore, up to 6. Earn a drill from each secure island and every four wins at sea.</p>
    <details><summary>All six refits</summary><ol>${LAUNCH.map((p,i)=>`<li><b>${p.name}</b> · ${i<tier?'Fitted':p.silver+' silver · '+p.drills+(p.drills===1?' drill':' drills')}<br>${p.benefit}</li>`).join('')}</ol></details>
    <h3>Landing party</h3>
    <p>Change parties for free beside your ship, even on hostile shores. Skills unlock at launch levels 1, 3 and 5. The first mate comes too.</p>
    ${roster}
  </div>`;
}

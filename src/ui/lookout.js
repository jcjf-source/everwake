import { salvoAt, threshold } from '../bells/rivals.js';
import { warning } from '../bells/tactics.js';
import { shipTarget } from '../bells/boarding.js';
import { STATIONS } from '../bells/cards.js';
import { seaBrief } from './seaRules.js';
import { SEAS } from '../data/archipelago.js';
import { SEA_REPORTS } from '../data/seaReports.js';
import { SURFACING } from '../systems/surfacing.js';
import { LEGENDS, revealed } from '../data/legends.js';
import { convoyFoe } from '../data/convoys.js';
import { FOES, LANES, targetLanes } from '../systems/naval.js';
import { callSign, guardian, readiness } from '../systems/seaReadiness.js';
import { RAIDERS } from '../render/shipPlans.js';

export const lookoutTurn=m=>RAIDERS.includes(m.kind)?1:.5;

export function studyTarget(s,way,nearby=[]) {
  if (way?.lookout) return way.lookout.mark;
  if (s.convoy) return {type:'convoy',kind:convoyFoe(s.convoy),sea:s.convoy.sea};
  const close=nearby.find(m=>['guard','hunt','legend','abyss'].includes(m.type));
  return close??guardian(s.chains);
}

export function lookoutButton(s,m) {
  const report=readiness(s,m);
  const detail=report.issues[0]??report.health+' HP';
  return `<button class="lookout-call ${report.over?'severe':''}" data-tab="lookout">
    <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 21L8 29L14 25L9 17ZM12 21L19 17L15 10L7 15M17 15L28 10L24 3L13 8M4 26L2 28M26 4L30 2M28 14L30 17M18 5L17 2"/></svg>
    <span>Scout ${report.name}<small>${report.label} · ${detail}</small></span>
    <i aria-hidden="true">›</i></button>`;
}

export function lookoutView(m,angle,threeD) {
  const title=m.sea===6?'The Black Abyss':SEAS[m.sea].name;
  const angles=threeD?[[0,'Right'],[.5,'Centre'],[1,'Left']]:[[0,'Right'],[1,'Left']];
  return `<small>Lookout · ${title}</small><h2>${callSign(m)}</h2>
    <div class="yard-turn" role="group" aria-label="Viewing angle">
    ${angles.map(([value,label])=>`<button data-look="${value}" aria-pressed="${value===angle}">${label}</button>`).join('')}</div>`;
}

export function contactsBook(s,target) {
  const entries=[];
  for (const [i,sea] of SEAS.entries()) {
    if (i>s.chains) break;
    // (A guardian that hasn't fallen has a page of its own, below.)
    for (const kind of sea.foes) if (kind!==sea.guardian || i<s.chains) entries.push({kind,type:'hunt',sea:i});
    if (revealed(s,i)) entries.push({kind:LEGENDS[i].kind,type:'legend',sea:i});
    entries.push(guardian(i));
  }
  if(s.chains>=6) entries.push(guardian(6));
  const same=m=>m.kind===target.kind && m.sea===target.sea && (m.type===target.type || target.type==='guard' && m.type==='hunt');
  const found=entries.findIndex(same);
  if (found<0) entries.unshift(target);
  else entries[found]=target;
  return {entries,index:Math.max(0,found)};
}

function lines(m) {
  return FOES[m.kind].pattern.map((width,i)=>{
    const lanes=targetLanes(3,width);
    const desc='Round '+(i+1)+' · Fire in lanes '+lanes.map(j=>j+1).join(', ');
    return `<div role="img" title="${desc}" aria-label="${desc}"><b>${i+1}</b>
      ${Array.from({length:LANES},(_,j)=>`<i class="${lanes.includes(j)?'foe-hit':''} ${j>=2&&j<=4?'foe-lane':''}"></i>`).join('')}</div>`;
  }).join('');
}

function needs(s,a,yard) {
  const values=[['Hull',s.hull,a.need.hull],['Weapon',a.gun,a.need.weapons],['Fitted',s.slots.length,a.need.slots]];
  const advice=a.issues.length?a.issues.join(' · '):'You meet the suggested loadout.';
  return `<div class="lookout-fit ${a.over?'severe':''}">
    <div><strong>${a.label}</strong><small>Aboard / suggested</small></div>
    <div class="lookout-thresholds">${values.map(([name,value,need])=>`<span>
      <small>${name}</small><b class="${value<need?'alert':''}">${value} / ${need}</b></span>`).join('')}</div>
    <p>${advice}</p>
    ${yard&&a.issues.length?'<div class="lookout-links"><button data-tab="ships">Hulls</button><button data-tab="systems">Systems</button><button data-tab="locker">Fittings</button></div>':''}
    <small>Weapon uses your higher Harpoon or Battery rank. A skilled crew can fight below these marks.</small>
  </div>`;
}

function bellsReport(s,a,arrival) {
  const r=a.rival;
  const wake=arrival?.sea===a.mark.sea?arrival.wake:s.wake;
  const w=warning({rival:r,round:r.strike.first,cardOrders:true},0);
  const due=w.first+1;
  const salvo=(round,primed)=>salvoAt({round,primed,wake,rival:r,firepower:r.power-Number(s.mate==='venn')});
  const attacks=Array.from({length:4},(_,i)=>salvo(i+1,i+1===due));
  const breakAt=threshold({rival:r,foe:r.hp,maxFoe:r.hp});
  return `<h4>${r.attack} · First four turns if uninterrupted</h4>
    <div class="lookout-pattern">${attacks.map(({power,station,move},i)=>
      `<span${i+1===due?' class="charged"':''}><small>Turn ${i+1}</small>${STATIONS[station]}<b>${power}</b><small>${move.name}</small></span>`).join('')}</div>
    <p><b>${attacks[0].move.name}.</b> ${attacks[0].move.advice}</p>
    <p><b>${w.name} · Turn ${due}.</b> The highlighted strike includes ${w.extra} extra damage.
      ${w.answer} on turn ${due} to stop all return fire that turn. Nothing stops it earlier, so keep a card for it.
      Each new warning comes three turns later.${r.kind==='leviathan'?' The way to interrupt changes each phase.':''}</p>
    <p>Match the incoming damage with guard to protect the targeted station. If it breaks, use Patch before asking the station to work.</p>
    ${shipTarget(r.kind)?'<p><b>Boardable.</b> Land a hit to send boarders this turn. Finish with a bow hit and you can also board next turn.</p>':''}
    ${breakAt?`<p>${r.stages} phases. At ${breakAt} hull the enemy breaks away. Both sides stop firing. Each new phase raises attack by 2 and changes the target order.</p>`:''}
    ${r.trait?'<p><b>'+r.trait.line+'.</b> '+r.trait.text+'</p>':''}
    ${r.armour && !r.trait?.sealed?'<p>Armour absorbs up to '+r.armour+' on the first hit each turn. Boost a hit to pierce it, or lead with a light shot.</p>':''}
    ${r.echo?'<p>At 60 Wake and above add 4 to the attack. The figures above assume '+wake+' Wake.</p>':''}`;
}

export function lookoutPage(s,book,yard,back,arrival) {
  const {index,entries}=book;
  const m=entries[index];
  const a=readiness(s,m);
  const [lore,advice]=SEA_REPORTS[m.kind];
  const role=({boss:'Guardian',abyss:'The last hunt',legend:'Legend',convoy:'Convoy',guard:'Blockade',hunt:'Patrol'})[m.type];
  const cycle=(n,action)=>`<button data-contact-index="${(index+n+entries.length)%entries.length}" data-cycle="${n}" aria-label="${action} enemy">${n>0?'›':'‹'}</button>`;
  return `<div class="lookout">
    <div class="yard-heading">${cycle(-1,'Previous')}<div><small>${role} · ${index+1} / ${entries.length}</small>
      <h3>${a.name}</h3></div>${cycle(1,'Next')}</div>
    <div class="foe-signals"><span><small>Health</small>${a.health}</span>
      <span><small>Armour</small>${a.armour}</span>${a.rival?'<span><small>Phases</small>'+a.rival.stages+'</span>':'<span><small>Weak point</small>'+FOES[m.kind].weak+'</span>'}</div>
    <p class="lookout-tip">${a.rival?a.rival.style:advice}${!a.rival && m.type==='boss' && m.sea===0?' Ride the breaker with an intact bow to avoid 4–6 drag.':''}</p>
    ${m.type==='abyss' && s.surfaced==='scarred'?'<p class="lookout-tip"><b>Scarred.</b> Your crew took a plate off its flank when it surfaced. It has '+SURFACING.scar+'% less hull, counted above.</p>':''}
    ${seaBrief(a.rival?Math.min(5,m.sea):m.sea,arrival,s)}
    ${needs(s,a,yard)}
    ${a.rival?bellsReport(s,a,arrival):`<h4>${FOES[m.kind].attack} · ${a.power} per red lane on opening fire</h4>
    <div class="lookout-fire">${lines(m)}</div>
    <p>Pattern from the centre lane. Red fire locks in before you steer. ${a.boss?'A new phase changes the formation.':''}
      ${a.armour?'Pierce armour with a weak-point harpoon or smash it with a full broadside.':''}</p>`}
    <blockquote>${lore}</blockquote>
    <button class="lookout-back" data-tab="${back}">Return to ${({deck:s.shore?'dock':'chart',view:'ship',log:'log',island:'island'})[back]??'log'}</button>
    <h4>Known waters</h4>
    ${[...SEAS,{name:'Black Abyss'}].slice(0,s.chains+1).map((sea,i)=>
      '<div class="sea-title">'+sea.name+'</div><div class="fleet-grid">'+entries.map((target,j)=>target.sea===i?
        '<button data-contact-index="'+j+'" aria-pressed="'+(j===index)+'">'+(['boss','legend','abyss'].includes(target.type)?'◆ ':'')+callSign(target)+'</button>':'').join('')+'</div>').join('')}
  </div>`;
}

import { intentOf } from '../systems/navalIntents.js';
import { STATIONS, DAMAGE, lanes, LANES, orders, incoming } from '../systems/naval.js';

const rest={
  'Need crew':'Crew','Next round':'Next','Mend bow':'Mend','No manoeuvre':'Clear',
  'Need broadside':'Guns','Align hull':'Aim','Align bow':'Aim ◆','No wave':'Calm',
  'Aligned':'On ◆','Submerged':'Deep',
};

// Count hull damage after absorption
// on the ship, potential force in open water, and flag non-damaging
// manoeuvres separately (e.g. a song or boarding party).
export function deck(s) {
  const b=s.battle;
  const {harm,wave,chain}=incoming(s);
  const intent=intentOf(b);
  const stations=lanes(b);
  const menu=s.stations || s.damage.some(Boolean)?orders(s):[];
  return Array.from({length:LANES},(_,lane)=>{
    const i=stations.indexOf(lane);
    const aboard=i>=0;
    const danger=b.targets.includes(lane);
    const broken=aboard && s.damage[i];
    const repair=broken && menu.find(o=>o.id==='fix'+i);
    const call=aboard && !broken && menu.find(o=>o.station===i);
    const tag=broken || call?'button':'span';
    const marked=intent?.lane===lane;
    const crest=wave?.lane===lane;
    const iron=chain?.lane===lane;
    const tender=b.escortLane===lane && !!s.convoy.hp;
    const force=(danger?b.power:0)+(crest?wave.power:0)+(iron?chain.power:0);
    const hit=(aboard?harm[i]:force)+(marked?intent.hit??0:0);
    const flag=crest?(wave.riding?'Ride':'Wave'):'';
    const result=hit?'↓ '+hit:danger || iron || crest && !wave.riding?'Blocked':aboard && !marked && !flag && !broken?'Safe':'';
    const description=['Lane '+(lane+1),tender && 'Tender',aboard && STATIONS[i],danger && 'Fire '+b.power,
      marked && intent.name,iron && 'Falling chain '+chain.power,crest && (wave.riding?'Riding breaker':'Breaker '+wave.power),
      result,broken && DAMAGE[i],broken && 'Mend '+STATIONS[i]+' for '+repair.cost+' crew',
      call && call.label,call && (call.reason||call.cost+' crew')].filter(Boolean).join(' · ');
    const classes=[aboard && 'aboard',danger && 'danger',marked && 'marked',iron && 'falling',crest && 'crest',
      wave?.riding && crest && 'riding',call && 'on-duty',tender && 'escort-lane'].filter(Boolean).join(' ');
    const action=broken?'data-order="fix'+i+'" '+(repair.disabled?'disabled':''):
      call?'data-post="'+call.id+'" aria-haspopup="dialog" '+(call.disabled?'disabled':''):'';
    return `<${tag} ${action} class="${classes}" title="${description}" aria-label="${description}">
      ${tender?'<strong>Tender</strong>':''}
      ${aboard?'<strong>'+STATIONS[i]+'</strong>':!marked && !crest && !danger?lane+1:''}
      ${broken?'<em>'+DAMAGE[i]+'</em><u>Fix '+repair.cost+'</u>':''}
      ${call?'<u>'+(call.disabled?(rest[call.reason]??call.reason):call.short+' '+call.cost)+'</u>':''}
      ${flag?'<i>'+flag+'</i>':''}
      ${marked||result?'<b>'+(marked?'! ':'')+result+'</b>':''}
    </${tag}>`;
  }).join('');
}

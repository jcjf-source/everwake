import { callSign, readiness } from '../systems/seaReadiness.js';
import { HULLS, PARTS, SYSTEMS, upgradeCost, rankLimit, hullOf } from '../data/shipyard.js';
import { LEGENDS } from '../data/legends.js';
import { SEA_REPORTS } from '../data/seaReports.js';
import { answerTo, STRIKES } from '../bells/tactics.js';
import { STATION_NAMES, watchOf } from '../data/stations.js';

const elements={
  fire:['Red fire','#f28160','Leave the red lanes or cancel fire with a chain shot. Mist works quietly.'],
  crest:['Breaker','#70d7cf','Turn the intact bow into white water. Riding costs no hull and earns one crew.'],
  chain:['Falling chain','#e7a2fc','Leave the violet lane or brace. One loud shot makes the chain hit harder. A muffled broadside keeps it quiet.'],
  drag:['Drag','#818eea','A guardian pulls even in clear lanes. Ride over the crest to escape all drag.'],
  special:['Manoeuvre','#edbc60','An amber attack bypasses guard. Harpoon the diamond or move clear.'],
  toll:['Last bell','#ceabf8','Leave one crew free on even rounds. At 70 Wake the bell rings every round.'],
  flood:['Flooding','#b9a2d4','Pump the gun deck before ending the round. A leak costs one hull even in clear water.'],
};

const cardHits={
  fire:['Hit','#f28160','Compare guard with the incoming attack. Take shelter is always aboard. Repair a damaged helm to use it.'],
  drag:['Deep water','#818eea','The deep takes more hull each turn after the twelfth. Look for a stronger shot or a second hit on the same turn.'],
  special:['Breach','#edbc60','Each breach at 100 Wake costs 9 hull. Try a quiet bow hit before firing powder.'],
  toll:elements.toll,
  thorns:['Thorns','#a6d988','Each hit without a boost costs 3 hull against the Timber Queen. Play Rally or another boost before a weapon.'],
};
export function causeOf(log) {
  if(log.cause==='withdraw') return ['Broke contact','The crew rowed back empty. The ship and its fittings are safe.'];
  if(log.cause==='undertow') return ['Undertow · 10 hull','A shot called the deep at 100 Wake. Even a killing blow can take your ship with it.'];
  if(log.cause==='breach') return ['Breach · '+log.wake+' Wake','The Leviathan heard the guns. Watch the high end of the Wake range before firing.'];
  const labels=log.bells?cardHits:elements;
  const hits=Object.keys(labels).filter(k=>log.hits[k]).sort((a,b)=>log.hits[b]-log.hits[a]);
  const lost=hits.reduce((total,key)=>total+log.hits[key],0);
  const hit=k=>'<span style="--ink:'+labels[k][1]+'">'+labels[k][0]+' '+log.hits[k]+'</span>';
  const bar=k=>'<i style="flex:'+log.hits[k]+';background:'+labels[k][1]+'"></i>';
  // Name the strike that landed and the way to stop it.
  const answer=hits[0]==='fire' && answerTo(log.strike);
  const tip=answer?STRIKES[log.enemy.kind].name+' hit for '+log.hits.fire+'. '+answer+' on the turn it is due to stop it.':!log.bells && log.damage[2] && ['crest','drag'].includes(hits[0])?
    'Mend the broken bow before turning into white water. Only a sound bow can ride a breaker.':labels[hits[0]][2];
  return [lost+' damage against '+log.hull+' hull',tip,
    '<div class="loss-bar" aria-hidden="true">'+hits.map(bar).join('')+'</div><div class="loss-key">'+hits.map(hit).join('')+'</div>'];
}

/** Why the ship was lost, for the end of the fight itself. */
export function lostTo(s) {
  const log=s.lastWatch;
  if(!log || s.losses!==log.rescue) return s.note;
  const [title,tip]=causeOf(log);
  return title+'. '+tip+' '+(log.cargo?'Cargo lost. ':'')+'Your fleet is safe.';
}

export function recoveryPlan(s,log) {
  const steps=[];
  const next=(tab,label,hint,tale)=>steps.push({tab,label,hint,tale});
  const info=readiness(s,log.enemy);
  const quiet=log.cause==='breach' || log.cause==='undertow';
  const raised=s.ranks;
  const [helm,guns]=watchOf(s);
  const recommend=(key,target,why)=>{
    if (raised[key]>=target || raised[key]>=rankLimit(s)) return;
    const cost=upgradeCost(s,key);
    if(cost<=s.bank) next('systems',SYSTEMS[key][0]+' '+(raised[key]+1)+' · '+cost+' silver',why);
  };
  if(s.bells) {
    if(log.hits?.special) recommend('felt',2,'Make powder shots quieter. Bow hits also lower Wake.');
    if(s.hull<info.need.hull) recommend('keel',info.need.weapons+1,'Each Planking rank adds three maximum hull.');
    if(info.gun<info.need.weapons || log.hits?.drag) {
      recommend('point',info.need.weapons+1,'Raise the damage of every bow card.');
      recommend('guns',info.need.weapons+1,'Increase Broadside and side weapon damage.');
    }
    if(s.slots.length<info.need.slots) next('locker','Review fittings','Fit a Mist flask to help absorb damage that gets through guard.');
    next('lookout','Scout '+info.name,'Check the enemy’s opening attacks, armour and suggested systems.');
    next('ships','Compare hulls','Try the other starter or change your signature and weapon under Captain’s deck.');
    return steps.slice(0,2);
  }
  if (quiet && guns!=='felt') {
    if (raised.felt>=2) next('stations','Muffled salvo','Train the gun crew to fire a broadside with zero Wake.');
    else recommend('felt',2,'Baffles lower the noise of every gun and unlock Muffled Salvo at rank two.');
  }
  if (s.hull<info.need.hull) recommend('keel',6,'A Planking rank adds three hull and takes one force off each breaker.');
  if (log.hits?.chain) {
    recommend('struts',6,'Bulkheads raise guard against a falling chain. Brace after clearing the red lanes.');
    const rank=s.carvings?.[0];
    if (!rank && s.chains) next('escorts','Escort Lamp oil','The first convoy earns Kingfisher. A direct harpoon adds 2 guard with it mounted.');
    else if (rank && s.prow!==0) next('prows','Mount Kingfisher','A direct harpoon adds '+(2*rank)+' guard against fire, breakers and falling chains.');
  }
  if (log.hits?.crest || log.hits?.drag) {
    if (helm!=='surf' && raised.keel>=3) next('stations','Ride the crest','Train your helm to meet a breaker for zero crew once per fight.');
  }
  if (info.gun<info.need.weapons) {
    if(raised.guns>raised.point && !quiet) recommend('guns',info.need.weapons,'Every battery rank adds up to three hits on a full broadside.');
    else recommend('point',info.need.weapons,'Bow weapon ranks raise quiet damage. A direct hit also breaks armour.');
  }
  if (s.slots.length<hullOf(s).slots) next('locker','Fill a spare slot','Fit another part before leaving port.');
  if (log.enemy.sea>0) {
    const available=[0,4,2,1,3,5].filter(i=>s.chains>=i);
    const isNew=i=>!s.parts.includes(LEGENDS[i].reward);
    const loose=available.find(i=>!isNew(i) && !s.slots.includes(LEGENDS[i].reward));
    const lead=available.find(isNew);
    if (loose!=null) {
      const part=PARTS[LEGENDS[loose].reward];
      next('locker','Fit '+part.name,part.text);
    }
    if (lead!=null) {
      const part=PARTS[LEGENDS[lead].reward];
      next('legends',LEGENDS[lead].title,'Hunt '+part.name+'. '+part.text,lead);
    }
  }
  const extra=s.slots.find(id=>PARTS[id].uses && !s.etched?.includes(id));
  if(extra && s.sites.some(id=>id.endsWith('.0'))) {
    next('dives','Pearl dives','Inlay '+PARTS[extra].name+' for an extra use in each fight. You have '+s.pearls+' of 8 pearls.');
  }
  if (!steps.length && s.slots.length<info.need.slots) {
    next('ships','Compare hulls','Aim for '+info.need.slots+' fittings with a refit or a larger ship.');
  }
  if(!steps.length) {
    next('systems','Raise a system',SEA_REPORTS[log.enemy.kind][1]);
  }
  return steps.slice(0,2);
}

export function lastWatchPanel(s,dock=false) {
  const log=s.lastWatch;
  if (!log || dock && (s.shore!=='harbour' || s.trip!==log.trip || s.losses!==log.rescue)) return '';
  const [title,tip,breakdown]=causeOf(log);
  const damage=STATION_NAMES.filter((_,i)=>log.damage[i]).join(' · ');
  const name=callSign(log.enemy);
  const links=dock?recoveryPlan(s,log).map(({tab,label,hint,tale})=>
    `<button data-tab="${tab}" ${tale!=null?'data-tale="'+tale+'"':''}><strong>${label}</strong><small>${hint}</small></button>`).join(''):'';
  const afloat=dock && s.flotsam && log.cargo && log.sank;
  const facts=`<small>${HULLS[log.hullId].name} · Round ${log.round} · ${log.wake} Wake</small>`;
  const foe=`<small>${name} · ${log.hp}/${log.maxHp} HP${log.enemy.kind==='leviathan'?' · Phase '+(log.phase+1)+'/4':''}</small>
      ${damage?'<small>Damaged going in · '+damage+'</small>':''}`;
  // On the dock it stands over the orders: what happened, and the rest folded.
  if(dock) return `<details class="last-watch" open>
    <summary>${log.cause==='withdraw'?'Fight called off':'Sunk by'} · ${name}</summary>
    <div><strong>${title}</strong><p>${tip}</p>
      ${afloat?'<button data-wreck>Cast off for wreck · '+s.flotsam.cargo+' cargo</button>':''}
      <details class="watch-more"><summary>What to change</summary>${facts}${breakdown??''}${foe}
      ${links?'<div class="fleet-grid">'+links+'</div>':''}</details>
    </div></details>`;
  return `<details class="last-watch">
    <summary>Last rescue at sea · ${name}</summary>
    <div>${facts}
      <strong>${title}</strong>${breakdown??''}
      <p>${tip}</p>
      ${foe}
    </div></details>`;
}

import { dawnCues } from './battleCues.js';
import { passageView } from '../render/passageView.js';
import { hullOf } from '../data/shipyard.js';
import { createAbyssView } from '../render/abyssView.js';
import { ANCHOR_NAMES } from '../data/anchors.js';
import { TIERS } from '../data/hulls.js';
import { SEAS } from '../data/archipelago.js';
import { atYard } from '../systems/fleet.js';
import { ALL_CHAINS, HOME, SCALE } from '../data/blackScale.js';
import { washOf } from '../world/seaLife.js';

const echoes=[
  'The harbour bell rings once. It has been lying on the seabed for a hundred years.',
  'Salt peels from the pillar. The names of the first fleet show through.',
  'For one breath the storm falls silent. Something below draws in the air.',
  'All the compasses turn together. Every needle points straight down.',
  'A length of iron sinks past the reef. A hand closes around it.',
  'The last link strikes the water. Under every ship, the sea draws back.',
];
export function severed(n) {
  const i=Math.floor((n-1)/2);
  return {pillar:i+1,title:'Pillar of '+ANCHOR_NAMES[i],heading:'Chain '+n+' / 6',
    name:SEAS[n-1].boss+' fell',story:echoes[n-1],next:n<6?SEAS[n].name+' opens':'Hunt the Leviathan at the red eye'};
}

/** What the character keeps, in words that stay true on a replay and on a later tide. */
function kept(s,chain) {
  const before=s.season>0?', paid on your first tide':'';
  if(chain) {
    const wash=washOf({chains:chain}),wider=wash>washOf({chains:chain-1});
    return `<div class="dawn-kept"><b>${HOME.chain} insight banked${before}</b>${wider?`<span>The Leviathan’s wake now reaches ${wash} nm</span>`:''}</div>`;
  }
  const chains=ALL_CHAINS*HOME.chain;
  return `<div class="dawn-kept dawn-scale"><svg viewBox="0 0 100 100" aria-hidden="true">${SCALE.picture()}</svg>
    <span><b>${SCALE.name}</b>${SCALE.about} Kept for good, on land too.</span>
    <span><b>${chains+HOME.leviathan} insight banked${before}</b>${chains} for the chains, ${HOME.leviathan} for the Leviathan.</span></div>`;
}

/** A replayable view only. No orders, timeouts, rewards or save writes. */
export function daybreak(dialog,{game,quality,motion,exportSave,sfx,score},chain=0) {
  const s=game.ship;
  const cut=chain?severed(chain):null;
  const tier=cut && TIERS.find(t=>t.chains===chain);
  const set=document.createElement('div');
  set.className='reach-dawn';
  set.innerHTML=`<canvas aria-hidden="true"></canvas>
    <div class="dawn-heading">
      <div><small><span>${cut?cut.heading:'Tide '+(s.season+1)}</span> <i></i> ${cut?cut.name:'The Leviathan is dead'}</small>
        <h2 tabindex="-1">${cut?cut.title:'The first morning'}</h2></div>
      <button data-hide>Hide controls</button>
    </div>
    <div class="dawn-foot">
      <div class="dawn-story">
        <p>${cut?cut.story:'Three knocks sound beneath the keel.<br>On the drowned stair, a lantern starts to climb.'}</p>
        <div>${cut?cut.next+(tier?' · '+tier.label+' hulls unlocked':''):hullOf(s).name+' · <span class="dawn-route">'+s.miles.toLocaleString('en-GB')+' nm · '+s.kills+' naval victories · </span>250 silver earned'}</div>
        ${kept(s,chain)}
      </div>
      <div class="dawn-actions">
        <span aria-live="polite"></span>
        <button data-save-tide>Export campaign</button>
        <button data-tab="log">Captain’s log</button>
        ${cut && atYard(game)?'<button data-tab="deck">Back to dock</button>':'<button data-close>'+(s.shore?'Return ashore':'Keep sailing')+'</button>'}
      </div>
    </div>
    <button data-restore aria-label="Show controls" hidden></button>`;
  dialog.append(set);
  const get=selector=>set.querySelector(selector);
  const restore=get('[data-restore]');
  const hide=get('[data-hide]');
  const boat={x:0,z:0,turn:.55,thrust:0,damaged:false,storm:false};
  const view=cut?createAbyssView(get('canvas'),quality,{...s,finished:false},motion,null,true):passageView(get('canvas'),{
    current:()=>game,quality:()=>quality,motion,vessel:()=>boat,dawn:true,
  });
  view.point(cut?cut.pillar:0);
  const {sounds,song,wait}=dawnCues(chain,motion);
  score?.(song,wait);
  for(const [name,delay] of sounds) sfx?.play(name,delay);
  get('h2').focus({preventScroll:true});
  function scenery(on) {
    set.toggleAttribute('data-scenery',on);
    restore.hidden=!on;
    (on?restore:hide).focus({preventScroll:true});
  }
  function cancel(e) {
    if (restore.hidden) return;
    e.preventDefault();
    scenery(false);
  }
  hide.addEventListener('click',()=>scenery(true));
  restore.addEventListener('click',()=>scenery(false));
  get('[data-save-tide]').addEventListener('click',()=>{get('[aria-live]').textContent=exportSave();});
  dialog.addEventListener('cancel',cancel);
  return ()=>{
    dialog.removeEventListener('cancel',cancel);
    view.dispose();
    set.remove();
  };
}

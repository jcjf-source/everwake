import { ENEMY_TYPES, phaseOf } from '../data/enemies.js';
import { landingRank } from '../data/company.js';
import { partyOf } from '../data/launch.js';
import { STORIES } from '../data/islandStories.js';

export function landingTitle(s,battle) {
  const e=battle.enemies().find(foe=>ENEMY_TYPES[foe.type].shore && ENEMY_TYPES[foe.type].staged);
  if(e) {
    const d=ENEMY_TYPES[e.type];
    const phase=phaseOf(d,e.health,e.maxHealth);
    const count=d.staged.length;
    const position=(phase+1)+'/'+count;
    return {label:position+' · '+d.staged[phase],compact:'Phase '+position,note:d.name+' · '+d.behaviour,share:(phase+1)/count};
  }
  const rank=landingRank(s);
  const role=s.launch?partyOf(s).name:'Landing party';
  return {label:role+' · Rank '+rank,compact:'Crew '+rank,
    note:STORIES[s.shore].names[Number(s.raid.split('.')[1])]+' · '+role+' · Rank '+rank,share:rank/6};
}

export function showLandingTitle(dialog,s,battle) {
  const {label,compact,note,share}=landingTitle(s,battle);
  let title=dialog.querySelector('.landing-title');
  if(!title) {
    title=document.createElement('div');
    title.className='battle-wake landing-title';
    title.setAttribute('role','status');
    title.append(document.createElement('b'),document.createElement('span'));
    dialog.querySelector('#battle-wake').after(title);
  }
  if(title.firstChild.textContent===label) return;
  title.firstChild.textContent=label;
  title.lastChild.textContent=compact;
  title.title=note;
  title.setAttribute('aria-label',label);
  title.style.setProperty('--stage',share*100+'%');
}

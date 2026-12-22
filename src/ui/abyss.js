import { ANCHOR_NAMES, ANCHOR_RUNES, chainsHeld } from '../data/anchors.js';
import { SEAS, REGIONS, portName } from '../data/archipelago.js';
import { createAbyssView } from '../render/abyssView.js';

const eye='<path d="M2 12Q12 -2 22 12Q12 26 2 12Z"/><circle cx="12" cy="12" r="4"/>';
const icon=d=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">'+d+'</svg>';
const rune=i=>icon(ANCHOR_RUNES[i].map(([x,y,u,v])=>
  '<path d="M'+(12+x*29)+' '+(12-y*23)+' L'+(12+u*29)+' '+(12-v*23)+'"/>').join(''));

export function watchText(s,bearing) {
  if(!bearing) {
    return {
      title:s.finished?'The quiet deep':'The Black Abyss',
      detail:s.finished?'The chains hang slack. A stair has risen in the eye. Beyond the last step, a lantern burns under the sea.':
        s.chains===6?'All six chains are broken. Find the red eye at the rim and hunt the Leviathan.':
        s.chains===5?'One chain still holds. The Drowned Admiral waits at Port of Silence.':
        s.chains?'The Leviathan stirs. '+(6-s.chains)+' chains still bind it to the seabed.':
        'Three pillars. Six chains. Each guardian you defeat brings the Leviathan closer to the surface.',
    };
  }
  const i=bearing-1;
  const held=chainsHeld(s.chains,i);
  const links=[2*i,2*i+1].map(n=>{
    const coast=portName(REGIONS[n].at(-1));
    return (n<s.chains?'Severed':'Bound')+' · '+SEAS[n].boss+' · '+coast;
  });
  return {title:'Pillar of '+ANCHOR_NAMES[i]+' · '+(held===2?'Two chains':held?'One chain':'Unbound'),links};
}

/** A view only. Leave a plotted course, cargo and the clock alone. */
export function createAbyssWatch({app,current,travel,quality,motion,sound,showAmbience}) {
  const watch=document.createElement('button');
  watch.type='button';
  watch.id='reach-watch';
  watch.className='hud-button';
  watch.setAttribute('aria-haspopup','dialog');
  watch.innerHTML=icon(eye)+'<span>Abyss</span><b></b>';
  app.append(watch);
  const dialog=document.createElement('dialog');
  dialog.id='reach-glass';
  dialog.setAttribute('aria-labelledby','glass-title');
  dialog.innerHTML=`<canvas aria-hidden="true"></canvas>
    <header><span>The Drowned Reach</span>
      <button type="button" data-hide title="Hide controls · Tap anywhere to restore">Hide controls</button>
      <button type="button" data-return>Return to ship</button>
    </header>
    <button type="button" data-restore aria-label="Show controls" hidden></button>
    <section><div aria-live="polite"><h2 id="glass-title"></h2><div class="glass-story"></div></div>
    <nav aria-label="Look towards">${['Abyss',...ANCHOR_NAMES].map((name,i)=>
      '<button type="button" data-bearing="'+i+'">'+(i?rune(i-1):icon(eye))+name+'</button>').join('')}</nav></section>`;
  document.body.append(dialog);
  const bearings=Array.from(dialog.querySelectorAll('[data-bearing]'));
  const story=dialog.querySelector('.glass-story');
  let view;
  function point(i) {
    const s=current().ship;
    const {title,detail,links}=watchText(s,i);
    dialog.querySelector('#glass-title').textContent=title;
    story.replaceChildren();
    for(const line of links??[detail]) {
      const p=document.createElement('p');
      p.textContent=line;
      story.append(p);
    }
    bearings.forEach((button,index)=>{
      button.setAttribute('aria-pressed',String(i===index));
      button.toggleAttribute('data-free',index>0 && !chainsHeld(s.chains,index-1));
    });
    view.point(i);
  }
  for(const [index,button] of bearings.entries()) button.addEventListener('click',()=>{
    point(index);
    sound('choose');
  });
  watch.addEventListener('click',()=>{
    const s=current().ship;
    if (!s || travel.active || s.battle || s.dive || s.shore || dialog.open) return;
    dialog.showModal();
    showAmbience?.();
    sound('seaBell');
    view=createAbyssView(dialog.querySelector('canvas'),quality(),s,motion);
    point(0);
  });
  const restore=dialog.querySelector('[data-restore]');
  const hide=dialog.querySelector('[data-hide]');
  function scenery(on) {
    dialog.toggleAttribute('data-scenery',on);
    restore.hidden=!on;
    (on?restore:hide).focus({preventScroll:true});
  }
  hide.addEventListener('click',()=>scenery(true));
  restore.addEventListener('click',()=>scenery(false));
  dialog.addEventListener('cancel',e=>{
    if (restore.hidden) return;
    e.preventDefault();
    scenery(false);
  });
  dialog.querySelector('[data-return]').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{
    showAmbience?.();
    view?.dispose();
    view=null;
    restore.hidden=true;
    dialog.removeAttribute('data-scenery');
  });
  return s=>{
    watch.disabled=!!(travel.active || s.battle || s.dive);
    watch.querySelector('b').textContent=s.chains+'/6';
    watch.title='Look into the Black Abyss · '+s.chains+' of 6 chains broken';
    watch.setAttribute('aria-label',watch.title);
  };
}

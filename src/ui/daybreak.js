import { passageView } from '../render/passageView.js';
import { hullOf } from '../data/shipyard.js';

/** A replayable view only. No orders, timeouts, rewards or save writes. */
export function daybreak(dialog,{game,quality,motion,exportSave}) {
  const s=game.ship;
  const set=document.createElement('div');
  set.className='reach-dawn';
  set.innerHTML=`<canvas aria-hidden="true"></canvas>
    <div class="dawn-heading">
      <div><small>Tide ${s.season+1} <i></i> The Leviathan is dead</small>
        <h2 tabindex="-1">The first morning</h2></div>
      <button data-hide>Hide controls</button>
    </div>
    <div class="dawn-foot">
      <div class="dawn-story">
        <p>Three knocks sound beneath the keel.<br>On the drowned stair, a lantern starts to climb.</p>
        <div>${hullOf(s).name} · <span class="dawn-route">${s.miles.toLocaleString('en-GB')} nm · ${s.kills} naval victories · </span>250 silver earned</div>
      </div>
      <div class="dawn-actions">
        <span aria-live="polite"></span>
        <button data-save-tide>Export campaign</button>
        <button data-tab="log">Captain’s log</button>
        <button data-close>${s.shore?'Return ashore':'Keep sailing'}</button>
      </div>
    </div>
    <button data-restore aria-label="Show controls" hidden></button>`;
  dialog.append(set);
  const get=selector=>set.querySelector(selector);
  const restore=get('[data-restore]');
  const hide=get('[data-hide]');
  const boat={x:0,z:0,turn:.55,thrust:0,damaged:false,storm:false};
  const view=passageView(get('canvas'),{
    current:()=>game,quality:()=>quality,motion,vessel:()=>boat,dawn:true,
  });
  view.point(0);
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

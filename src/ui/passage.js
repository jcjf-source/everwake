import { canSteer, status, shelterName } from './sailing.js';
import { shipHere, canDock } from '../systems/fleet.js';
import { passageView } from '../render/passageView.js';

export function passageText(game,course,left) {
  const s=game.ship;
  const {hull,rig}=status(game);
  const destination=course?.name??shipHere(game.world,s)?.name;
  const done=course?course.path.length-left:0;
  const danger=course?.warning;
  const near=danger && course.stopIn>done;
  const squall=course?.stormIn>done;
  const alert=near?danger+' in '+(course.stopIn-done)+' nm':shelterName(game.world,s)??(s.storm?'Squall':
    squall?'Squall in '+(course.stormIn-done)+' nm':game.world.terrainAt(s.at).name);
  const reports=[near && s.storm?'Squall':null,alert,course?.lookout?.over?'Outmatched':null];
  return {title:destination??'Open water',report:reports.filter(Boolean).join(' · '),
    stats:rig+' · Hull '+s.hull+'/'+hull+' · Wake '+s.wake,
    danger:!!(near || s.storm || course?.lookout?.over)};
}

/** A second view of the same trip. Opening or changing the camera costs
 * no time. Only a sail order can begin travel. A fight takes precedence. */
export function createPassage(options) {
  const {current,ui,travel,choose,sound,coverMap}=options;
  const dialog=document.createElement('dialog');
  dialog.id='reach-passage';
  dialog.setAttribute('aria-labelledby','passage-title');
  dialog.innerHTML=`<canvas aria-hidden="true"></canvas>
    <header>
      <div><h2 id="passage-title"></h2><p data-stats></p></div>
      <button type="button" data-hide aria-label="Hide controls" title="Tap anywhere to restore controls">Hide controls</button>
      <button type="button" data-map title="Return to the sailing map">Map</button>
    </header>
    <button type="button" data-restore aria-label="Show controls" hidden></button>
    <section>
      <nav aria-label="Camera">${['Horizon','Astern','Broadside'].map((label,i)=>
        '<button type="button" data-angle="'+i+'">'+label+'</button>').join('')}</nav>
      <div class="passage-report"><strong data-left></strong><span data-outlook></span></div>
      <div class="passage-orders">
        <button type="button" data-rig></button>
        <button type="button" data-go></button>
      </div>
    </section>`;
  document.body.append(dialog);
  const get=part=>dialog.querySelector('[data-'+part+']');
  const shots=Array.from(dialog.querySelectorAll('[data-angle]'));
  const hide=get('hide'),restore=get('restore'),go=get('go'),rig=get('rig');
  const viewName=dialog.querySelector('h2');
  let view,angle=0,order=null;
  function close() {
    if(dialog.open) dialog.close();
    coverMap(false);
    view?.dispose();
    view=null;
    dialog.removeAttribute('data-scenery');
    restore.hidden=true;
  }
  function point(i) {
    angle=i;
    shots.forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
    view.point(i);
  }
  function scenery(on) {
    dialog.toggleAttribute('data-scenery',on);
    restore.hidden=!on;
    (on?restore:hide).focus({preventScroll:true});
  }
  function refresh() {
    if(!dialog.open) return;
    const g=current(),s=g.ship;
    if(!canSteer(s)) {close();return;}
    const course=travel.active?ui.passage:ui.preview;
    const left=travel.active?travel.remaining.length:course?.path.length??0;
    const info=passageText(g,course,left);
    const harbour=shipHere(g.world,s);
    const landing=harbour && canDock(s,harbour.id);
    viewName.textContent=info.title;
    get('stats').textContent=info.stats;
    get('outlook').textContent=info.report;
    dialog.toggleAttribute('data-danger',info.danger);
    dialog.toggleAttribute('data-moving',travel.active);
    get('left').textContent=left?left+' nm'+(travel.active?' left':' plotted'):harbour?'Moored':'At rest';
    rig.textContent=s.quiet?'Full sail':'Run quiet';
    order=travel.active?'stop':course?'go':landing?'land':null;
    go.textContent=travel.active?'Stop sailing':course?'Sail':landing?'Go ashore':'Plot course';
    view?.update();
  }
  function open() {
    if(dialog.open || !canSteer(current().ship) || (!ui.preview && !travel.active)) return;
    dialog.showModal();
    view=passageView(dialog.querySelector('canvas'),options);
    coverMap(true);
    point(angle);
    refresh();
    go.focus({preventScroll:true});
    sound('seaBell');
  }
  shots.forEach((button,i)=>button.addEventListener('click',()=>{
    if(view) {point(i);sound('choose');}
  }));
  get('map').addEventListener('click',close);
  hide.addEventListener('click',()=>scenery(true));
  restore.addEventListener('click',()=>scenery(false));
  go.addEventListener('click',()=>{
    if(!order || order==='land') close();
    if(order) choose(order);
    refresh();
  });
  rig.addEventListener('click',()=>{choose('rig');refresh();});
  dialog.addEventListener('cancel',e=>{
    e.preventDefault();
    if(!restore.hidden) {scenery(false);return;}
    travel.stop();
    close();
  });
  dialog.addEventListener('close',()=>{if(!dialog.open && view) close();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) refresh();});
  return {open,refresh};
}

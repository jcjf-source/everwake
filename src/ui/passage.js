import { hails } from '../systems/seaSignals.js';
import { SEAS } from '../data/archipelago.js';
import { waterAt } from '../world/seaRegions.js';
import { canSteer, chaseOrder, maxHull, status, shelterName } from './sailing.js';
import { hexEquals } from '../world/hex.js';
import { quake } from './quake.js';
import { shipHere, canDock, fleetOrders, contacts } from '../systems/fleet.js';
import { helmRose } from '../render/helmRose.js';
import { passageView } from '../render/passageView.js';
import { dangerText, courseLabel, flowText, seaWatch, watchPoint } from './seaOutlook.js';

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
  const hit=dangerText(course,done);
  const tide=course?.water && !done && flowText(course.water);
  const reports=hit?[hit,near?alert:null]:course?.rescue?[near?alert:'Engage when alongside',course.rescue]:
    [near && s.storm?'Squall':null,alert,course?.lookout?.over?'Outmatched':tide];
  return {title:destination??SEAS[waterAt(game.world,s)].name,report:reports.filter(Boolean).join(' · '),
    stats:rig+' · Hull '+s.hull+'/'+hull+' · Wake '+s.wake,
    danger:!!(hit || near || s.storm || course?.lookout?.over)};
}

// Prefer what is under the keel over a second contact just in range.
// The ordinary map still offers every nearby order.
export function localOrder(g) {
  const {world:w,ship:s}=g;
  const harbour=shipHere(w,s);
  if(harbour && canDock(s,harbour.id)) return {id:'land',label:'Go ashore',hint:harbour.name};
  const here=contacts(w,s).find(m=>hexEquals(m.at,s.at));
  const choices=fleetOrders(g).filter(o=>!o.disabled &&
    (o.id==='recover' || o.id==='defend' || o.id.startsWith('mark.')));
  return choices.find(o=>o.id==='mark.'+here?.id)??choices[0];
}

/** A second view of the same trip. Opening or changing the camera costs
 * no time. Only a sail order can begin travel. A fight takes precedence. */
export function createPassage(options) {
  const {current,ui,travel,choose,steer,sound,coverMap}=options;
  const dialog=document.createElement('dialog');
  dialog.id='reach-passage';
  dialog.setAttribute('aria-labelledby','passage-title');
  dialog.innerHTML=`<canvas data-lens aria-hidden="true"></canvas>
    <header>
      <div><h2 id="passage-title"></h2><p data-stats></p></div>
      <button type="button" data-steer aria-pressed="false" aria-controls="passage-dial"
        title="Tap the sea or the compass to steer">Steer</button>
      <button type="button" data-hide aria-label="Hide controls" title="Tap anywhere to restore controls">Hide controls</button>
      <button type="button" data-map title="Return to the sailing map">Map</button>
      <button type="button" data-hail hidden></button>
    </header>
    <aside class="sea-watch">
      <button type="button" data-intercept hidden></button>
      <button type="button" data-repair hidden></button>
      <span data-shadow hidden></span>
    </aside>
    <div id="passage-dial" hidden>
      <button type="button" data-rose aria-label="12 mile compass. Tap to aim or use the arrow keys. Press Enter to stop or clear.">
        <canvas width="512" height="512" aria-hidden="true"></canvas>
      </button>
      <span data-hint></span>
    </div>
    <button type="button" data-restore aria-label="Show controls" hidden></button>
    <section>
      <nav aria-label="Camera">${['Horizon','Astern','Broadside','Watch'].map((label,i)=>
        '<button type="button" data-angle="'+i+'">'+label+'</button>').join('')}</nav>
      <div class="passage-report"><strong data-left></strong><span data-outlook role="status"></span></div>
      <div class="passage-orders">
        <button type="button" data-rig></button>
        <button type="button" data-detour hidden></button>
        <button type="button" data-go></button>
      </div>
    </section>`;
  document.body.append(dialog);
  const get=part=>dialog.querySelector('[data-'+part+']');
  const toggle=get('steer'),dial=dialog.querySelector('#passage-dial');
  const rose=helmRose(get('rose').querySelector('canvas'));
  const shots=Array.from(dialog.querySelectorAll('[data-angle]'));
  const hide=get('hide'),restore=get('restore'),go=get('go'),rig=get('rig');
  const viewName=dialog.querySelector('h2');
  // `angle` is the captain's own choice of camera and outlives a fight. A
  // danger can borrow the lens (`shot`) without changing it.
  let view,angle=0,shot=0,order=null;
  function steering(on) {
    dialog.toggleAttribute('data-steering',on);
    toggle.setAttribute('aria-pressed',String(on));
    dial.hidden=!on;
  }
  function close() {
    steering(false);
    if(dialog.open) dialog.close();
    coverMap(false);
    view?.dispose();
    view=null;
    dialog.removeAttribute('data-scenery');
    restore.hidden=true;
  }
  function point(i,chosen=true) {
    if(chosen) angle=i;
    shot=i;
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
    const signal=hails(g.world,s)[0];
    const stop=!travel.active && course?.water?.hazards[0]?.in!==1 && course?.signal;
    get('hail').hidden=!signal && !stop;
    if(signal) get('hail').textContent='Hail · '+signal.name;
    else if(stop) get('hail').textContent='Sail & hail · Light in '+stop.miles+' nm';
    const watch=seaWatch(g.world,s);
    const {chase,wash}=watch;
    const subject=watchPoint(g.world,s,course,course?course.path.length-left:0,watch);
    shots[3].hidden=!subject;
    shots[3].textContent=subject?.landfall?'Coast':'Watch';
    if(subject) shots[3].title=shots[3].ariaLabel='Watch '+subject.name;
    view?.focus(subject);
    if(!subject && shot===3) point(angle===3?0:angle,false);
    const hunt=get('intercept');
    const offer=chase && !chase.near && !course?.roaming && !signal && !stop && !travel.active && chaseOrder(g,chase);
    const flare=chase?.target.rescue;
    hunt.hidden=!offer && !(travel.active && chase && !chase.near && !course?.roaming && !signal);
    if(!hunt.hidden) {
      const who=offer?.late || !flare?chase.name:chase.target.cutter.name;
      const pay=offer?.late?'Flare will be out':chase.payout && chase.name+' · '+chase.payout;
      hunt.innerHTML=`${offer?offer.text:flare?'Flare ·':'Intercept'} ${who} · <span>${chase.bearing}</span>${pay?'<small>'+pay+'</small>':''}`;
      hunt.toggleAttribute('data-flare',!!flare && !offer?.late);
    }
    get('shadow').hidden=!wash || !!signal || !!stop;
    get('shadow').textContent=wash;
    const repair=get('repair');
    const missing=maxHull(s)-s.hull;
    repair.hidden=travel.active || !course?.foundered || !s.repairs || !missing;
    if(!repair.hidden) repair.textContent='Repair +'+Math.min(10,missing)+' · '+s.repairs+(s.repairs===1?' kit':' kits');
    const harbour=shipHere(g.world,s);
    const local=!course && !travel.active && localOrder(g);
    const atMark=local && local.id!=='land';
    viewName.textContent=info.title;
    get('stats').textContent=info.stats;
    get('outlook').textContent=atMark?local.hint:info.report;
    dialog.toggleAttribute('data-danger',info.danger || !!(atMark && local.hint.includes('Outmatched')));
    dialog.toggleAttribute('data-moving',travel.active);
    get('left').textContent=left?left+' nm'+(travel.active?' left':' plotted'):harbour?'Moored':'At rest';
    const price=!travel.active && course?.water?.quiet;
    rig.textContent=s.quiet?'Full sail':'Run quiet'+(price?' · '+price.text.replace(' ','\u00a0'):'');
    order=travel.active?'stop':course?'go':local?.id??'bearing';
    const other=!travel.active && course?.water?.other;
    get('detour').hidden=!other;
    if(other) get('detour').textContent=[other.label,other.cost].filter(Boolean).join(' · ');
    dialog.toggleAttribute('data-risk',!travel.active && course?.water?.hazards[0]?.in===1);
    go.textContent=travel.active?'Stop sailing':course?courseLabel(course):local?.label??'Plot next';
    if(!dial.hidden) {
      rose.draw(g,travel.active?travel.remaining:course?.path);
      get('hint').textContent=travel.active?'Tap centre to stop':course?'Tap centre to clear':'Tap sea or dial · 12 nm';
    }
    view?.update();
  }
  function jolt() {if(dialog.open) quake(dialog,'tremor',{motion:options.motion});}
  function open(watch=false) {
    if(dialog.open || !canSteer(current().ship)) return;
    dialog.showModal();
    view=passageView(get('lens'),options);
    coverMap(true);
    point(watch?3:angle,!watch);
    refresh();
    go.focus({preventScroll:true});
    sound('seaBell');
  }
  shots.forEach((button,i)=>button.addEventListener('click',()=>{
    if(view) {point(i);sound('choose');}
  }));
  function setCourse(at) {
    if(!view || dial.hidden || !restore.hidden || at===undefined) return;
    const problem=steer(at,!travel.active);
    refresh();
    if(problem) {
      get('outlook').textContent=problem;
      dialog.toggleAttribute('data-danger',true);
    }
  }
  toggle.addEventListener('click',()=>{
    steering(dial.hidden);
    refresh();
    sound('choose');
  });
  // The glass may exchange its canvas for a painted one on context
  // failure, so take position from the actual target on every tap.
  dialog.addEventListener('click',e=>{
    if(dial.hidden || !view || !restore.hidden) return;
    const compass=e.target.closest('[data-rose]');
    if(!compass && !e.target.matches('[data-lens]')) return;
    if(compass && e.detail===0) {setCourse(null);return;}
    const r=(compass??e.target).getBoundingClientRect();
    const x=2*(e.clientX-r.left)/r.width-1;
    const y=2*(e.clientY-r.top)/r.height-1;
    setCourse(compass?rose.aim(x,y):view.aim(x,-y));
  });
  const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  get('rose').addEventListener('keydown',e=>{
    const d=directions[e.key];
    if(!d || e.altKey || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    if(!e.repeat) setCourse(rose.aim(...d));
  });
  get('map').addEventListener('click',close);
  get('hail').addEventListener('click',()=>{
    const {world,ship}=current();
    if(hails(world,ship).length) choose('signals');
    else if(!travel.active && ui.preview?.signal) choose('sail-hail');
  });
  hide.addEventListener('click',()=>scenery(true));
  restore.addEventListener('click',()=>scenery(false));
  go.addEventListener('click',()=>{
    if(!order) return;
    if(!['go','stop','bearing'].includes(order)) close();
    choose(order);
    refresh();
  });
  rig.addEventListener('click',()=>{choose('rig');refresh();});
  get('detour').addEventListener('click',()=>choose('detour'));
  get('intercept').addEventListener('click',()=>choose('intercept'));
  get('repair').addEventListener('click',()=>{choose('kit');refresh();});
  dialog.addEventListener('cancel',e=>{
    e.preventDefault();
    if(!restore.hidden) {scenery(false);return;}
    travel.stop();
    close();
  });
  dialog.addEventListener('close',()=>{if(!dialog.open && view) close();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) refresh();});
  return {open,refresh,jolt,close(){if(dialog.open) close();}};
}

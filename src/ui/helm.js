import { hails } from '../systems/seaSignals.js';
import { SEAS } from '../data/archipelago.js';
import { waterAt } from '../world/seaRegions.js';
import { hexDistance, hexEquals } from '../world/hex.js';
import { shipHere, moored, atYard } from '../systems/fleet.js';
import { firstVoyage } from '../systems/firstChain.js';
import { wakeWord } from '../systems/naval.js';
import { actions, bearing, canSteer, changeCourse, nameAt, plan, plotIntercept, tap, shelterName } from './sailing.js';
import { courseLabel, dangerText, seaWatch } from './seaOutlook.js';
import { firstLight } from './signals.js';
import { dangerAt } from '../world/seaHazards.js';
import { createAbyssWatch } from './abyss.js';
import { createPassage } from './passage.js';

// Keep the overworld's camera, menus, action row, wake bar and input.
// The three walking shortcuts give way to the ship, log and optional atlas.
const tools=[
  ['view','Ship','Look to sea and give orders','M4 27H36L29 34H10Z M18 5V27 M15 9L5 23H15Z M21 7Q31 12 33 23H21Z M18 5L27 6L18 9'],
  ['log','Log','Captain’s log and export','M9 5H31V34H9Q5 34 5 30V9Q5 5 9 5Z M10 5V34 M15 12H26 M15 17H26 M15 22H23 M24 28V36L27 33L30 36V28'],
  ['deck','Chart','Choose a distant destination','M4 10L14 6L26 10L36 6V30L26 34L14 30L4 34Z M14 6V30 M26 10V34 M18 16L23 21 M23 16L18 21'],
];

export function createHelm({current,ui,act,travel,step:nextStep,follow,showFleet,refresh,centre,say,sound,resume,quality,motion,showAmbience,vessel,coverMap}) {
  const app=document.getElementById('app');
  const nav=app.querySelector('.hud-pack');
  const previous=nav.getAttribute('aria-label');
  // The Reach's own sheets, in the order they win. Only this module names
  // them, so the public game never asks for them or the art they point at.
  for(const url of [
    new URL('../../css/sailing.css',import.meta.url),
    new URL('../../css/ui-kit-reach.css',import.meta.url),
    new URL('../../css/ui-kit-reach-screens.css',import.meta.url),
    new URL('../../css/ui-kit-reach-battle.css',import.meta.url),
  ]) {
    const style=document.createElement('link');
    style.href=url.href;
    style.rel='stylesheet';
    document.head.append(style);
  }
  const watch=createAbyssWatch({app,current,travel,quality,motion,sound,showAmbience});
  const passage=createPassage({current,ui,travel,quality,motion,sound,vessel,choose,steer,coverMap});
  for(const [page,label,title,path] of tools) {
    const button=document.createElement('button');
    button.className='hud-button hud-button--pack helm-button';
    button.type='button';
    button.dataset.helm=page;
    button.title=title;
    button.setAttribute('aria-haspopup','dialog');
    button.innerHTML=`<span class="hud-button__icon" aria-hidden="true"><svg viewBox="0 0 40 40">
      <path d="${path}" fill="#386a7155" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
      </svg></span><span class="hud-button--pack__label">${label}</span>`;
    button.addEventListener('click',()=>showFleet(page));
    nav.append(button);
  }
  let ready;
  let target='';
  let suggest=true;
  const trail=app.querySelector('#trail');
  const dial=trail.querySelector('.trail__target');
  const dismiss=trail.querySelector('.trail__clear');
  const landDial=dial.title,landDismiss=dismiss.title;
  function clear() {
    Object.assign(ui,{preview:null,passage:null,selected:null,noWay:null,travelTarget:null,towards:null,hunt:null});
  }
  function restore(to,route) {
    clear();
    const proposal=to && plan(current(),to,route);
    if (proposal) {
      ui.preview=proposal;
      ui.selected=proposal.destination;
    }
    return proposal;
  }
  function sync() {
    const {ship:s,world:w}=current();
    // The Reach's own stone (css/ui-kit-reach-screens.css) from the quay on.
    app.toggleAttribute('data-reach',!!w.harbour);
    const present=s && (!s.shore || s.battle) ? s : null;
    const ashore=!!s?.shore && s.shore!=='harbour';
    if (present===ready && app.hasAttribute('data-landing')===ashore) return;
    ready=present;
    app.toggleAttribute('data-landing',ashore);
    app.toggleAttribute('data-at-sea',!!present);
    app.querySelector('#health-status').setAttribute('aria-label',present?'Hull':'Health');
    app.querySelector('#wake-bar').setAttribute('aria-label',present?'Wake and sail setting':ashore?'Outpost and landing party':'The Wake and the way home');
    if (present) dial.removeAttribute('aria-haspopup');
    else {
      dial.setAttribute('aria-haspopup','dialog');
      dial.title=landDial;
      dismiss.setAttribute('aria-label',dismiss.title=landDismiss);
    }
    nav.setAttribute('aria-label',present?'Ship, captain’s log and sailing chart':previous);
    if (present) {
      suggest=true;
      const goal=restore(s.course);
      say(goal?'Resume · '+goal.detail:s.note);
    }
  }
  function compass() {
    const g=current(),s=g.ship;
    if (!canSteer(s)) return null;
    const at=travel.destination ?? ui.preview?.destination ?? (suggest && bearing(g));
    if (!at || hexEquals(at,s.at)) return null;
    const label=travel.active?target:ui.preview?.name ?? nameAt(g.world,s,at);
    const detail=travel.active ? travel.remaining.length+' nm left'
      : ui.preview ? courseLabel(ui.preview)+' · '+ui.preview.path.length+' nm'
      : 'Plot course · ~'+hexDistance(s.at,at)+' nm';
    dial.title=travel.active?'Centre on ship':(ui.preview?courseLabel(ui.preview)+' to ':'Plot course to ')+label;
    dismiss.title=travel.active?'Stop sailing':ui.preview?'Clear course':'Hide suggestions until next departure';
    dismiss.setAttribute('aria-label',dismiss.title);
    // The first plotted course explains itself once (ui/reachTask.js).
    const hint=ui.preview && !travel.active && firstVoyage(s)?'course':undefined;
    return {kind:'sail',at,label,detail,hint,guard:!!ui.preview?.intercept};
  }
  function dockActions() {
    const g=current(),s=g.ship;
    if (!s) return [{id:'orders',kind:'sail',text:'Choose a ship',where:'Two are free',label:'Choose a ship · Two are free',lead:true}];
    // One lit order, the same step as the task card's (ui/reachTask.js).
    const step=nextStep?.();
    const text=s.shore==='harbour'?'Shipyard':s.bells && atYard(g)?'Dock':'Island';
    const cast={id:'cast',kind:'cast',text:'Cast off',where:'',label:'Cast off · Explore by boat'};
    const orders={id:'orders',kind:'sail',text,where:s.bank+' silver',label:text+' · Drowned Reach'};
    if (step?.quest==='back') return [{id:'follow',kind:'walk',text:'Back to ship',where:'',label:'Back to your ship',lead:true},orders];
    const inside={tune:'Improve a card',boss:'Face the guardian'}[step?.quest] ?? (step?.site!==undefined && 'What to do here');
    if (inside) {
      Object.assign(orders,{where:inside,label:text+' · '+inside,lead:!step.nearby});
      return moored(g)?[orders,cast]:[orders];
    }
    if (!moored(g)) return [orders];
    return [{...cast,lead:true},orders];
  }
  function go(preview,hail=false) {
    if (!preview?.path.length || !canSteer(current().ship)) return;
    if (travel.active && !hexEquals(travel.destination,preview.destination)
      && !act({type:'fleet',id:'course',to:preview.destination}).ok) return;
    target=preview.name;
    clear();
    // The first light on the water is never sailed past. Someone is out there.
    const met=preview.signal && (hail || firstVoyage(current().ship))?preview.signal:null;
    // A redirect or a long course never silently accepts a future hit.
    // Confirm the exact next mile while stopped to push through.
    const accepted=!travel.active && preview.water.hazards[0]?.in===1?current().ship.miles:null;
    ui.passage={...preview,accepted,meeting:met};
    resume();
    if (travel.redirect(preview.path)) {
      say(preview.detail);
      refresh();
    } else travel.start(preview.path);
  }
  function choose(id) {
    if (id==='waterline') { passage.open();return; }
    if (id==='follow') { follow();return; }
    if (id==='stop') { travel.stop();return; }
    if (id==='detour' || id==='intercept') {
      if(travel.active) travel.stop();
      const g=current();
      const course=id==='detour'?changeCourse(g,ui.preview):plotIntercept(g,seaWatch(g.world,g.ship).chase?.target.id);
      if(course) {
        ui.preview=course;
        ui.selected=course.destination;
        say(course.detail);
        sound('choose');
        refresh();
        passage.refresh();
      }
      return;
    }
    if (id==='signals') {
      passage.close();
      showFleet('signals');
      return;
    }
    if (id==='sail-hail') { go(ui.preview,true);return; }
    if (id==='orders' || id==='prizes') { showFleet(id==='prizes'?id:undefined);return; }
    if (id==='go') { go(ui.preview);return; }
    if (id==='lookout') { showFleet('lookout');return; }
    const g=current();
    if (id==='bearing') {
      if (travel.active) app.querySelector('#recenter').click();
      else if (ui.preview) go(ui.preview);
      else steer(bearing(g),true);
      return;
    }
    if (id==='dismiss') {
      if (travel.active) travel.stop();
      else if (ui.preview) steer(null);
      else {suggest=false;refresh();}
      return;
    }
    if (!id) return;
    if (travel.active && id!=='rig') travel.stop();
    if (id==='cast' && !g.ship && !act({type:'fleet',id:'commission'}).ok) return;
    const before=ui.preview?.escape??ui.preview?.destination;
    if (!act({type:'fleet',id}).ok) return;
    const s=g.ship;
    if (id==='rig' && travel.active) {
      const course=plan(g,ui.passage?.escape??ui.passage?.destination??travel.destination);
      if(!course) {travel.stop();return;}
      go(course,!!course?.signal && ui.passage?.meeting?.id===course.signal.id);
      return;
    }
    if (id==='land' || id==='cast') {
      resume();
      centre();
    } else if (before) restore(before);
    say(id==='rig' && ui.preview ? ui.preview.detail : s.note);
    sound(id==='cast'?'setOut':id==='land'?'arrive':id==='kit'?'craft':'choose');
    refresh();
    if (s.battle || s.dive) showFleet();
  }
  function steer(h,inspect=false) {
    const g=current();
    const action=tap(g,h,ui.preview,travel.destination,inspect);
    if (action.kind==='hail') { choose('signals');return; }
    if (action.kind==='travel') { go(action.preview);return; }
    if (travel.active) travel.stop();
    if (action.kind==='stop') return;
    if (action.kind==='orders') { showFleet();return; }
    if (action.kind==='land') { choose('land');return; }
    if (action.kind==='blocked') {
      // A bad heading stops the ship. Keep the previous course available
      // for the same one-tap resume as a deliberate stop or a reload.
      ui.noWay=action.at;
      say(action.message);
      refresh();
      return action.message;
    }
    if (g.ship.course && (action.kind==='clear' || action.kind==='here'))
      act({type:'fleet',id:'course',to:null});
    clear();
    if (action.kind==='preview') {
      ui.preview=action.preview;
      ui.selected=action.preview.destination;
      say(action.preview.detail+' · Tap again to sail.');
    } else say(nameAt(g.world,g.ship,g.ship.at)+' · Tap nearby water or choose a course.');
    refresh();
  }
  function guard(to) {
    const {ship:s,world:w}=current();
    if(ui.passage?.accepted===s.miles) return null;
    return dangerAt(w,s,s.at,to,s.miles+1)?'danger':null;
  }
  function step(to) {
    const destination=ui.passage?.escape??ui.passage?.destination??travel.destination;
    const result=act({type:'fleet',id:'sailStep',to,destination});
    if (!result.ok) return result;
    const {ship:s,world:w}=current();
    const meet=ui.passage?.meeting;
    const hail=meet && hexEquals(meet.at,s.at) && hails(w,s).some(m=>m.id===meet.id);
    const reason=s.shore?'foundered':s.battle?'intercept':shipHere(w,s)?'mooring':hail?'signal':null;
    return reason?{...result,interrupt:{reason}}:result;
  }
  let lastHail;
  function event(e) {
    const {ship:s,world:w}=current();
    if(s.shore) {
      clear();
      passage.close();
      say(s.note);
      sound('seaBell');
      return;
    }
    if (e.type==='step') {
      const {warning,stopIn,stormIn}=ui.passage;
      const weather=shelterName(w,s)??(s.storm?'Squall':stormIn>e.done?'Squall in '+(stormIn-e.done)+' nm':w.terrainAt(s.at).name);
      const alert=warning ? warning+' in '+(stopIn-e.done)+' nm' : SEAS[waterAt(w,s)].name;
      const hail=hails(w,s)[0];
      if(hail && lastHail!==hail.id) sound('seaBell');
      lastHail=hail?.id;
      const hit=ui.passage.water.hazards.find(h=>h.in===e.done);
      const warningText=dangerText(ui.passage,e.done);
      const {wash,chase}=seaWatch(w,s);
      const flare=chase?.target.rescue && !warning?'Distress flare · '+chase.target.cutter.name+' · '+chase.bearing:'';
      say(hit?s.note:warningText || (hail && !warning?'Signal · '+hail.name:!warning && (wash || flare) || alert+' · '+weather));
    } else if(e.type==='halted' && e.reason==='danger') {
      const route=[s.at,...ui.passage.path.slice(e.done)];
      const next=restore(s.course??e.destination,route);
      say('Stopped · '+next.detail);
      sound('seaBell');
    } else if (e.type==='blocked') {
      clear();
      say('No passage. Choose a different heading.');
    } else {
      const escaped=ui.passage?.escape && e.type==='arrived';
      const course=restore(s.course);
      say(escaped && course?'Clear water · Resume '+course.name:e.type==='stopped'?'Stopped · '+target+' · '+(e.total-e.done)+' nm left':s.note);
    }
    if(e.type==='interrupted' && e.reason==='signal') {
      if(firstVoyage(s)) say(firstLight(hails(w,s)[0]));
      choose('signals');
    }
    else passage.refresh();
    if (e.at && hexEquals(e.at,s.at) && !s.battle && (e.done===1 || e.done%4===0)) sound('stepWet');
  }
  function status(hud,bar) {
    const {ship:s}=current();
    const underway=canSteer(s);
    watch(s);
    const label=wakeWord(s.wake,s.finished);
    bar.show({wake:Math.min(100,s.wake),band:s.wake>=70?'surging':s.wake>=34?'restless':'quiet',
      text:'Wake · '+label,label:'Wake · '+label,walk:true,
      home:underway?(s.quiet?'Full sail':'Run quiet'):'Resume',
      danger:s.wake>=70,walkHint:underway?(s.quiet?'Sail faster':'Avoid patrols and lower Wake'):'Return to ship orders'});
    hud.showCarried(null);
  }
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && ready && travel.active) travel.stop();
  });
  return {sync,restore,dockActions,compass,guard,step,event,choose,tap:steer,status,
    actions:()=>actions(current(),ui.preview,travel.active,suggest)};
}

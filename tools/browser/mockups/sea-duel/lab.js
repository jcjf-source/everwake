import { MODES, clamp, lerp } from './courses.js';
import { begin, closestWindow, orders, plot } from './duel.js';
import { chooseCourse } from './layout.js';
import { pass, message } from './pass.js';
import { describe, impacts, get, markers, playStatus, playback, prompts, showCamera, showHint, showPlan } from './controls.js';
import { engrave } from './icons.js';
import { ocean } from './ocean.js';
import { chart } from './chart.js';
import { soundSwitch } from './sound.js';

engrave();
const sound=soundSwitch(get('sound'));
const media=matchMedia('(prefers-reduced-motion: reduce)');
const field=get('field');
let canvas=get('water'),view;
const modes=new Map();
const initial=()=>MODES.includes(location.hash.slice(1))?location.hash.slice(1):'rings';
let active=initial(),duel,p,movePins,movie=null,deck=false;
const now=performance.now();
let moment=0,last=now,frame=0;
let beat=null;
let lens={value:0,to:0,time:now};
const ease=t=>t*t*(3-2*t);
const lensAt=t=>lerp(lens.value,lens.to,media.matches?1:ease(clamp((t-lens.time)/1070,0,1)));
function mapView() {
  const fresh=canvas.cloneNode();
  canvas.replaceWith(fresh);
  canvas=fresh;
  view=chart(canvas);
  deck=false;
  lens={value:0,to:0,time:performance.now()};
  showCamera(false);
  get('above').closest('.vantage').hidden=true;
  get('flat').hidden=false;
  redraw();
}
const gl=canvas.getContext('webgl2',{antialias:true,alpha:false});
if(gl) {
  view=ocean(canvas,gl);
  canvas.addEventListener('webglcontextlost',mapView,{once:true});
} else mapView();
function redraw() {
  if(!frame && !document.hidden) frame=requestAnimationFrame(draw);
}
function scene() {
  beat=null;
  const completed=!!duel.state.outcome;
  p=completed?duel.past.at(-1):plot(duel.state,duel.order);
  showPlan(p,!!duel.past.length,completed,completed?'':deck?null:duel.hint);
  movePins=markers(p,course=>change({course}));
  redraw();
}
function start(mode,reset=false) {
  movie=null;
  active=mode;
  if(!modes.has(mode) || reset) {
    modes.set(mode,{state:begin(mode),past:[],order:orders(mode),hint:prompts[mode]});
  }
  duel=modes.get(mode);
  scene();
}
function change(data) {
  if(movie || duel.state.outcome) return;
  const next={...duel.order,...data};
  if(!plot(duel.state,next)) return;
  duel.order=next;
  duel.hint=null;
  scene();
}
function rewind() {
  if(movie || !duel.past.length) return;
  const back=duel.past.pop();
  duel.state=back.state;
  duel.order=back.order;
  duel.hint=null;
  scene();
}
function finish() {
  if(!movie) return;
  if(!movie.replay) {
    duel.past.push(p);
    duel.state=p.next;
    duel.order={...p.order};
    duel.hint='Last turn · Dealt '+p.dealt+' · Took '+p.taken+(p.heal?' · Mended '+p.heal:'');
  }
  movie=null;
  scene();
}
function go(replay=false) {
  if(movie) return;
  const plan=replay?duel.past.at(-1):p;
  if(!plan || plan.collision!==null || plan.trapped || (!replay && duel.state.outcome)) return;
  p=plan;
  movie={replay,elapsed:0};
  beat=pass(p,0);
  last=performance.now();
  playback(p,replay,'Under way');
  get('marks').hidden=true;
  if(media.matches && !replay) finish();
  redraw();
}

function animate(dt) {
  movie.elapsed+=dt;
  const before=beat;
  beat=pass(p,movie.elapsed);
  sound(p,before,beat);
  playStatus(p,beat,message(p,beat));
  if(beat.done) finish();
}

function draw(tick) {
  frame=0;
  if(document.hidden) return;
  const dt=clamp((tick-last)/1000,0,.14);
  last=tick;
  if(!media.matches) moment+=dt;
  const close=lensAt(tick);
  if(movie && !get('guide').open) animate(dt);
  const phase=movie?'sailing':duel.state.outcome?'over':'plot';
  const t=beat?.t??(phase==='over'?1:0);
  view.draw({time:moment,p,phase,t,deck:close,beat,reduced:media.matches});
  impacts(view,p,beat);
  movePins(view,phase!=='plot'||close>.16);
  if((!media.matches && !view.flat) || movie) redraw();
}

function camera(to) {
  if(view.flat) return;
  const t=performance.now();
  deck=to;
  lens={value:lensAt(t),to:Number(to),time:t};
  showCamera(to);
  if(!movie && !duel.state.outcome) {
    showHint(!to && p.collision===null && !p.trapped && duel.hint?duel.hint:describe(p));
  }
  redraw();
}
get('above').onclick=()=>camera(false);
get('deck').onclick=()=>camera(true);
get('go').onclick=()=>go();
get('skip').onclick=finish;
get('undo').onclick=rewind;
get('replay').onclick=()=>go(true);
get('reset').onclick=get('again').onclick=()=>start(active,true);
get('help').onclick=()=>get('guide').showModal();
get('align').onclick=()=>change({fire:closestWindow(p,p.order.weapon,p.order.fire)});
get('fire').oninput=e=>change({fire:+e.target.value});
get('arc').oninput=e=>change({course:+e.target.value});
for(const b of document.querySelectorAll('[data-mode]')) b.onclick=()=>{
  const mode=b.dataset.mode;
  if(mode!==active) location.hash=mode;
};
for(const b of document.querySelectorAll('[data-path]')) b.onclick=()=>change({course:+b.dataset.path});
for(const b of document.querySelectorAll('[data-sail]')) b.onclick=()=>change({sail:+b.dataset.sail});
for(const b of document.querySelectorAll('[data-weapon]')) b.onclick=()=>change({weapon:b.dataset.weapon});
window.addEventListener('hashchange',()=>start(initial()));
media.addEventListener('change',redraw);
document.addEventListener('visibilitychange',()=>{last=performance.now();redraw();});
new ResizeObserver(redraw).observe(field);

// Capture on the field so a drag continues even off the tip of the arc.
let pointer=null;
function point(e) {
  const r=canvas.getBoundingClientRect();
  const water=view.unproject(e.clientX-r.left,e.clientY-r.top);
  if(!water) return;
  const course=chooseCourse(p,water);
  if(course!==null && course!==p.order.course) change({course});
}
field.addEventListener('pointerdown',e=>{
  if(!e.isPrimary || e.button!==0 || movie || deck || duel.state.outcome) return;
  if(e.target!==canvas && !e.target.closest('.drag')) return;
  if(active==='helm') {
    pointer=e.pointerId;
    field.setPointerCapture(pointer);
    if(e.target.closest('.drag')) return;
  }
  point(e);
});
field.addEventListener('pointermove',e=>{
  if(pointer===e.pointerId && active==='helm') point(e);
});
field.addEventListener('lostpointercapture',e=>{if(e.pointerId===pointer) pointer=null;});
document.addEventListener('keydown',e=>{
  if(get('guide').open || e.ctrlKey || e.metaKey || e.altKey) return;
  if(e.key==='Escape' && movie) finish();
  if(e.key==='?' && !movie) get('guide').showModal();
  if(e.key.toLowerCase()==='v') camera(!deck);
});

start(active);
get('loading').hidden=true;

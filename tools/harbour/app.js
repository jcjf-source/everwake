import {designs,projects,stations} from './plans.js';
import {ink} from './marks.js';
import {createHarbour,alternatives,passage,materials} from './session.js';
import {stage} from './stage.js';
import {asset} from './assets.js';

const $=q=>document.querySelector(q);
const view=$('#study'), veil=$('#veil'), detail=$('#detail'), voyage=$('#voyage');
const area=$('#island'), graphic=$('#harbour'), picture=$('#distance');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const trial=createHarbour(), {store}=trial;
const lit=()=>trial.active(when);
const choosePlan=()=>designs.find(p=>p.id===location.hash.slice(1))||designs[0];
const comparison=$('#comparison');
let compareTime='lit';
let plan=choosePlan(),selected='',when='now',preview=false,paused=motion.matches,scene=null,asked=false;
let full=false,noticeTimer=0,loading=false;
const seal=(k,warm=false)=>`<span class="seal${warm?' warm':''}">${ink(k)}</span>`;
const icon=(kind,label,key=kind)=>`<button class="icon" type="button" data-do="${key}" title="${label}" aria-label="${label}">${ink(kind,20)}</button>`;
const action=(key,label,kind='plate')=>`<button data-do="${key}" class="${kind}">${label}</button>`;
const heading=(name,text)=>`<div><h2>${name}</h2><p>${text}</p></div>`;
const back=()=>`<div class="row"><button data-do="home" class="back">${ink('back',19)}Harbour</button><small>${plan.number} · ${plan.name}</small></div>`;
const line=(key,value)=>`<div class="box"><small>${key}</small><p>${value}</p></div>`;
const item=(key,label,body='',mode='site')=>`<button class="choice" data-${mode}="${key}">${seal(mode==='site'?key:'boat',mode!=='site')}<span class="copy"><strong>${label}</strong>${body}</span>${ink('next',19)}</button>`;
const labels=['Timber','Iron','Sea glass'];
const benefits={
  beacon:'Spot squalls',forge:'Tack for less crew',refuge:'Find sea glass',
  chart:'Salvage more timber',yard:'Carry a spare kit',
};
function bundle(stock,mode='') {
  const row=stock.map((n,i)=>{
    if(mode!=='stock'&&!n)return '';
    const short=mode==='price'&&store.stock[i]<n;
    const prefix=mode==='gain'?'+':'';
    const label=`<span class="word">${labels[i]}</span>`, amount=`<strong>${prefix}${n}</strong>`;
    return `<span class="stock ${materials[i]}${short?' short':''}" title="${labels[i]}" aria-label="${prefix}${n} ${labels[i].toLowerCase()}">${ink(materials[i],20)}${
      mode==='small'?amount:mode==='stock'?label+amount:amount+label}</span>`;
  }).join('');
  return mode==='stock'?row:`<span class="bundle">${row}</span>`;
}
function progress(built) {
  const diamonds=projects.map((_,i)=>`<b class="${i<built.size?'on':''}"></b>`).join('');
  return `<div class="progress"><span class="gems" aria-hidden="true">${diamonds}</span><span>${built.size} of ${projects.length} restored</span></div>`;
}
function announce(message) {
  const note=$('#change');
  clearTimeout(noticeTimer);note.textContent=message;
  note.classList.add('lit');
  noticeTimer=setTimeout(()=>note.classList.remove('lit'),2600);
}
function home(built) {
  const missing=projects.filter(id=>!built.has(id));
  const top=when==='now'?`Before voyage ${store.voyage}`:when==='ruins'?'First landing':'After restoration';
  let story=built.has('refuge')?plan.story:
    'The fire is still burning. Only one place by it is warm.';
  if(when==='ruins')story='The stair ends here. A handful of footprints lead from the cold lighthouse to the fire.';
  if(when==='lit')story='One light reaches out to sea. The others are small enough to find a door by.';
  let next;
  if(when==='ruins'){
    next=line('The first night','Only the hearth is warm. Pick a ruin to inspect it, or begin with the timber on the quay.')+action('begin','Start from ruins','primary');
  } else if(!missing.length){
    next=`<div class="section"><small>Ready at the quay</small>${item('boat','Lantern Skiff','<em>Five services ready for the crossing</em>')}</div>`;
  } else {
    const order=missing.slice().sort((a,b)=>Number(trial.canBuild(b))-Number(trial.canBuild(a)));
    const title=order.some(trial.canBuild)?'Choose a repair':'Gather more supplies';
    next=`<div class="section"><small>${title}</small>${order.slice(0,2).map(id=>item(id,stations[id].name,bundle(stations[id].cost,'small'))).join('')}</div>`;
    if(order.length>2)next+=`<p class="help">Select any ruin on the island to inspect it.</p>`;
  }
  return `<div class="row"><small>${top}</small>${when==='now'?icon('reset','Reset the sample repairs and supplies','reset'):''}</div>${heading(plan.name,story)}${progress(built)}${next}`;
}
function hearth(built){
  if(!built.has('refuge')){
    return back()+heading('An empty seat','Nell has gone back to sleep under the sail. She left a tin cup on the stones to warm.')+
      line('A place to stay','The old keepers’ roof still has a hole in it. There’s dry timber on the quay.')+
      item('refuge','Keepers’ cottages',bundle(stations.refuge.cost,'small'));
  }
  const words=asked?
    '“That little dent there? My sister used to knock hers against mine before we went down. I’d know that sound anywhere.”':
    '“My lantern went out on the stair. I sat and watched the others going down until I couldn’t tell their lights from the stars.”';
  const detail=asked?'She taps the brass with her thumbnail. Twice, then once.':
    'Nell warms her hands around a tin cup. Beside her boot, the lantern catches the firelight. The wick is cold.';
  return back()+`<small class="journey">At the hearth</small>`+heading('Nell',detail)+
    `<div class="box"><p class="speech">${words}</p></div>`+
    (asked?action('home','Leave her by the fire'):action('ask','Why keep the lantern?'));
}
function ship(built) {
  const effects=[...built].map(id=>`<button class="action" data-site="${id}">${ink(id,21)}<span>${benefits[id]}</span>${ink('next',18)}</button>`);
  return back()+heading(stations.boat.name,'The hull is sound. Your crew have stowed what they can from the quay.')+
    `<div class="section stack"><small>Next voyage</small>${effects.join('')||'<p>Repair a building to bring its help to sea.</p>'}</div>`+
    (when==='now'?action('sail','Choose a passage','plate'):action('now','Return to my harbour'));
}
function inspection(built) {
  const p=stations[selected], active=built.has(selected);
  const status=active?'Restored':preview?'Repair preview':'In disrepair';
  let body=back()+`<div class="row"><small class="journey">${status}</small>${ink(selected,27)}</div>`+
    heading(p.name,active?p.done:p.ruin)+line('Next voyage',p.effect);
  if(when!=='now')return body+action('now','Return to my harbour');
  if(active)return body+item('boat','See the Skiff','<em>Review the next crossing</em>');
  const cost=`<div class="stack"><small>Materials</small>${bundle(p.cost,'price')}</div>`;
  const control=trial.canBuild(selected)?action('build',p.work,'primary'):
    `<p class="help">Still needed · ${p.cost.map((n,i)=>n>store.stock[i]?`${n-store.stock[i]} ${labels[i].toLowerCase()}`:'').filter(Boolean).join(', ')}</p>${action('sail','Sail for supplies')}`;
  const compare=scene?action('preview',ink('eye',19)+(preview?'Show the ruin':'Preview the repair'),'text-link'):'';
  return body+cost+`<div class="stack">${control}${compare}</div>`;
}
function controls() {
  $('#camera').innerHTML=icon('reset','Reset the view','home')+icon('zoomOut','Zoom out')+
    icon('zoomIn','Zoom in')+icon(paused?'play':'pause',paused?'Resume motion':'Pause motion','pause')+
    icon('full','Hide controls for a closer look');
}
function paint(){
  const built=lit();
  const current=document.activeElement,wasInside=detail.contains(current);
  $('#designs').querySelectorAll('[data-layout]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.layout===plan.id));
  $('#states').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.time===when));
  $('#supply').innerHTML=bundle(store.stock,'stock');
  for (const button of $('#places').children){
    const id=button.dataset.site,ready=when==='now'&&trial.canBuild(id);
    button.setAttribute('aria-pressed',selected===id);
    button.setAttribute('aria-label',stations[id].name+(ready?', repair available':built.has(id)?', restored':''));
    button.querySelector('.repair').hidden=!ready;
    button.querySelector('.seal').classList.toggle('warm',selected===id);
  }
  detail.innerHTML=!selected?home(built):selected==='boat'?ship(built):
    selected==='fire'?hearth(built):inspection(built);
  detail.scrollTop=0;
  if(wasInside){
    const selector=current.dataset.do?'[data-do="'+current.dataset.do+'"]':'h2';
    const focus=detail.querySelector(selector)||detail.querySelector('h2');
    if(focus.tagName==='H2')focus.tabIndex=-1;
    focus.focus({preventScroll:true});
  }
  $('#sail').innerHTML=when==='now'?'Set sail<small>The Shattered Coast</small>':'Return<small>To my harbour</small>';
  view.dataset.design=plan.id;
  view.dataset.state=when;
  view.dataset.selected=selected;
  document.title=plan.name+' · Lantern Isle · Everwake';
}
function still() {
  const phase=when==='ruins'||lit().size===0?'ruins':lit().size===5?'lit':'now';
  $('#still').src=asset('views/'+plan.id+'-'+phase+'.webp');
}
function update(camera=true){
  paint();
  if(scene){
    scene.change(lit(),selected,preview);
    if(camera)scene.frame(selected);
  }else still();
}
function select(id=''){
  if(loading)return;
  if(full){toggleFull();return;}
  if(id&&!Object.hasOwn(stations,id))return;
  preview=false;
  asked=false;
  selected=id;
  hover('');
  update();
}
function hover(id,e){
  const tip=$('#tip');
  tip.hidden=!id||!e||full;
  for(const b of $('#places').children)b.classList.toggle('hover',id===b.dataset.site);
  if(tip.hidden)return;
  tip.textContent=stations[id].name;
  tip.style.left=Math.max(6,Math.min(e.clientX+11,innerWidth-tip.offsetWidth-6))+'px';
  tip.style.top=Math.max(5,e.clientY-tip.offsetHeight-13)+'px';
}
function toggleFull() {
  full=!full;
  view.classList.toggle('full',full);
  $('#return').hidden=!full;
  hover('');
  scene?.resize();
  (full?$('#return'):$('[data-do="full"]')).focus({preventScroll:true});
}
async function switchPlan(p){
  plan=p;
  preview=false;
  loading=true;
  view.dataset.ready='loading';
  paint();
  hover('');
  try{
    if(scene){
      const current=await scene.set(p,lit(),selected,preview);
      if(!current)return;
    } else still();
  }catch(error){
    console.error(error);
    fallback();
    still();paint();
  }
  if(p!==plan)return;
  loading=false;
  veil.hidden=true;
  view.dataset.ready='yes';
}
function showWhen(value){
  when=value;
  select();
}
function gallery(){
  const before=compareTime==='ruins';
  $('#picks').innerHTML=designs.map(p=>`<button data-go="${p.id}">
    <img src="${asset('views/'+p.id+'-'+compareTime+'.webp')}" width="1200" height="860" alt="">
    <span><strong>${p.number} · ${p.name}</strong>${p.short}</span>
    </button>`).join('');
  $('[data-do="before"]').textContent=before?'Show restored':'Show ruins';
  comparison.dataset.time=compareTime;
}
function compare(){
  compareTime=when==='ruins'?'ruins':'lit';
  gallery();
  comparison.showModal();
  scene?.pause(true);
}
function trip() {
  if(when!=='now'){showWhen('now');return;}
  voyage.innerHTML=`<div class="row"><small class="journey">Sample voyage ${store.voyage}</small>${icon('close','Stay at the harbour')}</div>
    <div><h2 id="route-title">The Shattered Coast</h2>
    <p>Choose a short crossing. See what the crew brings home with the repairs you’ve made.</p></div>
    <div class="section"><small>Expected haul</small>${alternatives.map(r=>item(r.id,r.name,
      `<em>${r.description}</em>${bundle(passage(store.repaired,r.id).cargo,'small')}`,'route')).join('')}</div>
    <p class="help">This skips the fighting. Everything stays in this mockup.</p>`;
  voyage.showModal();
  scene?.pause(true);
}
function sail(id) {
  const result=trial.land(id);
  const destination=alternatives.find(r=>r.id===id).name;
  voyage.innerHTML=`<small class="journey">Back at Lantern Isle</small><h2 id="route-title">Home from ${destination}</h2>
    <ul class="stack">${result.notes.map(([k,text])=>`<li>${ink(k,23)}<span>${text}</span></li>`).join('')}</ul>
    <div class="section"><small>Brought ashore</small>${bundle(result.cargo,'gain')}</div>
    ${action('close','Return to the fire','primary')}`;
  voyage.querySelector('button').focus();
  select();
}
function pause(value){
  paused=value;
  scene?.pause(paused);
  const button=$('#camera [data-do="pause"]');
  button.innerHTML=ink(paused?'play':'pause',20);
  button.title=paused?'Resume motion':'Pause motion';
  button.setAttribute('aria-label',button.title);
}
const actions={
  compare,
  dismiss:()=>comparison.close(),
  before(){compareTime=compareTime==='ruins'?'lit':'ruins';gallery();},
  ask(){asked=true;update(false);},
  home:()=>select(),
  full:toggleFull,
  zoomIn:()=>scene?.zoom(-.153),
  zoomOut:()=>scene?.zoom(.18),
  pause:()=>pause(!paused),
  build(){
    if(when!=='now'||!trial.build(selected))return;
    const label=stations[selected].name;
    preview=false;
    update(false);
    scene?.rebuild(selected);
    announce(label+' restored');
  },
  preview(){preview=!preview;update(false);},
  now:()=>showWhen('now'),
  begin(){trial.fresh();showWhen('now');announce('First landing · Choose a ruin to repair');},
  reset(){Object.assign(store,createHarbour().store);showWhen('now');announce('Sample repairs and supplies reset');},
  sail:trip,
  close:()=>voyage.close(),
};
document.addEventListener('click',e=>{
  const button=e.target.closest('button');
  if(!button||loading)return;
  const d=button.dataset;
  if(d.go){
    comparison.close();
    if(plan.id!==d.go) {
      when=compareTime;
      selected='';
      location.hash=d.go;
    } else showWhen(compareTime);
  }
  if(d.layout){
    if(plan.id!==d.layout)location.hash=d.layout;
    else select();
  }
  if(d.time)showWhen(d.time);
  if(d.site)select(d.site===selected?'':d.site);
  if(d.route)sail(d.route);
  if(d.do)actions[d.do]?.();
});
function highlight(e){
  const origin=e.target.closest('button[data-site]');
  if(!origin||origin.contains(e.relatedTarget))return;
  scene?.mark(e.type==='pointerover'?origin.dataset.site:'');
}
view.addEventListener('pointerover',highlight);
view.addEventListener('pointerout',highlight);
voyage.addEventListener('close',()=>scene?.pause(paused));
comparison.addEventListener('close',()=>scene?.pause(paused));
window.addEventListener('hashchange',()=>{
  if(location.hash==='#compare')compare();
  else switchPlan(choosePlan());
});
motion.addEventListener('change',()=>pause(motion.matches));
document.addEventListener('keydown',e=>{
  if(loading||e.ctrlKey||e.metaKey||e.altKey||voyage.open||comparison.open)return;
  const keys={
    '1':()=>location.hash='steps','2':()=>location.hash='bridge','3':()=>location.hash='keel',
    Escape:()=>full?toggleFull():select(),
    ArrowLeft:()=>scene?.pan(-.134,0),ArrowRight:()=>scene?.pan(.134,0),
    ArrowUp:()=>scene?.pan(0,.092),ArrowDown:()=>scene?.pan(0,-.092),
    '+':actions.zoomIn,'=':actions.zoomIn,'-':actions.zoomOut,
    'c':compare,'C':compare,
    '0':actions.home,'h':toggleFull,'H':toggleFull,'p':actions.pause,'P':actions.pause,
  };
  if(e.key.startsWith('Arrow')&&e.target!==area&&e.target!==document.body)return;
  if(Object.hasOwn(keys,e.key)){e.preventDefault();keys[e.key]();}
});
function fallback(){
  graphic.hidden=true;
  view.classList.add('flat');
  $('#still').hidden=false;
  area.tabIndex=-1;
  area.setAttribute('aria-label','Still views. Choose a building below to inspect its repairs.');
  $('#hint').textContent='Still views · WebGL unavailable';
  scene=null;
}
async function init(){
  $('.sigil').innerHTML=ink('crest',44);
  $('#designs').innerHTML=designs.map(p=>`<button data-layout="${p.id}" title="${p.short}"><b>${p.number}</b>${p.name}</button>`).join('')+
    `<button data-do="compare" title="Compare all three" aria-label="Compare all three designs">${ink('compare',19)}<span>Compare</span></button>`;
  $('[data-do="dismiss"]').innerHTML=ink('close',23);
  $('#places').innerHTML=Object.entries(stations).map(([key,data])=>`<button data-site="${key}"><span class="seal">${ink(key)}<span class="repair" hidden>+</span></span>${data.nav}</button>`).join('');
  controls();
  try {
    if(!graphic.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'}))fallback();
    else {
      scene=stage({canvas:graphic,area,horizon:picture,pick:select,hover});
      scene.pause(paused);
    }
  }catch(error){
    console.warn('Static harbour views',error);
    fallback();
  }
  await switchPlan(plan);
  if(location.hash==='#compare')compare();
}
init();

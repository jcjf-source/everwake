/** Play from the hand and wheel with real browser pointer events.
 * node tools/browser/check-four-bells.mjs [--offline] [--flat]
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { startSession } from './cdp.mjs';
import { build } from './mockups/four-bells/standalone.mjs';

const offline=process.argv.includes('--offline'),flat=process.argv.includes('--flat');
const file=offline?pathToFileURL(build()).href:null;
const s=await startSession({serverPort:Number(process.env.EVERWAKE_PORT)||8294});
const {ev,send,frame}=s;
const id=name=>`document.getElementById("${name}")`;
const wait=async expression=>assert.ok(await s.until(()=>ev(expression),25000),expression);
const text=name=>ev(id(name)+'.textContent');
const face=cmd=>'[data-command="'+cmd+'"]';
const at=i=>'[data-slot="'+i+'"]';
const pin=i=>'[data-bell="'+i+'"]';
const phase=()=>ev(id('game')+'.dataset.phase');
const snap=()=>ev(`['round','crew','numbers','foe','hull','wake','angle'].map(k=>document.getElementById(k).textContent)`);
let touch=false;

async function screen(w,h,mobile=false) {
  touch=mobile;
  await s.setViewport({w,h,dpr:1,mobile});
  await frame();
}
async function motion(allowed) {
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:allowed?'no-preference':'reduce'}]});
}
async function enter() {
  await send('Page.navigate',{url:'about:blank'});
  await send('Page.navigate',{url:file??s.appUrl+'tools/browser/mockups/four-bells/'});
  await wait('document.querySelector("#loading")?.hidden && document.querySelectorAll(".card").length===5');
  await ev('document.fonts.ready.then(()=>1)');
  await frame();
  assert.equal(await ev(id('flat')+'.hidden'),!flat);
}
async function locate(selector) {
  const pt=await ev(`(()=>{
    const el=document.querySelector(${JSON.stringify(selector)});
    if(!el||el.disabled) return null;
    if(el.closest('dialog')) el.scrollIntoView({block:'nearest'});
    const b=el.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
    return {x,y,ready:el.contains(document.elementFromPoint(x,y))};
  })()`);
  assert.ok(pt?.ready,selector+' '+JSON.stringify(pt));
  return {x:pt.x,y:pt.y};
}
async function tap(selector) {
  const q=await locate(selector);
  await s.tap(q.x,q.y,touch);
  if(touch) await s.wait(75);
}
async function drag(source,target) {
  const a=await locate(source),b=typeof target==='string'?await locate(target):target(a);
  if(touch) await s.touch('touchStart',[a]);
  else await s.mouse('mousePressed',a.x,a.y,{clickCount:1});
  for(let i=1;i<=5;i++) {
    const x=a.x+(b.x-a.x)*i/5,y=a.y+(b.y-a.y)*i/5;
    // A sub-frame fling suppresses the following tap in Chrome. Move
    // a finger across the board over a quarter second and then release.
    if(touch) {await s.wait(50);await s.touch('touchMove',[{x,y}]);}
    else await s.mouse('mouseMoved',x,y,{buttons:1});
  }
  if(touch) {await s.wait(60);await s.touch('touchEnd',[]);await s.wait(120);}
  else await s.mouse('mouseReleased',b.x,b.y,{clickCount:1});
  await frame();
}
async function forecast(deal,take) {
  assert.equal(await text('numbers'),'Deal '+deal+'Take '+take);
}

try {
  await send('Emulation.setScrollbarsHidden',{hidden:true});
  if(offline) {
    await send('Network.enable');
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  }
  if(flat) await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(id,...args){return id==='webgl2'?null:get.call(this,id,...args)};`});
  await screen(1366,768);
  await motion(true);
  await enter();
  await forecast(0,9);
  await tap('#guide');
  await tap('#got');
  await tap('#repair');
  assert.match(await text('bells'),/Patch/);
  await tap('#clear');
  await tap(face('guns'));
  assert.ok(await ev(id('commit')+'.disabled'));
  await tap(face('guns'));
  await drag(face('pump'),at(0));
  await tap(face('port'));
  await tap(face('guns'));
  await forecast(14,3);
  await drag(at(1),at(2));
  await forecast(14,0);
  await drag(at(2),at(1));
  const other=await locate(face('charge'));
  await s.mouse('mouseMoved',other.x,other.y,{button:'none'});
  await wait('document.getElementById("inspect").innerText.includes("18 dealt")');
  await forecast(14,3);
  await tap(face('charge'));
  await forecast(18,9);
  await tap('#commit');
  await tap('#pause');
  const paused=await ev('document.querySelector("#progress").style.width');
  await s.wait(320);
  assert.equal(await ev('document.querySelector("#progress").style.width'),paused);
  await tap('#skip');
  assert.equal(await text('round'),'02');
  assert.equal(await text('hull'),'24 / 36');
  assert.equal(await text('angle'),'15° port');
  await tap('[data-station="helm"]');
  assert.match(await text('bells'),/Patch/);
  assert.equal(await text('angle'),'20° port');
  await tap('#back');
  await forecast(18,9);
  await tap(face('port'));
  await forecast(14,3);
  await tap(face('brace'));
  assert.ok(await ev(id('commit')+'.disabled'));
  await tap('#dock');
  await tap('input[value="drill"]');
  await tap('#apply');
  await forecast(17,0);
  assert.equal(await text('crew'),'Crew 0/4 free');
  await tap('#sound');
  await tap('#commit');
  await wait('document.getElementById("round").textContent==="02"');
  assert.equal(await text('foe'),'29 / 46');
  assert.equal(await text('hull'),'33 / 36');
  await tap('#sound');
  const original=await snap();
  await tap('#replay');
  await tap('#skip');
  assert.deepEqual(await snap(),original);
  await motion(false);
  for(let i=0;i<7 && await phase()==='plot';i++) {
    await tap('#example');
    await tap('#commit');
  }
  assert.equal(await phase(),'over');
  assert.equal(await text('result'),'The corsair sinks');
  await tap('#endReplay');
  await tap('#skip');
  assert.equal(await phase(),'over');
  await tap('#endBack');
  assert.equal(await phase(),'plot');
  await tap('#commit');
  await tap('#again');
  assert.equal(await text('round'),'01');
  console.log('Mouse, station repairs, refit, playback, replay, rewind and victory passed.');

  await screen(390,844,true);
  await enter();
  for(let i=0;i<4;i++) await tap('#commit');
  assert.equal(await phase(),'over');
  assert.equal(await text('result'),'Lost to the Reach');
  await tap('#again');
  await drag(face('pump'),pin(0));
  await tap(face('port'));
  await drag(face('guns'),at(2));
  await forecast(14,3);
  await drag(pin(3),a=>({x:a.x+118,y:a.y-50}));
  assert.notEqual(await text('angle'),'24° port');
  await tap('#reset');
  await tap('#restart');
  await tap('#example');
  for(const [w,h] of [[320,568],[375,667],[390,844],[600,826],[768,1024],[844,390],[880,975],[1024,768],[1280,720],[1440,900]]) {
    await screen(w,h,w<=1024);
    const extent=await ev('[document.documentElement.scrollWidth,document.documentElement.scrollHeight]');
    assert.deepEqual(extent,[w,h]);
    for(const key of ['#commit','#example',face('guns'),at(1),pin(3)]) await locate(key);
  }
  const errors=s.logs.filter(msg=>/^(EXC |error |LOG error)/.test(msg));
  assert.deepEqual(errors.map(x=>x.slice(0,340)),[]);
  console.log('Defeat, restart, touch, wheel and compact through desktop layouts passed.',offline?'Offline.':'Dev server.',flat?'Chart.':'WebGL.');
} finally {
  await s.close();
}

/** A crossing seen from the ship, using real input on both rendering paths. */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { createCamera, initialZoom, centerOnHex, cameraToView } from '../../src/render/camera.js';
import { hexToScreen } from '../../src/render/gridView.js';

const s=await startSession();
const {server,url}=await startReachPreview({ stations: true });
const host='#reach-passage';
const wait=expr=>s.until(()=>s.ev(expr),150000).then(value=>assert.ok(value,expr));
const state=()=>s.ev(`(()=>{
  const {playtime,...ship}=JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship;
  return ship;
})()`);
const shot=async name=>{
  await s.frame();
  if(process.argv[2]) await s.screenshot(process.argv[2]+'/passage-'+name+'.png');
};
async function tap(sel,touch=false) {
  const p=await s.ev(`(()=>{
    const el=document.querySelector(${JSON.stringify(sel)});
    if(!el) return null;
    const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    return [x,y,el.contains(document.elementFromPoint(x,y)),r.width,r.height];
  })()`);
  assert.ok(p?.[2] && p[3]>=38 && p[4]>=39,sel+' '+JSON.stringify(p));
  await s.tap(p[0],p[1],touch);
}
async function press(key,touch=false) {
  await tap(host+' [data-'+key+']',touch);
  await s.frame();
}
async function enter(touch,canvas=false) {
  await tap('.hud-button--waterline',touch);
  await wait("!!document.querySelector('#reach-passage[open] canvas')?.width");
  await s.frame();
  assert.equal(await s.ev("!!document.querySelector('#reach-passage canvas').getContext('2d')"),canvas);
}
const escape=async()=>{
  for(const type of ['keyDown','keyUp']) {
    await s.send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  }
};
const course="!!document.querySelector('.hud-button--sail-route')";
const idle="!document.querySelector('dialog[open]')";
const stopped="!!document.querySelector('#reach-passage[open]:not([data-moving])')";
const sailing="!!document.querySelector('#reach-passage[open][data-moving]')";
const phone={...VIEWPORTS[2],w:320,h:640,dpr:1};
async function boot(flat) {
  await s.send('Page.navigate',{url:url+(flat?'?view=flat':'')});
  await wait("!!document.querySelector('.hud-button--cast') && "+idle);
  await s.settleDialog('#start-dialog');
  await tap('.hud-button--cast',flat);
  await wait("!!document.querySelector('#app[data-at-sea]') && "+idle);
  await s.wait(560);
}
try {
  await s.setViewport(VIEWPORTS[0]);
  await boot(false);
  await tap('#trail .trail__target');
  await wait(course);
  const before=await state();
  await enter(false);
  await s.wait(1150);
  await shot('eclipse');
  await press('hide');
  await shot('wide');
  await escape();
  await wait("!!document.querySelector('#reach-passage[open]:not([data-scenery])')");
  for(const i of [1,2,0]) {
    await press('angle="'+i+'"');
    await s.wait(1420);
    await shot('camera-'+i);
  }
  assert.deepEqual(await state(),before);
  await press('rig');
  await s.wait(360);
  assert.ok((await state()).quiet);
  await press('go');
  await wait(sailing);
  await s.wait(860);
  await press('go');
  await wait(stopped);
  const paused=await state();
  assert.ok(paused.course && paused.miles>0);
  await s.wait(550);
  assert.deepEqual(await state(),paused);
  await press('map');
  await wait(idle);
  await tap('.hud-button--sail-route');
  await wait("!!document.querySelector('.hud-button--stop-sail')");
  await enter(false);
  await wait(sailing);
  await press('rig');
  await wait(sailing);
  await shot('moving');
  await press('hide');
  await wait("!!document.querySelector('#voyage[open] [data-order=end]')");
  assert.ok(await s.ev("!document.getElementById('reach-passage').open"));
  const intercepted=await state();
  assert.ok(intercepted.battle && !intercepted.quiet && intercepted.miles>paused.miles);
  await shot('blockade');
  // A fresh, reduced-motion flat world with WebGL unavailable to the lens.
  await s.ev('sessionStorage.clear()');
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await s.setViewport(phone);
  await boot(true);
  await s.ev(`(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args) {
      return kind==='webgl2' && this.closest('#reach-passage')?null:get.call(this,kind,...args);
    };
  })()`);
  const centre=centerOnHex(createCamera({zoom:initialZoom(phone.w,phone.h)}),{q:0,r:0});
  const pixel=hexToScreen(cameraToView(centre,phone.w,phone.h),{q:2,r:0});
  await s.tap(pixel.x,pixel.y,true);
  await wait(course);
  await enter(true,true);
  for(const [i,size] of [phone,VIEWPORTS[3],VIEWPORTS[2],VIEWPORTS[4]].entries()) {
    await s.setViewport({...size,dpr:1});
    await s.wait(330);
    await press('angle="'+i%3+'"',true);
    await press('hide',true);
    await press('restore',true);
    await shot('phone-'+i);
    assert.ok(await s.ev(`(()=>{
      const el=document.getElementById('reach-passage');
      return el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1;
    })()`));
  }
  assert.equal((await state()).miles,0);
  await press('go',true);
  await wait(stopped);
  assert.equal((await state()).miles,2);
  await escape();
  await wait(idle);
  assert.deepEqual(s.logs.filter(line=>/^(EXC|error|LOG error)/.test(line)),[]);
  console.log('Three views, quiet sailing, a stop, changing rig underway, hidden controls at interception and a touch passage in four reduced-motion layouts passed.');
} finally {
  console.log(s.logs.slice(-3));
  await s.close();
  server.close();
}

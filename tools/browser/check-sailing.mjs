import assert from 'node:assert/strict';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { startReachPreview } from '../serve.mjs';
import { takeShip } from './firstShip.mjs';
import { createCamera, initialZoom, centerOnHex, cameraToView } from '../../src/render/camera.js';
import { createTiltView } from '../../src/render/tiltView.js';
import { hexToScreen } from '../../src/render/gridView.js';

const s=await startSession();
const {server,url}=await startReachPreview();
const shot=async name=>{
  if(process.argv[2]) await s.screenshot(process.argv[2]+'/sail-'+name+'.png');
};
const click=async sel=>assert.ok(await s.click(sel),sel);
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),19000),expr);
const visible=sel=>wait(`!!document.querySelector(${JSON.stringify(sel)})?.getClientRects().length`);
const ship=()=>s.ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship");
const dial='#trail[data-kind="sail"] .trail__target';
const cancel='#trail .trail__clear';
const compass=()=>s.ev("document.querySelector('#trail').innerText");
const plotted=()=>visible('.hud-button--sail-route');
const arrive=()=>wait("!document.querySelector('.hud-button--stop-sail')");
const sailing=()=>visible('.hud-button--stop-sail');
const boot=async ()=>{
  await takeShip(s);
};
let size=VIEWPORTS[0];
function point(dq,dr=0,flat=false) {
  const {w,h}=size;
  const cam=centerOnHex(createCamera({zoom:initialZoom(w,h)}),{q:0,r:0});
  return hexToScreen(flat?cameraToView(cam,w,h):createTiltView(cam,w,h),{q:dq,r:dr});
}
async function tap(dq,dr=0,flat=false) {
  const {x,y}=point(dq,dr,flat);
  await s.tap(x,y,size.mobile);
}
async function finger(selector) {
  const [x,y,hit]=await s.ev(`(() => {
    const el=document.querySelector(${JSON.stringify(selector)}), rect=el.getBoundingClientRect();
    const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
    return [x,y,!!rect.width && el.contains(document.elementFromPoint(x,y))];
  })()`);
  assert.ok(hit,selector+' must be in reach');
  await s.tap(x,y,true);
}
async function reload(view='') {
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url:url+view});
  await wait("document.querySelector('#app[data-at-sea]') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  await s.wait(350);
}
try {
  await s.setViewport(size);
  await s.send('Page.navigate',{url});
  await boot();
  await shot('quay');
  await click('.hud-button--cast');
  await visible('[data-helm=deck]');
  await s.wait(640);
  await shot('start');
  const first=await ship();
  const launch=await s.ev("sessionStorage.getItem('everwake.save')");
  assert.equal(first.shore,null);
  assert.equal(await s.ev("!!document.querySelector('dialog[open]')"),false);
  assert.match(await compass(),/Gull Rock/);
  // The first order at sea says where to go, not back to the quay just left.
  assert.match(await s.ev("[...document.querySelectorAll('#context-actions .hud-button--lead')].map(b=>b.innerText).join('|')"),/^Plot course\s+Gull Rock/);
  await click(dial);
  await plotted();
  await click('#home-estimate');
  assert.equal((await ship()).quiet,true);
  await shot('quiet');
  await click('#home-estimate');
  await tap(2,-1);
  assert.match(await s.ev("document.querySelector('#selection-readout').innerText"),/Coral reef/);
  assert.equal((await ship()).miles,0);
  await plotted();
  assert.match(await compass(),/Gull Rock/);
  await shot('reef');
  await click(cancel);
  await tap(1);
  await s.wait(760);
  await shot('step');
  assert.equal((await ship()).miles,1);
  await tap(6);
  await plotted();
  await shot('preview');
  assert.equal((await ship()).miles,1);
  await tap(6);
  await sailing();
  await s.wait(420);
  await shot('moving');
  await click('.hud-button--stop-sail');
  const stopped=await ship();
  assert.ok(stopped.miles>1 && stopped.miles<7);
  await s.wait(920);
  assert.deepEqual(await ship(),stopped);
  await shot('stop');
  await reload();
  await plotted();
  assert.deepEqual(await ship(),stopped);
  await click('.hud-button--sail-route');
  await arrive();
  await s.wait(820);
  await shot('arrive');
  assert.equal((await ship()).miles,7);
  assert.equal((await ship()).course,null);
  const angle=()=>s.ev("document.querySelector('.trail__needle').style.transform");
  const original=await angle();
  await click('#turn-right');
  await wait("document.querySelector('.trail__needle').style.transform!=="+JSON.stringify(original));
  await shot('rotated');
  await click('#turn-left');
  await click('#recenter');
  // Set an eastbound course. Steer back toward Lantern Isle under way.
  await click(dial);
  await click(dial);
  await sailing();
  await click('#home-estimate');
  await sailing();
  await tap(-5);
  await sailing();
  await shot('redirect');
  await click('.hud-button--stop-sail');
  const turned=await ship();
  assert.ok(turned.quiet && turned.course && turned.course.q<turned.at.q);
  await click(cancel);
  assert.equal((await ship()).course,null);
  assert.equal((await ship()).miles,turned.miles);
  // Hit the visible hull during the glide, away from the mast's next
  // saved position. Leaving the tab must pause the resumed passage.
  await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(launch)+")");
  await reload();
  await click(dial);
  await click(dial);
  await sailing();
  await s.wait(360);
  await s.tap(size.w/2+32,size.h/2-16,false);
  await plotted();
  const paused=await ship();
  assert.ok(paused.miles>0 && paused.course);
  assert.match(await compass(),/Gull Rock/);
  await click(dial);
  await sailing();
  const other=await s.send('Target.createTarget',{url:'about:blank'});
  try {
    await wait("document.hidden && !document.querySelector('.hud-button--stop-sail')");
    const hidden=await ship();
    assert.ok(hidden.miles>paused.miles && hidden.course);
    await s.wait(960);
    assert.deepEqual(await ship(),hidden);
  } finally {
    await s.send('Target.closeTarget',{targetId:other.result.targetId});
    await s.send('Page.bringToFront');
  }
  await plotted();
  await s.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});
  await s.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
  await wait("!document.querySelector('.hud-button--sail-route')");
  assert.equal((await ship()).course,null);
  // Start from an actual launch save on each rendering path. Exercise
  // real touch dispatch, including the landscape control layout.
  for (const [view,screen] of [['',2],['?view=tilt',3],['?view=flat',2]]) {
    size={...VIEWPORTS[screen],dpr:1};
    await s.setViewport(size);
    await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(launch)+")");
    await reload(view);
    const tag=view.slice(6)||'phone';
    await shot(tag);
    await finger(dial);
    await plotted();
    await finger(cancel);
    await tap(1,0,tag==='flat');
    await wait("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship.miles===1");
    await finger('#recenter');
    await tap(-2,0,tag==='flat');
    await arrive();
    await visible('.hud-button--land');
    await finger('.hud-button--land');
    await visible('.hud-button--cast');
    assert.equal((await ship()).shore,'harbour');
    await shot(tag+'-dock');
    await finger('.hud-button--cast');
    await visible('[data-helm=deck]');
    assert.equal((await ship()).shore,null);
    assert.equal((await ship()).miles,2);
  }
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Cast off, helm, reef, redirect, quiet, reload, hull tap, tab pause, compass, touch landings and reboarding passed across WebGL, tilt and flat.');
} catch(e) {
  console.log(await s.ev('document.body.innerText.slice(-840)'));
  await shot('error');
  throw e;
} finally {
  console.log(s.logs.slice(-8));
  await s.close();
  server.close();
}

import assert from 'node:assert/strict';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { startReachPreview } from '../serve.mjs';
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
const boot=async ()=>{
  await wait("!!document.querySelector('.hud-button--cast') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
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
  assert.equal(first.shore,null);
  assert.equal(await s.ev("!!document.querySelector('dialog[open]')"),false);
  await tap(1);
  await s.wait(760);
  await shot('step');
  assert.equal((await ship()).miles,1);
  await tap(6);
  await visible('.hud-button--sail-route');
  await shot('preview');
  assert.equal((await ship()).miles,1);
  await tap(6);
  await visible('.hud-button--stop-sail');
  await s.wait(420);
  await shot('moving');
  await click('.hud-button--stop-sail');
  const stopped=await ship();
  assert.ok(stopped.miles>1 && stopped.miles<7);
  await s.wait(920);
  assert.deepEqual(await ship(),stopped);
  await shot('stop');
  await click('.hud-button--sail-route');
  await s.wait(2200);
  await shot('arrive');
  assert.equal((await ship()).miles,7);
  assert.equal((await ship()).course,null);
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Cast off, tap, preview, stop and resume passed.');
} catch(e) {
  console.log(await s.ev('document.body.innerText.slice(-840)'));
  await shot('error');
  throw e;
} finally {
  console.log(s.logs.slice(-8));
  await s.close();
  server.close();
}

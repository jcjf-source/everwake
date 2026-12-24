/** Real taps on the compass, sea and controls. No game state injection. */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
const s=await startSession();
const {server,url}=await startReachPreview();
const host='#reach-passage';
const wait=expr=>s.until(()=>s.ev(expr),150000).then(value=>assert.ok(value,expr));
const state=()=>s.ev(`(()=>{
  const {playtime,...ship}=JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship;
  return ship;
})()`);
const shot=async name=>{
  await s.frame();
  if(process.argv[2]) await s.screenshot(process.argv[2]+'/helm-'+name+'.png');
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
const read=part=>s.ev(`document.querySelector('#reach-passage [data-${part}]').textContent`);
async function dial(x=0,y=0,touch=false) {
  const rect=await s.ev(`(()=>{
    const b=document.querySelector('#reach-passage [data-rose]');
    const r=b.getBoundingClientRect();
    const x=r.x+r.width*(.5+${x}*202/512),y=r.y+r.height*(.5+${y}*202/512);
    return [x,y,b.contains(document.elementFromPoint(x,y))];
  })()`);
  assert.ok(rect[2],'tap missed compass '+rect);
  await s.tap(rect[0],rect[1],touch);
  await s.frame();
}
async function key(code,id) {
  for(const type of ['keyDown','keyUp']) await s.send('Input.dispatchKeyEvent',{type,key:code,code,windowsVirtualKeyCode:id,
    text:type==='keyDown' && id===13?'\r':''});
  await s.frame();
}
async function sea(u,v,touch=false) {
  const p=await s.ev(`(()=>{
    const x=${u}*innerWidth,y=${v}*innerHeight;
    const el=document.elementFromPoint(x,y);
    return [x,y,el?.matches('[data-lens]'),el?.tagName];
  })()`);
  assert.ok(p[2],'tap missed water '+p);
  await s.tap(p[0],p[1],touch);
  await s.frame();
}
try {
  await s.setViewport(VIEWPORTS[0]);
  await boot(false);
  const before=await state();
  await enter(false);
  await s.settleDialog(host);
  await s.wait(640);
  await sea(.64,.38);
  assert.equal(await read('left'),'Moored');
  await press('steer');
  await shot('compass');
  await sea(.64,.38);
  await shot('heading');
  assert.match(await read('left'),/nm plotted/);
  await dial(4/12,0);
  assert.equal(await read('left'),'4 nm plotted');
  assert.equal(await s.ev("document.getElementById('passage-title').textContent"),'Shelter');
  await key('Enter',13);
  assert.equal(await read('left'),'Moored');
  await key('ArrowRight',39);
  assert.equal(await read('left'),'12 nm plotted');
  await shot('east');
  await press('hide');
  await press('restore');
  assert.equal(await read('left'),'12 nm plotted');
  assert.deepEqual(await state(),before);
  await press('go');
  await wait(sailing);
  await dial(0,1);
  await wait(sailing);
  await dial();
  await wait(stopped);
  const paused=await state();
  assert.ok(paused.miles>0 && paused.course?.r>before.at.r,JSON.stringify([paused.at,paused.miles,paused.course]));
  await shot('stopped');
  await s.wait(500);
  assert.deepEqual(await state(),paused);
  await dial();
  await s.wait(410);
  assert.equal((await state()).course,null);
  await press('map');
  await wait(idle);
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
  await enter(true,true);
  await press('steer',true);
  for(const [i,size] of [phone,{...phone,w:568,h:320},VIEWPORTS[3],VIEWPORTS[2],VIEWPORTS[4]].entries()) {
    await s.setViewport({...size,dpr:1});
    await s.wait(290);
    await press('angle="'+i%3+'"',true);
    await dial(.36,0,true);
    await shot('phone-'+i);
    assert.equal(await read('left'),'4 nm plotted');
    await dial(0,0,true);
    assert.equal(await read('left'),'Moored');
    assert.ok(await s.ev(`(()=>{
      const el=document.getElementById('reach-passage');
      const dial=document.getElementById('passage-dial').getBoundingClientRect();
      return el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1 &&
        Array.from(el.querySelectorAll('header button,section button')).every(b=>{
          const r=b.getBoundingClientRect();
          return dial.top>=r.bottom || r.top>=dial.bottom || r.right<=dial.left;
        });
    })()`),'dial must clear controls at '+size.w+'x'+size.h);
  }
  await press('angle="0"',true);
  await sea(.51,.42,true);
  assert.match(await read('left'),/nm plotted/);
  await dial(.36,0,true);
  await press('go',true);
  await wait(stopped);
  assert.equal((await state()).miles,4);
  assert.equal(await read('go'),'Take shelter');
  await shot('shelter');
  await press('go',true);
  await wait(idle);
  await s.wait(550);
  assert.equal((await state()).taken.length,before.taken.length+1);
  await enter(true,true);
  assert.equal(await read('go'),'Plot next');
  await press('go',true);
  assert.equal(await s.ev("document.getElementById('passage-title').textContent"),'Gull Rock');
  assert.equal((await state()).miles,4);
  assert.deepEqual(s.logs.filter(line=>/^(EXC|error|LOG error)/.test(line)),[]);
  console.log('Waterline steering passed. From rest, previewed in 3D, aimed at shelter, steered by keyboard, diverted, stopped and cleared. Five reduced motion touch layouts passed.');
} finally {
  console.log(s.logs.slice(-3));
  await s.close();
  server.close();
}

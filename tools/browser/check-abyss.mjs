/** The lookout must be a view, including on a saved course. */
import assert from 'node:assert/strict';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { startReachPreview } from '../serve.mjs';

const s=await startSession();
const {server,url}=await startReachPreview();
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),24000),expr);
const shot=async name=>{
  await s.frame();
  if(process.argv[2]) await s.screenshot(process.argv[2]+'/abyss-'+name+'.png');
};
const saved=()=>s.ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship");
const tap=async (sel,touch)=>{
  const p=await s.ev(`(()=>{
    const button=document.querySelector(${JSON.stringify(sel)});
    if(!button) return null;
    const rect=button.getBoundingClientRect();
    const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
    return [x,y,rect.height>=40 && rect.width>=40 && button.contains(document.elementFromPoint(x,y))];
  })()`);
  assert.ok(p?.[2],sel+' unobstructed at '+JSON.stringify(p));
  await s.tap(p[0],p[1],touch);
};
async function open(touch,painted) {
  await tap('#reach-watch',touch);
  await wait("!!document.querySelector('#reach-glass[open] canvas')?.width");
  await s.frame();
  assert.equal(await s.ev("!!document.querySelector('#reach-glass canvas').getContext('2d')"),painted);
}
const marker=i=>'#reach-glass [data-bearing="'+i+'"]';
const close=async touch=>{
  await tap('#reach-glass [data-return]',touch);
  await wait("!document.querySelector('#reach-glass[open]')");
};
try {
  await s.setViewport(VIEWPORTS[0]);
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--cast') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  await tap('.hud-button--cast',false);
  await wait("!!document.querySelector('#app[data-at-sea]')");
  await s.wait(580);
  await tap('#trail .trail__target',false);
  await wait("!!document.querySelector('.hud-button--sail-route')");
  const before=await saved();
  await open(false,false);
  await shot('wide');
  await tap('#reach-glass [data-hide]',false);
  await shot('storm');
  await s.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await wait("!!document.querySelector('#reach-glass[open]:not([data-scenery])')");
  for(const [i,name] of ['Salt','Storm','Bone'].entries()) {
    await tap(marker(i+1),false);
    await s.wait(1850);
    await shot(name.toLowerCase());
    assert.match(await s.ev("document.querySelector('#glass-title').innerText"),new RegExp(name));
    assert.equal(await s.ev("document.querySelectorAll('.glass-story p').length"),2);
  }
  await close(false);
  assert.deepEqual(await saved(),before);
  assert.ok(await s.ev("!!document.querySelector('.hud-button--sail-route')"));
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await s.send('Page.navigate',{url:url+'?view=flat'});
  await wait("!!document.querySelector('#app[data-at-sea]') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  await s.ev(`(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args) {
      return kind==='webgl2' && this.closest('#reach-glass') ? null : get.call(this,kind,...args);
    };
  })()`);
  const screens=[VIEWPORTS[2],VIEWPORTS[3],{...VIEWPORTS[2],w:320,h:640},VIEWPORTS[4]];
  for(const [i,screen] of screens.entries()) {
    await s.setViewport({...screen,dpr:1});
    await s.wait(410);
    await shot('helm-'+i);
    await open(true,true);
    await shot('painted-'+i);
    await tap(marker(3),true);
    await shot('bearing-'+i);
    await close(true);
    assert.deepEqual(await saved(),before);
  }
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('The three pillars, the plotted course and four touch layouts passed, including the reduced-motion Canvas fallback.');
} finally {
  console.log(s.logs.slice(-5));
  await s.close();
  server.close();
}

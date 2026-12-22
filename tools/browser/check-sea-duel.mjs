/** Play the mock encounter without launching a campaign.
 * node tools/browser/check-sea-duel.mjs [--offline]
 * --offline uses the HTML written by mockups/sea-duel/standalone.mjs.
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { startSession } from './cdp.mjs';
import { output } from './mockups/sea-duel/standalone.mjs';

const offline=process.argv.includes('--offline');
const s=await startSession();
const url=offline?pathToFileURL(output).href:s.appUrl+'tools/browser/mockups/sea-duel/';
const {ev}=s;
const wait=async expr=>assert.ok(await s.until(()=>ev(expr),22000),expr);
const text=id=>ev(`document.getElementById("${id}").textContent`);
const visible=id=>ev(`document.getElementById("${id}").getClientRects().length>0`);
const viewport=async(w,h,mobile=false)=>{
  await s.setViewport({w,h,dpr:1,mobile});
  await s.frame();
};
const motion=async value=>s.send('Emulation.setEmulatedMedia',{
  features:[{name:'prefers-reduced-motion',value:value?'no-preference':'reduce'}],
});
async function enter() {
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url});
  await wait('document.getElementById("loading")?.hidden && !!document.querySelector("#hp")?.textContent');
  await s.frame();
}
async function locate(selector) {
  const p=await ev(`(()=>{
    const e=document.querySelector(${JSON.stringify(selector)});
    if(!e || e.disabled) return null;
    if(e.closest('dialog')) e.scrollIntoView({block:'nearest'});
    const r=e.getBoundingClientRect();
    const x=r.left+r.width/2, y=r.top+r.height/2;
    return {x,y,enabled:e.contains(document.elementFromPoint(x,y))};
  })()`);
  assert.ok(p?.enabled,selector+' '+JSON.stringify(p));
  return {x:p.x,y:p.y};
}
async function tap(selector,touch=false) {
  const {x,y}=await locate(selector);
  await s.tap(x,y,touch);
  // cdp.tap stamps the touch end 60 ms after the touch begins. Don't
  // start a second gesture with an earlier timestamp.
  if(touch) await s.wait(75);
  await s.frame();
}
async function mode(name,touch=false) {
  await tap('[data-mode="'+name+'"]',touch);
  await wait('document.querySelector("#lab").dataset.mode==="'+name+'"');
  await s.frame();
}
async function steer(touch) {
  const start=await locate('.drag');
  const old=await text('handling');
  if(touch) await s.touch('touchStart',[start]);
  else await s.mouse('mousePressed',start.x,start.y,{buttons:1,clickCount:1});
  for(let i=1;i<=5;i++) {
    if(touch) await s.wait(45);
    const x=start.x-i*(touch?14:34),y=start.y+i*3;
    if(touch) await s.touch('touchMove',[{x,y}]);
    else await s.mouse('mouseMoved',x,y,{buttons:1});
  }
  if(touch) {
    await s.touch('touchEnd',[]);
    await s.wait(125);
  }
  else await s.mouse('mouseReleased',start.x-170,start.y+15);
  await s.frame();
  assert.notEqual(await text('handling'),old);
}
const trigger=async n=>{
  await ev(`(()=>{const r=document.getElementById("fire");
    r.value=${n};r.dispatchEvent(new Event("input",{bubbles:true}));})()`);
  await s.frame();
};
const hp=async(ours,theirs)=>assert.deepEqual([await text('hp'),await text('foe')],[ours+' / 36',theirs+' / 43']);

try {
  if(offline) {
    await s.send('Network.enable');
    await s.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  }
  await motion(false);
  await viewport(1366,820);
  await enter();
  await hp(36,43);
  assert.equal(await visible('deck'),true);
  const audible='document.getElementById("sound").getAttribute("aria-pressed")==="true"';
  assert.equal(await ev(audible),false);
  await tap('#sound');
  await wait(audible);
  assert.ok(await ev('document.fonts.check("16px Marcellus")'));
  if(offline) assert.deepEqual(await ev('performance.getEntriesByType("resource").filter(r=>!r.name.startsWith("data:")).map(r=>r.name.slice(0,100))'),[]);
  await tap('[data-pin="0"]');
  await tap('[data-weapon="iron"]');
  await trigger(85);
  assert.equal(await text('deal'),'0');
  await tap('#align');
  assert.equal(await text('percent'),'72%');
  assert.deepEqual([await text('deal'),await text('take')],['8','0']);
  await tap('#go');
  await hp(36,35);
  await tap('#deck');
  await tap('#replay');
  assert.ok(await visible('skip'));
  await tap('#skip');
  await hp(36,35);
  await tap('#sound');
  assert.equal(await ev(audible),false);
  await tap('#above');
  await tap('#undo');
  await hp(36,43);
  await tap('#help');
  assert.ok(await visible('guide'));
  await tap('#guide .return');
  assert.equal(await visible('guide'),false);

  await mode('helm');
  await steer(false);
  await tap('[data-sail="2"]');
  assert.match(await text('handling'),/213 m/);
  await tap('#go');
  await wait('document.getElementById("round").textContent==="Turn 02"');
  await mode('rings');
  assert.equal(await text('percent'),'72%');
  await mode('helm');
  assert.equal(await text('round'),'Turn 02');

  await viewport(390,844,true);
  await tap('#reset',true);
  await steer(true);
  await mode('gates',true);
  assert.equal(await text('deal'),'13');
  await tap('[data-pin="0"]',true);
  await tap('[data-weapon="iron"]',true);
  assert.match(await text('wake'),/13$/);
  await tap('#go',true);
  await tap('#undo',true);
  await hp(36,43);
  await viewport(844,390,true);
  await tap('[data-weapon="brace"]',true);
  assert.equal(await ev('document.getElementById("fire").disabled'),true);
  await tap('#deck',true);
  await tap('#above',true);
  assert.ok(await ev('document.documentElement.scrollWidth<=innerWidth'));

  await viewport(1280,800);
  await mode('rings');
  await tap('#reset');
  for(let i=0;i<4;i++) await tap('#go');
  assert.equal(await text('result'),'Lost to the Reach');
  assert.equal(await visible('orders'),false);
  await tap('#again');
  await hp(36,43);
  for(const [course,fire] of [[2,50],[2,50],[0,25],[0,50],[0,50]]) {
    await tap('[data-path="'+course+'"]');
    await trigger(fire);
    await tap('#go');
  }
  assert.equal(await text('result'),'The corsair sinks');
  assert.ok(await ev('document.getElementById("finish").getBoundingClientRect().top>=document.getElementById("water").getBoundingClientRect().bottom-1'));
  await hp(27,0);
  await tap('#undo');
  await hp(27,7);
  assert.ok(await ev('!sessionStorage.length && !localStorage.length'));

  await motion(true);
  await tap('#go');
  await wait('document.getElementById("volley")!=null');
  await wait('!document.getElementById("finish").hidden');
  await hp(27,0);

  await s.send('Page.addScriptToEvaluateOnNewDocument',{source:`{
    const context=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(name,...args){
      return name==='webgl2'?null:context.call(this,name,...args);
    };
  }`});
  await motion(false);
  await enter();
  assert.equal(await visible('deck'),false);
  await mode('helm');
  await steer(false);
  await tap('#go');
  assert.equal(await text('round'),'Turn 02');
  assert.deepEqual(s.logs,[]);
  console.log('Drowned Reach duels passed on desktop and touch',offline?'offline':'from source');
} finally {
  if(s.logs.length) console.error(s.logs.map(line=>line.slice(0,320)));
  await s.close();
}

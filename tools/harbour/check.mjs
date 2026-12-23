/** Run with node tools/harbour/check.mjs [--standalone]. */
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {startSession,VIEWPORTS} from '../browser/cdp.mjs';
import {build} from './export.mjs';

const single=process.argv.includes('--standalone');
const file=single?pathToFileURL(build()).href:null;
const s=await startSession();
const {ev,click,send,frame,tap,setViewport,until}=s;
const data=key=>ev(`document.querySelector('#study')?.dataset.${key}`);
const text=key=>ev(`document.querySelector('${key}').innerText`);
async function ready(id){
  assert.ok(await until(async()=>await data('ready')==='yes'&&await data('design')===id,20000),id);
  await frame();
}
async function press(selector,touch=false){
  if(!touch)assert.ok(await click(selector),selector);
  else {
    const [x,y]=await ev(`(()=>{const b=document.querySelector('${selector}');b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
    await tap(x,y,true);
  }
  await frame();
}
const button=id=>press(`[data-do="${id}"]`);
const site=id=>press(`#places [data-site="${id}"]`);
const time=phase=>press(`[data-time="${phase}"]`);
const count=()=>ev("document.querySelectorAll('#places .repair:not([hidden])').length");
async function key(key) {
  await send('Input.dispatchKeyEvent',{type:'keyDown',key});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key});
  await frame();
}
const snapshot=async()=>(await send('Page.captureScreenshot',{format:'png'})).result.data;
async function check(){
  await setViewport(VIEWPORTS[0]);
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await send('Page.navigate',{url:file||s.appUrl+'tools/harbour/index.html'});
  await ready('steps');
  await ev('document.fonts.ready.then(()=>true)');
  assert.equal(await ev("document.querySelector('canvas').hidden"),false);
  const before=await ev('[localStorage.length,sessionStorage.length]');
  const stock=await text('#supply');
  assert.equal(await count(),2);
  await tap(442,206,false);
  assert.equal(await data('selected'),'beacon');
  await button('home');
  await site('fire');await button('ask');
  assert.match(await text('#detail'),/sister/);
  await site('chart');await button('preview');
  assert.match(await text('#detail'),/show the ruin/i);
  assert.equal(await text('#supply'),stock);
  await button('build');
  assert.match(await text('#detail'),/restored/i);
  assert.equal(await count(),0);
  const spent=await text('#supply');
  assert.notEqual(stock,spent);
  await button('compare');await button('before');
  await press('[data-go="bridge"]');await ready('bridge');
  assert.equal(await data('state'),'ruins');
  assert.equal(await text('#supply'),spent);
  await time('now');await site('yard');
  assert.match(await text('#detail'),/still needed/i);
  await press('#sail');await press('[data-route="rock"]');
  assert.match(await text('#voyage'),/second wreck/);
  await button('close');assert.equal(await count(),1);
  await site('yard');await button('build');await button('home');
  assert.match(await text('#detail'),/5 of 5 restored/);
  await time('ruins');await button('begin');
  assert.match(await text('#detail'),/0 of 5 restored/);
  await site('fire');assert.match(await text('#detail'),/empty seat/);
  await press('[data-layout="keel"]');await ready('keel');
  await site('refuge');await button('build');
  await site('fire');assert.match(await text('#detail'),/lantern went out/);
  await button('home');await button('reset');
  assert.equal(await text('#supply'),stock);
  await button('full');
  assert.equal(await ev("document.querySelector('#return').hidden"),false);
  await press('#return');
  await key('2');await ready('bridge');
  await key('h');
  assert.equal(await ev("document.querySelector('#return').hidden"),false);
  await key('Escape');
  assert.equal(await ev("document.querySelector('#return').hidden"),true);
  console.log('Scene picking, restoration, the hearth, all three designs and a return voyage passed.');

  for(const [w,h] of [[320,570],[390,844],[430,932],[768,1024],[844,390],[1024,768],[1280,800],[1920,1080]]){
    await setViewport({w,h,dpr:1,mobile:w<900});
    await frame();
    const widths=await ev(`Array.from(document.querySelectorAll('header,#designs,#places,#detail,#view,#supply')).map(b=>[b.id,b.scrollWidth-b.clientWidth]).filter(([,d])=>d>2)`);
    assert.deepEqual(widths,[],w+'x'+h+': '+JSON.stringify(widths));
  }
  await setViewport({...VIEWPORTS[2],dpr:1});await frame();
  await press('[data-layout="steps"]',true);await ready('steps');
  const wide=await snapshot();
  await s.touch('touchStart',[{x:130,y:189},{x:236,y:190}]);
  await s.touch('touchMove',[{x:63,y:183},{x:293,y:195}]);
  await s.touch('touchEnd',[]);await frame();
  assert.equal(await data('selected'),'');
  assert.ok(wide!==await snapshot(),'Pinching the scene should change the composition');
  await key('0');
  await tap(197,137,true);
  assert.equal(await data('selected'),'beacon');
  await press('#places [data-site="boat"]',true);
  assert.equal(await data('selected'),'boat');
  await press('[data-do="compare"]',true);
  await press('[data-go="keel"]',true);await ready('keel');
  assert.equal(await data('state'),'lit');
  assert.deepEqual(await ev('[localStorage.length,sessionStorage.length]'),before);
  console.log('Responsive layout, touch, comparison and storage checks passed.');
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const acquire=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type==='webgl2'?null:acquire.call(this,type,...args);
    };`});
  await send('Page.reload',{ignoreCache:true});
  assert.ok(await until(()=>ev("document.querySelector('#study')?.classList.contains('flat') && document.querySelector('#still').naturalWidth===1200"),14000));
  await time('ruins');
  await ev("document.querySelector('#still').decode().then(()=>true)");
  assert.equal(await data('state'),'ruins');
  assert.equal(await ev("document.querySelector('#still').naturalWidth"),1200);
  console.log('Still views loaded without WebGL.');
  const errors=s.logs.filter(line=>/^(EXC|error|LOG error|.*WebGL: INVALID)/.test(line));
  assert.deepEqual(errors,[]);
}
try{await check();}finally{if(s.logs.length)console.log(s.logs.slice(0,4));await s.close();}

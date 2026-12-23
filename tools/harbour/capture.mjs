/** Render all the comparison plates from the real models in a clean Chrome
 * tab. No campaign data or saved game is loaded. Run from the repo root. */
import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {startSession} from '../browser/cdp.mjs';
import {designs} from './plans.js';
import {renderBoard} from './board.mjs';

const destination=new URL('./views/',import.meta.url);
const shots=new URL('../../shots/harbour/',import.meta.url);
const path=name=>fileURLToPath(new URL(name+'.png',shots));
const s=await startSession();
const {ev,click,send,setViewport,until,screenshot,frame}=s;
const viewport=(w,h,mobile=false)=>setViewport({w,h,dpr:1,mobile});
async function ready(id){
  const ok=await until(()=>ev(`document.querySelector('#study')?.dataset.ready==='yes'&&document.querySelector('#study').dataset.design==='${id}'`),18000);
  if(!ok||await ev("document.querySelector('#study').classList.contains('flat')"))throw Error('No live scene '+id);
  await ev('document.fonts.ready.then(()=>true)');
  await frame();
}
async function key(key) {
  await send('Input.dispatchKeyEvent',{type:'keyDown',key});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key});
  await frame();
}
async function capture() {
  mkdirSync(destination,{recursive:true});
  mkdirSync(shots,{recursive:true});
  await viewport(1200,860);
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await send('Page.navigate',{url:s.appUrl+'tools/harbour/index.html'});
  await ready('steps');
  await ev(`document.head.appendChild(document.createElement('style')).textContent='#return{opacity:0!important}';`);
  for (const {id} of designs){
    await click(`[data-layout="${id}"]`);
    await ready(id);
    for(const state of ['ruins','now','lit']){
      await click(`[data-time="${state}"]`);
      await key('h');
      if(!await ev('document.querySelector("#study").classList.contains("full")'))throw Error('Framing failed');
      const {result:{data}}=await send('Page.captureScreenshot',{format:'webp',quality:92});
      const file=id+'-'+state+'.webp';
      writeFileSync(new URL(file,destination),Buffer.from(data,'base64'));
      console.log(file);
      await key('h');
    }
  }
  await viewport(1440,900);
  for (const {id} of designs) {
    await click(`[data-layout="${id}"]`);
    await ready(id);
    await s.mouse('mouseMoved',1,1,{button:'none'});
    for(const state of ['lit','ruins','now']){
      await click(`[data-time="${state}"]`);
      await s.mouse('mouseMoved',1,1,{button:'none'});
      await frame();
      await screenshot(path(id+'-'+state));
    }
  }
  await click('[data-layout="steps"]');
  await ready('steps');
  for(const id of ['fire','yard','boat']){
    await click(`#places [data-site="${id}"]`);
    await s.mouse('mouseMoved',1,1,{button:'none'});
    await frame();await screenshot(path(id));
  }
  await key('0');
  await key('c');
  await ev("Promise.all(Array.from(document.querySelectorAll('#picks img'),img=>img.decode())).then(()=>true)");
  await ev('document.activeElement.blur()');
  await frame();await screenshot(path('compare'));
  await click('[data-do="dismiss"]');
  await viewport(390,844,true);
  await ev('document.activeElement.blur()');
  await frame();await screenshot(path('portrait'));
  await renderBoard(s,path('Lantern-Isle'));
  const errors=s.logs.filter(line=>/^(EXC|error|LOG error)/.test(line));
  if(errors.length)throw Error(errors.slice(0,3).join('\n'));
}
try{await capture();}finally{await s.close();}

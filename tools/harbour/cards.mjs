/** Cut the harbour cards' small pictures from the study's own models: each
 * building in ruins and whole, and the great lamp. Writes 360 × 270 WebP
 * files to assets/ui/reach/harbour. Run from the repo root. */
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {startSession} from '../browser/cdp.mjs';

const out=new URL('../../assets/ui/reach/harbour/',import.meta.url);
// Left, top and width of a 4:3 cut from the 1200 × 900 view of each place.
const cuts={beacon:[130,90,960],chart:[330,130,800],forge:[290,110,800],refuge:[250,170,700],yard:[250,150,840]};
const s=await startSession();
const {ev,click,send}=s;
const key=async key=>{
  for(const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,key});
  await s.frame();
};
let total=0;
async function cut(data,type,[x,y,w],name) {
  const url='data:image/'+type+';base64,'+data;
  const picture=await ev(`(async()=>{
    const i=new Image();i.src=${JSON.stringify(url)};await i.decode();
    const c=document.createElement('canvas');c.width=360;c.height=270;
    const g=c.getContext('2d');g.imageSmoothingQuality='high';
    g.drawImage(i,${x},${y},${w},${w*.75},0,0,360,270);
    return c.toDataURL('image/webp',.74).split(',')[1];})()`);
  const bytes=Buffer.from(picture,'base64');
  total+=bytes.length;
  writeFileSync(new URL(name+'.webp',out),bytes);
  console.log(name,bytes.length);
}
try {
  mkdirSync(out,{recursive:true});
  await s.setViewport({w:1200,h:900,dpr:1,mobile:false});
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await send('Page.navigate',{url:s.appUrl+'tools/harbour/index.html'});
  if(!await s.until(()=>ev("document.querySelector('#study')?.dataset.ready==='yes'"),20000)) throw Error('No live scene');
  await ev(`document.head.appendChild(document.createElement('style')).textContent='#return{opacity:0!important}'`);
  for(const [site,frame] of Object.entries(cuts)) for(const [state,name] of [['ruins','ruin'],['lit','whole']]) {
    await click(`[data-time="${state}"]`);
    await click(`#places [data-site="${site}"]`);
    await s.wait(900); // the camera glides to the place
    await key('h');
    await s.wait(300);
    const {result:{data}}=await send('Page.captureScreenshot',{format:'png'});
    await cut(data,'png',frame,site+'-'+name);
    await key('h');
  }
  await cut(readFileSync(new URL('./views/steps-lit.webp',import.meta.url)).toString('base64'),'webp',[420,40,533],'lamp-whole');
  console.log('total',total);
} finally { await s.close(); }

import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { startSession } from '../browser/cdp.mjs';

// Thumbnails are actual screens from the mockup. Review sheets are laid
// out in the browser with the same typography and original screenshots.
const ids = ['greyhaven','watchfire','cairn','folio','orrery'];
const hooks = [
  'Choose a doorway in a village that grows.',
  'Hear how the Wanderer made it home.',
  'Build directly on a miniature landscape.',
  'Read your last expedition and turn to a chapter.',
  'Follow the next seal around a celestial ring.',
];

async function board(s, phone) {
  const [w,h] = phone ? [2150,1080] : [2088,2000];
  await s.setViewport({w,h,dpr:1,mobile:false});
  const markup = await s.ev(`(()=>{
    const seal=document.querySelector('.seal')?.outerHTML || window.studySeal;
    window.studySeal=seal;
    const labels=Array.from(document.querySelectorAll('#directions button'),b=>b.getAttribute('aria-label'));
    return {seal,labels}
  })()`);
  const screens = ids.map((id,i)=>`<figure>
    <img alt="${markup.labels[i]}" src="/shots/sanctuaries/${id}${phone?'-phone':''}.png">
    <figcaption><em>0${i+1}</em>${markup.labels[i]}<span>${hooks[i]}</span></figcaption>
  </figure>`).join('');
  const intro = `<section>${markup.seal}<div class="edition">Everwake &nbsp; / &nbsp; Sanctuary studies</div>
    <h1>Five ways home</h1>
    <div class="line"></div>
    <p>Back from the Greenwood with one seal broken.<br>Where would you spend your spoils?</p>
  </section>`;
  const css = `
    #review { position:fixed;inset:0;display:grid;z-index:100;background:radial-gradient(ellipse at 18% 8%,#1d2b34,#0d1319 53%,#0b1015);color:var(--cream-50);
      gap:28px 40px;grid-template-columns:repeat(2,960px);grid-template-rows:repeat(3,612px);padding:54px 64px; }
    #review figure { width:100%;margin:0; }
    #review img { display:block;width:100%;outline:1px solid var(--gold-line);box-shadow:0 14px 27px #0004; }
    #review figcaption { font:400 33px var(--font-display);display:flex;align-items:center;gap:20px;height:72px; }
    #review figcaption em { font:500 21px var(--font-mono);color:var(--candle); }
    #review figcaption span { font:500 22px var(--font-ui);margin-left:auto;color:var(--quiet); }
    #review section { align-self:center;text-align:center;position:relative;text-wrap:balance; }
    #review .seal { width:124px;height:124px;color:var(--candle); }
    #review .edition { font:700 22px var(--font-ui);text-transform:uppercase;letter-spacing:6px;color:var(--candle);margin:27px 0; }
    #review h1 { font:400 100px/1.15 var(--font-display);letter-spacing:-.025em; }
    #review .line { margin:40px auto;width:72%;height:1px;background:linear-gradient(90deg,transparent,var(--gold-300),transparent); }
    #review p { margin:0 auto;font:400 italic 34px/1.4 "Crimson Text",serif;color:var(--frost-100); }
    #review.phones { grid-template-columns:repeat(5,390px);grid-template-rows:94px 916px;gap:18px 25px;padding:26px 50px; }
    #review.phones section { grid-column:1/-1;display:flex;align-items:center;justify-content:space-between; }
    #review.phones h1 { font-size:60px;margin-right:auto; }
    #review.phones .seal { width:75px;height:75px;margin-right:20px; }
    #review.phones .edition { order:2; }
    #review.phones :is(figcaption span,p,.line) { display:none; }
    #review.phones figcaption { justify-content:center;font-size:30px; }
  `;
  const html = `<style>${css}</style><main id="review" class="${phone?'phones':'desktop'}">${intro}${screens}</main>`;
  await s.ev(`(async()=>{
    document.querySelector('#review')?.remove();
    document.body.insertAdjacentHTML('beforeend',${JSON.stringify(html)});
    await Promise.all(Array.from(document.querySelectorAll('#review img'),i=>i.decode()));
    await document.fonts.ready;
    return true;
  })()`);
  await s.frame();
  if (!await s.ev(`Array.from(document.querySelectorAll('#review img')).filter(i=>i.naturalWidth).length===5`)) throw new Error('Missing study images');
  return (await s.send('Page.captureScreenshot',{format:'png'})).result.data;
}

export async function capture(dir,out) {
  const s = await startSession({serverPort:8195});
  try {
    const shots = resolve(out,'sanctuaries');
    await mkdir(shots,{recursive:true});
    await mkdir(resolve(dir,'previews'),{recursive:true});
    await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await s.send('Page.navigate',{url:s.appUrl+'tools/sanctuary/index.html?stage=1'});
    if (!await s.until(()=>s.ev(`!!document.querySelector('#frame[data-scene]')`))) throw new Error('Could not open the Sanctuary studies');
    await s.ev(`document.fonts.ready.then(()=>true)`);
    await s.mouse('mouseMoved',1,1,{button:'none'});
    for (const [w,h,phone] of [[1600,900,false],[390,844,true]]) {
      await s.setViewport({w,h,dpr:1,mobile:phone});
      for(const id of ids) {
        await s.ev(`(async()=>{
          document.querySelector('#directions [data-concept=${id}]').click();
          const hero=new Image();hero.src='art/${id}.webp';
          await hero.decode();
          await document.fonts.ready;
        })()`);
        await s.frame();
        await s.wait(170);
        await s.screenshot(resolve(shots,id+(phone?'-phone':'')+'.png'));
        if (!phone) {
          const encoded = await s.ev(`(async()=>{
            const i=new Image();i.src='/shots/sanctuaries/${id}.png';
            await i.decode();
            const c=document.createElement('canvas');c.width=640;c.height=360;
            const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';
            ctx.drawImage(i,0,0,640,360);
            return c.toDataURL('image/webp',.90).split(',')[1];
          })()`);
          await writeFile(resolve(dir,`previews/${id}.webp`),Buffer.from(encoded,'base64'));
        }
      }
    }
    for (const phone of [false,true]) {
      const data=await board(s,phone);
      await writeFile(resolve(out,`Sanctuary-${phone?'phones':'comparison'}.png`),Buffer.from(data,'base64'));
    }
    if (s.logs.length) console.warn(s.logs);
    console.log('Captured five desktop and phone screens and both review sheets.');
  } finally { await s.close(); }
}

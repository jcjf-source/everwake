/** Measure the weather, the wet mix, and the effect of the sound switch.
 * Audio stays in the browser's offline renderer. Nothing goes to a device. */
import assert from 'node:assert/strict';
import { startSession } from './cdp.mjs';

const s=await startSession();
try {
  await s.send('Page.navigate',{url:s.appUrl+'src/audio/sfx.js'});
  await s.until(()=>s.ev("!!document.body && location.pathname.endsWith('sfx.js')"),15000);
  const data=await s.ev(`(async()=>{
    const {createAmbience}=await import('/src/audio/ambience.js');
    const {createSfx}=await import('/src/audio/sfx.js');
    const rate=44100,seconds=15;
    async function render(weather,on=true,duck=false,cues=[]) {
      const context=new OfflineAudioContext(2,rate*seconds,rate);
      const options={context,isOn:()=>on};
      const weatherFx=createAmbience(options);
      weatherFx.set({weather,duck});
      if(cues.length) {
        const sfx=createSfx(options);
        await sfx.ready();
        for(const [name,at,variant] of cues) sfx.play(name,6200+at,variant);
      }
      const buffer=await context.startRendering();
      const left=buffer.getChannelData(0), right=buffer.getChannelData(1);
      const from=rate*5;
      let sum=0,top=0,width=0,treble=0;
      const pulses=[];
      for(let i=from;i<left.length;i++) {
        const a=left[i], b=right[i];
        sum+=a*a+b*b;
        const beat=Math.floor((i-from)/(rate*.5));
        pulses[beat]=(pulses[beat]??0)+a*a;
        width+=(a-b)**2;
        treble+=(a-left[i-1])**2;
        top=Math.max(Math.abs(a),Math.abs(b),top);
      }
      const n=left.length-from;
      const rms=Math.sqrt(sum/(2*n));
      return {rms,top,width:Math.sqrt(width/n),treble:Math.sqrt(treble/n),
        range:Math.sqrt(Math.max(...pulses)/(Math.min(...pulses)||1))};
    }
    const table={};
    for(const k of ['coast','lee','ocean','squall','abyss','bell','vault']) table[k]=await render(k);
    table.duck=await render('ocean',true,true);
    const fight=[['seaRise',0],['seaBell',320],['seaGuns',560],['shatter',840],['seaCrest',950],['seaIron',900,1],
      ['seaWood',1110],['seaBolt',1600],['seaChainBreak',1940],['win',2920]];
    table.combat=await render('squall',true,true,fight);
    table.dawn=await render('ocean',true,false,[['seaBolt',0],['seaDawn',380]]);
    table.off=await render('squall',false,true,fight);
    return table;
  })().catch(e=>String(e.stack))`);
  assert.ok(data?.coast,String(data));
  for(const [name,row] of Object.entries(data)) {
    const db=n=>n?(20*Math.log10(n)).toFixed(1):'off';
    console.log(name,db(row.top),'peak,',db(row.rms),'rms, swing',db(row.range),'dB');
    if(name==='off') continue;
    assert.ok(row.top<.98 && row.rms>.0001 && row.width>0,name);
  }
  assert.equal(data.off.top,0);
  assert.ok(data.ocean.range>1.15);
  assert.ok(data.squall.rms>data.ocean.rms && data.ocean.rms>data.lee.rms);
  assert.ok(data.vault.treble<data.coast.treble && data.vault.rms<data.coast.rms);
  assert.ok(data.bell.treble<data.ocean.treble && data.bell.treble<data.squall.treble);
  assert.ok(Math.abs(data.duck.rms/data.ocean.rms-.5)<.025);
} finally {
  await s.close();
}

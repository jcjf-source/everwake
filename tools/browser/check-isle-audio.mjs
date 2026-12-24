/** Lantern Isle's sounds, measured, since nobody here can hear them: how loud its bed is against the Cairn's and the
 * coast's, whether anything clicks when it starts, loops or is put away, and how long and loud its cues are.
 * Audio stays in the browser's offline renderer. Nothing goes to a device. */
import assert from 'node:assert/strict';
import { startSession } from './cdp.mjs';

const s=await startSession({reach:true});
try {
  await s.send('Page.navigate',{url:s.appUrl+'src/audio/sfx.js'});
  await s.until(()=>s.ev("!!document.body && location.pathname.endsWith('sfx.js')"),15000);
  const data=await s.ev(`(async()=>{
    const {createAmbience}=await import('/src/audio/ambience.js');
    const {createSfx}=await import('/src/audio/sfx.js');
    const {isleSound}=await import('/src/ui/isleAudio.js');
    const rate=48000;
    // The loops are made in spells between frames, which an offline clock would not wait for: let every timer run out.
    const timers=new Set(),later=window.setTimeout,never=window.clearTimeout;
    window.setTimeout=(act,ms)=>{ const id=later(()=>{timers.delete(id);act();},0);timers.add(id);return id; };
    window.clearTimeout=id=>{ timers.delete(id);never(id); };
    const settled=async()=>{ while(timers.size) await new Promise(r=>later(r,4)); };
    // Loudness as broadcasters weigh it (BS.1770), in windows of 0.4 s.
    function weigh(d) {
      const out=new Float32Array(d.length);
      let a=0,b=0,c=0,e=0;
      for(let i=0;i<d.length;i++) {
        const v=d[i]+1.69065929318241*a-.73248077421585*b;
        const w=1.53512485958697*v-2.69169618940638*a+1.19839281085285*b;b=a;a=v;
        const y=w+1.99004745483398*c-.99007225036621*e;
        out[i]=y-2*c+e;e=c;c=y;
      }
      return out;
    }
    const db=x=>x>0?10*Math.log10(x):-120;
    function measure(buffer,from,to) {
      const sides=[0,1].map(c=>buffer.getChannelData(c)),heavy=sides.map(weigh);
      const lo=from*rate,hi=Math.min(to*rate,buffer.length),step=.4*rate;
      let peak=0,sum=0,jump=0;const blocks=[];
      for(let i=lo;i<hi;i++) {
        const e=heavy[0][i]**2+heavy[1][i]**2;
        sum+=e;blocks[Math.floor((i-lo)/step)]=(blocks[Math.floor((i-lo)/step)]??0)+e/step;
        for(const d of sides) { peak=Math.max(peak,Math.abs(d[i]));if(i>1) jump=Math.max(jump,Math.abs(d[i]-2*d[i-1]+d[i-2])); }
      }
      return {lufs:db(sum/(hi-lo))-.691,most:db(Math.max(...blocks.slice(0,Math.floor((hi-lo)/step))))-.691,peak:2*db(peak),jump:2*db(jump)};
    }
    const visit=(n,lamp=false)=>({levels:Object.fromEntries(['refuge','forge','beacon','chart','yard'].map(id=>[id,n])),lamp,look:null});
    async function render(seconds,plan,{cues=false,field=false}={}) {
      const context=new OfflineAudioContext(2,rate*seconds,rate),on={is:true};
      const ambience=createAmbience({context,isOn:()=>on.is}),sfx=createSfx({context,isOn:()=>on.is});
      if(cues) await sfx.ready();
      const isle=isleSound({ambience,sfx:cues?sfx:null});
      for(const [at,act] of plan) {
        const go=()=>act({ambience,sfx,isle,on});
        if(at) context.suspend(at).then(async()=>{go();await settled();await context.resume();});
        else go();
      }
      if(field) await ambience.ready;
      await settled();
      return context.startRendering();
    }
    const beds={},long=[8,40];
    const bed=async(name,act,field)=>{ beds[name]=measure(await render(long[1],[[0,act]],{field}),...long); };
    for(const band of [0,4]) await bed('Cairn, Wake band '+band,({ambience})=>ambience.set({sanctuary:band}),true);
    await bed('Coast (the dock now)',({ambience})=>ambience.set({weather:'coast'}));
    await bed('Isle, ruined',({isle})=>isle.show(visit(0)));
    await bed('Isle, mended',({isle})=>isle.show(visit(1)));
    await bed('Isle, whole, lamp lit',({isle})=>isle.show(visit(2,true)));
    for(const id of ['boat','fire','yard','forge','chart','beacon','refuge']) await bed('  at '+id,({isle})=>{isle.show(visit(2,true));isle.place(id);});

    // Put away at 12 s: against the same coast with no island, nothing of it may be left, and no step in the wave.
    const coast=({ambience})=>ambience.set({weather:'coast'}),show=({isle})=>isle.show(visit(2,true));
    const plain=await render(24,[[0,coast]]);
    const gone=await render(24,[[0,coast],[.1,show],[12,({isle})=>isle.close()]]);
    const left=new AudioBuffer({numberOfChannels:2,length:gone.length,sampleRate:rate});
    for(const c of [0,1]) { const d=left.getChannelData(c),a=gone.getChannelData(c),b=plain.getChannelData(c);for(let i=0;i<d.length;i++) d[i]=a[i]-b[i]; }
    const seams={up:measure(gone,.1,1.1),before:measure(gone,2,12),closing:measure(gone,11.95,12.2),stopping:measure(gone,14.9,15.2)};
    const after=[13,15,18,22].map(t=>measure(left,t,t+1).peak);
    // Taken straight back, moved about quickly, switched off and on.
    const quick=[[0,coast],[.1,show]];
    for(let i=0;i<20;i++) quick.push([3+.2*i,({isle})=>i%4===3?isle.close():(isle.show(visit(2,true)),isle.place(['yard','fire','beacon'][i%3]))]);
    const busy=measure(await render(12,quick),3,12);
    const off=measure(await render(14,[[0,show],[8,({on,ambience})=>{on.is=false;ambience.refresh();}]]),9,14);

    const cues={};
    const cue=async(name,...acts)=>{
      const buffer=await render(6,[[0,x=>{x.isle.show(visit(name==='lamp'?2:1,name==='lamp'));x.ambience.set({duck:true,weather:'clear'});for(const act of acts) act(x);}]],{cues:true});
      const d=buffer.getChannelData(0);let first=-1,last=0;
      for(let i=0;i<d.length;i++) if(Math.abs(d[i])>.001) { if(first<0) first=i;last=i; }
      cues[name]={...measure(buffer,0,6),ms:Math.round((last-first)/rate*1000)};
    };
    const up=({sfx})=>sfx.play('upgrade');
    await cue('upgrade alone',up);
    for(const id of ['boat','fire']) await cue('arrive '+id,({isle})=>isle.place(id));
    for(const id of ['yard','forge','chart','beacon','refuge','lamp']) await cue(id,up,({isle})=>isle.mended(id));
    return {beds,seams,after,busy,off,cues};
  })().catch(e=>String(e.stack))`);
  assert.ok(data?.beds,String(data));
  const row=(name,m)=>console.log(name.padEnd(24),...['lufs','most','peak'].map(k=>m[k].toFixed(1).padStart(7)),m.jump!==undefined?m.jump.toFixed(1).padStart(8):'',m.ms?m.ms+' ms':'');
  console.log(''.padEnd(24),'   LUFS loudest   peak     step');
  for(const table of [data.beds,data.seams,data.cues,{'moved about quickly':data.busy,'sound off':data.off}]) for(const [name,m] of Object.entries(table)) row(name,m);
  console.log('left of it 1, 3, 6 and 10 s after closing:',data.after.map(x=>x.toFixed(0)).join(', '),'dB');
  const {beds,seams,cues}=data,cairn=beds['Cairn, Wake band 0'];
  for(const [name,m] of Object.entries(beds)) {
    if(!name.startsWith('Cairn') && !name.startsWith('Coast')) assert.ok(m.lufs<cairn.lufs && m.most<cairn.most && m.peak<-20,name+' is louder than the Cairn');
  }
  assert.ok(beds['Isle, ruined'].lufs>-60,'the island can be heard');
  for(const seam of ['up','closing','stopping']) assert.ok(seams[seam].jump<seams.before.jump+1,'a click: '+seam);
  assert.ok(data.after[2]<-60 && data.after[3]<-75,'it is gone once closed');
  // (It goes by the fire, whose sparks are sharp, and back to the coast.)
  assert.ok(data.busy.jump<Math.max(beds['Coast (the dock now)'].jump,beds['  at fire'].jump)+1 && data.busy.peak<-20,'going about quickly is smooth');
  assert.ok(data.off.peak<-100,'the switch silences it');
  for(const [name,m] of Object.entries(cues)) assert.ok(m.ms<3000 && m.peak<-6,name);
  assert.ok(cues.lamp.lufs>cues.yard.lufs && cues['arrive boat'].most<cues['upgrade alone'].most-6);
} finally {
  await s.close();
}

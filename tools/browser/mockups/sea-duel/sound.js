import { createRng } from '../../../../src/core/rng.js';
import { seaBed, SEA_BEDS } from '../../../../src/audio/seaBed.js';
import { seaSounds } from '../../../../src/audio/seaSounds.js';
import { CROSS } from './courses.js';
import { icon } from './icons.js';

// Only cue boundaries actually crossed by playback. A skip, reset, or
// undo cannot leave a future volley scheduled in a different encounter.
export function cues(p,before,after) {
  const events=[];
  const crossed=key=>before[key]<0 && after[key]>=0;
  if(p.gate && before.t<CROSS && after.t>=CROSS) events.push(['seaBell',.29]);
  if(p.order.weapon!=='brace') {
    if(crossed('shot')) events.push(p.order.weapon==='iron'?['seaBolt',.9]:['seaGuns',1]);
    if(crossed('impact')) events.push(p.dealt?['seaWood',.46]:['seaCrest',.41]);
  }
  if(!p.sunk) {
    if(crossed('salvo')) events.push(['seaGuns',.55]);
    if(crossed('strike')) events.push(p.blast?['seaWood',p.hurt?.94:.52]:['seaCrest',.7]);
  }
  if(p.breach && crossed('breach')) events.push(['seaBelow',1]);
  return events;
}

// Supply the game's procedural sea voices with a small local mixer. No
// samples, save preferences or other game audio need to be loaded.
export function mix(ctx) {
  const gain=(volume=0)=>{
    const g=ctx.createGain();
    g.gain.value=volume;
    return g;
  };
  const filter=(type,frequency,q=.8)=>{
    const node=ctx.createBiquadFilter();
    node.type=type;
    node.frequency.value=frequency;
    node.Q.value=q;
    return node;
  };
  const loop=(buffer,rate=1)=>{
    const source=ctx.createBufferSource();
    source.buffer=buffer;
    source.loop=true;
    source.playbackRate.value=rate;
    source.start();
    return source;
  };
  const buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate);
  const rng=createRng(2701).next;
  const samples=buffer.getChannelData(0);
  for(let i=0;i<samples.length;i++) samples[i]=rng()*2-1;
  const out=gain(.34);
  out.connect(ctx.destination);
  const bed=seaBed({ctx,buffer,filter,gain,loop,surface:out});
  bed(SEA_BEDS.abyss,.41,.34);
  function play(name,volume=1,when=ctx.currentTime+.005) {
    const sweep=(param,f,to,t,duration)=>{
      param.setValueAtTime(f,t);
      param.exponentialRampToValueAtTime(to,t+duration);
    };
    const voice=(source,node,t,duration,peak,rise=.008)=>{
      const v=gain();
      v.gain.setValueAtTime(.0001,t);
      v.gain.exponentialRampToValueAtTime(volume*peak,t+Math.min(rise,duration*.8));
      v.gain.exponentialRampToValueAtTime(.0001,t+duration);
      node.connect(v).connect(out);
      source.start(t);
      source.stop(t+duration+.01);
    };
    const tone=(type,f,to,t,dur,peak,rise)=>{
      const osc=ctx.createOscillator();
      osc.type=type;
      sweep(osc.frequency,f,to,t,dur);
      voice(osc,osc,t,dur,peak,rise);
    };
    const hiss=(type,f,to,t,dur,peak,q)=>{
      const noise=ctx.createBufferSource();
      noise.buffer=buffer;
      const band=filter(type,f,q);
      sweep(band.frequency,f,to,t,dur);
      voice(noise,noise.connect(band),t,dur,peak);
    };
    seaSounds({tone,hiss,swell:tone})[name](when);
  }
  return {play};
}

// Aboard the campaign the game mixes and mutes these with its own.
export function hostSound(port,events) {
  return (p,before,after)=>{
    for(const [name,level] of events(p,before,after)) port.sound?.(name,level);
  };
}

// The studies stand alone and have a switch of their own.
export function soundSwitch(button,events=cues) {
  const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  let ctx,voices;
  button.hidden=!Audio;
  function update() {
    button.setAttribute('aria-pressed',String(!!ctx));
    button.title=ctx?'Mute surf and ordnance':'Hear surf and ordnance';
    button.innerHTML=icon(ctx?'sound':'mute');
  }
  update();
  button.onclick=async()=>{
    if(ctx) {
      ctx.close();
      voices=ctx=null;
    } else {
      try {
        ctx=new Audio();
        voices=mix(ctx);
        await ctx.resume();
      } catch {
        ctx?.close();
        voices=ctx=null;
        button.hidden=true;
      }
    }
    update();
  };
  document.addEventListener('visibilitychange',()=>{
    if(!ctx) return;
    if(document.hidden) ctx.suspend();
    else ctx.resume();
  });
  return (p,before,after)=>{
    if(voices) for(const [name,level] of events(p,before,after)) voices.play(name,level);
  };
}

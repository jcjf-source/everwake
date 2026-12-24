/** Lantern Isle's own sounds, over the quietened sea of the ambience: water
 * under the pier, the hearth, and what each building says once it is mended.
 * Nobody lives here, so nothing is heard that would need a pair of hands.
 * Nothing has a note of its own either, or it would argue with the music.
 *
 * Loaded only with the campaign (ui/isleAudio.js). audio/ambience.js runs it
 * through `place`, on its volume, switch and fades. */

/** The shared beds at the dock, well under SEA_BEDS.coast: the pier is in the lee of the rock. */
export const ISLE_AIR=Object.freeze({wash:.014,washCut:1000,wind:.036,windCut:430,whistle:.022,surf:.072});

/** Where each sound comes from: its place, how loud it is there, and how far left or right in the whole view. */
export const VOICES=Object.freeze({
  water:{at:'boat',level:.19,pan:.1},
  hull:{at:'boat',level:.11,pan:.12},
  fire:{at:'fire',level:.27,pan:0},
  crane:{at:'yard',level:.17,pan:.36},
  coals:{at:'forge',level:.27,pan:.33},
  iron:{at:'forge',level:.12,pan:.33},
  papers:{at:'chart',level:.2,pan:-.32},
  gallery:{at:'beacon',level:.17,pan:.02},
  beam:{at:'beacon',level:.17,pan:.02},
  shutter:{at:'refuge',level:.3,pan:-.35},
  stove:{at:'refuge',level:.26,pan:-.35},
});
/** How much of a voice is heard from the whole island, at its place, and from another place. */
const FAR=.36,NEAR=1,AWAY=.16;

/** How loud each voice is now, 0 to 1, and its pan. `look`: the place the camera is at, or null. */
export function isleMix({levels={},lamp=false}={},look=null) {
  const state=id=>[0,.65,1][levels[id]] ?? 0,whole=id=>levels[id]===2?1:0;
  const works={water:1,hull:1,fire:1,crane:state('yard'),coals:state('forge'),iron:whole('forge'),
    papers:state('chart'),gallery:state('beacon'),beam:lamp?1:0,shutter:state('refuge'),stove:whole('refuge')};
  return Object.fromEntries(Object.entries(VOICES).map(([id,{at,level,pan}])=>{
    const near=look===at;
    return [id,{level:works[id]*level*(near?NEAR:look?AWAY:FAR),pan:near?pan*.4:pan}];
  }));
}

/** Samples a second. The dull ones, which go through a low filter anyway, are made with half as many. */
const rateOf=id=>['water','hull','crane','shutter','stove'].includes(id)?8000:16000;
/** The samples of a voice that is made of single events. Lengths that share no
 * beat, so they never fall into step. Each event ends before its loop does.
 * A generator: it stops for breath after every event, as all of them together
 * would hold up a phone. `hold(length, rate)` gives the array to fill. */
export function isleLoop(id,hold=length=>new Float32Array(length)) {
  const rate=rateOf(id);
  let seed=0x51a7e5+id.length*7919;
  const rnd=()=>{ seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/0x100000000; };
  const track=function*(seconds,fill) {
    const data=hold(Math.floor(seconds*rate),rate);
    yield* fill((at,length,sound)=>{
      const from=Math.floor(at*rate),n=Math.floor(length*rate);
      // The last fiftieth of a second is always drawn down to nothing.
      for(let i=0;i<n && from+i<data.length;i++) data[from+i]+=sound(i/rate)*Math.min(1,(n-i)/(rate*.02),(data.length-from-i)/(rate*.02));
    });
    return data;
  };
  /** Noise with its top taken off: `soft` near 0 is dull. */
  const hush=soft=>{ let v=0;return ()=>v+=(rnd()*2-1-v)*soft; };
  /** A struck note dying away, sample by sample. (Stepped, not worked out with sines: that is most of the time it takes.) */
  const ring=(hz,fall)=>{
    const turn=2*Math.PI*hz/rate,die=Math.exp(-fall/rate),pull=2*die*Math.cos(turn);
    let a=0,b=-Math.sin(turn)/die;
    return ()=>{ const v=a;a=pull*a-die*die*b;b=v;return v; };
  };
  const crackle=(seconds,count)=>track(seconds,function*(put) {
    for(let i=0;i<count;i++) {
      // Sparks come in twos and threes.
      const at=.1+rnd()*(seconds-.7);
      for(let k=0,late=0;k<1+rnd()*3;k++,late+=.02+.09*rnd()) {
        const peak=.12+.7*rnd()**3,fall=500+1400*rnd();
        yield put(at+late,.03,t=>(rnd()*2-1)*peak*Math.exp(-t*fall));
      }
    }
  });
  /** Timber under a slow load: it slips and catches, faster and then slower. */
  const creaks=(seconds,times,low)=>track(seconds,function*(put) {
    for(const [at,length] of times) {
      const tune=low*(.92+.16*rnd());
      for(let t=0;t<length;t+=1/(17+34*Math.sin(Math.PI*t/length))*(.86+.28*rnd())) {
        const peak=Math.sin(Math.PI*t/length)**1.4*(.45+.4*rnd());
        const a=ring(tune,64),b=ring(tune*2.31,95),c=ring(tune*4.17,170);
        yield put(at+t,.045,u=>peak*Math.min(1,u*900)*(a()*.6+b()*.4+c()*.2));
      }
    }
  });
  const makers={
    water:()=>track(17.3,function*(put) {
      for(let i=0;i<10;i++) {
        const at=.2+i*1.66+.5*rnd(),peak=.5+.5*rnd(),noise=hush(.3);
        yield put(at,1.15,t=>noise()*peak*1.4*Math.min(1,t/.16)**2*Math.exp(-Math.max(0,t-.16)*4.6));
        // It drops back off the timbers in a few round gulps.
        for(let k=0;k<1+rnd()*3;k++) {
          const hz=230+260*rnd(),gulp=.05+.07*rnd();
          yield put(at+.2+.17*k+.1*rnd(),.13,t=>Math.sin(2*Math.PI*(hz*t+hz*2.4*t*t))*gulp*Math.min(1,t*160)*Math.exp(-t*34));
        }
      }
    }),
    hull:()=>creaks(23.9,[[2.1,1.1],[9.7,.8],[17.2,1.3]],210),
    fire:()=>crackle(11.3,26),
    crane:()=>creaks(19.7,[[3.4,1.4],[12.9,.9]],330),
    iron:()=>track(26.3,function*(put) {
      // Iron ticking as it cools.
      for(const at of [4.2,4.75,15.6,16.4,17.9]) {
        const peak=.3+.4*rnd(),hz=1720*(.95+.1*rnd());
        const a=ring(hz,42),b=ring(hz*1.47,60),c=ring(hz*2.09,90);
        yield put(at,.2,t=>peak*Math.min(1,t*1500)*(a()*.5+b()*.35+c()*.2));
      }
    }),
    papers:()=>track(21.1,function*(put) {
      for(const [at,length] of [[2.6,.9],[3.8,.5],[13.4,1.2]]) {
        const noise=hush(.75),flap=9+7*rnd();
        yield put(at,length,t=>noise()*.6*Math.sin(Math.PI*t/length)**2*(.35+.65*Math.abs(Math.sin(flap*t*(1+t*.4)))**3));
      }
    }),
    shutter:()=>track(28.7,function*(put) {
      for(const [at,peak] of [[5.3,.7],[5.52,.3],[18.1,.5],[18.36,.6],[18.58,.22]]) {
        const a=ring(168,38),b=ring(407,66);
        yield put(at,.16,t=>peak*Math.min(1,t*500)*(a()*.7+b()*.35));
      }
    }),
    stove:()=>crackle(14.9,17),
  };
  return makers[id]?.();
}
// Kept once made: a phone needs a moment for them, and the island is opened often.
const kept=new WeakMap();
function recording(ctx,id) {
  const mine=kept.get(ctx)??kept.set(ctx,{}).get(ctx);
  if(!mine[id]) {
    const own=mine[id]={done:false};
    own.work=isleLoop(id,(length,rate)=>(own.buffer=ctx.createBuffer(1,length,rate)).getChannelData(0));
  }
  return mine[id];
}
/** Milliseconds spent on them in one go, and between two goes. */
const SPELL=4,REST=16;

/** Build it. `parts` are the ambience's own makers. Gives back `set(mix, volume, fade)` and `stop()`. */
export function isleBed({ctx,buffer,filter,gain,loop,surface}) {
  const root=gain(1),playing=[],out={};
  root.connect(surface);
  for(const id of Object.keys(VOICES)) {
    const level=gain(),pan=ctx.createStereoPanner?.();
    if(pan) level.connect(pan).connect(root);
    else level.connect(root);
    out[id]={level,pan};
  }
  const keep=source=>(playing.push(source),source);
  const events=(id,...through)=>{
    const own=recording(ctx,id);
    if(own.done) play(own,through,out[id].level);
    else {
      waiting.push([own,through,out[id].level]);
      timer||=setTimeout(make,REST);
    }
  };
  const play=(own,through,to)=>through.reduce((from,node)=>from.connect(node),keep(loop(own.buffer))).connect(to);
  // Each voice joins in as its loop is finished. They come up slowly in any case.
  const waiting=[];
  let timer=0;
  function make() {
    const until=performance.now()+SPELL;
    timer=0;
    while(waiting.length && performance.now()<until) {
      const [own,...rest]=waiting[0];
      own.done||=own.work.next().done;
      if(own.done) { waiting.shift();play(own,...rest); }
    }
    if(waiting.length) timer=setTimeout(make,REST);
  }
  // Moving air: noise in a band that breathes, `depth` of its level at `hz`.
  const air=(id,band,amount,hz,depth,rate)=>{
    const breath=gain(amount),wave=keep(ctx.createOscillator());
    wave.frequency.value=hz;
    wave.connect(gain(amount*depth)).connect(breath.gain);
    wave.start();
    keep(loop(buffer,rate)).connect(band).connect(breath).connect(out[id].level);
  };
  // A voice is made when it is first heard: a ruined island needs only three.
  const voices={
    water:()=>events('water',filter('lowpass',1500)),
    hull:()=>events('hull',filter('lowpass',1100)),
    fire() {
      events('fire',filter('highpass',700),filter('lowpass',5200));
      air('fire',filter('lowpass',260,.8),.62,.23,.3,.57);
    },
    crane:()=>events('crane',filter('lowpass',1700)),
    coals:()=>air('coals',filter('bandpass',300,1.1),.6,.13,.7,.69),
    iron:()=>events('iron',filter('lowpass',5000)),
    papers:()=>events('papers',filter('bandpass',2300,.6)),
    gallery:()=>air('gallery',filter('bandpass',610,3.2),.5,.083,.6,.77),
    // The great lamp's beam going round, once in eight seconds.
    beam:()=>air('beam',filter('bandpass',190,.9),.8,.125,.95,.47),
    shutter:()=>events('shutter',filter('lowpass',900)),
    stove:()=>events('stove',filter('lowpass',850),gain(2)),
  };

  return {
    set(mix,volume,fade) {
      const now=ctx.currentTime;
      for(const [id,{level,pan}] of Object.entries(out)) {
        if(mix[id]?.level) { voices[id]?.();delete voices[id]; }
        level.gain.setTargetAtTime((mix[id]?.level ?? 0)*volume,now,fade);
        pan?.pan.setTargetAtTime(mix[id]?.pan ?? 0,now,fade);
      }
    },
    /** Fade out, then let every source go. On the audio's own clock, so a hidden page only puts it off. */
    stop() {
      const now=ctx.currentTime;
      clearTimeout(timer);
      root.gain.setTargetAtTime(0,now,.3);
      if(playing.length) playing[0].onended=()=>root.disconnect();
      for(const source of playing) source.stop(now+3);
    },
  };
}

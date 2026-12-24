import test from 'node:test';
import assert from 'node:assert/strict';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { mooring } from '../src/world/seaChart.js';
import { resume } from '../src/bells/encounter.js';
import { example } from '../src/bells/example.js';
import { crewOrders } from '../src/ui/crewOrders.js';
import { dawnCues, entranceCues, momentOf, turnCues } from '../src/ui/battleCues.js';
import { createSfx, SOUND_NAMES } from '../src/audio/sfx.js';
import { recordings } from '../src/audio/recordings.js';
import { frameAt, frameGap, sequence, sounds } from '../tools/browser/mockups/four-bells/playback.js';
import { hostSound } from '../tools/browser/mockups/sea-duel/sound.js';

const names=list=>list.map(([name])=>name);
const ship=(b,more={})=>({wake:10,battle:b && {kind:'kraken',boss:true,phase:0,hp:50,...b},...more});

test('A guardian surfaces once as the battle opens, and again in each phase',()=>{
  const b={boss:true,kind:'kraken',round:1,phase:0,bells:{turns:[],trade:null}};
  assert.deepEqual(entranceCues(b),[['seaRise',0,0]]);
  assert.deepEqual(names(entranceCues({...b,kind:'leviathan'})),['seaRise','seaBell']);
  assert.deepEqual(entranceCues({...b,boss:false}),[]);
  assert.deepEqual(entranceCues({...b,round:2,bells:{turns:[{}],trade:null}}),[],'reopened in the middle');
  const next=turnCues(momentOf(ship({phase:0})),momentOf(ship({phase:1})));
  assert.deepEqual(next,[['seaRise',0,1]]);
  assert.deepEqual(turnCues(momentOf(ship({})),momentOf(ship({}))),[]);
});

test('The Wake warning, victory, defeat and the Leviathan each have their own cue',()=>{
  const turn=(before,after)=>names(turnCues(momentOf(before),momentOf(after)));
  assert.deepEqual(turn(ship({},{wake:60}),ship({},{wake:70})),['dread']);
  assert.deepEqual(turn(ship({},{wake:75}),ship({},{wake:80})),[],'only on crossing into Close');
  assert.deepEqual(turn(ship({},{wake:60}),ship({phase:1},{wake:72})),['seaRise','dread']);
  assert.deepEqual(turn(ship({},{wake:60}),ship({hp:0},{wake:72})),['win']);
  assert.deepEqual(turn(ship({kind:'leviathan'}),ship({kind:'leviathan',hp:0})),['seaBelow']);
  assert.deepEqual(turn(ship({}),ship(null)),['seaBelow']);
});

test('A chain parts on the frame it does in the view. Every cue and piece exists',()=>{
  const chain=dawnCues(3),still=dawnCues(3,false),dawn=dawnCues(0);
  assert.deepEqual(names(chain.sounds),['seaIron','seaChainBreak']);
  assert.equal(chain.sounds[1][1],740);
  assert.ok(still.sounds[1][1]<740);
  assert.deepEqual(names(dawn.sounds),['seaDawn']);
  const {once}=recordings(name=>name);
  for(const {sounds,song,wait} of [chain,still,dawn]) {
    assert.ok(once[song]);
    assert.ok(wait*1000>Math.max(...sounds.map(c=>c[1]))+2000,'silence first');
    for(const name of names(sounds)) assert.ok(SOUND_NAMES.includes(name),name);
  }
});

/** Enough of a page to open the frame in. */
function openOrders(t,options,s) {
  const made=[];
  const node=()=>{
    const at={},on={};
    const el={open:false,isConnected:true,append(){},focus(){},querySelector:()=>null,remove(){el.isConnected=false;},showModal(){el.open=true;},
      close(){el.open=false;},addEventListener:(k,f)=>{on[k]=f;},hasAttribute:k=>k in at,setAttribute:(k,v)=>{at[k]=v;},
      getAttribute:k=>at[k],removeAttribute:k=>{delete at[k];}};
    made.push(el);
    return el;
  };
  const before=globalThis.document;
  globalThis.document={createElement:node,body:node(),hidden:false};
  t.after(()=>{globalThis.document=before;});
  const host=node();
  host.open=true;
  const open=()=>{
    crewOrders(host,{game:{ship:s},...options},()=>{});
    return made.findLast(el=>el.orders).orders;
  };
  return {host,open};
}

test('The view plays through the game’s own mixer. A turn’s ending and the music wait until it has been seen',t=>{
  const g=startAtHarbour('everwake'),turns=createTurnSystem();
  const act=(id,more={})=>turns.perform(g,{type:'fleet',id,...more});
  assert.ok(act('commission').ok && act('bells.join').ok && act('cast').ok);
  const to=mooring(g.world,'gulls');
  for(let i=0;i<20 && !g.ship.battle;i++) act('sail',{to});
  const s=g.ship,log=[];
  const quality={tier:'low'};
  const {open}=openOrders(t,{quality,unlock:()=>log.push('unlock'),
    sfx:{play:(...args)=>{log.push(args);return true;}},
    film:on=>log.push(on?'hold':'release'),
    run:(id,to,detail)=>{log.push('run');return act(id,{detail}).ok;}},s);
  let port=open();
  assert.equal(port.quality,quality);
  port.ready();
  assert.deepEqual(log.splice(0),[],'an ordinary patrol makes no entrance');
  port.unlock();
  port.sound('seaGuns',.4);
  assert.deepEqual(log.splice(0),['unlock',['seaGuns',0,0,.4]]);
  assert.equal(port.run('play',{slots:['nothing',null,null,null],keep:null}),false);
  assert.deepEqual(log.splice(0),['hold','run','release'],'a refused order lets go again');
  let wins=0;
  for(let i=0;i<24 && s.battle?.hp;i++) {
    const {state,rig}=resume(s);
    const o=example(state,rig);
    assert.ok(port.run('play',{slots:o.slots.map(c=>c?.card??c?.ship??null),keep:o.keep}));
    assert.deepEqual(log.splice(0),['hold','run'],'nothing is given away while the turn is shown');
    port.shown();
    if(!s.battle.hp) {
      assert.deepEqual(log.splice(0),[['win',0,0],'release']);
      wins++;
    } else assert.equal(log.splice(0).at(-1),'release');
    port.shown();
    assert.deepEqual(log.splice(0).filter(Array.isArray),[],'heard once');
  }
  assert.equal(wins,1);
  port.close();
  assert.equal(log.at(-1),'release','leaving lets the music go');
});

test('A guardian met again after a look at the map does not surface twice',t=>{
  const played=[];
  const s=ship({round:1,seed:1,bells:{turns:[],trade:null}});
  const {open}=openOrders(t,{sfx:{play:name=>played.push(name)}},s);
  const first=open();
  first.ready();
  first.close();
  open().ready();
  assert.deepEqual(played,['seaRise']);
});

test('A game opened on its battle waits for the first tap, in the view, to be heard',t=>{
  const log=[];
  let unlocked=false;
  const s=ship({round:1,seed:1,bells:{turns:[],trade:null}});
  const {open}=openOrders(t,{sfx:{play:name=>log.push(name)},unlocked:()=>unlocked,
    unlock() {unlocked=true;log.push('unlock');}},s);
  const port=open();
  port.ready();
  assert.deepEqual(log,[]);
  port.unlock();
  port.unlock();
  assert.deepEqual(log,['unlock','seaRise','unlock']);
});

/** An audio context that counts what is started and keeps its gain nodes. */
function counting() {
  const started=[],gains=[];
  const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){},setTargetAtTime(){}});
  const node=()=>({connect:to=>to,frequency:param(),Q:param(),playbackRate:param(),start(){started.push(1);},stop(){}});
  return {started,gains,context:{currentTime:0,sampleRate:4000,state:'running',destination:{},
    createGain() {const n={...node(),gain:param(),connect(to){n.to=to;return to;}};gains.push(n);return n;},
    createOscillator:node,createBiquadFilter:node,createBufferSource:node,
    createBuffer:(_c,n)=>({getChannelData:()=>new Float32Array(n)})}};
}

test('With the sound off nothing of the battle is heard. On, a cue’s level is a share of the Effects volume',()=>{
  const {started,gains,context}=counting();
  let on=false;
  const sfx=createSfx({context,isOn:()=>on,level:()=>.25});
  const p={events:[{index:0,cmd:{station:'guns'},shot:{},dealt:4},{index:1},{index:2},{index:3}],sunk:false,blast:5,hurt:5,breach:true};
  const heard=[];
  const say=hostSound({sound:(name,level)=>{heard.push(name);return sfx.play(name,0,0,level);}},sounds);
  say(p,{elapsed:0},{elapsed:sequence(p).duration});
  assert.deepEqual(heard,['seaBell','seaGuns','seaWood','seaBell','seaBell','seaBell','seaGuns','seaWood','seaBelow']);
  assert.equal(started.length,0,'the switch in the Menu is the only one');
  on=true;
  assert.ok(sfx.play('seaGuns',0,0,.4));
  assert.ok(started.length>10);
  const out=gains[0],quiet=gains.find(g=>g.to===out && g.gain.value===.4);
  assert.ok(quiet && Math.abs(out.gain.value-.1)<1e-9);
});

test('The film lasts as long and plays the same cues at 30 frames a second as at 120',()=>{
  const p={events:[0,1,2,3].map(index=>({index,cmd:index===1?{station:'guns'}:null,shot:index===1?{}:null,dealt:3})),
    end:{h:0},order:{},state:{hp:20},next:{hp:15},heal:0,blast:5,hurt:5,toll:0,drag:0};
  const seq=sequence(p);
  function film(hz) {
    // As lab.js draws: the display offers a frame, and one that comes too soon is passed over.
    let last=0,now=0,beat=frameAt(p,seq,0).beat,frames=0;
    const cues=[];
    while(!beat.done) {
      now+=1000/hz;
      if(now-last<frameGap(true)) continue;
      const after=frameAt(p,seq,beat.elapsed+(now-last)/1000).beat;
      cues.push(...names(sounds(p,beat,after)));
      last=now;
      beat=after;
      frames++;
    }
    return {seconds:now/1000,cues,rate:frames/(now/1000)};
  }
  const runs=[60,90,120,144].map(film);
  for(const r of runs) {
    assert.ok(Math.abs(r.seconds-seq.duration)<.04,r.seconds+' '+seq.duration);
    assert.deepEqual(r.cues,runs[0].cues);
    assert.ok(r.rate>28 && r.rate<31,String(r.rate));
  }
  // While the captain reads, half that.
  assert.ok(frameGap(false)>=60 && frameGap(false)<1000/15);
});

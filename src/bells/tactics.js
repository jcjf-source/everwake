import { grantsGuard } from './combos.js';

// A warning leaves the ordinary salvo in play. If it survives the pass,
// the rival prepares a heavier strike next turn. The version lives in
// the contact log, so new rules never change an action already saved.
export const TACTICS=3;
export const aimedContact=s=>!!s.battle?.bells && s.battle.bells.tactics!==TACTICS;
const hits=p=>p.shots.filter(e=>e.dealt).length;
const shields=p=>p.events.filter(e=>!e.error && !e.cancelled && grantsGuard(e)).length;
const boosts=p=>p.shots.filter(e=>e.dealt && e.before>0).length;
const count=(label,target,read)=>({label,remaining:p=>Math.max(0,target-read(p))});
const counters={
  bow:{label:'Land a bow hit',test:p=>p.shots.some(e=>e.dealt && e.cmd.station==='bow')},
  pair:count('Land two hits',2,hits),
  triple:count('Land three hits',3,hits),
  volley:count('Boost two hits',2,boosts),
  walls:count('Play two guard cards',2,shields),
  hard:{label:'Land one hit for 20+',test:p=>p.shots.some(e=>e.dealt>=20)},
  early:{label:'Hit by bell II',test:p=>p.shots.some(e=>e.dealt && e.index<2)},
  quickBow:{label:'Bow hit by II',test:p=>p.shots.some(e=>e.dealt && e.index<2 && e.cmd.station==='bow')},
  stern:{label:'Hit the stern',test:p=>p.shots.some(e=>e.shot.rake)},
  turn:{label:'Turn twice',test:p=>p.events.filter(e=>e.bend).length>=2},
  boosted:{label:'Land a boosted hit',test:p=>boosts(p)>0},
  quiet:{label:'Finish at 30 Wake or less without a breach',test:p=>(p.wake??p.next?.wake)<=30 && !p.breaches},
};

// Half-angle in degrees and depth either side of the projected finish in metres.
// Needles can be sidestepped. Broad, shallow attacks reward changing speed.
const strike=(name,station,extra,half,depth,counter,first=1)=>({name,station,extra,half,depth,counter,first});
export const STRIKES={
  reef:      strike('Bone bite',     'bow',  7,16, 95,'bow',2),
  corsair:   strike('Chain volley',  'guns', 9,34, 55,'pair'),
  eel:       strike('Forked bolt',   'helm',10,14,135,'early'),
  ghost:     strike('Dead lights',   'bow', 11,46, 41,'quiet'),
  kraken:    strike('Keel crush',    'helm',11,43, 58,'turn'),
  raider:    strike('Hook and drag', 'helm',10,22,116,'quickBow'),
  queen:     strike('Thorn crown',   'guns',12,48, 46,'stern'),
  siren:     strike('Death song',    'helm',12,51, 43,'quiet'),
  ironclad:  strike('Boiler blast',  'guns',14,24,110,'hard'),
  hydra:     strike('Triple bite',   'bow', 14,36, 84,'quickBow'),
  admiral:   strike('Black flag',    'guns',16,29,108,'stern'),
  leviathan: strike('Black tide',    'helm',18,45, 78,['turn','pair','stern','quiet']),
};

// Keep the original timing and station, including the teaching respite
// at Gull Rock. Only a card combination can interrupt a new wind-up.
const answers={
  kraken:'walls',queen:'boosted',hydra:'triple',admiral:'volley',
  leviathan:['walls','pair','boosted','quiet'],
};
export function cardStrike(kind) {
  const {name,station,extra,first,counter}=STRIKES[kind];
  return {name,station,extra,first,counter:answers[kind]??counter};
}

export function warning(state,phase=0) {
  const spec=state.rival?.strike;
  if(!spec || !state.primed && (state.round-spec.first)%3!==0) return null;
  const counter=Array.isArray(spec.counter)?spec.counter[phase]:spec.counter;
  return {...spec,counter,answer:counters[counter].label,ready:!!state.primed};
}

export const remaining=(signal,pass)=>counters[signal.counter].remaining?.(pass);
export const countered=(signal,pass)=>counters[signal.counter].test?.(pass)??remaining(signal,pass)===0;

// Only the final weapon hit leaves a mark. One successful shot from the
// opposite station can spend it on the next pass, even after an early miss.
export const MARKS={
  hooked:{name:'Hooked',station:'guns',bonus:5,effect:'First gun hit +5'},
  exposed:{name:'Exposed',station:'bow',bonus:5,hush:8,effect:'First bow hit +5, −8 Wake'},
};
export function followUp(state) {
  let mark=MARKS[state.mark];
  let next;
  function hit(e,shot,wake) {
    const station=e.cmd.station;
    next=station==='bow'?'hooked':'exposed';
    if(mark?.station===station) {
      e.follow=mark;
      shot.damage+=mark.bonus;
      wake=Math.max(0,wake-(mark.hush??0));
      mark=null;
    }
    return wake;
  }
  return {hit,get next(){return next;}};
}

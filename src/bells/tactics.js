// A warning leaves the ordinary salvo in play. If it survives the pass,
// the rival aims a heavier strike next turn. Staying near still risks a chase.
export const TACTICS=2;
const counters={
  bow:{label:'Land a bow hit',test:p=>p.shots.some(e=>e.dealt && e.cmd.station==='bow')},
  pair:{label:'Land two hits',test:p=>p.shots.filter(e=>e.dealt).length>=2},
  hard:{label:'Land one hit for 20+',test:p=>p.shots.some(e=>e.dealt>=20)},
  early:{label:'Hit by bell II',test:p=>p.shots.some(e=>e.dealt && e.index<2)},
  quickBow:{label:'Bow hit by II',test:p=>p.shots.some(e=>e.dealt && e.index<2 && e.cmd.station==='bow')},
  stern:{label:'Hit the stern',test:p=>p.shots.some(e=>e.shot.rake)},
  turn:{label:'Turn twice',test:p=>p.events.filter(e=>e.bend).length>=2},
  quiet:{label:'Finish at 30 Wake or less without a breach',test:p=>p.wake<=30 && !p.breaches},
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

export function warning(state,phase=0) {
  const spec=state.rival?.strike;
  if(!spec || !state.primed && (state.round-spec.first)%3!==0) return null;
  const counter=Array.isArray(spec.counter)?spec.counter[phase]:spec.counter;
  return {...spec,counter,answer:counters[counter].label,ready:!!state.primed};
}

export function countered(signal,pass) {
  return counters[signal.counter].test(pass);
}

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

import { stormy } from '../world/seaWeather.js';
// A separate ocean layer feeds the same weather bus as the rest of
// Everwake. Start it only on reaching the coast. The same sources are
// faded between shelter, deep water, a squall and the inside of the bell.
export function reachWeather(s,w) {
  if (!s) return 'coast';
  if (s.dive) return 'bell';
  if (s.below) return 'vault';
  const b=s.battle;
  if (b?.breach || b?.kind==='leviathan') return 'abyss';
  if (!b && s.shore) return 'coast';
  if (stormy(s,w)) return 'squall';
  if (s.at && !s.finished) {
    const {q,r}=s.at;
    if(Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))<=21) return 'abyss';
  }
  return s.quiet?'lee':'ocean';
}

/** The map draws lightning in a squall, so it thunders in one too (main.js). */
export const thundery=(s,w)=>reachWeather(s,w)==='squall';

export const SEA_BEDS={
  coast:{wash:.068,washCut:1240,wind:.131,windCut:530,whistle:.097,surf:.25,timber:0,undertone:0},
  lee:{wash:.044,washCut:1150,wind:.126,windCut:510,whistle:.092,surf:.29,timber:.039,undertone:.012},
  ocean:{wash:.082,washCut:1540,wind:.17,windCut:540,whistle:.11,surf:.38,timber:.069,undertone:.016},
  squall:{wash:.18,washCut:4600,patter:.24,wind:.225,windCut:540,whistle:.125,surf:.49,timber:.115,undertone:.025},
  abyss:{wash:.138,washCut:1850,wind:.18,windCut:405,whistle:.09,surf:.46,timber:.103,undertone:.082},
  bell:{wash:.06,washCut:570,wind:.08,windCut:299,surf:.21,timber:.039,undertone:.071,drip:.26,air:.085,muffle:730},
  // Under an island: water finding its way down, still air, and the surf a long way off through the rock.
  vault:{wash:.02,washCut:460,wind:.06,windCut:270,surf:.1,timber:0,undertone:.03,drip:.22,air:.08,muffle:520},
};

export function seaBed({ctx,buffer,filter,gain,loop,surface}) {
  const wave=gain(),wood=gain(),low=gain();
  wave.connect(surface);
  wood.connect(surface);
  low.connect(surface);
  const oscillator=(hz,type='sine')=>{
    const node=ctx.createOscillator();
    node.type=type;
    node.frequency.value=hz;
    node.start();
    return node;
  };
  const modulate=(lfo,param,amount)=>lfo.connect(gain(amount)).connect(param);
  const long=oscillator(.103);
  const short=oscillator(.173);
  const swell=oscillator(.041);
  // Low, off-centre breakers. The high foam of each crest crosses
  // the listener a little later than the low heave under the hull.
  for(const side of [-1,1]) {
    const foaming=side===1;
    const band=filter('bandpass',foaming?1380:243,foaming?.68:1.07);
    const roll=gain(foaming?.255:.82);
    loop(buffer,foaming?.91:.411).connect(band).connect(roll);
    if(ctx.createStereoPanner) {
      const pan=ctx.createStereoPanner();
      pan.pan.value=side*.31;
      modulate(swell,pan.pan,.21);
      roll.connect(pan).connect(wave);
    } else roll.connect(wave);
    modulate(long,roll.gain,foaming?.176:.54);
    modulate(short,roll.gain,foaming?.082:.205);
    modulate(swell,band.frequency,foaming?263:71);
    modulate(long,band.frequency,foaming?588:93);
  }

  // Tension in the standing rigging. Narrow bands catch at a different
  // pitch as the hull rolls over each long swell.
  const creak=filter('bandpass',415,13);
  const taut=gain(.78);
  loop(buffer,.74).connect(creak).connect(taut).connect(wood);
  modulate(long,creak.frequency,77);
  modulate(short,creak.frequency,45);
  modulate(long,taut.gain,.68);
  modulate(swell,taut.gain,.22);

  // A beating fifth beneath the breaking water in the trench.
  const chord=gain(.47);
  chord.connect(low);
  modulate(swell,chord.gain,.27);
  for(const [frequency,amp] of [[43.65,.61],[44.02,.43],[65.4,.29],[131,.122]]) {
    const note=oscillator(frequency);
    modulate(short,note.frequency,.15);
    note.connect(gain(amp)).connect(chord);
  }
  return (levels,volume,fade)=>{
    for (const [node,level] of [[wave,levels.surf],[wood,levels.timber],[low,levels.undertone]]) {
      node.gain.setTargetAtTime((level??0)*volume,ctx.currentTime,fade);
    }
  };
}

import { SEAS } from '../data/archipelago.js';
import { sculpture, ember } from './seaSculpture.js';

const wood=0x76382b,tar=0x261827,oak=0xcb8251,iron=0x405567,gold=0xffbd51;
const wick=ember(0xffe87b),hot=ember(0xff7c28);
export const lampPoint={skiff:[0,1.42,-.41],stores:[.48,1.2,.27],gate:[0,1.85,0]};

// World units match the miniature ships. Each light rides its own hull
// so it pitches with it in the waterline camera.
export function signalModel(shape,sea,fine=false) {
  const {part,finish}=sculpture(fine);
  const cloth=parseInt(SEAS[sea].colour.slice(1),16);
  const p=part();
  function lamp(x,y,z) {
    p.beam([x,y-.18,z],[x,y+.18,z],.10,hot,.10,10);
    p.oval([x,y,z],[.145,.15,.145],wick);
    for(const sign of [-1,1]) p.beam([x,y+sign*.14,z],[x,y+sign*.19,z],.16,tar,.10,10);
    p.spike([x,y+.16,z],[x,y+.32,z],.15,gold);
  }
  function pennant(x,y,z,dir) {
    p.sheet([[x,y,z],[x+.45*dir,y+.02,z+.11],[x+.61*dir,y-.2,z],
      [x+.36*dir,y-.13,z+.05],[x+.3*dir,y-.26,z],[x,y-.2,z]],cloth);
  }
  function floats(x,z) {
    for(const y of [.04,.15]) p.beam([x-.25,y,z],[x+.25,y,z],.085,wood);
    for(const dx of [-.17,.17]) p.beam([x+dx,-.06,z],[x+dx,.26,z],.04,gold);
  }
  if(shape==='skiff') {
    p.tube([[0,.22,-.81,.06,.03],[0,.09,-.51,.17,.28],[0,.06,.21,.21,.36],
      [0,.12,.62,.16,.21],[0,.29,.82,.05,.02]],wood,12);
    p.oval([0,.224,0],[.31,.066,.58],tar);
    for(const z of [-.34,.28]) p.box([0,.28,z],[.53,.04,.13],oak);
    for(const side of [-1,1]) {
      p.beam([side*.15,.37,.18],[side*.81,.036,-.44],.021,oak,.038);
      p.beam([side*.7,.087,-.33],[side*.89,.01,-.52],.06,oak,.075);
    }
    p.beam([0,.14,-.41],[0,1.55,-.41],.044,tar,.024);
    p.beam([0,1.08,-.41],[0,.28,.58],.014,oak);
    pennant(0,1.13,-.41,1);
    // A hooded wanderer holds up a cold lantern below the mast flare.
    p.beam([0,.27,.23],[0,.65,.25],.212,cloth,.096,9);
    p.oval([0,.722,.25],[.134,.161,.14],cloth);
    p.oval([0,.71,.345],[.103,.124,.062],tar);
    p.beam([0,.52,.25],[-.28,.81,.26],.068,cloth,.048);
    p.beam([-.28,.82,.26],[-.28,.73,.26],.012,oak);
    p.beam([-.28,.57,.26],[-.28,.72,.26],.077,0x192633,.093,5);
    for(const y of [.56,.72]) p.beam([-.28,y,.26],[-.28,y+.022,.26],.094,gold,.079);
    if(fine) {
      for(const side of [-1,1]) {
        p.tube([[side*.03,.26,-.79,.026],[side*.26,.22,-.5,.024],[side*.335,.2,.13,.023],
          [side*.195,.27,.61,.026],[side*.018,.316,.794,.033]],gold);
        p.beam([side*.27,.26,.21],[0,1.04,-.41],.009,oak);
      }
      p.spike([0,.79,.215],[0,.89,.128],.11,cloth);
      p.beam([0,.53,.26],[.18,.36,.26],.049,cloth);
      p.oval([-.28,.81,.26],[.052,.053,.051],oak);
      p.oval([0,.633,.25],[.117,.034,.134],0xfec455);
      p.oval([0,.668,.385],[.057,.04,.026],0x603c37);
    }
  } else if(shape==='stores') {
    for(const x of [-.47,-.23,0,.23,.47]) p.beam([x,.04,-.56],[x,.04,.56],.13,wood,.13,8);
    for(const z of [-.45,.45]) {
      p.box([0,.16,z],[1.35,.09,.13],oak);
      floats(.17,z*1.45);
    }
    for(const x of [-.38,.04]) {
      p.box([x,.37,-.11],[.37,.38,.47],oak);
      for(const z of [-.26,.04]) p.box([x,.37,z],[.39,.4,.06],iron);
      p.box([x,.579,-.11],[.14,.025,.19],cloth);
    }
    p.beam([.48,.04,.27],[.48,1.35,.27],.06,tar,.03);
    pennant(.48,.99,.27,-1);
    if(fine) for(const x of [-.38,.04]) {
      p.beam([x-.16,.22,.134],[x+.16,.52,.134],.032,wood);
      p.beam([x+.16,.22,.134],[x-.16,.52,.134],.032,wood);
      p.box([x,.4,.166],[.08,.09,.05],gold);
    }
  } else {
    for(const x of [-.61,.61]) {
      const q=part({at:[x,0,0],roll:x*.26});
      q.tube([[0,-.2,0,.34],[0,.24,0,.24],[0,1.38,0,.1],[0,2.1,0,.085]],iron,9);
      for(const y of [.28,.47,1.45,1.69]) q.beam([0,y,0],[0,y+.07,0],y<1?.27:.15,gold);
      q.spike([0,2.1,0],[0,2.51,0],.1,cloth);
      q.sheet([[.01,1.55,.1],[.2,1.55,.1],[.25,.73,.2],[.065,.94,.16]],0xaa272f);
    }
    p.beam([-.44,1.69,0],[.44,1.69,0],.06,oak);
    p.tube([[-.54,1.04,0,.036],[-.3,.79,0,.037],[.09,.68,0,.038],[.5,1.22,0,.032]],tar);
    for(let j=-1;j<=1;j++) p.spike([j*.22,.7,0],[j*.22,.46,0],.056,gold);
    if(fine) for(const side of [-1,1]) {
      p.beam([side*.52,.45,-.1],[side*.63,.47,.47],.12,tar,.086);
      p.beam([side*.615,.47,.43],[side*.64,.47,.48],.105,gold,.105);
      p.beam([side*.64,.47,.48],[side*.64,.47,.491],.076,tar);
    }
  }
  if(shape==='skiff') {
    p.oval(lampPoint[shape],[.11,.1,.11],wick);
    p.spike([0,1.39,-.41],[.09,1.72,-.48],.118,hot);
    p.spike([0,1.39,-.41],[-.14,1.6,-.46],.08,wick);
  } else lamp(...lampPoint[shape]);
  const geometry=finish();
  if(fine) {
    const size=shape==='gate'?81:112;
    geometry.scale(size,size,size);
    geometry.userData.lamp=[...lampPoint[shape].map(k=>k*size),74,0xff9b2c];
  }
  return geometry;
}

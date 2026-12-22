/** Keep the underlying terrain and sight rules. A beach of clinker,
 * bone, frost or mangrove silt should read quite differently at sea. */
import { REGIONS } from '../data/archipelago.js';
import { countryLook } from './countryLook.js';
import { shoreColours } from './coastStyle.js';
import { brass, ember, sculpture } from './seaSculpture.js';

const rgb=n=>[n>>16,(n>>8)&255,n&255];
const bleak=[[104,89,109],[124,104,119],[65,57,82]];
function shore(id,province,barren,sand,grass,wood,hill,rock) {
  const base=countryLook(province);
  let props=base;
  // Pale trunks like the ribs of a hull on the last seven beaches.
  if (id===5) {
    const mix=[
      {kind:'dead',share:.76,colours:bleak,low:.77,rise:.75,giant:.56,wide:.98},
      {kind:'bent',share:.24,colours:[[79,47,77],[117,51,72]],low:.58,rise:.54,giant:.41,wide:.89},
    ];
    props={...base,lone:{mix,chance:.23},trees:{...base.trees,forest:{n:4,mix}}};
  }
  const ground={sand:rgb(sand),grassland:rgb(grass),forest:rgb(wood),hills:rgb(hill),rocky:rgb(rock)};
  shoreColours(REGIONS[id],{ground,barren,props});
}

shore(0,'greenwood',false,0xa78770,0x58675c,0x233f42,0x746065,0x544556);
shore(1,'barrowdowns',true,0xb88354,0x786245,0x462f33,0x7c5242,0x523933);
shore(2,'palereach',true,0xb8c4de,0x7797ab,0x3c566c,0x7393b6,0x434f6b);
shore(3,'ashlands',true,0x855348,0x613c3a,0x301f27,0x733439,0x46323a);
shore(4,'drownmoor',false,0xa99860,0x557851,0x194342,0x607749,0x3c5149);
shore(5,'ashlands',true,0xa5828a,0x613d59,0x39243f,0x5e4762,0x372e46);

/** Where there were palms on the first beach, the later beaches have
 * snapped spars, exposed ice, furnace vents or headstones. */
export function strand(sea) {
  const g=sculpture(false);
  for(let i=0;i<3;i++) {
    const h=[69,121,53][i];
    const p=g.part({at:[(i-1)*.4,0,i%2?-.24:.08],scale:.01,yaw:i*.71,roll:[.11,-.14,.19][i]});
    if(sea===1) {
      p.beam([0,0,0],[0,h,0],8,0x472732,4);
      p.beam([-22,h-13,0],[28,h-21,0],4,0x936746);
      p.sheet([[-18,h-14,2],[25,h-21,2],[18,16,11],[0,29,7]],0x753533);
      p.beam([0,h,0],[0,h+5,0],6,brass(0xd69c5c));
    } else if(sea===2) {
      p.tube([[0,-2,0,11],[0,h*.4,0,20],[0,h,0,1]],i%2?0xb4eaff:0x5488b7,10,1);
      p.spike([0,4,0],[15,h*.62,14],11,0x93bce2);
      p.spike([-9,25,10],[-13,h*.73,2],3,ember(0x92edfe,.57));
    } else if(sea===3) {
      p.beam([0,0,0],[0,h*.7,0],21,0x37212a,12);
      p.beam([0,h*.56,0],[0,h*.7,0],16,brass(0x9a5039));
      p.spike([0,h*.71,0],[0,h,0],9,ember(0xff5616));
    } else {
      const tone=i===1?0xba9a98:0x80616e;
      p.box([0,h*.3,0],[24,h*.6,11],tone);
      p.box([0,h*.6,0],[31,7,17],0x412f42);
      p.box([0,h*.76,0],[7,h*.38,6],tone);
      p.box([0,h*.83,0],[30,6,6],tone);
      p.box([0,h*.46,6],[4,9,3],ember(0xff3248));
    }
  }
  return g.finish();
}

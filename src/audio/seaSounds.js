/** Procedural maritime cues, sent to the shared game mix. The cannon
 * rolls across three ports in sync with the projectiles. The muffled
 * shot keeps that cadence but loses the report and long bass tail. */
export function seaSounds({tone,hiss,swell}={}) {
  const drum=(t,f,energy)=>{
    tone('sine',f,f*.32,t,.57,energy);
    tone('triangle',f*2.02,f*.54,t,.24,energy*.41);
  };
  function battery(t,hush) {
    for(let i=0;i<3;i++) {
      const at=t+.044*i;
      if(!hush) {
        hiss('highpass',2300,740,at,.093,.23);
        hiss('lowpass',2300,180,at,.43,.56);
      } else hiss('bandpass',580,170,at,.14,.17);
      drum(at,(hush?128:109)-i*11,hush?.087:.213);
    }
    if (!hush) {
      swell('sine',52,31,t+.102,1.2,.113,.08);
      hiss('lowpass',1280,183,t+.351,.49,.23);
    }
  }
  const surf=t=>{
    hiss('lowpass',570,160,t,.6,.51);
    for(let i=0;i<4;i++) hiss('bandpass',1720+i*135,410,t+.083*i,.464,.137-i*.016);
  };
  return {
    seaGuns(t) { battery(t,false); },
    seaHush(t) { battery(t,true); },
    seaChain(t) {
      drum(t,121,.29);hiss('lowpass',2900,270,t,.28,.47);
      for(let i=0;i<5;i++) {
        tone('triangle',1580-i*93,540,t+.038*i,.081,.065);
        hiss('bandpass',3740,1270,t+.038*i,.09,.116);
      }
    },
    seaBolt(t) {
      tone('triangle',265,80,t,.082,.22);
      hiss('bandpass',3100,1200,t,.103,.21);
      swell('triangle',431,95,t,.264,.064,.022);
      hiss('bandpass',900,1810,t+.036,.29,.123);
      tone('sine',121,53,t+.267,.25,.19);
      tone('triangle',316,126,t+.267,.15,.083);
    },
    seaWood(t) {
      for (let i=0;i<4;i++) {
        const at=t+.033*i;
        tone('triangle',312-i*47,114-i*13,at,.077,.19-i*.024);
        hiss('bandpass',1120+i*162,260,at,.128,.197);
      }
      drum(t+.088,85,.18);
    },
    seaCrest(t) {
      swell('sine',48,74,t,.75,.104,.226);
      surf(t+.12);
      hiss('highpass',2800,1700,t+.287,.3,.071);
    },
    seaRise(t,phase) {
      const pitch=[55,49,41.2,36.7][phase]??55;
      swell('triangle',pitch*.68,pitch,t,2.1,.111,.52);
      swell('sine',pitch*1.44,pitch*1.02,t+.087,2.58,.179,.43);
      swell('triangle',pitch*3.03,pitch*1.51,t+.25,1.82,.059,.53);
      surf(t+.36);
      drum(t+.69,72,.21);
      surf(t+.75);
    },
    seaBelow(t) {
      swell('sine',154,32,t,1.41,.19,.105);
      surf(t+.14);
      for(let j=0;j<6;j++) {
        const f=160+63*j;
        tone('sine',f,f*1.83,t+.38+.069*j,.11,.04);
      }
    },
    seaBell(t) {
      for(const [k,amp] of [[.5,.066],[1,.105],[1.19,.072],[2.03,.059],[2.68,.046],[4.13,.032],[5.3,.021]]) {
        tone('sine',146.83*k,145.98*k,t,3.17/(1+.13*k),amp);
      }
      hiss('lowpass',2130,370,t,.137,.17);
    },
    seaSiren(t) {
      for (const [i,f] of [293.66,349.22,440,447].entries()) {
        swell('sine',f*1.23,f*.957,t+.028*i,1.28,.062,.155);
      }
      hiss('bandpass',926,2400,t,.41,.138,3.4);
    },
    seaIron(t,rang) {
      // The links pass at shorter intervals as they pick up speed.
      for(let i=0;i<5;i++) {
        const at=t+i*.078-i*i*.004;
        const k=990-i*71;
        hiss('bandpass',k*2,k,at,.08,.098);
        tone('triangle',k,.97*k,at,.17,.039);
      }
      drum(t+.307,74,.23);
      if(rang) for(const k of [184,259,493,699]) tone('sine',k,k*.984,t+.31,1.36,.044);
      hiss('lowpass',1470,224,t+.335,.29,.19);
    },
    seaDawn(t) {
      // Resolve the stair's low open fifth as the three knocks recede.
      swell('sine',52,36.71,t,3.6,.162,.63);
      surf(t+.46);
      for (const [i,f] of [110,122,132].entries()) {
        const at=t+1.36+i*.558;
        drum(at,f,.23-i*.035);
        tone('triangle',f*2.28,f*2,at,.32,.051);
        hiss('lowpass',1130,350,at,.108,.093);
      }
      for (const [i,f] of [73.42,110,146.83,220,329.63,440].entries()) {
        const at=t+2.62+i*.43;
        swell('sine',f*.992,f,at,5.4-i*.32,.106-i*.014,1.26);
        tone('sine',f*2.008,f*2,at,3.07,.04-i*.005);
      }
      surf(t+4.3);
    },
    seaChainBreak(t) {
      drum(t,84,.36);
      for(let i=0;i<6;i++) {
        const at=t+.058*i+i*i*.014;
        const f=750-i*57;
        tone('triangle',f,f*.926,at,.65,.099-i*.006);
        tone('sine',f*1.48,f*1.44,at,.46,.082);
        hiss('bandpass',1820,910,at,.21,.17,1.7);
      }
      surf(t+.684);
      swell('sine',47,34,t+.55,1.68,.118,.29);
    },
  };
}

export const SEA_SOUNDS=Object.freeze(Object.keys(seaSounds()));

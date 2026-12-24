// A flask covers a light attack. Against a heavy salvo, combine it with
// guard from the hand. Only one cloud can be spent on the same salvo.
export const CLOUD={mist:9,ink:14};

// Per-pass scratch state. No counter on the actual ship changes while the
// player tests cards, watches a replay or moves a card between bells.
export function watchEffects(state,carry) {
  const {gear,mods,skills,...fit}=state.fit;
  const used={...state.used};
  const calls=[];
  let turned=false,hit=false,bowHit=false,loud=false,broken=false;
  let recovery=0,fired=false,vented=false;
  function spend(id) {
    if(!gear[id] || (used[id]??0)>=gear[id]) return false;
    used[id]=(used[id]??0)+1;
    calls.push(id);
    return true;
  }
  const bank=(n=1)=>{carry.assist=(carry.assist??0)+n;};
  function firing(e,shot,wake,guard,foe,faults) {
    const bow=e.cmd.station==='bow';
    let armour=broken?0:state.rival.armour;
    if(shot.rake) {
      shot.damage+=fit.stern;
      guard+=fit.ward+(bow?fit.king:0);
      if(gear.graft) {recovery+=4;wake-=8;}
      armour=0;
    }
    if(wake>=60 && mods.kiln) shot.damage+=5;
    // Close-range hardware now rewards firing twice in a single hand.
    if(state.cardOrders?hit:shot.range<142) {
      if(spend('ram')) shot.damage+=7;
      if(!bow && skills.grape) shot.damage+=2;
    }
    if(!hit && spend('flare')) shot.damage+=3;
    if(bow) {
      if(skills.lines) guard+=1;
      if(skills.lance) armour=0;
      if(spend('needle')) {armour=0;shot.damage+=7;}
      if(spend('double')) {shot.damage+=5;bank();}
      if(spend('hook')) shot.damage+=6;
      if(gear.siphon) wake-=6;
      recovery+=fit.mend;
      bowHit=true;
    } else {
      if(bowHit && e.id==='guns') shot.damage+=fit.hound;
      if(state.round<=fit.burn && e.id==='guns') shot.damage+=4;
      if(spend('mortar')) {shot.damage+=15;wake+=10;}
      if(spend('spark')) shot.damage+=8;
      if(spend('reload')) bank(2);
      if(spend('maul')) {shot.damage+=10;wake+=8;armour=0;}
      if(spend('knell')) {shot.damage+=12+Math.min(10,guard);wake+=10;}
    }
    if(spend('echo')) {wake+=9;bank(3);}
    if(spend('sun')) {shot.damage+=16;faults.clear();}
    if(foe*2<=state.maxFoe && spend('relic')) {shot.damage+=24;wake+=12;}
    // A stern hit bypasses armour. Every hit opens a gap for follow-ups,
    // except in a hull that never opens.
    shot.absorbed=Math.min(armour,Math.max(0,shot.damage-1));
    shot.damage-=shot.absorbed;
    hit=true;
    broken=!state.rival.trait?.sealed;
    return {guard,wake:Math.max(0,wake)};
  }
  function bell(e,guard,wake,bonus,faults) {
    if(e.cmd.board && mods.grapple) {
      if(state.cardOrders) guard+=5;
      (e.salvage??=[]).push('grapple');
    }
    if(mods.plating) {
      const stopped=(e.shot?.absorbed??0)+(e.raft??0);
      if(stopped) {
        guard+=stopped*2;
        (e.salvage??=[]).push('plating');
      }
    }
    if(e.follow && mods.splice) {
      const fault=['helm','guns','bow'].find(id=>faults.has(id));
      if(fault) faults.delete(fault);
      recovery+=4;
      (e.salvage??=[]).push('splice');
    }
    if(e.cmd.power && e.cmd.station==='guns' && !e.cancelled) fired=true;
    if((state.cardOrders?e.cmd.station==='helm':e.bend) && !turned) {
      turned=true;
      guard+=Number(!!gear.spring)+3*Number(!!mods.mantle)+2*Number(!!skills.surf);
      if(skills.wheel) bonus+=1;
      recovery+=fit.serpent;
    }
    if(e.id==='brace') {recovery+=fit.braceHeal;wake-=fit.petrel;}
    if(e.cmd.fix) {
      if(mods.vent && fired && !vented) {
        wake-=12;
        bonus+=10;
        vented=true;
        (e.salvage??=[]).push('vent');
      }
      if(e.fixed.length) guard+=fit.oak;
      if(spend('patch')) {faults.clear();recovery+=5;}
      if(spend('anchor')) {faults.clear();guard+=9;bank();}
      if(spend('quench')) {faults.delete('guns');wake-=25;guard+=6;}
      if(wake>=12 && spend('bloodcoral')) {wake-=12;recovery+=9;}
    }
    if(e.cmd.noise>0 && !loud && !e.cancelled) {
      loud=true;
      if(skills.felt) wake-=Math.min(e.cmd.noise,12);
    }
    if(wake>=60 && spend('still')) wake-=34;
    return {guard,wake:Math.max(0,wake),bonus};
  }
  function protect(blast,danger,guard,faults) {
    if(blast>guard && spend('ballast')) guard+=3+4*faults.length;
    if(blast>guard && spend('ward')) guard+=8;
    if(danger && blast>guard && spend('mirror')) {carry.bonus=(carry.bonus??0)+Math.min(15,blast);guard=blast;}
    if(blast>guard) {
      const cloud=danger && spend('mist')?'mist':spend('ink')?'ink':null;
      if(cloud) guard=state.cardOrders?Math.min(blast,guard+CLOUD[cloud]):blast;
    }
    if(blast>guard && spend('pennant')) {guard=blast;bank(2);}
    return guard;
  }
  function finish(hp,taken,faults) {
    if(gear.coral) recovery+=2;
    if(hit && mods.root) recovery+=3;
    const heal=Math.min(state.maxHull-hp,recovery);
    hp+=heal;
    if(taken>=hp && gear.ribs && !state.saved) taken=hp-1;
    if(faults.includes('helm') && (gear.net || spend('leadline'))) {
      faults.splice(faults.indexOf('helm'),1);
      if(!gear.net && state.cardOrders) carry.bonus=(carry.bonus??0)+10;
    }
    if(gear.saw) faults.shift();
    return {heal,taken};
  }
  return {firing,bell,protect,finish,calls,used};
}

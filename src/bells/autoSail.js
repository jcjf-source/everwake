import { HULLS } from '../data/hulls.js';
import { angle, bearing, clamp, distance } from './geometry.js';

const origin={x:0,z:0};
const point=(r,a,h)=>({x:r*Math.cos(a),z:r*Math.sin(a),h});
const direction=(pose,a)=>Math.sin(pose.h-a)>0?1:-1;

// Centre the seeded encounter on the camera. Keep its angle and which
// side we pass on, with just enough room to close on the first order.
export function autoStart({player,enemy}) {
  const a=bearing(enemy,player),side=direction(player,a);
  const r=clamp(distance(player,enemy)/2,70,78),opposite=a+Math.PI-side*.35;
  return {
    player:point(r,a,a+side*(Math.PI/2+.12)),
    enemy:point(r,opposite,opposite+side*(Math.PI/2+.11)),
  };
}

// Interpolate both distance from the centre and bearing. Matching their
// rates at each bell keeps the bow on the tangent, even across passes.
function cubic(from,to,enter,leave) {
  const b=3*(to-from)-2*enter-leave,c=2*(from-to)+enter+leave;
  return {
    value:t=>from+t*(enter+t*(b+t*c)),
    rate:t=>enter+t*(2*b+3*t*c),
  };
}

// Radians per bell. A tighter line lets a ship come round faster.
// Each bell boundary has a known turn rate, so the previous heading
// gives us the radial velocity without storing any animation state.
const cruise=.54;
const turnRate=r=>cruise+(73-r)*.002;
function track(start,side) {
  let a=start.h+angle(bearing(origin,start)-start.h);
  let r=distance(start,origin);
  let drift=clamp(turnRate(r)*r/Math.tan(side*(start.h-a)) || 0,-24,24);
  const legs=[];
  function move(target,sweep,approach,board) {
    // Aim for a short acceleration from the current velocity to the
    // new one. Limit the correction so even a hard reversal banks.
    const coast=r+drift/2;
    const steer=approach??clamp((target-r)*.65,-11,10);
    const exit=clamp(steer,Math.min(0,50-coast),Math.max(0,96-coast));
    const run=coast+exit/2;
    const next=clamp(run+clamp((target-run)*.48,board?-6:-2.5,2.5),52,95);

    const radius=cubic(r,next,drift,exit);
    const turn=cubic(a,a+side*sweep,side*turnRate(r),side*turnRate(next));
    legs.push(t=>{
      const r=radius.value(t),a=turn.value(t);
      const h=a+side*Math.atan2(Math.abs(turn.rate(t))*r,radius.rate(t));
      return point(r,a,h);
    });
    r=next;
    a+=side*sweep;
    drift=exit;
  }
  function pose(t) {
    if(t<=0) return {...start};
    const u=Math.min(1,t)*4,i=Math.min(3,Math.floor(u));
    return legs[i](u-i);
  }
  return {move,pose};
}

// Animate four already resolved orders on the normalised pass clock.
// A contact begins at autoStart. Later passes need only the final poses.
export function autoSail({player,enemy,round=1,hullId},events) {
  const a=bearing(origin,player),side=direction(player,a);
  const ship=track(player,side),rival=track(enemy,side);
  const pace=((HULLS[hullId]?.knots??12)-12)*.003;
  let lead=side*angle(a-bearing(origin,enemy)-Math.PI);
  for(const [i,event] of events.entries()) {
    const c=event.error || event.cancelled?null:event.cmd;
    const board=c?.board,fire=c?.power,bow=fire && c.station==='bow';
    const guard=c?.guard || c?.shield || c?.fix;
    const rally=c?.bonus || c?.assist;
    const beat=((round-1)*4+i)*.58;
    // Pull ahead to bring the harpoon to bear. Lay abeam for guns.
    // Defensive crews stand off and the rival presses in to follow.
    const leadTo=bow?0.9:fire || board?0.22:.46+.24*Math.sin(beat);
    const gain=clamp(leadTo-lead,-.125,.15);
    lead+=gain;
    const surge=board?0.075:c?.fix?-.035:c?.shield || rally?0.03:0;
    const sweep=cruise+pace+.022*Math.sin(beat+.7)+surge;
    const reach=board?51:bow?57:fire?62:guard?95:rally?69:75+9*Math.cos(beat);
    const chase=board?52:fire?64:guard?75:71+10*Math.sin(beat+.9);
    ship.move(reach,sweep+gain/2,board || bow?-19:fire?0:null,board);
    rival.move(chase,sweep-gain/2,board?-19:i===3?0:null,board);
  }
  return {sail:ship.pose,enemy:rival.pose};
}

import * as T from '../../../../src/vendor/three.module.min.js';
import { SEA } from '../../../../src/render/reachSky.js';
import { bearing, clamp, distance, step } from './courses.js';

// Both views use the same elapsed crossing, pulled along a grappling
// line between the two rails. Stop short of the enemy hull.
export function crossing(p,beat) {
  const e=p.boarding;
  const h=bearing(e.at,e.target),length=distance(e.at,e.target);
  const f=clamp((beat.crossing-.12)/.88,0,1);
  const u=f*f*(3-2*f);
  return {h,at:step(e.at,h,12+(length-26)*u),start:step(e.at,h,6),
    end:step(e.at,h,(length-6)*Math.min(1,beat.crossing/.15)),wake:4*f*(1-f)};
}

// Built only on the first crossing. Bow and stern track separate crests,
// with the party, oars and lamp all parented to the same moving hull.
export function longboat(group,swell) {
  const rig=new T.Group(),boat=new T.Group();
  group.add(rig);
  rig.add(boat);
  const wood=new T.MeshPhongMaterial({color:0x7d442e});
  const trim=new T.MeshBasicMaterial({color:0xffc483});
  const coat=new T.MeshPhongMaterial({color:0x1a2a39});
  const flame=new T.MeshBasicMaterial();
  const plank=new T.BoxGeometry(),head=new T.IcosahedronGeometry(1);
  function piece(geometry,mat,x,y,z,l,h,w) {
    const mesh=new T.Mesh(geometry,mat);
    mesh.position.set(x,y,z);
    mesh.scale.set(l,h,w);
    boat.add(mesh);
    return mesh;
  }
  piece(plank,wood,-1,0,0,10,1.9,4.5);
  for(const side of [-1,1]) {
    piece(plank,trim,-1,1,side*2.15,10,.32,.4);
    piece(plank,wood,5.3,.25,side*1.14,4.5,2.4,.57).rotation.y=side*.51;
    piece(plank,trim,5.3,1.45,side*1.14,4.5,.3,.61).rotation.y=side*.51;
  }
  piece(plank,trim,-5,.95,0,.55,.36,4.5);
  const crew=[-2.5,1].map(x=>[
    piece(plank,coat,x,1.87,0,1.15,1.9,1.9),
    piece(head,trim,x,3.18,0,.64,.69,.63),
  ]);
  const oars=[-1,1].map(side=>piece(plank,trim,-2.5,1.5,side*3.8,.39,.25,6.8));
  piece(plank,wood,4.5,2.3,0,.4,4,.4);
  piece(head,flame,4.5,4.4,0,.9,1.11,.9);
  const cable=new T.Mesh(new T.CylinderGeometry(.16,.16,1,5),trim);
  rig.add(cable);
  const up=new T.Vector3(0,1,0),a=new T.Vector3(),b=new T.Vector3(),delta=new T.Vector3();
  return (p,beat,time,plume)=>{
    rig.visible=beat?.crossing!=null && beat.impact<.26;
    if(!rig.visible) return;
    const {h,at,start,end,wake}=crossing(p,beat);
    const colour=p.boarding.cmd.suppress?0x64ffe9:0xff7423;
    const y=q=>SEA+swell.height(q.x,q.z,time);
    a.set(start.x,y(start)+5,start.z);
    b.set(end.x,y(end)+8,end.z);
    delta.subVectors(b,a);
    cable.position.copy(a).lerp(b,.5);
    cable.scale.y=delta.length();
    cable.quaternion.setFromUnitVectors(up,delta.normalize());
    const fore=y(step(at,h,5)),aft=y(step(at,h,-5));
    const level=(fore+aft+2*y(at))/4;
    const roll=Math.atan2(y(step(at,h-Math.PI/2,2))-y(step(at,h+Math.PI/2,2)),4);
    boat.position.set(at.x,level+.6,at.z);
    boat.rotation.set(roll*.72,-h,Math.atan2(fore-aft,10),'YZX');
    for(const part of crew[1]) part.visible=!p.boarding.cmd.suppress;
    for(const [i,oar] of oars.entries()) {
      const side=i?1:-1;
      oar.rotation.set(side*(.22+.24*Math.cos(beat.shot*13)),side*.64*Math.sin(beat.shot*13),0);
      const foam=step(step(at,h,-5),h+side*1.96,4);
      a.set(foam.x,y(foam)+.5,foam.z);
      plume(a,0xc2fcff,14,wake*.85);
    }
    flame.color.setHex(colour);
    a.set(at.x+4.5*Math.cos(h),level+5,at.z+4.5*Math.sin(h));
    plume(a,colour,19,.97);
  };
}

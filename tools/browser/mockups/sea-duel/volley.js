import * as T from '../../../../src/vendor/three.module.min.js';
import { SEA } from '../../../../src/render/reachSky.js';
import { bearing, clamp, step } from './courses.js';
import { shotPath } from './pass.js';
import { charged, strikeFront } from './charged.js';
import { longboat } from './longboat.js';

const UP=new T.Vector3(0,1,0);
const unit=n=>clamp(n,0,1);

// One fixed pool for both batteries. Flight, sparks and smoke all run off
// the pass clock, so pausing for the guide also pauses the cannonballs.
export function battery(scene,glow,swell) {
  const group=new T.Group();
  scene.add(group);
  const rod=new T.CylinderGeometry(1,.16,1,6);
  const bead=new T.OctahedronGeometry(1,0);
  const make=(n,create)=>Array.from({length:n},()=>{
    const obj=create();
    obj.frustumCulled=false;
    group.add(obj);
    return obj;
  });
  const streaks=make(8,()=>new T.Mesh(rod,new T.MeshBasicMaterial({transparent:true,depthWrite:false})));
  const sparks=make(36,()=>new T.Sprite(new T.SpriteMaterial({map:glow,transparent:true,depthWrite:false})));
  const splinters=make(100,()=>new T.Mesh(bead,new T.MeshBasicMaterial()));
  const origin=new T.Vector3(),end=new T.Vector3();
  const a=new T.Vector3(),b=new T.Vector3(),axis=new T.Vector3();
  let beams=0,lights=0,grains=0,launch;
  function plume(at,shade,r,alpha,add=true) {
    const sprite=sparks[lights++];
    sprite.position.copy(at);
    sprite.material.color.setHex(shade);
    sprite.material.opacity=alpha;
    sprite.material.blending=add?T.AdditiveBlending:T.NormalBlending;
    sprite.scale.setScalar(r);
    sprite.renderOrder=4;
  }
  function shaft(head,tail,c,radius) {
    const mesh=streaks[beams++];
    axis.subVectors(head,tail);
    mesh.material.color.setHex(c);
    mesh.position.copy(head).lerp(tail,.5);
    mesh.scale.set(radius,Math.max(.01,axis.length()),radius);
    mesh.quaternion.setFromUnitVectors(UP,axis.normalize());
    mesh.renderOrder=3;
  }
  function burst(at,age,hit,guard,iron,breach=false) {
    if(age<0 || age>1.13) return;
    const flame=hit && !guard && !iron;
    const colour=breach?0xea1836:guard?0x81bbff:flame?0xff671c:0x54e8e8;
    const flash=unit(1-age*2.45);
    if(flash>0) {
      plume(at,colour,94-41*flash,flash*.95);
      plume(at,0xfff8b1,38-14*flash,flash);
    }
    for(let i=0;i<30;i++) {
      const n=(i*.618034)%1,w=(i*.323)%1;
      const t=age*(1.25-n*.54);
      if(t>=1) continue;
      const speed=15+24*w;
      const angle=2.4*i;
      const scale=(1-t)*(.7+1.05*n);
      const m=splinters[grains++];
      m.position.set(at.x+t*speed*Math.cos(angle),at.y+t*((hit?70:124)*(1-w*.66)-118*t),at.z+t*speed*Math.sin(angle));
      m.scale.set(scale*.69,scale*(flame?1.9:3),scale*.69);
      m.rotation.set(.52*t*Math.cos(angle),0,-.49*Math.sin(angle));
      m.material.color.setHex(i%3===0?colour:flame?0xffcf65:0xfff5ea);
    }
    for(let i=0;i<5;i++) {
      const alpha=unit(1-age*(.9+i*.15));
      a.copy(at);
      a.x+=Math.cos(i*4.3)*age*23;
      a.z+=Math.sin(i*4.3)*age*21;
      a.y+=age*(flame?16+i*6:65+i*9-92*age);
      plume(a,flame?0x5f515e:0xbcefee,12+age*37,alpha*.67,false);
    }
  }
  function volley(p,enemy,age,time) {
    const path=shotPath(p,enemy);
    const {origin:from,target:to,hit,guarded,iron,travel}=path;
    const h=bearing(from,to);
    const at=step(from,h,iron?22:9);
    const y=(pos,above)=>SEA+above+swell.height(pos.x,pos.z,time);
    const source=y(at,7),dest=y(to,hit?8:0);
    const strike=enemy && charged(p);
    if(strike) {
      if(age<travel) strikeFront(strike,path,age/travel,(head,tail,tint,r)=>{
        a.set(head.x,y(head,head.rise),head.z);
        b.set(tail.x,y(tail,tail.rise),tail.z);
        shaft(a,b,r<1?tint:0xfff9dc,r);
        if(r>=1) plume(a,tint,22+r*6,.95);
      });
      end.set(to.x,dest,to.z);
      burst(end,age-travel,hit,guarded,false);
      return;
    }
    const colour=iron?0x52fff9:enemy?0xff4921:0xff991d;
    const trajectory=(point,t)=>{
      point.lerpVectors(origin,end,t);
      point.y+=4*t*(1-t)*(iron?6:19);
    };
    const number=iron?1:3;
    for(let i=0;i<number;i++) {
      const side=(i%2?1:-1)*Math.ceil(i*.5);
      const start=step(at,h+Math.PI*.5,side*6.8);
      const finish=step(to,h+Math.PI*.5,side*(hit?4.5:10));
      origin.set(start.x,source,start.z);
      end.set(finish.x,dest,finish.z);
      const elapsed=age-i*.059;
      if(elapsed<0) continue;
      const t=elapsed/travel;
      const heat=unit(1-elapsed/.29);
      if(heat>0) {
        plume(origin,colour,iron?22:41,heat);
        plume(origin,0xffefae,iron?13:20,heat);
      }
      if(!iron && elapsed<.88) {
        a.copy(origin);
        a.x+=Math.cos(h)*elapsed*15;
        a.z+=Math.sin(h)*elapsed*15;
        a.y+=elapsed*15;
        plume(a,0xe2c8b5,18+elapsed*36,(1-elapsed/.88)*.8,false);
      }
      if(t>1) continue;
      trajectory(a,t);
      trajectory(b,Math.max(0,t-(iron?.33:.155)));
      shaft(a,b,iron?0xabfffe:0xffee97,iron?.74:.98);
      plume(a,colour,iron?16:23,.92);
      plume(a,0xffffbd,8,1);
    }
    end.set(to.x,dest,to.z);
    burst(end,age-travel,hit,guarded,iron);
  }
  return ({p,time,beat},offset)=>{
    group.visible=!!beat;
    if(!beat) return;
    group.position.set(-offset.x,0,-offset.z);
    beams=lights=grains=0;
    if(beat.crossing!=null) launch??=longboat(group,swell);
    launch?.(p,beat,time,plume);
    if(p.order.weapon==='board') {
      const to=p.boarding.target;
      end.set(to.x,SEA+swell.height(to.x,to.z,time)+7,to.z);
      burst(end,beat.impact,true,false,p.boarding.cmd.suppress);
    } else if(p.order.weapon!=='brace' && beat.shot>=0 && beat.impact<1.14) volley(p,false,beat.shot,time);
    if(!p.sunk && beat.salvo>=0) volley(p,true,beat.salvo,time);
    if(beat.breached) {
      end.set(p.end.x,SEA+swell.height(p.end.x,p.end.z,time)+4,p.end.z);
      burst(end,beat.breach,false,false,false,true);
    }
    for(const [pool,count] of [[streaks,beams],[sparks,lights],[splinters,grains]]) {
      for(let i=0;i<pool.length;i++) pool[i].visible=i<count;
    }
  };
}

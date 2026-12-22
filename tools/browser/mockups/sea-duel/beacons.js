import * as T from '../../../../src/vendor/three.module.min.js';
import { SEA } from '../../../../src/render/reachSky.js';
import { GATES, CROSS, clamp } from './courses.js';
import { alternatives, gateEnds } from './layout.js';

// A pair of small, lit spires marks each current. They rise and fall with
// the swell and submerge behind the brig after she takes the current.
export function beacons(scene,texture,swell) {
  const root=new T.Group();
  scene.add(root);
  const basalt=new T.MeshStandardMaterial({color:0x312233,flatShading:true});
  const gilt=new T.MeshPhongMaterial({color:0xd4924d,flatShading:true});
  const glass=new T.OctahedronGeometry(1.74);
  const shaft=new T.CylinderGeometry(1.24,3.8,14,4);
  const lip=new T.CylinderGeometry(2.45,2.15,1.36,4);
  const rim=new T.TorusGeometry(3.3,.3,5,12);
  const stone=GATES.map(({colour})=>{
    const jewel=new T.MeshBasicMaterial({color:colour});
    const light=new T.SpriteMaterial({map:texture,color:colour,transparent:true,
      depthWrite:false,blending:T.AdditiveBlending});
    return [-1,1].map(side=>{
      const marker=new T.Group();
      root.add(marker);
      const stem=new T.Mesh(shaft,basalt);
      const cap=new T.Mesh(lip,gilt);
      const frame=new T.Mesh(rim,gilt);
      const gem=new T.Mesh(glass,jewel);
      const star=new T.Sprite(light);
      stem.position.y=1.6;
      cap.position.y=8;
      gem.position.y=12;
      gem.scale.y=1.64;
      frame.position.y=star.position.y=12;
      marker.add(stem,cap,frame,gem,star);
      return {marker,gem,star,side};
    });
  });
  let state,sites;
  return ({p,time,phase,t},offset,camera)=>{
    root.visible=p.state.mode==='gates' && phase!=='over' && t<CROSS+.32;
    if(!root.visible) return;
    if(state!==p.state) {
      sites=alternatives(p).map(({gap})=>gateEnds(gap));
      state=p.state;
    }
    for(let i=0;i<3;i++) {
      const chosen=p.order.course===i;
      const pulse=chosen?Math.max(0,1-Math.abs(t-CROSS)*10):0;
      const sink=clamp((t-(chosen?CROSS+.04:.08))/.27,0,1);
      const size=1-sink*sink;
      for(let j=0;j<2;j++) {
        const {marker,gem,star,side}=stone[i][j];
        marker.visible=size>0;
        if(!marker.visible) continue;
        const {x,z}=sites[i][j];
        const height=swell.height(x,z,time);
        marker.position.set(x-offset.x,SEA+height-4*sink,z-offset.z);
        marker.rotation.set(0,camera.rotation.y,.12*side+.05*Math.sin(time*1.8+z),'YXZ');
        marker.scale.setScalar(size*(chosen?1:.84));
        gem.rotation.y=time*1.2;
        star.scale.setScalar((chosen?23:16)+pulse*37+3*Math.sin(time*2.3+i));
      }
    }
  };
}

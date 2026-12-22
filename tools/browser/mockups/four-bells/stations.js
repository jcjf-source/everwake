import * as T from '../../../../src/vendor/three.module.min.js';

// The tall ship's local X axis runs from the wheel to the bowsprit.
// Mount the effects on the hull so they share its pitch and roll.
export function outfit({ship,length,beam},halo) {
  const L=length/ship.scale.x,W=beam/ship.scale.x;
  const shard=new T.OctahedronGeometry(1,0);
  const spray=new T.MeshBasicMaterial({color:0xb7edff});
  const embers=new T.MeshBasicMaterial({color:0xff962c});
  const gold=new T.MeshBasicMaterial({color:0xffebad});
  const fixed=new T.MeshBasicMaterial({color:0x8fffda});
  const cable=new T.TorusGeometry(21,1.46,5,22);
  const coral=new T.MeshPhongMaterial({color:0x76202e,emissive:0x631216,flatShading:true});
  function site(id,x,y,z,colour) {
    const group=new T.Group();
    group.position.set(x,y,z);
    ship.add(group);
    const light=new T.Sprite(new T.SpriteMaterial({color:colour,map:halo,transparent:true,
      depthWrite:false,blending:T.AdditiveBlending}));
    group.add(light);
    const ropes=[];
    if(id==='bow') {
      for(const side of [-1,1]) {
        const wire=new T.Mesh(cable,coral);
        wire.position.set(side*7,-4,0);
        wire.rotation.set(.03,1.24,side*.66,'ZYX');
        wire.scale.set(.9,1.31,1);
        ropes.push(wire);
        group.add(wire);
      }
    }
    const wet=id==='guns';
    const pieces=Array.from({length:wet?11:14},(_,i)=>{
      const fragment=new T.Mesh(shard,wet?spray:i%3?embers:gold);
      group.add(fragment);
      return {fragment,material:fragment.material,n:i*.618034%1,dir:i*2.4};
    });
    return (faults,event,time,age)=>{
      const repair=age>=0 && age<.88 && event?.fixed.includes(id);
      group.visible=repair || faults.includes(id);
      if(!group.visible) return;
      const f=repair?Math.min(1,age/.88):0;
      light.material.color.setHex(repair?0x5dffbd:colour);
      light.material.opacity=repair?1-f:.66+.2*Math.sin(time*6+x);
      light.scale.setScalar(repair?105+f*52:wet?52:68);
      for(const rope of ropes) rope.visible=!repair;
      for(const {fragment,material,n,dir} of pieces) {
        fragment.material=repair?fixed:material;
        const u=repair?f:(n+time*(wet?1.51:.74))%1;
        const run=(14+23*n)*u;
        const r=repair?(1-u)*2.8:wet?1.66:1.94*(1-u);
        if(wet && !repair) {
          fragment.position.set(32*Math.sin(dir)+u*4,u*(19+13*n-59*u),Math.sign(z)*u*(4+17*n));
          fragment.scale.set(r*.65,r*2.7,r*.9);
          fragment.rotation.x=-Math.sign(z)*.39;
        } else {
          fragment.position.set(run*Math.cos(dir),u*(repair?61:54)*(1-.28*n),run*Math.sin(dir));
          fragment.scale.set(r*.74,r*2.06,r*.74);
          fragment.rotation.z=Math.cos(dir)*.42;
        }
      }
    };
  }
  const marks=[site('helm',-.85*L,49,0,0xff6421),site('bow',L,44,0,0xed324d),
    site('guns',.06*L,23,W+1,0x45cdff),site('guns',.06*L,23,-W-1,0x45cdff)];
  return ({p,beat,phase,time})=>{
    const event=beat && p.events[beat.index];
    const faults=phase==='over'||beat?.struck?p.next.faults:event?.faults??p.state.faults;
    for(const mark of marks) mark(faults,event,time,beat?.age);
  };
}

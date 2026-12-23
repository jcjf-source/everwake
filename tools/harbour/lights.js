import * as T from '../../src/vendor/three.module.min.js';
import {makeFire} from '../../src/render/cairn/fire.js';
import {offset,lensHeight} from './plans.js';

const {sin,cos}=Math;
const v=p=>new T.Vector3(...p);

// The cleats stay on the quay while both ends of the boat move with
// the sea. One short bent cylinder per line keeps the curve supple.
function mooring(foot) {
  const n=16,geometry=new T.CylinderGeometry(.021,.021,1,6,n,true);
  const attr=geometry.attributes.position;
  const shape=attr.clone();
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0xa1825e,side:T.DoubleSide}));
  mesh.frustumCulled=false;
  const from=v(foot),a=new T.Vector3(),b=new T.Vector3(),tangent=new T.Vector3();
  const orient=new T.Quaternion(),up=new T.Vector3(0,1,0),p=new T.Vector3();
  function move(post,boat) {
    a.copy(from).applyMatrix4(boat.matrix);
    b.fromArray(post);b.y+=.172;
    const sag=.144*a.distanceTo(b);
    tangent.subVectors(b,a).normalize();
    orient.setFromUnitVectors(up,tangent);
    for(let j=0;j<attr.count;j++){
      const u=.5+shape.getY(j);
      p.set(shape.getX(j),0,shape.getZ(j)).applyQuaternion(orient);
      p.addScaledVector(a,1-u).addScaledVector(b,u);
      attr.setXYZ(j,p.x,p.y-sag*4*u*(1-u),p.z);
    }
    attr.needsUpdate=true;
  }
  return {mesh,move};
}

// A small pool of sprites for window spill, coals and chimney smoke.
// The actual sources light the solid geometry through the Cairn shader.
function feather() {
  const size=96, bytes=new Uint8Array(size*size*4);
  for(let i=0;i<size*size;i++) {
    const x=(i%size+.5)/size-.5, y=(Math.floor(i/size)+.5)/size-.5;
    const d=Math.hypot(x,y)*2;
    const a=Math.max(0,1-d);
    bytes.set([255,255,255,Math.round(255*a*a*a)],i*4);
  }
  const map=new T.DataTexture(bytes,size,size);
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}
function sparks(){
  // A repair follows the work from the sill up to the roof. One short
  // shower of embers brings the eye to the new silhouette.
  const positions=[],seeds=[];
  for(let i=0;i<156;i++){
    const a=i*2.399963,r=.41+.763*((i*.3271)%1);
    positions.push(r*sin(a),i/156,r*cos(a));
    seeds.push((i*.211717)%1);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('seed',new T.Float32BufferAttribute(seeds,1));
  const progress={value:0};
  const material=new T.ShaderMaterial({
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,
    uniforms:{progress},
    vertexShader:`
      attribute float seed;
      uniform float progress;
      varying float alpha;
      void main(){
        float u=clamp((progress-.55*position.y)*2.3,0.,1.);
        vec3 p=position;
        p.y+=u*(.17+seed*.21);
        p.xz*=1.+u*.31;
        alpha=sin(3.14159*u);
        gl_PointSize=(2.+6.*seed)*alpha;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        vec2 d=abs(gl_PointCoord-.5);
        gl_FragColor=vec4(1.,.646,.25,alpha*(1.-smoothstep(.0,.49,d.x+d.y)));
      }`,
  });
  const stars=new T.Points(geometry,material);
  stars.frustumCulled=false;
  stars.visible=false;
  stars.renderOrder=6;
  let start=-10;
  function trigger(site,height,time) {
    stars.position.fromArray(site.at);
    stars.scale.set(site.s,height*site.s,site.s);
    start=time;
  }
  function tick(t){
    progress.value=(t-start)/1.26;
    stars.visible=progress.value>=0&&progress.value<1;
  }
  return {stars,trigger,tick};
}
function beam(time) {
  // A pair of crossing, soft-edged volumes, looking down over the harbour.
  const mat=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
    uniforms:{time},
    vertexShader:`
      varying vec2 tex;
      void main(){
        vec3 p=position;
        p.x=(uv.x-.5)*(.52+uv.y*3.34);
        p.z=uv.y*15.1;
        p.y=0.;
        tex=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 tex;
      uniform float time;
      void main(){
        float r=abs(tex.x-.5)*2.;
        float soft=pow(max(0.,1.-r*r),1.62);
        float dust=.90+.054*sin(tex.y*63.-time*2.)+.061*sin(tex.y*117.4-time*1.47);
        float f=soft*pow(1.-tex.y,1.4)*smoothstep(.0,.054,tex.y)*dust;
        gl_FragColor=vec4(1.,.71,.34,.335*f);
      }`,
  });
  const group=new T.Group();
  const geometry=new T.PlaneGeometry(1,1,1,6);
  for(const tilt of [0,1.571]){
    const sheet=new T.Mesh(geometry,mat);
    sheet.rotation.z=tilt;
    sheet.renderOrder=3;
    sheet.frustumCulled=false;
    group.add(sheet);
  }
  return group;
}
function colours(time){
  const group=new T.Group();
  const pole=new T.Mesh(new T.CylinderGeometry(.021,.039,2.35,8),new T.MeshBasicMaterial({color:0x935337}));
  pole.position.y=1.175;
  const head=new T.Mesh(new T.OctahedronGeometry(.086),new T.MeshBasicMaterial({color:0xf3b860}));
  head.scale.y=1.48;
  head.position.y=2.38;
  const flag=new T.Mesh(new T.PlaneGeometry(1,1,26,8),new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{time},
    vertexShader:`
      varying vec2 st; varying float light;
      uniform float time;
      void main(){
        vec2 p=uv;
        st=p;
        float phase=p.x*8.-time*3.61+p.y*.531;
        vec3 q=vec3(p.x*1.41,1.596+p.y*.636,.033);
        q.y+=p.x*(.104*sin(phase)-.107);
        q.z+=p.x*.21*cos(phase);
        light=.775+.186*sin(phase+.43);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
      }`,
    fragmentShader:`
      varying vec2 st; varying float light;
      void main(){
        vec2 d=abs(st-vec2(.344,.5))*vec2(2.,1.);
        if(st.x>.739+.514*abs(st.y-.5))discard;
        float k=abs(dot(d,vec2(1.,.71))-.182);
        bool trim=st.y<.054||st.y>.946||k<.023||(d.x<.023&&d.y<.343)||length(d)<.077;
        vec3 col=trim?vec3(1.37,1.05,.49):vec3(.756,.161,.117);
        gl_FragColor=vec4(col*light,1.);
      }`,
  }));
  flag.frustumCulled=false;
  group.add(flag,pole,head);
  return group;
}
export function effects(u) {
  const group=new T.Group();
  const tex=feather(),fixed=[],motes=[],smoke=[];
  const repair=sparks();
  group.add(repair.stars);
  const sprite=(color,add=true)=>{
    const m=new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false,color,
      blending:add?T.AdditiveBlending:T.NormalBlending});
    const s=new T.Sprite(m);
    s.renderOrder=5;
    group.add(s);
    return s;
  };
  const glow=(key,w,opacity,c=0xff8a2d)=>{
    const s=sprite(c);
    s.scale.setScalar(w);
    fixed.push({key,s,opacity});
    return s;
  };
  const light=glow('beacon',4.67,.613,0xff7a2a);
  const heart=glow('beacon',2.16,.736,0xffae22);
  const home=glow(null,3.09,.446), iron=glow('forge',1.95,.57);
  const windows=[glow('refuge',1.77,.422),glow('refuge',1.77,.447)];
  const tower=glow('chart',1.33,.471), crane=glow('yard',1.4,.532);
  const mast=glow(null,1.745,.586),post=glow(null,1.28,.52);
  const glints=Array.from({length:3},()=>glow('refuge',.527,0,0xf5dfb4));
  const sweep=beam(u.time), banner=colours(u.time);
  const ropes=[mooring([-.916,.292,-.219]),mooring([.937,.32,-.129])];
  group.add(...ropes.map(r=>r.mesh));
  const brazier=makeFire({...u,forge:{value:0}});
  const stove=makeFire({...u,forge:{value:0}});
  group.add(brazier,stove,sweep,banner);
  for(let i=0;i<38;i++) motes.push(sprite(i%3?0xffae41:0xffda71));
  for(let i=0;i<22;i++) smoke.push(sprite(0x8e8582,false));
  let plan,stacks,source,hot,ray,windowsAt,glintDir;
  function move(next) {
    plan=next;
    repair.trigger(plan.hearth,0,-10);
    const {sites:b}=plan, at=(id,...p)=>offset(b[id],...p);
    source=v(at('beacon',0,lensHeight,0));
    hot=v(offset(plan.hearth,0,.195,0));
    stacks=[v(at('forge',.513,2.965,-.316)),v(at('refuge',.873,2.49,-.397))];
    const stoveAt=v(at('forge',.405,.858,.233));
    const fire=(mesh,p,s)=>{
      mesh.scale.setScalar(s);
      mesh.position.copy(p).sub(new T.Vector3(.4,.224,-.23).multiplyScalar(s));
    };
    fire(brazier,hot,.803);
    fire(stove,stoveAt,.37);
    sweep.position.copy(source);
    const [x,y,z,h]=plan.banner;
    banner.position.set(x,y,z);
    banner.scale.setScalar(h/2.35);
    u.lanternAt.value.fromArray(offset(plan.hearth,.87,.23,.4));
    windowsAt=[at('refuge',-.776,.887,1.182),at('refuge',.821,.847,1.211)];
    const workshop=at('forge',.423,1.012,.69);
    const chart=at('chart',-.486,.932,1.29), dock=[plan.jetty[0]-.342,plan.jetty[1]+.96,plan.jetty[2]];
    const beacons=[offset(plan.hearth,0,.638,0),workshop,at('beacon',-.4,1,1.368),
      ...windowsAt,chart,dock,at('yard',1.365,1.952,-.369)];
    u.beacons.value.forEach((a,i)=>a.fromArray(beacons[i]));
    light.position.copy(source);
    heart.position.copy(source);
    home.position.fromArray(beacons[0]);
    iron.position.fromArray(workshop);
    windows.forEach((s,i)=>s.position.fromArray(windowsAt[i]));
    tower.position.fromArray(chart);
    post.position.fromArray(dock);
    crane.position.fromArray(beacons[7]);
    ray=v(at('refuge',-.73,.742,1.699)).sub(source);
    glintDir=Math.atan2(ray.x,ray.z);
    glints.forEach((s,i)=>s.position.fromArray(at('refuge',-1.1+.369*i,.742,1.708)));
  }
  function update(t,done,skiff) {
    repair.tick(t);
    const flicker=.984+.057*sin(t*8)+.038*cos(t*14.5);
    u.ember.value=flicker;
    u.wind.value.set(.45+.222*sin(.77*t),t*1.41);
    const lit=k=>Number(done.has(k));
    const levels=[1.224*flicker,1.18*lit('forge'),.54*lit('beacon'),
      .61*lit('refuge'),.76*lit('refuge'),.73*lit('chart'),.655,.55*lit('yard')];
    levels.forEach((l,i)=>u.warmth.value[i]=l);
    stove.visible=done.has('forge');
    sweep.visible=done.has('beacon');
    // A brisk flash, then a much longer amber sweep across the mist.
    const angle=t*.39+(plan.id==='keel'?-1.505:1.216);
    sweep.rotation.set(.13,angle,0,'YXZ');
    const flash=Math.pow(Math.max(0,cos(angle)),55);
    for (const {key,s,opacity} of fixed) {
      s.visible=!key||done.has(key);
      s.material.opacity=opacity*(key==='beacon'?.912+flash:flicker);
    }
    glints.forEach((s,i)=>{
      s.material.opacity=lit('beacon')*.826*Math.pow(Math.max(0,cos(angle-glintDir-.094*(i-1))),181);
    });
    mast.position.set(-.481,.544,.2).applyMatrix4(skiff.matrix);
    ropes.forEach((rope,i)=>rope.move(plan.ties[i],skiff));
    for (let i=0;i<motes.length;i++) {
      const q=(t*(.299+i%5*.092)+i*.618)%1, a=t*1.57+i*5.352,s=motes[i];
      s.position.set(.371*q*q+cos(a)*.31,.24+q*(1.12+i%4*.282),.255*sin(a*.697)).add(hot);
      s.scale.setScalar(.058+(i%7)*.01);
      s.material.opacity=1.22*sin(Math.PI*q);
    }
    smoke.forEach((s,i)=>{
      const k=i%2,q=(t*.267+i*.618)%1;
      s.visible=done.has(k?'refuge':'forge');
      s.position.set(q*q*1.41+.119*q*sin(i+t),q*1.947,.196*q*sin(i+t)).add(stacks[k]);
      s.scale.setScalar(.626+1.664*q);
      s.material.opacity=.276*(1-q);
    });
  }
  return {group,move,update,
    rebuild(id){repair.trigger(plan.sites[id],id==='beacon'?4.897:2.33,u.time.value);},
  };
}

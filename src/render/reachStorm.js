import * as THREE from '../vendor/three.module.min.js';
import { SEA, STRIKES } from './reachSky.js';
import { BREAKERS, breakerPhase } from './reachWater.js';

// Branches share one additive ribbon mesh. The white core fades into a
// wider blue fringe against the clouds. Monoliths occlude both.
function lightning(scene, random, map, power) {
  const vertices = [], data = [], lights = [];
  function fork(x, y, dx, length, width, depth, phase) {
    const n = depth === 0 ? 12 : 6;
    for (let j=0; j<n; j++) {
      const nextX = x + dx/n + (random()-.5)*length*.19;
      const nextY = y - length*(.35+1.3*random())/n;
      for (const [u,v] of [[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]]) {
        const scale = 1-(j+v)/n;
        vertices.push((v ? nextX : x) + width*10*u*scale, v ? nextY : y, STRIKES[phase].z);
        data.push(u,phase,scale);
      }
      if (depth < 2 && j > 0 && j < n-1 && (j===2 || j===5 || random()<.23)) {
        const lateral = (j%2 ? -1 : 1)*length*(.18+.32*random());
        fork(nextX,nextY,lateral,length*(.28+random()*.33),width*.58,depth+1,phase);
      }
      x = nextX;
      y = nextY;
    }
  }
  const halo = new THREE.SpriteMaterial({map,color:0x809bff,fog:false,depthWrite:false,blending:THREE.AdditiveBlending});
  for (const [phase, { x, y, z, drift, width }] of STRIKES.entries()) {
    fork(x,y,drift,y+140,width,0,phase);
    const cloud = new THREE.Sprite(halo);
    cloud.position.set(x,y,z-60);
    scene.add(cloud);
    lights.push(cloud);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('stroke', new THREE.Float32BufferAttribute(data,3));
  const material = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending,
    uniforms: { power },
    vertexShader:`
      attribute vec3 stroke;
      varying float side;
      varying float strength;
      uniform vec3 power;
      void main() {
        side = stroke.x;
        strength = power[int(stroke.y)]*smoothstep(.0,.18,stroke.z)*(1.-smoothstep(.946,1.,stroke.z));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying float side;
      varying float strength;
      void main() {
        float width = max(.032,fwidth(side)*.6);
        float edge = abs(side);
        float core = 1.-smoothstep(.08-width,.08+width,edge);
        vec3 colour = vec3(.77,.87,1.)*core + vec3(.23,.36,.65)*exp(-edge*4.);
        gl_FragColor = vec4(colour,strength);
      }`,
  });
  scene.add(new THREE.Mesh(geo,material));
  return (time,open) => {
    // Slow individual discharges. Reduced motion holds a single still.
    let flash = 0;
    for (let i=0;i<3;i++) {
      const pulse = Math.pow(.5+.5*Math.cos(time*1.18+(i-1)*1.91),10);
      const strength = time===0 ? [.74,1,.86][i] : .29+.33*Math.sin(time*.82+i)**2+.58*pulse;
      power.value.setComponent(i,open*strength);
      lights[i].scale.set(1360+strength*1000,840+strength*480,1);
      flash = Math.max(flash,strength);
    }
    halo.opacity = open*(.33+.53*flash);
    return flash*open;
  };
}

// The broad sheets below the mist have a moving leading edge. Each row
// follows one instant of the impact from the rock out into the wind.
function breakers(scene, random, grain, uniforms) {
  const origins = [], directions = [], tints = [];
  BREAKERS.forEach(({ x, y: z, z: rx, w: rz }, i) => {
    const reef = rz < 60;
    for (let j = 0; j < 48; ++j) {
      const a = (j + random()) * Math.PI / 24;
      const dx = Math.cos(a), dz = Math.sin(a);
      const jet = .29 + .71*Math.pow(Math.abs(Math.cos(a*3+.73)),4);
      const h = jet * (reef ? 1.14 : x < 0 ? .84 : 1.78) * (.55+.53*random());
      origins.push(x+dx*rx, z+dz*rz, rz, i);
      directions.push(dx, dz, h, random());
      tints.push(...(reef ? [.97,.95,.93] : x < 0 ? [.9,.55,.43] : [.79,.87,.98]));
    }
  });
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1, 7, 8));
  geo.instanceCount = origins.length/4;
  geo.setAttribute('origin', new THREE.InstancedBufferAttribute(new Float32Array(origins),4));
  geo.setAttribute('jet', new THREE.InstancedBufferAttribute(new Float32Array(directions),4));
  geo.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(tints),3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { clock: uniforms.clock, brightness: uniforms.brightness, grain, level: { value: SEA } },
    vertexShader: breakerPhase + `
      attribute vec4 origin, jet;
      attribute vec3 tint;
      uniform float clock, level, brightness;
      uniform sampler2D grain;
      varying vec2 at;
      varying vec4 colour;
      varying float seed;
      void main() {
        at = vec2(uv.x*2.-1.,uv.y);
        float t = uv.y;
        seed = jet.w;
        float launch = clock - .4 - t*(.24+.16*seed);
        float impact = .5+.5*cos(breakerPhase(jet.xy,origin.w,launch));
        float strength = .22 + .78*impact*impact;
        float gust = textureLod(grain,(at*vec2(4.,1.4)+seed*93.-clock*1.33)/256.,0.).x;
        float h = t*(1.19-.19*t)*strength*jet.z*(.75+gust*.66);
        vec2 width = vec2(.75-jet.y*.36,jet.x*.73)*at.x*(.19+seed*.23+t*.17);
        vec2 path = jet.xy*(.22+.46*seed)*t + vec2(.24,.14)*t*t;
        vec2 p = origin.xy + origin.z*(path+width);
        vec3 pos = vec3(p.x,level + origin.z*(h-.065),p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(pos,1.);
        colour = vec4(tint*brightness, (.28+.36*strength)*(1.-.6*t));
      }`,
    fragmentShader: `
      uniform sampler2D grain;
      uniform float clock;
      varying vec2 at;
      varying vec4 colour;
      varying float seed;
      void main() {
        vec2 uv = vec2(at.x*6.,at.y*3.-clock*3.) + 123.*seed;
        float froth = textureLod(grain,uv/256.,0.).r;
        float fleck = textureLod(grain,(uv*3.7+froth)/256.,0.).r;
        float fringe = abs(at.x)*.75 + at.y*.7 + .55*(1.-froth-fleck);
        float dissolve = smoothstep(.19,.72,fleck-.21*at.y+.16*froth);
        float fade = smoothstep(.0,.21,at.y)*(1.-smoothstep(.45,1.,at.y));
        gl_FragColor = vec4(colour.rgb,colour.a * fade * dissolve * (1.-smoothstep(.3,.88,fringe)));
      }`,
  });
  const sheets = new THREE.Mesh(geo,mat);
  sheets.frustumCulled = false;
  scene.add(sheets);
}

// Jets of white water fan out from crags, trailing fine wind-blown spray.
// The impact phase stays fixed for each droplet until it falls back.
function spray(scene, random, low, grain) {
  const centres = [], particles = [], colours = [], sources = [];
  BREAKERS.forEach(({ x, y: z, z: rx, w: rz }, i) => {
    const reef = rz < 60;
    const count = low ? 960 : 2850;
    const tint = reef ? [.96,.94,.92] : x < 0 ? [.89,.54,.4] : [.75,.84,.97];
    const height = reef ? 1.23 : x < 0 ? 1.13 : 1.96;
    for (let j = 0; j < count; ++j) {
      const angle = random()*Math.PI*2;
      const jet = .16 + .84*Math.pow(Math.abs(Math.cos(angle*3+.73)),4);
      const dist = .99 + .32*random();
      const dx = Math.cos(angle)*dist, dz = Math.sin(angle)*dist;
      const h = rz*height*jet*(.15+.85*random());
      const fine = j%4 !== 0;
      const size = rz*(fine ? .006+random()*.025 : .075+random()*.25);
      centres.push(x+dx*rx, SEA-2, z+dz*rz);
      particles.push(h, random(), size, (.23+random()*.23)*(reef ? 1.43 : .92));
      sources.push(dx, dz, rz, i);
      colours.push(...tint, fine ? .78 : .195);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(centres,3));
  g.setAttribute('flight', new THREE.Float32BufferAttribute(particles,4));
  g.setAttribute('tint', new THREE.Float32BufferAttribute(colours,4));
  g.setAttribute('source', new THREE.Float32BufferAttribute(sources,4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { clock: { value: 0 }, size: { value: 1 }, brightness: { value: 1 } },
    vertexShader: breakerPhase + `
      attribute vec4 flight;
      attribute vec4 tint;
      attribute vec4 source;
      varying vec4 shade;
      uniform float clock, size, brightness;
      void main() {
        float t = fract(clock*flight.w+flight.y);
        float launch = clock-t/flight.w;
        float peak = .5+.5*cos(breakerPhase(source.xy,source.w,launch));
        float force = .18+.82*peak*peak;
        float rise = t*(1.-t)*4.;
        vec3 pos = position;
        pos.y += flight.x*force*rise;
        pos.xz += (source.xy*(.43+.52*flight.y)*t+vec2(.41,.105)*t*t)*source.z;
        vec4 view = modelViewMatrix * vec4(pos,1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(flight.z*(.73+.73*t)*size*projectionMatrix[1][1]/-view.z,1.,96.);
        float opacity = tint.a*smoothstep(.0,.32,rise)*(1.-t*.82)*(.56+.44*peak);
        shade = vec4(tint.rgb*brightness,opacity);
      }`,
    fragmentShader: `
      varying vec4 shade;
      void main() {
        float d = length(gl_PointCoord-.5);
        gl_FragColor = vec4(shade.rgb,shade.a*(1.-smoothstep(.04,.5,d)));
      }`,
  });
  if (!low) breakers(scene, random, grain, mat.uniforms);
  const drops = new THREE.Points(g,mat);
  // Use the actual viewport size on both the reflection and screen passes.
  const viewport = new THREE.Vector4();
  drops.onBeforeRender = renderer => {
    mat.uniforms.size.value = renderer.getCurrentViewport(viewport).w*.82;
  };
  scene.add(drops);
  return (time,flash,open) => {
    mat.uniforms.clock.value = time;
    mat.uniforms.brightness.value = open*(.84+.18*flash);
  };
}

export function createStorm(scene, random, map, low, { power, grain }) {
  const bolts = lightning(scene,random,map,power);
  const foam = spray(scene,random,low,grain);
  return (time,open,day=0) => {
    const flash = bolts(time,open);
    foam(time,flash,open+day);
    return flash;
  };
}

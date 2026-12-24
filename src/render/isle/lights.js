import * as THREE from '../../vendor/three.module.min.js';
import { makeFire } from '../cairn/fire.js';
import { sites, hearth, jetty, banner, lamps, lanterns as racks, lensHeight, offset } from './plan.js';

const { sin, cos } = Math;
const vec = (p) => new THREE.Vector3(...p);
const at = (id, ...p) => offset(sites[id], ...p);

/** Every flame and lamp: where it is, how it lights the stone (`warm`, the Cairn shader's eight lights) and the haze
 * round it (`size` in metres, `glow` its strength, `hue`). `of` is the building it belongs to: it burns once that is
 * whole. Only mended, its one lantern does, at `mended` strength, where `lamps` hangs it. No `of`: always. */
const FLAMES = [
  { at: offset(hearth, 0, .638, 0), warm: 1.224, size: 3.09, glow: .446, live: true },
  { of: 'forge', at: at('forge', .423, 1.012, .69), warm: 1.18, mended: .2, size: 1.95, glow: .57, live: true },
  { of: 'beacon', at: at('beacon', -.4, 1, 1.368), warm: .54, mended: .3, size: 1.3, glow: .3 },
  { of: 'refuge', at: at('refuge', -.776, .887, 1.182), warm: .61, mended: .28, size: 1.77, glow: .422 },
  { of: 'refuge', at: at('refuge', .821, .847, 1.211), warm: .76, mended: 0, size: 1.77, glow: .447 },
  { of: 'chart', at: at('chart', -.486, .932, 1.29), warm: .73, mended: .24, size: 1.33, glow: .471 },
  { at: [jetty[0] - .342, jetty[1] + .96, jetty[2]], warm: .655, size: 1.28, glow: .52 },
  { of: 'yard', at: at('yard', 1.365, 1.952, -.369), warm: .55, mended: .22, size: 1.4, glow: .532 },
];
/** The lens above the lighthouse, and which way it points as the scene opens. */
const lens = vec(at('beacon', 0, lensHeight, 0)), TURNING = .39, START = 1.216;
/** Sparks over the hearth, and puffs of smoke from the two chimneys. */
const MOTES = 38, PUFFS = 22;

/** A soft round spot for the haze about a lamp, coals and smoke. */
function feather() {
  const n = 96, bytes = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const a = Math.max(0, 1 - 2 * Math.hypot((i % n + .5) / n - .5, (Math.floor(i / n) + .5) / n - .5));
    bytes.set([255, 255, 255, Math.round(255 * a * a * a)], i * 4);
  }
  const map = new THREE.DataTexture(bytes, n, n);
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** Every lamp's haze, coal and puff of smoke is a soft spot turned to the camera. Drawn one by one they were two thirds
 * of the scene's draws, so all of one kind go together. `add(p, size, hue, strength)` for each one there is, between
 * `begin` and `end`. */
function makeSpots(map, most, blending) {
  const geometry = new THREE.InstancedBufferGeometry(), sheet = new THREE.PlaneGeometry(1, 1);
  for (const name of ['position', 'uv']) geometry.setAttribute(name, sheet.attributes[name]);
  geometry.setIndex(sheet.index);
  const spot = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4), tint = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
  geometry.setAttribute('spot', spot.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('tint', tint.setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending, uniforms: { map: { value: map } },
    vertexShader: `
      attribute vec4 spot, tint;
      varying vec2 st; varying vec4 hue;
      void main(){
        st=uv;
        hue=tint;
        vec4 at=modelViewMatrix*vec4(spot.xyz,1.);
        at.xy+=position.xy*spot.w;
        gl_Position=projectionMatrix*at;
      }`,
    fragmentShader: `
      varying vec2 st; varying vec4 hue;
      uniform sampler2D map;
      void main(){ gl_FragColor=vec4(hue.rgb,hue.a*texture2D(map,st).a); }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  let n = 0;
  return {
    mesh,
    get count() { return n; },
    begin() { n = 0; },
    add(p, size, hue, strength) {
      if (strength <= 0) return;
      spot.setXYZW(n, p.x, p.y, p.z, size);
      tint.setXYZW(n++, hue.r, hue.g, hue.b, strength);
    },
    end() {
      geometry.instanceCount = n;
      mesh.visible = n > 0;
      spot.needsUpdate = tint.needsUpdate = true;
    },
  };
}

/** One short shower of embers up the new walls, from the sill to the roof. */
function makeSparks() {
  const positions = [], seeds = [];
  for (let i = 0; i < 156; i++) {
    const a = i * 2.399963, r = .41 + .763 * ((i * .3271) % 1);
    positions.push(r * sin(a), i / 156, r * cos(a));
    seeds.push((i * .211717) % 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 1));
  const uniforms = { progress: { value: 0 }, grain: { value: 1 } };
  const mesh = new THREE.Points(geometry, new THREE.ShaderMaterial({
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, uniforms,
    vertexShader: `
      attribute float seed;
      uniform float progress, grain;
      varying float alpha;
      void main(){
        float u=clamp((progress-.55*position.y)*2.3,0.,1.);
        vec3 p=position;
        p.y+=u*(.17+seed*.21);
        p.xz*=1.+u*.31;
        alpha=sin(3.14159*u);
        gl_PointSize=(2.+6.*seed)*alpha*grain;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying float alpha;
      void main(){
        vec2 d=abs(gl_PointCoord-.5);
        gl_FragColor=vec4(1.,.646,.25,alpha*(1.-smoothstep(.0,.49,d.x+d.y)));
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 6;
  return { mesh, uniforms };
}

/** Two crossed sheets with soft edges, from the lens out over the water. `power` is how wide and bright. */
function makeBeam(time) {
  const power = { value: 0 };
  const material = new THREE.ShaderMaterial({
    // (One pass: with light that only adds up, which side comes first makes no difference.)
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { time, power },
    vertexShader: `
      uniform float power;
      varying vec2 tex;
      varying float near;
      void main(){
        vec3 p=vec3((uv.x-.5)*(.52+uv.y*3.34)*(1.+.75*power),0.,uv.y*(15.1+5.*power));
        tex=uv;
        vec4 view=modelViewMatrix*vec4(p,1.);
        near=-view.z;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      varying vec2 tex;
      varying float near;
      uniform float time, power;
      void main(){
        float r=abs(tex.x-.5)*2.;
        float soft=pow(max(0.,1.-r*r),1.62);
        float dust=.90+.054*sin(tex.y*63.-time*2.)+.061*sin(tex.y*117.4-time*1.47);
        float f=soft*pow(1.-tex.y,1.4-.35*power)*smoothstep(.0,.054,tex.y)*dust;
        // Passing over a close view it must not wash out the picture.
        f*=smoothstep(3.,12.,near);
        gl_FragColor=vec4(mix(vec3(1.,.71,.34),vec3(1.,.8,.49),power),(.335+.2*power)*f);
      }`,
  });
  const group = new THREE.Group(), sheet = new THREE.PlaneGeometry(1, 1, 1, 6);
  for (const tilt of [0, Math.PI / 2]) {
    const mesh = new THREE.Mesh(sheet, material);
    mesh.rotation.z = tilt;
    mesh.renderOrder = 3;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  group.position.copy(lens);
  return { group, power };
}

/** The island's red colours on their pole. */
function makeColours(time) {
  const group = new THREE.Group();
  // (Both sides, as the ship's lines are: one shader does for all three.)
  const plain = (color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.021, .039, 2.35, 8), plain(0x935337));
  pole.position.y = 1.175;
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(.086), plain(0xf3b860));
  head.scale.y = 1.48;
  head.position.y = 2.38;
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 26, 8), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { time },
    vertexShader: `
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
    fragmentShader: `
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
  flag.frustumCulled = false;
  group.add(flag, pole, head);
  group.position.set(...banner.slice(0, 3));
  group.scale.setScalar(banner[3] / 2.35);
  return group;
}

/** Everything on the island that burns, glows, smokes or flies. `u` are the Cairn shader's shared uniforms. */
export function makeLights(u) {
  const group = new THREE.Group(), map = feather();
  const haze = makeSpots(map, FLAMES.length + racks.length + 3 + MOTES, THREE.AdditiveBlending), smoke = makeSpots(map, PUFFS, THREE.NormalBlending);
  haze.mesh.renderOrder = 5.5;
  const amber = new THREE.Color(0xff8a2d), spill = new THREE.Color(0xff7a2a), core = new THREE.Color(0xffae22), glint = new THREE.Color(0xf5dfb4);
  const coal = [0xffda71, 0xffae41, 0xffae41].map((hex) => new THREE.Color(hex)), grey = new THREE.Color(0x8e8582), spot = new THREE.Vector3();
  /** How many of `haze` are lamps. The sparks after them, and the smoke, are too small for the water to show. */
  let lampsLit = 0;
  const flames = FLAMES.map((flame) => ({ ...flame, first: flame.mended ? at(flame.of, ...lamps[flame.of]) : null, now: new THREE.Vector3() }));
  const beam = makeBeam(u.time), second = makeBeam(u.time), colours = makeColours(u.time), sparks = makeSparks();
  // The Cairn's fire stands on the Cairn: move it, by its own foot, to a bowl here.
  const bowl = (p, s) => {
    const fire = makeFire({ ...u, forge: { value: 0 } });
    fire.material.forceSinglePass = true;
    fire.scale.setScalar(s);
    fire.position.copy(p).sub(new THREE.Vector3(.4, .224, -.23).multiplyScalar(s));
    group.add(fire);
    return fire;
  };
  const coals = vec(offset(hearth, 0, .195, 0));
  bowl(coals, .803);
  const stove = bowl(vec(at('forge', .405, .858, .233)), .37);
  group.add(beam.group, second.group, colours, sparks.mesh, haze.mesh, smoke.mesh);
  const stacks = [vec(at('forge', .513, 2.965, -.316)), vec(at('refuge', .873, 2.49, -.397))];
  // The keepers' lanterns up the great stair. Dark, their glass catches the beam as it goes by.
  const glints = racks.map((p) => ({ p: vec(p), towards: Math.atan2(p[0] - lens.x, p[2] - lens.z) }));
  u.lanternAt.value.fromArray(offset(hearth, .87, .23, .4));

  let levels = {}, lamp = false, lanterns = false, fresh = null, ship = null;
  /** How strongly the lights of a building burn: nothing in ruins, a lamp when mended, all of it when whole. */
  const lit = (f) => !f.of || levels[f.of] >= 2 ? 1 : levels[f.of] === 1 ? f.mended : 0;
  /** What was gained a moment ago comes alight as it rises. */
  const waking = (id) => fresh?.gain.kind === 'level' && fresh.gain.station === id ? Math.max(0, fresh.t * 1.6 - .6) : 1;

  return {
    group,
    /** What the water shows of it, while its mirror is drawn. */
    mirrored(on) {
      haze.mesh.geometry.instanceCount = on ? lampsLit : haze.count;
      smoke.mesh.visible = !on && smoke.count > 0;
    },
    /** Sparks are counted in the canvas's own pixels, `n` of them to a CSS pixel. */
    grain(n) { sparks.uniforms.grain.value = 1.35 * n; },
    show(visit) {
      ({ levels, lamp, lanterns } = visit);
      flames.forEach((f, i) => {
        const p = levels[f.of] === 1 && f.first || f.at;
        u.beacons.value[i].fromArray(p);
        f.now.fromArray(p);
      });
    },
    follow(next) { ship = next; },
    rise(gain, t) {
      fresh = gain && { gain, t };
      sparks.mesh.visible = !!gain;
      if (!gain) return;
      sparks.uniforms.progress.value = t;
      const s = sites[gain.station];
      const tall = gain.kind === 'lamp' ? 1.6 : gain.station === 'beacon' ? 4.897 : 2.33;
      sparks.mesh.position.fromArray(gain.kind === 'lamp' ? [gain.at[0], gain.at[1] - .8, gain.at[2]] : s.at);
      sparks.mesh.scale.set(s.s, tall * s.s, s.s);
    },
    draw(t) {
      const flicker = .984 + .057 * sin(t * 8) + .038 * cos(t * 14.5);
      u.ember.value = flicker;
      u.wind.value.set(.45 + .222 * sin(.77 * t), t * 1.41);
      haze.begin();
      flames.forEach((f, i) => {
        const on = lit(f) * waking(f.of), steady = f.live ? flicker : 1;
        u.warmth.value[i] = f.warm * on * steady * (f.of === 'beacon' && lamp ? 1.7 : 1);
        // A mended lamp is a small thing beside a fire.
        haze.add(f.now, f.size * (on < 1 ? .5 + .5 * on : 1), amber, f.glow * Math.sqrt(on) * flicker);
      });
      stove.visible = levels.forge === 2 && waking('forge') > 0;
      const burning = levels.beacon === 2, wake = waking('beacon');
      const power = lamp ? fresh?.gain.kind === 'lamp' ? fresh.t : 1 : 0;
      beam.group.visible = burning;
      second.group.visible = burning && lamp;
      beam.power.value = second.power.value = power;
      // A brisk flash as it passes, then a much longer amber sweep across the mist.
      const angle = t * TURNING + START, flash = Math.max(0, cos(angle)) ** 55;
      beam.group.rotation.set(.13, angle, 0, 'YXZ');
      second.group.rotation.set(.13, angle + Math.PI, 0, 'YXZ');
      beam.group.scale.setScalar(Math.max(.01, wake));
      second.group.scale.setScalar(Math.max(.01, power));
      if (burning) {
        const strength = (.912 + flash) * wake * (1 + .3 * power);
        haze.add(lens, 4.67 * (1 + .45 * power), spill, .613 * strength);
        haze.add(lens, 2.16 * (1 + .35 * power), core, .736 * strength);
      }
      glints.forEach(({ p, towards }, i) => {
        // (Alight, they need no beam.)
        const flash = burning ? Math.max(0, cos(angle - towards)) ** 120 : 0;
        const strength = lanterns ? .42 + .04 * sin(t * 7 + i * 2.4) : .826 * flash;
        if (strength > .004) haze.add(p, lanterns ? .95 : .527, glint, strength);
      });
      if (ship?.lantern) haze.add(spot.fromArray(ship.lantern).applyMatrix4(ship.object.matrixWorld), 1.745, amber, .586 * flicker);
      lampsLit = haze.count;
      for (let i = 0; i < MOTES; i++) {
        const q = (t * (.299 + i % 5 * .092) + i * .618) % 1, a = t * 1.57 + i * 5.352;
        spot.set(.371 * q * q + cos(a) * .31, .24 + q * (1.12 + i % 4 * .282), .255 * sin(a * .697)).add(coals);
        haze.add(spot, .058 + (i % 7) * .01, coal[i % 3], 1.22 * sin(Math.PI * q));
      }
      haze.end();
      smoke.begin();
      for (let i = 0; i < PUFFS; i++) {
        const k = i % 2, q = (t * .267 + i * .618) % 1;
        if (levels[k ? 'refuge' : 'forge'] !== 2) continue;
        spot.set(q * q * 1.41 + .119 * q * sin(i + t), q * 1.947, .196 * q * sin(i + t)).add(stacks[k]);
        smoke.add(spot, .626 + 1.664 * q, grey, .276 * (1 - q));
      }
      smoke.end();
    },
    /** Run `act` with everything there is alight, then put it back. */
    warm(act) {
      const kept = { levels, lamp };
      levels = { refuge: 2, forge: 2, beacon: 2, chart: 2, yard: 2 };
      lamp = sparks.mesh.visible = true;
      act();
      ({ levels, lamp } = kept);
      sparks.mesh.visible = false;
    },
    dispose() { map.dispose(); },
  };
}

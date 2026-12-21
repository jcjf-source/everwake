import * as THREE from '../vendor/three.module.min.js';
import { LIGHTHOUSE, SEA } from './reachSky.js';

export const LENGTH = 48;
const { sin, cos, PI } = Math;
const smooth = THREE.MathUtils.smoothstep;

// Distances in metres along the passage. Integrate backwards from the
// cliff edge so the last flight always faces straight out over the sea.
function heading(d) {
  return -.22 + smooth(d, 2, 12) * 1.12 - smooth(d, 13, 26) * 1.84 + smooth(d, 26, 36) * .94;
}
const path = new Map();
let x = 0, y = 0, z = 0;
for (let i = LENGTH * 2; i >= -16; --i) {
  const d = i / 2;
  path.set(i, { x, y, z });
  const a = heading(d - .25);
  x -= sin(a) / 2;
  z += cos(a) / 2;
  if (i > 0 && i < 73 && i % 24 > 2 && i % 24 < 23) y += .17;
}

/** Sample the same centre line for the stairs, the walker and the camera. */
export function onPath(d, side = 0, up = 0) {
  const i = Math.floor(d * 2);
  const p = path.get(i);
  const q = path.get(i + 1) ?? p;
  const k = d * 2 - i;
  const a = heading(d);
  return new THREE.Vector3(p.x + (q.x-p.x)*k + side*cos(a), p.y + (q.y-p.y)*k + up, p.z + (q.z-p.z)*k + side*sin(a));
}

// Stone cut from the same cliff. Project the grain in world space so the
// mineral seams stay the same size on a loose stone and a whole arch.
function masonry(scene, grain) {
  const material = new THREE.MeshLambertMaterial({ flatShading: true });
  material.onBeforeCompile = shader => {
    shader.uniforms.grain = grain;
    shader.vertexShader = 'varying vec3 stoneAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      stoneAt = (instanceMatrix * vec4(position, 1.)).xyz;
    `);
    shader.fragmentShader = 'uniform sampler2D grain; varying vec3 stoneAt;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 sampleAt = (stoneAt.xz + stoneAt.y * vec2(.61,1.42))/256.;
      float strata = texture2D(grain, sampleAt * vec2(2.,7.)).r;
      float chips = texture2D(grain, sampleAt * 45.).r;
      float dust = texture2D(grain, sampleAt * 150.).r;
      diffuseColor.rgb *= .58 + .36*strata + .28*chips + .22*dust;
      diffuseColor.rgb *= 1. - .32*smoothstep(.73,.83, strata + .1*chips);
      // At the lip the cliff is in the shadow of the arch behind it.
      diffuseColor.rgb *= mix(.58, 1., smoothstep(2.,8.,stoneAt.z + abs(stoneAt.y)*.07));
    `);
  };
  const dummy = new THREE.Object3D();
  const batches = [];
  function batch(geometry) {
    const pieces = [];
    batches.push(() => {
      const mesh = new THREE.InstancedMesh(geometry, material, pieces.length);
      pieces.forEach(([matrix, colour], i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, colour);
      });
      scene.add(mesh);
    });
    return (point, size, colour, yaw = 0, roll = 0, pitch = 0) => {
      dummy.position.copy(point);
      dummy.scale.set(...size);
      dummy.rotation.set(pitch, yaw, roll, 'YXZ');
      dummy.updateMatrix();
      pieces.push([dummy.matrix.clone(), new THREE.Color(colour)]);
    };
  }
  return {
    block: batch(new THREE.BoxGeometry()),
    rock: batch(new THREE.DodecahedronGeometry(.5)),
    column: batch(new THREE.CylinderGeometry(.4, .5, 1, 9)),
    finish: () => batches.forEach(build => build()),
  };
}

export function buildPassage(scene, random, grain) {
  const { block, rock, column, finish } = masonry(scene, grain);
  const stone = () => [0x525c65, 0x495461, 0x677078, 0x414951, 0x394551][Math.floor(random()*5)];
  const brass = 0xa38758;
  for (let d = -7; d <= LENGTH; d += .5) {
    const a = -heading(d);
    // The inner edge of a bend is shorter than its outer edge. Overlap
    // slightly so the worn treads have no gaps on either side.
    const width = d < 36 ? 3.65 : 3.65 + random() * .45;
    const tread = d < 36 ? .685 : .493;
    block(onPath(d, 0, -.26 - random()*.012), [width, .52, tread], d<36 ? stone() : random()>.45 ? 0x422e35 : 0x563839, a);
    for (const s of [-1,1]) {
      if (d < 36) {
        block(onPath(d, 1.84*s, -.12 + .007*Math.cos(d*6)), [.46,.65,.81], stone(), a, s*.03);
        if (d % 1 === 0) block(onPath(d, 1.84*s, .211), [.06,.018,.68], brass, a);
      }
      // Broken stones, larger towards the wall.
      for (let j = 0; j < 3; ++j) {
        const k = random();
        const crossing = s < 0 && d >= 44 && d < 47.5;
        const r = (.03 + k*k*.38) * (crossing ? .1 : 1);
        rock(onPath(d, s*(1.08+k*.83), r*.14), [r*1.4,r,r], stone(), random()*5, random());
      }
    }
  }

  // Interlocking, tilted basalt columns and a pitched ceiling. The last
  // columns fall away on different sides of the opening.
  for (let d = -7; d <= 37; d += .75) {
    const a = -heading(d);
    block(onPath(d, 0, -1.3), [10, 1.65, 2.6], 0x202b31, a);
    for (const s of [-1,1]) {
      const wide = 1.1*smooth(d, 9, 12)*(1-smooth(d, 13, 17));
      const wall = 3.55 + wide + random()*.55;
      block(onPath(d, s*wall, 2), [2.55, 8, 1.85], stone(), a, s*.05);
      for (let j = 0; j < 3; j++) {
        rock(onPath(d, s*wall, j*2+random()), [2.7+random(), 4+random()*3, 1.9+random()], stone(), a+random()*.4, s*(random()-.36)*.48);
      }
      if (d < 35) {
        block(onPath(d, s*1.65, 5.8+random()*.4), [5, 2, 2.4], stone(), a, -s*.4);
        rock(onPath(d, s*1.65, 5.6), [5, 2.5, 3.4], stone(), a, -s*.4);
      }
    }
  }
  // Close the slit above the last arch without narrowing the opening.
  block(onPath(34, 0, 6.15), [6, 3.3, 2.9], 0x29333b, -heading(34));
  const lights = [];
  for (const d of [-3, 5, 12, 19, 26, 34]) {
    const a = -heading(d);
    for (const s of [-1, 1]) {
      for (let j = 0; j < 5; ++j) {
        block(onPath(d, 1.91*s, j*.48+.24), [.64,.47,.78], stone(), a);
      }
      for (const h of [.29,2.35]) {
        block(onPath(d, 1.91*s, h), [.89,.24,1], 0x656769, a);
        block(onPath(d, 1.91*s, h+.13), [.9,.033,1.02], brass, a);
      }
      // Short bronze cages, with the fire held out from the stone.
      const side = 1.42*s;
      block(onPath(d, side, 1.37), [.38,.13,.39], brass, a);
      block(onPath(d, side, 1.83), [.35,.09,.36], brass, a);
      for (const k of [-1, 1]) block(onPath(d, side+k*.12, 1.6), [.03,.4,.31], 0x493d33, a);
      const flame = new THREE.Mesh(new THREE.OctahedronGeometry(.15), new THREE.MeshBasicMaterial({ color: 0xffcd80, fog: false }));
      flame.position.copy(onPath(d, side, 1.6));
      flame.scale.y = 1.56;
      scene.add(flame);
      lights.push({ d, point: onPath(d, 1.17*s, 1.6), flame });
    }
    for (let j = -6; j <= 6; j++) {
      const t = j*PI/13;
      block(onPath(d, sin(t)*1.92, 2.4+cos(t)*1.92), [.47,j === 0 ? .92 : .69,.8], stone(), a, -t);
    }
  }
  // The shelf juts out beyond the tunnel. Leave the last pace of it bare.
  for (let d = 36; d <= 48; d += .65) {
    const span = 5.8 - (d-36)*.28;
    for (const s of [-1,1]) {
      const w = span*(.86+random()*.4);
      rock(onPath(d, s*w*.47, -3.2), [w*1.55,6.2,3.9], stone(), random()*.3);
      if (d < 46) {
        for (let j=0; j<12; ++j) {
          const k = random();
          const h = s < 0 && d >= 44 ? .025 : .18 + k*.44;
          rock(onPath(d, s*(1.8+random()*1.2), -.14), [.08,h*2,.13], k>.5 ? 0x927747 : 0x666438, 0, -.6*s*k);
        }
      }
    }
  }
  for (const s of [-1,1]) {
    const h = s === 1 ? .76 : 1.26;
    column(onPath(44,s*1.83,h/2), [.78,h,.78], stone());
    column(onPath(44,s*1.83,h), [.89,.15,.89], brass);
  }

  // At the last step the wanderer crosses onto a shelf of stone on
  // the left. The stair still runs down out of sight to the right.
  block(new THREE.Vector3(-2.35, -.53, 1.45), [1.85, 1, 4.1], 0x1c1927, -.16);
  for (let i=0; i<8; ++i) {
    const x = -1.65 - i*.43;
    const h = i<5 ? -.025 : (i-4)*.24;
    rock(new THREE.Vector3(x,h-1,.3),[1.7,1.92,2.2], 0x221c24, i, .2);
    if (i>4) {
      rock(new THREE.Vector3(x-.39,h-.52,.65),[1.8,1.83,2.4], i%2 ? 0x10121a : 0x171a21,i,.38);
      rock(new THREE.Vector3(x,h-.4,1.76),[1.4,1.14,1.35], 0x171d21,i+.8,.38);
    }
  }
  // Wind-scoured basalt and clumps of salt grass frame the ledge. Leave a
  // clear diagonal from the centre of the stair to the wanderer's lookout.
  for (const [x,y,z,w,h] of [
    [-4.78,.53,-.2,1.8,2.4], [-4.27,.38,.2,.95,1.6], [-3.96,.17,.61,.8,1.2],
    [-3.57,.09,.68,.7,.48], [-3.31,.05,1.22,.63,.53], [-3.14,.03,1.69,.79,.41],
    [-2.92,.01,2.12,.71,.58], [-2.41,.03,2.49,.87,.53],
    [2.24,.04,.54,.7,.66], [1.97,.03,1.02,.43,.54], [2.13,.1,1.46,.8,.76],
  ]) {
    rock(new THREE.Vector3(x,y,z), [w,h,w], h>1 ? 0x151925 : 0x2e2f27, z*3, x*.08);
  }
  for (let i=0; i<58; ++i) {
    const a = i*2.4;
    const x = i<40 ? 1.95+.21*sin(a) : -3.5+.3*sin(a);
    const z = i<40 ? (i%3)*.43+.24+.21*cos(a) : 1.39+.38*cos(a);
    const h = .27+.21*sin(i*2.73);
    rock(new THREE.Vector3(x,h*.35,z), [.05,h*1.5,.066], i%3 ? 0x8d623a : 0x645230, 0, -.52+.22*cos(a));
  }
  // The tower and its broken crown sit on the reef below the viewer's feet.
  const [ix, iz] = LIGHTHOUSE;
  const island = (x,y,z) => new THREE.Vector3(ix+x, SEA+y, iz+z);
  for (let i=0; i<42; ++i) {
    const a = i*2.4, r = random();
    rock(island(cos(a)*r*36,0,sin(a)*r*20), [27+random()*25,10+random()*36,20+random()*13], stone(), a);
  }
  column(island(0,47,0), [21,72,21], 0xeee1bc);
  for (const h of [22,62,81]) column(island(0,h,0), [24,4,24], 0x544940);
  for (let i=0; i<6; i++) {
    const a = i*.89;
    block(island(sin(a)*7,86,cos(a)*7), [2,7+random()*6,2], 0x393b40);
  }
  for (let i=0; i<13; ++i) {
    const x = random()*55-28, z = random()*24-12;
    block(island(x,13,z), [8,10,6], 0xbca885);
    for (const s of [-1,1]) block(island(x,19,z+s*1.7), [8.5,1,4.4], 0x823b2c, 0, 0, s*.62);
  }
  for (let i=0; i<5; ++i) block(island(3,49+i*3,9), [1.9,2.5,2.5], 0x1e2b34);
  // A wooden jetty stretching away from the reef.
  block(island(-14,2,31), [4,2,32], 0x543e33);
  for (let i=0; i<5; ++i) for (const s of [-1,1]) column(island(-14+s*2,2,26+i*5), [1,6,1], 0x382f28);
  // The tops of two broken headlands, still a long way below the ledge.
  for (const [cx,cz,h] of [[-108,-133,162],[98,-110,141]]) {
    for (let j=0; j<23; j++) {
      const x = random()*60-30, z = random()*52-26;
      const top = SEA+h-Math.abs(x)*1.2-Math.abs(z)*.8-random()*18;
      const base = new THREE.Vector3(cx+x, top-92, cz+z);
      column(base, [23,184,23], stone(), j, x*.002);
      rock(new THREE.Vector3(cx+x, top, cz+z), [20,9,21], random()>.35 ? 0x666c43 : 0x45523f, j);
    }
  }
  finish();
  return lights;
}

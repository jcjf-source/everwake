import { emptyPoseBuffers, restCanvas } from './freeCanvas.js';
import * as THREE from '../vendor/three.module.min.js';
import { createStorm } from './reachStorm.js';
import { buildAnchors } from './reachAnchors.js';
import { createRng } from '../core/rng.js';
import { buildModel, STANCES, stanceWeights, LANTERN_AT } from './figureModels.js';
import { wandererColours } from './wandererLook.js';
import { buildPassage, onPath, LENGTH } from './stairPath.js';
import { createReachSky } from './reachSky.js';
import { createReachWater } from './reachWater.js';

const { smoothstep, lerp } = THREE.MathUtils;

function firelight(scene, lamps) {
  const texture = document.createElement('canvas');
  texture.width = texture.height = 64;
  const ctx = texture.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, '#ffe4ac');
  gradient.addColorStop(.17, '#ffaa5770');
  gradient.addColorStop(.5, '#ff973423');
  gradient.addColorStop(1, '#ff903000');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(texture);
  const material = new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  material.addEventListener('dispose', () => map.dispose());
  for (const lamp of lamps) {
    lamp.halo = new THREE.Sprite(material);
    scene.add(lamp.halo);
  }
  return material;
}

// A few gulls circling between the cliff and the water give the eye a
// second measure of the drop. The wing tips bank with the turn.
function gullsAboveReef(scene) {
  const birds = new THREE.BufferGeometry();
  const count = 9;
  const wings = new THREE.BufferAttribute(new Float32Array(count*6*3), 3);
  birds.setAttribute('position', wings);
  const flock = new THREE.Mesh(birds, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, color: 0xc8968a }));
  flock.frustumCulled = false;
  scene.add(flock);
  return (t) => {
    for (let i=0; i<count; ++i) {
      const angle = .13*t + i*.64;
      const x = Math.cos(angle)*(39+i*4), z = Math.sin(angle)*24 - 97;
      const y = -25 - 4*i + 4*Math.sin(angle);
      const lift = .33 + .38*Math.sin(t*5+i)*Math.max(0,Math.cos(t+i));
      for (let j=0; j<2; ++j) {
        const k = 6*i + 3*j, dir = j*2-1;
        wings.setXYZ(k, x,y,z);
        wings.setXYZ(k+1, x,y+.11,z+.55);
        wings.setXYZ(k+2, x+dir*1.23,y+lift+.22*dir*Math.cos(angle),z+.5);
      }
    }
    wings.needsUpdate = true;
  };
}

// Use the model's lantern panes and cloth weights so the glow follows the
// hand in every walking pose, and the wind only catches the cloak's hem.
function wandererMaterial(clock, daylight) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.uniforms.clock = clock;
    shader.uniforms.daylight = daylight;
    shader.vertexShader = `
      attribute vec3 aSoft;
      attribute float aGlow;
      varying float flame;
      uniform float clock, daylight;
    ` + shader.vertexShader.replace('#include <morphtarget_vertex>', `
      #include <morphtarget_vertex>
      flame = aGlow*(1.12+.09*sin(clock*4.2));
      float lift = .017*aSoft.x*daylight;
      transformed.x -= lift*(1.3+sin(clock*2.1+transformed.z*19.));
      transformed.z += lift*sin(clock*1.7+transformed.x*17.);
    `);
    shader.fragmentShader = 'varying float flame;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * flame;
    `);
  };
  return material;
}

export function createStairView(canvas, quality) {
  // WebGL 2 supplies the single-channel grain texture and all the poses
  // of the wanderer. Fall back to the same views baked ahead of time.
  const context = canvas.getContext('webgl2', { antialias: quality.antialias, alpha: false });
  if (!context || context.isContextLost()) throw new Error('WebGL 2 unavailable');
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.outputEncoding = THREE.sRGBEncoding;
  const camera = new THREE.PerspectiveCamera(58, 1, .08, 15000);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x132431, .067);
  const random = createRng(2811).next;
  const sky = createReachSky(createRng(1037).next);
  const lamps = buildPassage(scene, random, sky.material.uniforms.grain);
  const halo = firelight(scene, lamps);
  const coast = new THREE.Group();
  const water = createReachWater(sky, quality);
  coast.add(water.mesh);
  buildAnchors(coast, random, halo.map);
  const gulls = gullsAboveReef(coast);
  const storm = createStorm(coast, random, halo.map, quality.tier === 'low', sky.material.uniforms);
  scene.add(sky, coast);

  const look = wandererColours();
  const geometry = buildModel(look.model);
  emptyPoseBuffers(geometry, context);
  const { clock, daylight } = sky.material.uniforms;
  const player = new THREE.Mesh(geometry, wandererMaterial(clock, daylight));
  player.scale.setScalar(2.55);
  const lantern = new THREE.PointLight(look.light, 2, 5.6);
  lantern.position.copy(LANTERN_AT);
  player.add(lantern);
  const lanternHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: halo.map, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .66,
  }));
  scene.add(lanternHalo);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying vec2 at;
      void main() { at = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec2 at;
      void main() { gl_FragColor = vec4(.018,.021,.031,.78 * (1. - smoothstep(.0,1.,length(at)))); }`,
  }));
  shadow.rotation.x = -Math.PI/2;
  scene.add(shadow);
  const ambient = new THREE.HemisphereLight(0x886c7a, 0x2a1b1f, .32);
  const sunlight = new THREE.DirectionalLight(0xff6e42, 0);
  sunlight.position.set(-5.2, 2.6, -10);
  const flashLight = new THREE.DirectionalLight(0x9fb8ff, 0);
  flashLight.position.set(7, 5, -4);
  scene.add(player, ambient, sunlight, flashLight);
  const lights = Array.from({ length: 4 }, () => new THREE.PointLight(0xffa55b, 2.8, 7));
  scene.add(...lights);
  const dark = new THREE.Color(0x102536), mist = new THREE.Color(0x3b2429);
  let width, height;

  function draw(progress, time, walking, pan = 0) {
    if (width !== canvas.clientWidth || height !== canvas.clientHeight) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const pixelBudget = 1920 * 1080;
      renderer.setPixelRatio(Math.min(devicePixelRatio, quality.glMaxDpr, Math.sqrt(pixelBudget/(width*height))));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
    }
    const d = progress * LENGTH;
    const open = smoothstep(d, 27, 40);
    const reveal = smoothstep(d, 36, LENGTH);
    const portrait = smoothstep(1/camera.aspect, 1, 2);
    const point = onPath(d);
    const stepLeft = smoothstep(d, 43, 48);
    const narrow = smoothstep(1.8-camera.aspect, 0, 1.42);
    point.x -= stepLeft * 2.72;
    const forward = onPath(Math.min(LENGTH, d+.3)).sub(onPath(d-.3)).normalize();
    player.position.copy(point);
    shadow.position.copy(point);
    shadow.position.y += .02;
    player.rotation.y = Math.atan2(-forward.z, forward.x) + .76*Math.sin(Math.PI*stepLeft) + .47*stepLeft;
    const weights = stanceWeights(STANCES.player, 0, time, { phase: d / (2.55*STANCES.player.walk.stride), amount: walking ? 1 : 0 });
    lantern.position.copy(LANTERN_AT);
    geometry.userData.morphs?.forEach((name, i) => {
      const weight = weights[name] ?? 0;
      player.morphTargetInfluences[i] = weight;
      const offset = geometry.userData.lanternMoves?.[name];
      if (weight && offset) {
        lantern.position.x += weight * offset[0];
        lantern.position.y += weight * offset[1];
        lantern.position.z += weight * offset[2];
      }
    });

    const behind = lerp(4.9,5.88,reveal);
    camera.position.copy(onPath(d-behind,0,lerp(2.58,2.35,reveal)));
    const aim = onPath(Math.min(d+2.8,LENGTH),0,1.23);
    aim.lerp(point.clone().setY(point.y+1.37),(.36+.43*portrait)*(1-reveal));
    // Pull the gaze up toward the horizon as the last flight runs out.
    // Preserve the scale and silhouettes of the landmarks on a narrow screen.
    const offset = point.x*(1-narrow*.25);
    const pitch = .044 + narrow*.14;
    const shift = new THREE.Vector3(point.x-offset,2.35+narrow*1.76,point.z+5.88-1.7*narrow);
    const look = shift.clone().add(new THREE.Vector3(0,-pitch*6,-6));
    if (pan) {
      const axis = new THREE.Vector3(0,1,0);
      shift.sub(point).applyAxisAngle(axis,-pan).add(point);
      look.sub(point).applyAxisAngle(axis,-pan).add(point);
    }
    camera.position.lerp(shift,reveal);
    aim.lerp(look,reveal);
    const vistaFov = 2*Math.atan(Math.max(.465,.835/camera.aspect))*180/Math.PI;
    camera.fov = lerp(58 + 14*portrait, Math.min(115,vistaFov),reveal);
    camera.lookAt(aim);
    camera.near = .08 + reveal*.82;
    camera.updateProjectionMatrix();
    coast.visible = open > 0;
    const flash = coast.visible ? storm(time, open) : 0;
    ambient.intensity = .24 + open * .25 + flash * .12;
    sunlight.intensity = open * 1.18;
    flashLight.intensity = open*.14 + flash * .39;
    lantern.intensity = 1.9 - open * 1.05;
    lantern.getWorldPosition(lanternHalo.position);
    lanternHalo.position.lerp(camera.position, .03);
    lanternHalo.scale.setScalar(1.05 + .1*Math.sin(time*3));
    scene.fog.color.copy(dark).lerp(mist, open);
    scene.fog.density = lerp(.076, .00023, open);
    halo.opacity = .86 - .62*open;
    for (const lamp of lamps) {
      lamp.halo.position.copy(lamp.flame.position).lerp(camera.position, .05);
      lamp.halo.scale.setScalar(1.56 + .09*Math.sin(time*7 + lamp.d));
    }
    lamps.sort((a,b) => Math.abs(a.d-d-1) - Math.abs(b.d-d-1));
    for (const [i, light] of lights.entries()) {
      const lamp = lamps[i];
      light.position.copy(lamp.point);
      light.intensity = (1.48 + .1 * Math.sin(time*5 + i))*(1-smoothstep(Math.abs(lamp.d-d-1), 3, 7))*(1-open);
    }
    clock.value = time;
    daylight.value = smoothstep(d, 26, 35);
    sky.material.uniforms.flash.value = flash;
    if (coast.visible) {
      gulls(time);
      water.prepare(renderer, scene, camera);
    }
    renderer.render(scene, camera);
    return flash;
  }
  function dispose() {
    // The next visit reuses this canvas and its context. Leave no additive
    // blending from the spray or mirror state behind for its first frame.
    if (!context.isContextLost()) renderer.resetState();
    scene.traverse(obj => {
      obj.geometry?.dispose();
      obj.material?.dispose();
      if (obj.isInstancedMesh) obj.dispose();
    });
    renderer.dispose();
    restCanvas(canvas);
  }
  return { draw, dispose };
}

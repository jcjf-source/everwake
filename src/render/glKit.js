/**
 * Shared pieces for the WebGL drawing (glTerrain.js, glFigures.js): colour
 * conversion, the shader additions every material here takes, merged
 * low-poly geometry and the instanced-mesh pool that is refilled each
 * repaint.
 */
import * as THREE from '../vendor/three.module.min.js';

/** sRGB channel (0…255) to linear light. */
export const lin = (v) => {
  const c = Math.min(255, Math.max(0, v)) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
export const colour = (r, g, b, k = 1) => new THREE.Color(lin(r * k), lin(g * k), lin(b * k));

/** GLSL: a hash and smooth noise, 0 … 1, for the ground, the water and the spray. */
export const NOISE = `
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
  float fbm(vec2 p){ return (vn(p) + 0.5 * vn(p * 2.03 + 7.1) + 0.25 * vn(p * 4.1 + 3.3)) / 1.75; }
`;

/**
 * The hour's grade, on everything the day lights (glTerrain.js `mood`): `uWarm`, the gold of a low sun; `uMoon`, how far
 * moonlight has taken the colour out of things and left them blue. What is lit close by or gives off light (the lantern's ground, embers, a glowing cap) keeps its own.
 */
const HOUR = (moon) => `gl_FragColor.rgb *= uWarm;
      float moonlit = dot(gl_FragColor.rgb, vec3(0.3, 0.56, 0.14));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, moonlit * vec3(0.62, 0.95, 1.6), uMoon * ${moon.toFixed(2)} * (1.0 - smoothstep(0.12, 0.5, moonlit)) * (1.0 - smoothstep(0.0, 0.12, max(totalEmissiveRadiance.r, totalEmissiveRadiance.b))));`;
/** Ground out of sight: its colour fades a little (`uFaded`, 0 … 1: the open land) as it sinks towards the background. */
const VEIL = `float faded = uFaded * min(0.5, vVeil * 0.4);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, dot(gl_FragColor.rgb, vec3(0.3, 0.56, 0.14)) * vec3(0.86, 0.96, 1.12), faded);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, uBg, vVeil);`;

/**
 * The lights, worked out only where they tell. three r150 runs its whole shading sum (GGX, half a dozen roots and powers)
 * for every light at every pixel, and the sun's seventeen looks into the shadow map too, though a light that is out, out of
 * reach or behind the surface comes to exactly nothing. The scene always holds five lamps and two suns (glFigures.js keeps
 * a fixed number, so no shader is ever built again), and at most pixels one of the seven does anything. So each light first says
 * whether it tells (`visible`, which three sets and looks at for the shadow alone), and only then is it summed: what is skipped
 * would have added 0, so the picture is the same. These stand in for three's own by name, after its chunks
 * (it calls them from lights_fragment_begin). The surface's own colour is the same for every light, so it is put to their sum
 * once, after the last (`extend`, before lights_fragment_maps). No texture with mipmaps and no derivative is read in here.
 * And what no scene of this game has (a light probe, and with no environment map the mirror of one) is not worked out at all.
 * tests/glKit.test.js checks three still calls each by these names.
 */
export const LIT_ONLY = `
#if NUM_POINT_LIGHTS > 0
  void lampLight( const in PointLight lamp, const in GeometricContext geometry, out IncidentLight light ) {
    vec3 way = lamp.position - geometry.position;
    light.color = vec3( 0.0 ); light.direction = way;
    light.visible = lamp.color != vec3( 0.0 ) && ( lamp.distance <= 0.0 || dot( way, way ) < lamp.distance * lamp.distance ) && dot( geometry.normal, way ) > 0.0;
    if ( light.visible ) getPointLightInfo( lamp, geometry, light );
  }
  #define getPointLightInfo lampLight
#endif
#if NUM_DIR_LIGHTS > 0
  void sunLight( const in DirectionalLight sun, const in GeometricContext geometry, out IncidentLight light ) {
    light.color = sun.color;
    light.direction = sun.direction;
    light.visible = sun.color != vec3( 0.0 ) && dot( geometry.normal, sun.direction ) > 0.0;
  }
  #define getDirectionalLightInfo sunLight
#endif
void litDirect( const in IncidentLight directLight, const in GeometricContext geometry, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  if ( directLight.visible ) {
    vec3 irradiance = saturate( dot( geometry.normal, directLight.direction ) ) * directLight.color;
    reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometry.viewDir, geometry.normal, material.specularColor, material.specularF90, material.roughness );
    reflectedLight.directDiffuse += irradiance;
  }
}
#undef RE_Direct
#define RE_Direct litDirect
#define getLightProbeIrradiance( probe, n ) vec3( 0.0 )
#ifndef USE_ENVMAP
  #undef RE_IndirectSpecular
#endif
`;

/**
 * three's plain filter for the sun's shadow (SHADOWMAP_TYPE_PCF) reads the map at seventeen points a texel and half a texel
 * apart; but the map is not smoothed (each read gives the one texel it falls in), so those seventeen are only ever the nine
 * texels round the point, some of them read again and again. Here each is read once and counted as often as three's would have
 * come to it: of the two points half a texel either side of the middle one is still in the middle texel, and which it is says
 * the weights. Each read is a 0 or a 1, so the sum is the same number. A phone pays for each of these reads, and for the
 * unpacking after it, at nearly every pixel of the ground. Only for a shadow whose radius is 1 (they all are).
 */
export const NINE_READS = `
#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF )
  float nineReads( sampler2D shadowMap, vec2 shadowMapSize, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
    float shadow = 1.0;
    shadowCoord.xyz /= shadowCoord.w;
    shadowCoord.z += shadowBias;
    bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
    if ( inFrustum && shadowCoord.z <= 1.0 ) {
      vec2 mid = shadowCoord.xy;
      vec2 texel = 1.0 / shadowMapSize;
      // Which side the half steps leave the middle texel by (stepped as three steps, so a point on the line falls as it did).
      vec2 side = ( floor( ( mid + texel * 0.5 ) * shadowMapSize ) - floor( mid * shadowMapSize ) ) * 2.0 - 1.0;
      vec2 near = side * texel;
      float z = shadowCoord.z;
      shadow = (
        4.0 * texture2DCompare( shadowMap, mid, z ) +
        3.0 * ( texture2DCompare( shadowMap, mid + vec2( near.x, 0.0 ), z ) + texture2DCompare( shadowMap, mid + vec2( 0.0, near.y ), z ) ) +
        2.0 * texture2DCompare( shadowMap, mid + near, z ) +
        texture2DCompare( shadowMap, mid - vec2( near.x, 0.0 ), z ) +
        texture2DCompare( shadowMap, mid - vec2( 0.0, near.y ), z ) +
        texture2DCompare( shadowMap, mid + vec2( near.x, - near.y ), z ) +
        texture2DCompare( shadowMap, mid + vec2( - near.x, near.y ), z ) +
        texture2DCompare( shadowMap, mid - near, z )
      ) * ( 1.0 / 17.0 );
    }
    return shadow;
  }
  #define getShadow nineReads
#endif
`;

let materialId = 0;
/**
 * Adds to a standard material's shaders. Every material here takes the
 * per-instance `aVeil`: how far the finished colour is mixed towards the
 * background (remembered ground, and unknown ground fading out).
 *
 * Where each addition goes (three.js r150's chunks): `vBegin` after
 * begin_vertex, `vColor` after color_vertex; `fColor` after color_fragment
 * (set `diffuseColor`), `fRoughness` after roughnessmap_fragment (set
 * `roughnessFactor`), `fNormal` after normal_fragment_maps (set `normal`, in
 * view space), `fEmissive` after emissivemap_fragment (add to
 * `totalEmissiveRadiance`), `fLight` after lights_fragment_end (add to
 * `reflectedLight`, so it is lit and tone-mapped like the rest). Anything a
 * later addition needs from an earlier one is declared at `main`'s scope in
 * the earlier one. `fLast` is after encodings_fragment: the colour as it reaches the screen (set `gl_FragColor`).
 * `moon`: how far moonlight takes its colour (HOUR).
 * tests/glKit.test.js checks every hook lands.
 */
export function extend(mat, uniforms, { vDecl = '', vBegin = '', vColor = '', vProject = null, fDecl = '', fColor = '', fRoughness = '', fMetalness = '', fNormal = '', fEmissive = '', fLight = '', fLast = '', glint = null, moon = 0.22 }) {
  const key = `everwake-${materialId++}`;
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    let v = s.vertexShader
      // Only figures supply yzw (idle motion). Other meshes still upload one float per veil.
      .replace('#include <common>', `#include <common>\nattribute vec4 aVeil; varying float vVeil;\n${vDecl}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvVeil = aVeil.x;\n${vBegin}`)
      .replace('#include <color_vertex>', `#include <color_vertex>\n${vColor}`);
    if (vProject) v = v.replace('#include <project_vertex>', vProject);
    s.vertexShader = v;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uBg; uniform float uFaded; uniform vec3 uWarm; uniform float uMoon; varying float vVeil;\n${fDecl}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${fColor}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${fRoughness}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${fMetalness}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${fNormal}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${fEmissive}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LIT_ONLY}`)
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${NINE_READS}`)
      .replace('#include <lights_fragment_maps>', 'reflectedLight.directDiffuse *= BRDF_Lambert( material.diffuseColor );\n#include <lights_fragment_maps>')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${fLight}`)
      .replace('#include <tonemapping_fragment>', `${HOUR(moon)}\n${VEIL}\n#include <tonemapping_fragment>`)
      .replace('#include <encodings_fragment>', `#include <encodings_fragment>\n${fLast}`);
    // `glint`: how much of the sun's mirror glare is kept, and the ceiling it nears (the map can be turned to face the sun).
    // A soft ceiling (x / (1 + x / cap)), not a hard one: a glint keeps its shape and still stays under ACES's clip.
    if (glint) {
      const sum = 'vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;';
      s.fragmentShader = s.fragmentShader.replace(sum, `${sum}\ntotalSpecular *= ${glint[0].toFixed(3)};\ntotalSpecular /= 1.0 + totalSpecular / ${glint[1].toFixed(3)};`);
    }
  };
  return mat;
}

/**
 * Plain geometries merged into one. Each part is `[geometry, colour, leaf, glow]`:
 * a vertex colour, an `aLeaf` flag (the part takes the instance's tint) and an
 * `aGlow` amount (0…1: the part gives off its own light, glFigures.js).
 */
export function merge(parts) {
  const pos = [];
  const nor = [];
  const col = [];
  const leaf = [];
  const glow = [];
  for (const [geo, c, isLeaf, shine = 0] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    // (`tone`: a geometry's own colour by vertex, in place of the part's.)
    const { tone } = g.attributes;
    for (let i = 0; i < g.attributes.position.count; i++) { if (tone) col.push(tone.getX(i), tone.getY(i), tone.getZ(i)); else col.push(c.r, c.g, c.b); leaf.push(isLeaf ? 1 : 0); glow.push(shine); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('aLeaf', new THREE.Float32BufferAttribute(leaf, 1));
  out.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1));
  return out;
}

/**
 * One instanced mesh that is refilled each repaint: `begin`, `add` per
 * instance, `end`. Each pool owns its geometry and attaches its instance attributes
 * directly, so even large morph targets need no second copy. `extras` are further per-instance
 * attributes ({ name: item size }), written through `x[name]` after `add`.
 * `ghost`: a second material drawn with the same instances (glFigures.js
 * uses it for the outline of a figure hidden behind trees or hills).
 * A geometry with morph targets (a model baked in several poses) gives both
 * meshes `morphTargetInfluences`, all 0, for the caller to set: three r150
 * leaves an instanced mesh without them, though it draws them when they are there.
 * The weights are the mesh's, so every instance takes the same pose.
 * `steady`: the pool is refilled often with mostly the same things (the figures, on every repaint): it keeps what it
 * last sent to the GPU, and sends again only what has changed.
 * `sifted`: only some of the instances are drawn: after `end`, and whenever the view has moved on, `show` picks them,
 * in the order they were added (which thing is in front where two meet exactly is then as it was). All of them still
 * throw shadows, from a mesh of their own (`caster`), hidden but while the shadows are drawn (`shadowsOf`). `sway`: how far the
 * material's own shader may move a point sideways, for each unit of the square of its height and of the root of the
 * instance's (glTerrain.js WIND).
 */
export class Pool {
  constructor(scene, geo, mat, { cast = true, extras = {}, ghost = null, order = 0, cap = 8, steady = false, sifted = false, sway = 0 } = {}) {
    this.scene = scene;
    this.geo = geo;
    this.mat = mat;
    this.cast = cast;
    this.ghostMat = ghost;
    this.order = order;
    this.steady = steady;
    this.sent = {};
    this.sifted = sifted;
    this.sway = sway;
    this.sizes = { aVeil: 1, ...extras };
    this.n = 0;
    this.cap = 0;
    this.mesh = null;
    this.ghost = null;
    this.caster = null;
    this.x = {};
    if (sifted) {
      // How wide the geometry is about its upright, and from how low to how high it goes.
      const p = geo.attributes.position;
      let radiusSquared = 0;
      this.low = Infinity; this.high = -Infinity;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        radiusSquared = Math.max(radiusSquared, x * x + z * z);
        this.low = Math.min(this.low, p.getY(i));
        this.high = Math.max(this.high, p.getY(i));
      }
      this.round = Math.sqrt(radiusSquared);
      this.shown = 0;
    }
    this.alloc(cap);
  }

  alloc(cap) {
    const grown = (old, per) => {
      const next = new Float32Array(cap * per);
      if (old) next.set(old.subarray(0, this.n * per));
      return next;
    };
    this.m = grown(this.m, 16);
    this.c = grown(this.c, 3);
    for (const [name, per] of Object.entries(this.sizes)) this.x[name] = grown(this.x[name], per);
    this.cap = cap;
    if (this.sifted) {
      this.wide = grown(this.wide, 1);
      this.picks = new Int32Array(cap);
      this.out = { instanceMatrix: new Float32Array(cap * 16), instanceColor: new Float32Array(cap * 3) };
      for (const [name, per] of Object.entries(this.sizes)) this.out[name] = new Float32Array(cap * per);
    } else this.out = { instanceMatrix: this.m, instanceColor: this.c, ...this.x };
    this.stale = true;
  }

  /** For a pan, retain the previous fill in scratch buffers so the overlap can be copied in its new order. */
  begin(retain = false) {
    if (retain && this.n) {
      const saved = this.saved ??= { x: {} };
      const keep = (previous, array, per) => {
        const count = this.n * per;
        const buffer = previous?.length >= count ? previous : new Float32Array(this.cap * per);
        buffer.set(array.subarray(0, count));
        return buffer;
      };
      saved.m = keep(saved.m, this.m, 16);
      saved.c = keep(saved.c, this.c, 3);
      if (this.sifted) saved.wide = keep(saved.wide, this.wide, 1);
      for (const name in this.sizes) saved.x[name] = keep(saved.x[name], this.x[name], this.sizes[name]);
    }
    this.n = 0;
  }

  /** Append a complete instance by its index before `begin(true)`, including custom attributes. */
  repeat(from) {
    if (this.n === this.cap) this.alloc(this.cap * 2);
    const i = this.n++;
    const saved = this.saved;
    for (let j = 0; j < 16; j++) this.m[i * 16 + j] = saved.m[from * 16 + j];
    for (let j = 0; j < 3; j++) this.c[i * 3 + j] = saved.c[from * 3 + j];
    if (this.sifted) this.wide[i] = saved.wide[from];
    for (const name in this.sizes) {
      const per = this.sizes[name], to = this.x[name], old = saved.x[name];
      for (let j = 0; j < per; j++) to[i * per + j] = old[from * per + j];
    }
    return i;
  }

  /**
   * Place an instance: position, scale, a turn about the upright, colour (linear), veil. Returns its index.
   * `lean` tips it the way it faces (its top moves that far forward for each unit of height; negative: back).
   */
  add(x, y, z, sx, sy, sz, turn, r, g, b, veil, lean = 0) {
    if (this.n === this.cap) this.alloc(this.cap * 2);
    const i = this.n++;
    const m = this.m;
    const o = i * 16;
    const cs = Math.cos(turn);
    const sn = Math.sin(turn);
    m[o] = cs * sx; m[o + 1] = 0; m[o + 2] = -sn * sx; m[o + 3] = 0;
    m[o + 4] = lean * cs * sy; m[o + 5] = sy; m[o + 6] = -lean * sn * sy; m[o + 7] = 0;
    m[o + 8] = sn * sz; m[o + 9] = 0; m[o + 10] = cs * sz; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    this.c[i * 3] = r; this.c[i * 3 + 1] = g; this.c[i * 3 + 2] = b;
    this.x.aVeil[i * this.sizes.aVeil] = veil;
    if (this.sifted) this.wide[i] = Math.max(Math.abs(sx), Math.abs(sz));
    return i;
  }

  end() {
    if (this.stale) {
      for (const old of [this.mesh, this.ghost, this.caster]) if (old) this.scene.remove(old);
      if (this.mesh) this.mesh.dispose();
      this.caster?.dispose();
      const geo = this.geo;
      for (const [name, per] of Object.entries(this.sizes)) {
        geo.setAttribute(name, new THREE.InstancedBufferAttribute(this.out[name], per).setUsage(THREE.DynamicDrawUsage));
      }
      const mesh = new THREE.InstancedMesh(geo, this.mat, this.cap);
      mesh.instanceMatrix = new THREE.InstancedBufferAttribute(this.out.instanceMatrix, 16).setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(this.out.instanceColor, 3).setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = this.cast && !this.sifted;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false; // the cells are already those in view
      mesh.renderOrder = this.order;
      this.scene.add(mesh);
      this.mesh = mesh;
      this.ghost = null;
      if (this.cast && this.sifted) {
        const caster = new THREE.InstancedMesh(geo, this.mat, this.cap);
        caster.instanceMatrix = new THREE.InstancedBufferAttribute(this.m, 16).setUsage(THREE.DynamicDrawUsage);
        caster.castShadow = true;
        caster.frustumCulled = false;
        caster.visible = false;
        this.scene.add(caster);
        this.caster = caster;
      }
      const poses = geo.morphAttributes.position?.length ?? 0;
      if (poses) mesh.morphTargetInfluences = new Array(poses).fill(0);
      if (this.ghostMat) {
        const ghost = new THREE.InstancedMesh(geo, this.ghostMat, this.cap);
        ghost.instanceMatrix = mesh.instanceMatrix;
        ghost.frustumCulled = false;
        ghost.renderOrder = this.order - 1;
        if (poses) ghost.morphTargetInfluences = new Array(poses).fill(0);
        this.scene.add(ghost);
        this.ghost = ghost;
      }
      this.stale = false;
      this.sent = {};
    }
    if (!this.sifted) { this.put(this.n); return; }
    this.shown = 0; // Indices in a new fill need not refer to the same instances.
    if (!this.caster) return;
    this.caster.count = this.n;
    if (this.n) this.send('caster', this.caster.instanceMatrix, 16 * this.n);
  }

  /** Draw the first `n` instances. Only [first, end) needs checking for upload. */
  put(n, first = 0, end = n) {
    const { mesh, ghost } = this;
    mesh.count = n;
    mesh.visible = n > 0;
    if (ghost) { ghost.count = n; ghost.visible = n > 0; }
    if (end <= first) return;
    this.send('instanceMatrix', mesh.instanceMatrix, 16 * end, 16 * first);
    this.send('instanceColor', mesh.instanceColor, 3 * end, 3 * first);
    for (const name in this.sizes) {
      const per = this.sizes[name];
      this.send(name, mesh.geometry.attributes[name], per * end, per * first);
    }
  }

  /** (`sifted`) Draw those of the instances that `sees(x, z, r, y0, y1)` (inSight.js) may be in sight. */
  show(sees) {
    const { m, picks } = this;
    // Between fills a camera move often changes only a few rows, or none.
    // The rest already have the right matrix, colour and custom attributes.
    let n = 0, first = this.shown, end = 0;
    for (let i = 0; i < this.n; i++) {
      const o = i * 16;
      const y = m[o + 13];
      const tall = m[o + 5];
      const lean = m[o + 4] || m[o + 6] ? Math.hypot(m[o + 4], m[o + 6]) * Math.max(Math.abs(this.low), Math.abs(this.high)) : 0;
      const r = this.round * this.wide[i] + lean + (this.sway && this.sway * Math.sqrt(tall) * this.high * this.high);
      if (!sees(m[o + 12], m[o + 14], r, y + this.low * tall, y + this.high * tall)) continue;
      if (n >= this.shown || picks[n] !== i) {
        if (n < first) first = n;
        picks[n] = i;
        end = n + 1;
      }
      n++;
    }
    this.shown = n;
    if (end > first) {
      this.lay('instanceMatrix', m, 16, first, end);
      this.lay('instanceColor', this.c, 3, first, end);
      for (const name in this.sizes) this.lay(name, this.x[name], this.sizes[name], first, end);
    }
    this.put(n, first, end);
  }

  /** (`sifted`) Lay out one attribute of what is shown, as it is in `from`. */
  lay(name, from, per, first = 0, end = this.shown) {
    const to = this.out[name];
    for (let k = first, t = first * per; k < end; k++) { const f = this.picks[k] * per; for (let j = 0; j < per; j++) to[t++] = from[f + j]; }
  }

  /** (`sifted`) An instance's own attribute was changed where it stands (`x[name]`): send it on. */
  resend(name) {
    if (!this.shown) return;
    this.lay(name, this.x[name], this.sizes[name]);
    this.send(name, this.mesh.geometry.attributes[name], this.sizes[name] * this.shown);
  }

  /** Send numbers [start, count) of `attr` to the GPU (`steady`: if they differ from what is there already). */
  send(name, attr, count, start = 0) {
    if (this.steady) {
      const now = attr.array;
      // (Nothing is known of what was not sent yet: NaN is like nothing.)
      const was = this.sent[name] ??= new Float32Array(now.length).fill(NaN);
      while (start < count && was[start] === now[start]) start++;
      if (start === count) return;
      while (count > start + 1 && was[count - 1] === now[count - 1]) count--;
      was.set(now.subarray(start, count), start);
    }
    const range = attr.updateRange;
    // (three puts −1 here once it has sent it: what is still waiting from a fill before this one goes too.)
    if (range.count > 0) {
      start = Math.min(start, range.offset);
      count = Math.max(count, range.offset + range.count);
    }
    range.offset = start;
    range.count = count - start;
    attr.needsUpdate = true;
  }
}

/**
 * Have `renderer` draw the shadows of everything in `pools` that throws one, in sight or not: the sifted pools' casters
 * are there for the shadows' pass, and for nothing else. (To be asked again when a lost context comes back: three's
 * `shadowMap` is then another one.)
 */
export function shadowsOf(renderer, pools, figures = []) {
  const map = renderer.shadowMap;
  const draw = map.render;
  const show = (on) => {
    for (const p of pools) if (p.caster) p.caster.visible = on && p.n > 0;
    for (const p of figures) if (p.caster) p.caster.visible = on && p.n > 0;
  };
  map.render = (...args) => {
    if (!map.needsUpdate && !map.autoUpdate) return;
    show(true);
    try { draw.apply(map, args); } finally { show(false); }
  };
}

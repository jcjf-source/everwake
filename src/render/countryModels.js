/**
 * The models of the countries' creatures (data/enemies/countryTypes.js): what
 * figureModels.js and figurePlace.js need to know of each, kept together here.
 * The models themselves are in the GLB pack: tools/blender/country_creatures.py
 * makes them (the wolves and the white bear from the sculpts of the wolf and
 * bear, the two dead in barrow.py, the others carved in clay).
 *
 *  - `COUNTRY_SCALE`: how large each is drawn (the same numbers as in
 *    country_creatures.py `CREATURES`: change both alike);
 *  - `COUNTRY_TOP`: how tall it then stands (hex sizes; checked by tests/figures.test.js);
 *  - `COUNTRY_IDLE`: what the figure shader adds to its own idle;
 *  - `COUNTRY_STANCES`: its poses (figureModels.js `STANCES` says what the fields are);
 *  - `COUNTRY_BATTLE_STANCES`, `COUNTRY_BLOWS`: what a fight asks of them (figurePlace.js);
 *  - `countryBuilders`: the plain models drawn if the pack is missing.
 */

export const COUNTRY_SCALE = Object.freeze({
  rustantler: 1.22, mirelurk: 1.7, wight: 1.7, cinderling: 1.35, rimewolf: 1.7, gloamcap: 1.65,
  greymane: 2.85, redHart: 1.62, oldSallow: 2.15, barrowKing: 2.4, kilnheart: 2.12, oldWinter: 2.3, paleMoth: 1.75,
});

export const COUNTRY_TOP = Object.freeze({
  rustantler: 1.28, mirelurk: 1.17, wight: 1.29, cinderling: 0.75, rimewolf: 0.81, gloamcap: 1.16,
  greymane: 1.32, redHart: 1.86, oldSallow: 1.87, barrowKing: 1.83, kilnheart: 1.84, oldWinter: 1.73, paleMoth: 1.72,
});

/** (The Pale Moth never lands: it rises and sinks as its wings beat. The others' idles are their own: `sway`.) */
export const COUNTRY_IDLE = Object.freeze({
  ...Object.fromEntries(Object.keys(COUNTRY_SCALE).map((key) => [key, Object.freeze({ breath: 0, hover: 0 })])),
  paleMoth: Object.freeze({ breath: 0, hover: 0.055 }),
});

/** The wolf's own track (figureModels.js `STANCES.wolf`), for the two made from its sculpt. */
const wolfish = (swaySeconds, ease) => Object.freeze({ track: Object.freeze([[-1, 'block'], [-0.5, 'block1'], [0, null], [0.5, 'up1'], [1, 'windup'], [1.5, 'swing1'], [2, 'strike'], [2.5, 'recover'], [3, null]]), wrap: 3, wrapFrom: 1.1, sway: 'sway', swaySeconds, ease });
/**
 * The tracks of everything posed in country_creatures.py: −1 the guard, 0 to 1 drawn up to what it holds while it
 * means to strike, 1 to 2 the blow (`swing1` is at the top of its arc), 2 to 3 back to standing. `armed`: what swings
 * an arm, with a pose half way into its guard and one half way back from the blow (`ARM_POSES`); `whole`: what moves
 * all of a piece (`BODY_POSES`).
 */
const carved = (track, swaySeconds, ease) => Object.freeze({ track: Object.freeze(track), wrap: 3, wrapFrom: 1.1, sway: 'sway', swaySeconds, ease });
const armed = (swaySeconds, ease) => carved([[-1, 'block'], [-0.5, 'block1'], [0, null], [0.55, 'up1'], [1, 'windup'], [1.4, 'swing1'], [2, 'strike'], [2.5, 'recover'], [3, null]], swaySeconds, ease);
// A sword turns through most of a circle. Follow the edge round the arc
// in small turns so that the blade keeps its length between poses.
const sword = (swaySeconds, ease) => carved([
  [-1, 'block'], [-2 / 3, 'block2'], [-1 / 3, 'block1'], [0, null],
  [0.25, 'up1'], [0.5, 'up2'], [0.75, 'up3'], [1, 'windup'],
  [4 / 3, 'swing1'], [5 / 3, 'swing2'], [2, 'strike'], [2.5, 'recover'], [3, null],
], swaySeconds, ease);
const whole = (swaySeconds, ease) => carved([[-1, 'block'], [0, null], [0.55, 'up1'], [1, 'windup'], [1.4, 'swing1'], [2, 'strike'], [3, null]], swaySeconds, ease);
/**
 * The beasts: the Rustantler puts its antlers down and paws before it charges and tosses; the Mirelurk sinks
 * into the mud, or rears with both arms up and brings them down; the wight parries or reaches with a bare hand
 * as it draws back its sword; the Cinderling huddles behind its arms, or throws one back, its jaw open; the Gloamcap
 * hides behind its cap, or leans back and shows its gills.
 * The lords, larger and slower (a lower `ease`): the Barrow King stands with both hands on his sword, then sinks
 * low to swing it; the Kilnheart brings both fists down; Old Sallow swings the near arm over; the Pale Moth beats its
 * wings as it idles, folds them before it to guard, and lifts them to strike.
 * Old Winter is the bear, but rears only half as far (`up2`): it is too large to stand.
 */
export const COUNTRY_STANCES = Object.freeze({
  rustantler: whole(5, 10),
  mirelurk: whole(5.6, 9),
  wight: sword(5.4, 10),
  cinderling: armed(2.6, 12),
  rimewolf: wolfish(3.8, 10),
  gloamcap: whole(4.6, 9),
  greymane: wolfish(5.2, 9),
  redHart: whole(5.8, 8.5),
  oldSallow: armed(7, 7.5),
  barrowKing: sword(6.2, 8),
  kilnheart: armed(4.4, 7.5),
  oldWinter: Object.freeze({ track: Object.freeze([[-1, 'block'], [-0.5, 'block1'], [0, null], [0.5, 'up1'], [1, 'up2'], [2, 'strike'], [2.5, 'recover'], [3, null]]), wrap: 3, wrapFrom: 1.1, sway: 'sway', swaySeconds: 6.4, ease: 7.5 }),
  paleMoth: whole(2.4, 8),
});

const FIGHTS = Object.freeze({ guard: -1, counter: -1, attack: 1, heavy: 1, windUp: 1 });
/** (A roar is a rearing up for those that can; the Pale Moth gathers its light with its wings raised.) */
export const COUNTRY_BATTLE_STANCES = Object.freeze({
  ...Object.fromEntries(Object.keys(COUNTRY_SCALE).map((key) => [key, FIGHTS])),
  cinderling: Object.freeze({ ...FIGHTS, roar: 1 }),
  kilnheart: Object.freeze({ ...FIGHTS, roar: 1 }),
  oldWinter: Object.freeze({ ...FIGHTS, roar: 1 }),
  paleMoth: Object.freeze({ ...FIGHTS, channel: 1 }),
});
export const COUNTRY_BLOWS = Object.freeze(Object.fromEntries(Object.keys(COUNTRY_SCALE).map((key) => [key, Object.freeze({ stance: 2, lunge: 0.45 })])));

const PI = Math.PI;

/**
 * The plain models drawn if the pack is missing: a few solids each, with the pack's colours, size and outline.
 * `kit`: figureModels.js's own (`part`, `C` and the solids), and its wolf (`canine`).
 */
export function countryBuilders({ part, C, ico, box, cyl, cone, octa, canine }) {
  const pair = (make) => [-1, 1].flatMap((s) => make(s));

  function stag({ coat, dark, horn, leaves = null, k = 1 }) {
    const out = [
      part(ico(0.27, 0.11, 0.085, -0.04, 0.43, 0), coat),
      part(ico(0.12, 0.12, 0.09, 0.1, 0.43, 0), coat),
      part(cyl(0.05, 0.085, 0.27, 0.21, 0.57, 0, { rz: -0.4 }), dark),
      part(ico(0.055, 0.045, 0.04, 0.288, 0.688, 0), coat),
      part(cone(0.032, 0.14, 0.36, 0.655, 0, { seg: 5, rz: -PI / 2 - 0.35 }), coat),
    ];
    for (const x of [-0.21, 0.12]) out.push(...pair((s) => [part(cyl(0.032, 0.016, 0.38, x, 0.19, s * 0.06, { seg: 5 }), dark)]));
    out.push(...pair((s) => [
      part(cyl(0.011, 0.018, 0.2 * k, 0.25, 0.79, s * (0.02 + 0.06 * k), { seg: 5, rx: s * 0.75 }), horn),
      part(cyl(0.005, 0.011, 0.2, 0.25, 0.93, s * (0.06 + 0.1 * k), { seg: 5, rx: s * 0.15 }), horn),
      part(cone(0.011, 0.14, 0.31, 0.79, s * 0.07, { seg: 5, rz: -0.9 }), horn),
      part(cone(0.011, 0.13, 0.29, 0.89, s * (0.05 + 0.09 * k), { seg: 5, rz: -0.6 }), horn),
      part(ico(0.01, 0.01, 0.008, 0.318, 0.697, s * 0.034), C(255, 190, 90), 0.9),
    ]));
    if (leaves) for (let i = 0; i < 26; i++) {
      const s = i % 2 ? 1 : -1;
      out.push(part(octa(0.028, 0.03, 0.01, 0.25 + 0.09 * Math.sin(i * 2.3), 0.79 + 0.2 * ((i * 0.37) % 1), s * (0.05 + 0.2 * ((i * 0.61) % 1)), { tz: i }), leaves[i % leaves.length], 0.9));
    }
    return out;
  }

  /** A hump or a giant of moss: `tall` for the lord. */
  function bog(tall) {
    const moss = C(98, 122, 52);
    const mud = C(72, 58, 44);
    const eye = C(240, 232, 96);
    if (!tall) {
      return [
        part(ico(0.26, 0.24, 0.23, -0.08, 0.2, 0, 1), moss),
        part(ico(0.16, 0.13, 0.15, -0.12, 0.34, 0, 1), moss),
        part(ico(0.13, 0.11, 0.14, 0.15, 0.25, 0, 1), moss),
        part(cyl(0.32, 0.35, 0.05, -0.04, 0.025, 0, { seg: 11 }), mud),
        ...pair((s) => [
          part(ico(0.022, 0.025, 0.026, 0.26, 0.292, s * 0.056), eye, 1),
          part(cyl(0.055, 0.07, 0.24, 0.07, 0.27, s * 0.24, { seg: 6, rx: s * 1.3 }), moss),
          part(cyl(0.045, 0.045, 0.26, 0.2, 0.17, s * 0.3, { seg: 6, rz: 0.75 }), mud),
          part(ico(0.07, 0.04, 0.06, 0.33, 0.05, s * 0.275), mud),
        ]),
        ...[0, 1, 2].map((i) => part(cyl(0.011, 0.011, 0.05, -0.16 + i * 0.05, 0.6 + (i % 2) * 0.06, i * 0.05 - 0.05, { seg: 5 }), C(94, 58, 36))),
        ...[0, 1, 2].map((i) => part(cyl(0.004, 0.005, 0.2, -0.16 + i * 0.05, 0.5, i * 0.05 - 0.05, { seg: 4 }), C(152, 144, 78))),
      ];
    }
    const leaf = C(142, 160, 74);
    const out = [
      part(ico(0.17, 0.17, 0.19, -0.04, 0.38, 0, 1), moss),
      part(ico(0.14, 0.12, 0.15, 0, 0.24, 0, 1), mud),
      part(ico(0.075, 0.07, 0.072, 0.15, 0.42, 0, 1), moss),
      part(cyl(0.028, 0.05, 0.32, -0.14, 0.62, 0, { seg: 6 }), C(104, 88, 68)),
      part(ico(0.22, 0.09, 0.24, -0.14, 0.78, 0, 1), leaf),
      ...pair((s) => [
        part(ico(0.013, 0.013, 0.014, 0.21, 0.436, s * 0.029), C(255, 208, 92), 1),
        part(cyl(0.06, 0.055, 0.22, 0.02, 0.36, s * 0.235, { seg: 6, rx: s * 0.45 }), moss),
        part(cyl(0.05, 0.06, 0.2, 0.09, 0.19, s * 0.265, { seg: 6, rz: 0.55 }), mud),
        part(cyl(0.08, 0.085, 0.2, 0, 0.1, s * 0.11, { seg: 7 }), mud),
      ]),
    ];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 2 * PI;
      out.push(part(cone(0.02, 0.34, -0.14 + Math.cos(a) * 0.2, 0.58, Math.sin(a) * 0.22, { seg: 4, rx: PI }), leaf));
    }
    return out;
  }

  /** The two swordsmen at rest as in barrow.py, even if the pack could not be read. */
  function dead(king) {
    const steel = king ? C(92, 101, 118) : C(88, 122, 125);
    const iron = king ? C(60, 64, 78) : C(54, 78, 82);
    const cloth = king ? C(136, 34, 46) : C(114, 142, 143);
    const rim = king ? C(224, 174, 85) : C(165, 133, 82);
    const bone = C(221, 216, 190);
    const glow = C(72, 247, 233);
    const shadow = C(14, 20, 25);
    const x = king ? 0.02 : 0.07;
    const y = king ? 0.61 : 0.585;
    const out = [
      part(cyl(0.098, 0.068, 0.2, 0, 0.44, 0, { rz: king ? 0 : -0.22 }).scale(1, 1, 1.24), iron),
      part(cyl(0.074, 0.12, 0.12, 0, 0.285, 0), steel),
      part(cyl(0.09, 0.09, 0.035, 0, 0.346, 0), rim),
      part(cone(0.049, 0.16, 0.098, 0.235, 0, { rx: PI }), cloth),
      part(ico(0.058, 0.067, 0.061, x, y, 0, 1), bone),
      part(ico(0.04, 0.026, 0.06, x + 0.029, y, 0), shadow),
      part(box(0.031, 0.01, 0.055, x + 0.044, y - 0.035, 0), shadow),
      part(ico(0.035, 0.016, 0.035, x + 0.033, y - 0.023, 0), bone),
      part(ico(0.064, 0.058, 0.066, x - 0.005, y + 0.035, 0, 1), steel),
      part(cyl(0.073, 0.072, 0.022, x, y + 0.03, 0, { seg: 10 }), rim),
      part(ico(0.12, 0.065, king ? 0.19 : 0.136, -0.025, y - 0.088, 0, 1), king ? C(98, 77, 66) : C(156, 178, 176)),
    ];
    // Join elbows to hands and knees to boots in the standing pose.
    const link = ([a, b, c], [u, v, w], r, colour) => {
      const dx = u - a; const dy = v - b; const dz = w - c;
      const rod = cyl(r, r, Math.hypot(dx, dy, dz), 0, 0, 0, { seg: 6 });
      rod.rotateZ(-Math.atan2(Math.hypot(dx, dz), dy)).rotateY(-Math.atan2(dz, dx));
      out.push(part(rod.translate(a + dx / 2, b + dy / 2, c + dz / 2), colour));
    };
    const grip = king ? [0.21, 0.464, 0.03] : [0.16, 0.315, -0.137];
    for (const s of [-1, 1]) {
      const bare = !king && s > 0;
      const elbow = king ? [0.092, 0.415, s * 0.155] : [0.042, 0.386, s * 0.15];
      const hand = bare ? [0.195, 0.304, 0.18] : king && s < 0 ? [0.202, 0.525, 0.027] : grip;
      const knee = [0.068 + s * 0.042, 0.174, s * 0.085];
      const foot = [s * 0.072, 0.038, s * 0.103];
      link([0, 0.51, s * 0.13], elbow, 0.03, iron);
      link(elbow, hand, bare ? 0.014 : 0.033, bare ? bone : steel);
      link([0, 0.3, s * 0.058], knee, 0.043, iron);
      link(knee, foot, bare ? 0.017 : 0.035, bare ? bone : steel);
      out.push(
        part(octa(0.011, 0.009, 0.015, x + 0.064, y, s * 0.022), glow, 1),
        part(ico(0.079, 0.058, 0.072, 0, y - 0.094, s * 0.13), steel),
        part(octa(0.023, 0.033, 0.019, 0.055, y - 0.094, s * 0.16), rim),
        part(ico(0.037, 0.032, 0.033, ...hand), bare ? bone : iron),
        part(octa(0.045, 0.056, 0.044, ...knee), rim),
        part(cyl(0.032, 0.04, 0.052, 0, 0.026, foot[2], { seg: 7 }).scale(1.6, 1, 1).translate(foot[0] + 0.017, 0, 0), iron),
      );
      if (!king) out.push(
        part(cone(0.038, 0.19, 0.014, 0.677, s * 0.075, { seg: 4, rx: s * 0.29, rz: 0.56 }), iron),
        part(cone(0.029, 0.18, -0.003, 0.655, s * 0.076, { seg: 4, rx: s * 0.35, rz: 0.94 }), steel),
      );
    }
    if (king) {
      out.push(part(cyl(0.13, 0.21, 0.48, 0, 0, 0).scale(0.31, 1, 1).rotateZ(-0.43).translate(-0.161, 0.31, 0), cloth));
      out.push(part(cone(0.053, 0.139, 0.093, 0.493, 0, { rx: PI, rz: 0.32 }), C(166, 170, 170)));
      for (let i = 0; i < 8; i++) {
        const a = i * PI / 4;
        out.push(part(cone(0.026, i % 2 ? 0.064 : 0.122, x + 0.056 * Math.cos(a), i % 2 ? 0.67 : 0.699, 0.056 * Math.sin(a), { seg: 4 }), rim));
      }
      out.push(part(octa(0.014, 0.022, 0.013, 0.095, 0.652, 0), glow, 0.7));
    } else {
      for (let i = -2; i <= 2; i++) out.push(part(cone(0.052, 0.416 + 0.06 * (i % 2), -0.193, 0.316, i * 0.043, { seg: 4, rz: 2.39 + i * 0.07 }), cloth));
    }
    // Make the sword point down at the origin, then turn the whole hilt and blade together.
    const swordPart = (g, colour, light = 0) => part(g.rotateZ(king ? 0.14 : 1.08).rotateY(king ? -0.38 : -0.58).translate(...grip), colour, light);
    const length = king ? 0.415 : 0.315;
    out.push(
      swordPart(cyl(0.012, 0.012, 0.17, 0, 0.031, 0), iron),
      swordPart(box(king ? 0.19 : 0.145, 0.025, 0.028, 0, -0.053, 0), rim),
      swordPart(cyl(king ? 0.036 : 0.026, 0.014, length * 0.84, 0, -0.053 - length * 0.42, 0, { seg: 4 }).scale(1, 1, 0.32), C(166, 190, 195)),
      swordPart(cyl(0.014, 0, length * 0.16, 0, -0.053 - length * 0.92, 0, { seg: 4 }).scale(1, 1, 0.32), C(211, 226, 228)),
      swordPart(octa(0.006, length * 0.28, 0.015, 0, -0.053 - length * 0.36, 0), glow, 0.8),
    );
    return out;
  }

  function cinderling() {
    const slag = C(62, 56, 58);
    const fire = C(250, 96, 24);
    const gold = C(255, 190, 80);
    const out = [
      part(ico(0.12, 0.11, 0.12, -0.02, 0.23, 0, 1), fire, 1),
      part(ico(0.09, 0.07, 0.09, 0.09, 0.31, 0, 1), fire, 1),
      part(box(0.02, 0.03, 0.11, 0.17, 0.27, 0), gold, 1),
      ...pair((s) => [
        part(ico(0.016, 0.013, 0.02, 0.178, 0.325, s * 0.042), gold, 1),
        part(cyl(0.035, 0.032, 0.2, 0.05, 0.18, s * 0.17, { seg: 5, rz: 0.6 }), fire, 1),
        part(ico(0.052, 0.045, 0.05, 0.11, 0.08, s * 0.19), slag),
        part(ico(0.05, 0.05, 0.045, 0, 0.1, s * 0.09), slag),
        part(ico(0.06, 0.025, 0.045, 0.01, 0.026, s * 0.1), slag),
      ]),
    ];
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4;
      const y = 1 - ((i + 0.5) / 22) * 1.7;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      if (Math.cos(a) * r > 0.8) continue;
      out.push(part(ico(0.036, 0.03, 0.036, -0.01 + Math.cos(a) * r * 0.125, 0.255 + y * 0.11, Math.sin(a) * r * 0.125), slag));
    }
    for (const [x, h] of [[0.02, 0.12], [-0.05, 0.17], [-0.1, 0.12]]) out.push(part(cone(0.026, h, x - 0.03, 0.34 + h / 2, 0, { seg: 4, rz: 0.4 }), gold, 1));
    return out;
  }

  function gloamcap() {
    const stalk = C(196, 186, 204);
    const glow = C(120, 246, 220);
    const out = [
      part(cyl(0.065, 0.1, 0.3, -0.01, 0.31, 0, { seg: 8 }), stalk),
      part(cone(0.31, 0.22, 0, 0.56, 0, { seg: 14 }), C(78, 52, 128)),
      part(cyl(0.31, 0.1, 0.03, 0, 0.44, 0, { seg: 14 }), glow, 0.9),
      ...pair((s) => [
        part(ico(0.018, 0.027, 0.018, 0.066, 0.352, s * 0.031), C(16, 12, 24)),
        part(ico(0.009, 0.013, 0.009, 0.08, 0.35, s * 0.031), glow, 1),
        part(cyl(0.05, 0.05, 0.16, 0, 0.1, s * 0.075, { seg: 6 }), stalk),
        part(ico(0.08, 0.03, 0.06, 0.01, 0.028, s * 0.095), C(92, 76, 108)),
        part(cyl(0.02, 0.018, 0.18, 0.04, 0.25, s * 0.13, { seg: 5, rz: 0.5 }), stalk),
      ]),
    ];
    for (let i = 0; i < 9; i++) { const a = i * 2.4; const r = 0.08 + 0.022 * i; out.push(part(ico(0.03, 0.014, 0.03, Math.cos(a) * r, 0.672 - r * 0.72, Math.sin(a) * r), glow, 1)); }
    return out;
  }

  function kilnheart() {
    const brick = C(128, 66, 48);
    const iron = C(66, 68, 76);
    const dark = C(36, 36, 42);
    const fire = C(255, 130, 40);
    return [
      part(ico(0.24, 0.22, 0.25, -0.02, 0.37, 0, 2), brick),
      part(cyl(0.22, 0.21, 0.03, -0.02, 0.205, 0, { seg: 14 }), iron),
      part(cyl(0.225, 0.235, 0.03, -0.02, 0.49, 0, { seg: 14 }), iron),
      part(cone(0.14, 0.12, -0.02, 0.65, 0, { seg: 12 }), iron),
      part(box(0.08, 0.26, 0.28, 0.215, 0.34, 0), iron),
      part(box(0.02, 0.19, 0.21, 0.25, 0.335, 0), fire, 1),
      ...[-2, -1, 0, 1, 2].map((i) => part(box(0.014, 0.21, 0.014, 0.266, 0.335, i * 0.044), dark)),
      part(box(0.05, 0.065, 0.22, 0.21, 0.5, 0), dark),
      ...pair((s) => [
        part(box(0.014, 0.018, 0.06, 0.238, 0.5, s * 0.052), C(255, 236, 160), 1),
        part(cyl(0.045, 0.052, 0.28, -0.14, 0.64, s * 0.135, { seg: 8, rz: 0.28 }), iron),
        part(cyl(0.04, 0.04, 0.02, -0.18, 0.775, s * 0.135, { seg: 8, rz: 0.28 }), fire, 1),
        part(cone(0.026, 0.08, -0.19, 0.82, s * 0.135, { seg: 4 }), fire, 1),
        part(ico(0.098, 0.07, 0.085, 0, 0.52, s * 0.25, 1), iron),
        part(cyl(0.048, 0.042, 0.17, -0.01, 0.42, s * 0.29, { seg: 7, rx: -s * 0.35 }), dark),
        part(cyl(0.05, 0.06, 0.16, 0.03, 0.26, s * 0.315, { seg: 7, rz: 0.6 }), brick),
        part(box(0.13, 0.13, 0.13, 0.11, 0.15, s * 0.302), iron),
        part(cyl(0.065, 0.07, 0.16, 0, 0.12, s * 0.125, { seg: 8 }), dark),
        part(box(0.18, 0.05, 0.15, 0.016, 0.027, s * 0.132), dark),
      ]),
    ];
  }

  function oldWinter() {
    const fur = C(222, 228, 232);
    const ice = C(150, 208, 236);
    const out = [
      part(ico(0.34, 0.18, 0.15, -0.08, 0.31, 0, 1), fur),
      part(ico(0.16, 0.14, 0.13, 0.06, 0.39, 0, 1), fur),
      part(ico(0.11, 0.1, 0.1, 0.29, 0.39, 0, 1), fur),
      part(ico(0.06, 0.045, 0.05, 0.375, 0.35, 0), fur),
      part(ico(0.016, 0.014, 0.018, 0.428, 0.36, 0), C(26, 28, 34)),
      part(ico(0.24, 0.04, 0.1, -0.1, 0.48, 0, 1), C(246, 250, 252), 0.08),
      ...pair((s) => [
        part(ico(0.028, 0.03, 0.02, 0.25, 0.48, s * 0.075), fur),
        part(ico(0.015, 0.013, 0.013, 0.36, 0.4, s * 0.04), C(128, 220, 255), 1),
        part(cyl(0.065, 0.055, 0.24, 0.1, 0.12, s * 0.09, { seg: 6 }), fur),
        part(cyl(0.07, 0.055, 0.24, -0.3, 0.12, s * 0.09, { seg: 6 }), fur),
      ]),
    ];
    for (const [x, z, h] of [[0.08, 0, 0.19], [0.03, 0.05, 0.16], [0.01, -0.05, 0.2], [-0.06, 0.02, 0.16], [-0.13, -0.03, 0.14], [-0.2, 0.03, 0.11]]) out.push(part(cone(0.024, h, x - 0.03, 0.48 + h / 2, z, { seg: 5, rz: 0.3 }), ice, 0.3));
    for (let i = 0; i < 8; i++) out.push(part(cone(0.012, 0.09, -0.24 + i * 0.035, 0.13, (i % 2 ? 1 : -1) * 0.08, { seg: 4, rx: PI }), ice, 0.3));
    return out;
  }

  function paleMoth() {
    const fur = C(236, 230, 218);
    const wing = C(214, 222, 212);
    const spot = C(255, 226, 140);
    return [
      part(ico(0.066, 0.08, 0.066, 0, 0.515, 0, 1), fur, 0.15),
      part(ico(0.044, 0.041, 0.046, 0.045, 0.595, 0, 1), fur, 0.2),
      part(cone(0.055, 0.3, -0.055, 0.33, 0, { seg: 7, rx: PI }), C(206, 196, 194), 0.1),
      ...pair((s) => [
        part(ico(0.021, 0.025, 0.02, 0.07, 0.6, s * 0.031), C(26, 20, 44)),
        part(cone(0.018, 0.2, 0.09, 0.72, s * 0.07, { seg: 4, rx: s * 0.45, rz: -0.15 }), C(214, 196, 168), 0.2),
        // (Each wing a flattened solid, swept back from the body.)
        part(octa(0.014, 0.25, 0.27, 0, 0, 0).rotateX(-s * 0.5).rotateY(s * 0.5).translate(-0.12, 0.66, s * 0.21), wing, 0.45),
        part(octa(0.012, 0.22, 0.18, 0, 0, 0).rotateX(s * 0.5).rotateY(s * 0.5).translate(-0.10, 0.36, s * 0.14), wing, 0.4),
        part(ico(0.018, 0.045, 0.04, -0.14, 0.69, s * 0.25), spot, 1),
        part(ico(0.016, 0.032, 0.03, -0.12, 0.34, s * 0.16), spot, 1),
      ]),
    ];
  }

  return {
    rustantler: () => stag({ coat: C(150, 62, 34), dark: C(78, 36, 28), horn: C(112, 74, 56) }),
    redHart: () => stag({ coat: C(122, 24, 22), dark: C(38, 18, 20), horn: C(66, 42, 36), leaves: [C(255, 190, 62), C(255, 122, 34), C(226, 58, 24)], k: 1.5 }),
    mirelurk: () => bog(false),
    oldSallow: () => bog(true),
    wight: () => dead(false),
    barrowKing: () => dead(true),
    cinderling,
    gloamcap,
    kilnheart,
    oldWinter,
    paleMoth,
    rimewolf: () => canine({ coat: C(164, 188, 204), legs: C(96, 122, 146), belly: C(216, 230, 238), eyes: C(120, 226, 255), spines: C(150, 208, 236) }),
    greymane: () => [...canine({ coat: C(126, 129, 133), legs: C(52, 53, 59), belly: C(172, 173, 170), eyes: C(255, 186, 66) }), part(ico(0.11, 0.13, 0.12, 0.14, 0.3, 0, 1), C(190, 190, 184))],
  };
}

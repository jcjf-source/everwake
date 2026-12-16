import { PI, TAU, sin, cos, plus, mix, M, piece, local, tri, quad, loft, box, rod, lump, chip } from './clay.mjs';
import { oak, bark, bronze, lamp } from './timber.mjs';
import { seat } from '../../src/render/cairn/plan.js';

// A separate seated pose. The cloak spreads behind the log and the
// hands rest above the knees, held out to the light.
const leather = 0x533727, boot = 0x382720, shirt = 0x49382a;
function loop(y, rx, rz, z, fold = 0, crease = 0) {
  return Array.from({ length: 24 }, (_, i) => {
    const t = i * TAU / 24;
    const s = 1 + fold * (.57 * cos(t * 7) + .35 * sin(t * 11 + .43));
    return [rx * s * cos(t), y + crease * sin(t), z + rz * s * sin(t)];
  });
}
function body() {
  rod([-.586, .171, -.046], [.586, .171, -.046], .202, .203, 0x59412b, M.x, 13);
  for (const k of [-1, 1]) {
    rod([.585 * k, .171, -.046], [.591 * k, .171, -.046], .179, .178, 0x9b724b, M.x, 13);
    const hip = [.086 * k, .432, 0], knee = [.142 * k, .51, .354], ankle = [.136 * k, .112, .445 + .069 * k];
    rod(hip, knee, .112, .089, shirt, M.cloth, 12);
    lump(knee, .096, .091, .084, shirt, M.cloth, 8, .073);
    rod(knee, ankle, .084, .053, 0x392b26, M.cloth, 9);
    rod(mix(knee, ankle, .366), ankle, .092, .07, boot, M.cloth, 9);
    rod(mix(knee, ankle, .404), mix(knee, ankle, .52), .096, .088, 0x6c4732, M.cloth, 9);
    lump(plus(ankle, [0, -.037, .048]), .079, .073, .131, leather, M.cloth, 9, .086);
  }
  loft([loop(.35, .203, .162, .016), loop(.566, .146, .104, .064), loop(.785, .217, .143, .089), loop(.858, .128, .108, .115)], shirt, M.cloth);
  loft([loop(.486, .179, .16, .042), loop(.562, .179, .14, .047)], leather, M.cloth);
  box([0, .526, .193], .074, .053, .019, bronze, M.metal);
  for (const k of [-1, 1]) {
    const shoulder = [.173 * k, .792, .102], elbow = [.226 * k, .602, .294], hand = [.117 * k, .624 + .031 * k, .56];
    rod(shoulder, elbow, .087, .071, leather, M.cloth, 10);
    lump(elbow, .081, .076, .077, shirt, M.cloth, 9);
    rod(elbow, hand, .074, .046, leather, M.cloth, 10);
    rod(mix(elbow, hand, .344), mix(elbow, hand, .86), .068, .059, 0x795235, M.cloth, 9);
    for (const s of [.36, .78]) rod(mix(elbow, hand, s), mix(elbow, hand, s + .061), .072, .069, 0xac8356, M.metal, 10);
    lump(hand, .054, .046, .082, 0xbb7953, M.cloth, 8, .068);
    lump(plus(hand, [-k * .039, .028, .01]), .021, .024, .043, 0xae6d48, M.cloth, 6, .136);
  }
  lamp(seat.lantern, .823, M.lamp);
  // Field pack, tied bedroll and flask laid against the stump.
  box([-.395, .282, -.27], .312, .461, .278, oak, M.cloth, .04);
  rod([-.612, .544, -.27], [-.179, .544, -.27], .084, .084, 0x88805b, M.cloth, 12);
  for (const x of [-.488, -.295]) {
    rod([x, .544, -.27], [x + .032, .544, -.27], .09, .09, boot, M.cloth, 12);
    box([x, .283, -.411], .035, .414, .024, bark, M.cloth);
  }
  box([-.394, .326, -.443], .065, .058, .03, bronze, M.metal);
}
function cloak() {
  const white = 0xf2ece6;
  const drape = [];
  for (const [y, w, d, z] of [[.092, .423, .256, -.223], [.229, .387, .224, -.163], [.407, .278, .198, -.068], [.618, .226, .179, .021], [.799, .224, .14, .093], [.878, .131, .109, .126]]) {
    const points = loop(y, w, d, z, .123);
    for (const p of points) if (p[2] > z) p[2] = z;
    drape.push(points);
  }
  loft(drape, white, M.coat);
  loft([loop(.746, .262, .189, .074, .076, .053), loop(.819, .237, .172, .099, .076), loop(.91, .143, .118, .141, .167)], white, M.coat);
  // Hood with a turned, overhanging hem around the face.
  const crown = [loop(.847, .134, .119, .131, .089), loop(.936, .151, .157, .121, .031),
  loop(1.081, .161, .169, .127, .034, -.029), loop(1.162, .126, .144, .121, .048, -.018), loop(1.199, .049, .056, .087)];
  loft(crown, white, M.coat);
  let last;
  for (let i = 0; i <= 13; i++) {
    const t = i / 13 * PI;
    const a = [.141 * cos(t), .874 + .172 * sin(t), .236 + .071 * sin(t)];
    const b = [.162 * cos(t), .878 + .202 * sin(t), .227 + .068 * sin(t)];
    const c = [.138 * cos(t), .917 + .176 * sin(t), .167 + .013 * sin(t)];
    if (i > 0) {
      const [e, f, g] = last;
      quad(a, b, f, e, white, M.coat);
      quad(b, c, g, f, white, M.coat);
      tri(e, a, [0, .855, .242], 0x281b18, M.cloth);
    }
    last = [a, b, c];
  }
  lump([0, .922, .254], .078, .084, .032, 0x6e4029, M.cloth, 8, .058);
  chip([0, .94, .287], .021, .027, .028, 0xa76341, M.cloth);
  chip([0, .816, .281], .035, .039, .02, bronze, M.metal);
}
function worn() {
  piece('gear:armor', () => {
    for (const sign of [-1, 1]) for (let j = 0; j < 3; j++) {
      const p = [sign * (.202 + j * .012), .789 - j * .042, .147 + j * .042];
      lump(p, .093, .052, .092, 0xb0a79a, M.metal, 10, .039);
      chip(plus(p, [.086 * sign, 0, .015]), .011, .011, .012, bronze, M.metal);
    }
  });
  piece('gear:staff', () => {
    const a = [-.129, .066, -.444], b = [-.673, 1.234, -.076];
    rod(a, b, .027, .026, oak, M.y, 8);
    rod(mix(a, b, .82), mix(a, b, .961), .036, .034, bronze, M.metal, 8);
    chip(b, .048, .087, .06, 0x8bccd1, M.gem);
  });
  piece('gear:blade', () => {
    const a = [.495, .087, -.365], b = [.321, .817, -.105];
    rod(a, mix(a, b, .79), .041, .064, 0x633c26, M.cloth, 8);
    rod(mix(a, b, .788), b, .031, .027, boot, M.cloth, 8);
    rod([.216, .638, -.148], [.482, .688, -.148], .027, .026, bronze, M.metal, 6);
    chip(b, .04, .043, .037, bronze, M.metal);
  });
  // Put the off-hand equipment down beside the pack. The art describes
  // the occupied slot, while the Armoury keeps the precise item and affixes.
  piece('gear:shield', () => local([.704, .255, -.148], .86, () => {
    rod([0, 0, -.025], [0, 0, .027], .259, .259, 0x777777, M.metal, 18);
    rod([0, 0, .027], [0, 0, .039], .232, .227, 0x504439, M.x, 18);
    for (let i = 0; i < 8; i++) {
      const t = i * PI / 4;
      chip([.192 * cos(t), .192 * sin(t), .043], .013, .013, .01, bronze, M.metal);
    }
    box([0, 0, .043], .328, .035, .016, bronze, M.metal);
    box([0, 0, .043], .035, .328, .016, bronze, M.metal);
    rod([0, 0, .047], [0, 0, .087], .091, .06, 0xbcb7a8, M.metal, 12);
  }));
  piece('gear:case', () => local([.666, .145, -.132], 1.01, () => {
    box([0, 0, 0], .249, .302, .17, leather, M.cloth, .026);
    box([0, .061, .083], .221, .092, .031, 0x77442d, M.cloth, .011);
    box([0, .016, .112], .046, .041, .012, bronze, M.metal);
  }));
  piece('gear:charm', () => {
    rod([0, .813, .296], [0, .735, .255], .009, .007, bronze, M.metal, 6);
    chip([0, .724, .252], .024, .028, .024, 0x99e8c6, M.gem);
  });
}
function wanderer() {
  local(seat.at, seat.yaw, () => {
    piece('wanderer', body);
    piece('look:cloak', cloak);
    worn();
  }, seat.scale);
}

export { wanderer };

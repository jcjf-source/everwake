import {
  TAU, sin, cos, range, pick, plus, mix, tint, vary, arc,
  M, piece, local, tri, quad, box, beam, rod, line, lump, chip,
} from './clay.mjs';
import { sites, plots, tools, at } from '../../src/render/cairn/plan.js';
import { lamp, cask, crate, oak, birch, bark, iron, bronze, grey } from './timber.mjs';
import { tuft, bloom, grass } from './grove.mjs';

function garden() {
  box([0, .117, 0], 2.133, .322, 1.114, 0x443026, M.earth);
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      box([sign * 1.084, .067 + .155 * i, 0], .077, .151, 1.228, vary(oak), M.z, .01);
      box([0, .067 + .155 * i, sign * .568], 2.157, .151, .063, vary(birch), M.x, .01);
    }
    for (const k of [-1, 0, 1]) {
      const h = k === 0 ? .45 : .663;
      box([k * 1.013, h * .5 - .084, sign * .61], .094, h, .081, vary(oak), M.y, .013);
      for (let i = 0; i < 2; i++) chip([k * 1.013, .075 + .16 * i, sign * .652], .019, .023, .016, iron, M.metal);
    }
  }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
    const origin = [(i - 2.5) * .346, .286, (j - 1) * .349];
    const h = range(.225, .415), c = pick([0x589044, 0x778c39, 0x629046, 0x425e31]);
    tuft(origin, .269, h, c, 14);
    for (let k = 0; k < 7; k++) {
      const a = TAU * k / 7, middle = arc(origin, .118, a, h * .72);
      const tip = arc(origin, .216, a, h * range(.57, 1.02));
      const l = arc(middle, .052, a - 1.571), r = arc(middle, .052, a + 1.571);
      const f = vary(c, .29);
      quad(origin, l, tip, middle, f, M.leaf);
      quad(origin, middle, tip, r, tint(f, .76), M.leaf);
    }
    if ((i + j) % 3 === 0) for (let k = 0; k < 4; k++) bloom(arc(origin, .095, k * 1.73, h * .72), .056, pick([0xd8b6d6, 0xffdfae, 0xedcd5c]));
  }
  for (const t of [-1, 1]) {
    rod([t * .736, .217, -.41], [t * .753, 1.043, -.438], .029, .019, oak, M.y, 6);
  }
  beam([-.8, .912, -.43], [.8, .912, -.43], .053, .062, birch);
  for (let i = 0; i < 10; i++) {
    const x = range(-.66, .69);
    const h = range(.35, .957);
    rod([x, .213, -.416], [x, h, -.445], .012, .01, 0x394425, M.leaf, 5);
    for (let j = 0; j < 6; j++) chip([x + range(-.05, .05), h * j / 8 + .138, -.451], .078, .065, .028, pick(grass), M.leaf);
  }
}
function yard() {
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < (3 - i); j++) {
      const x = -.92 + j * .29 + i * .145;
      const z = range(-.033, .034);
      rod([x, .134 + i * .256, z - .493], [x, .134 + i * .256, z + .507], .146, .138, vary(oak, .22), M.z, 11);
      rod([x, .134 + i * .256, z + .501], [x, .134 + i * .256, z + .512], .119, .114, 0xb79060, M.z, 11);
    }
  }
  for (const s of [-1, 1]) {
    beam([-.961, .061, s * .294], [-.595, .822, s * .294], .07, .048, 0x453524);
    box([.583, .047, s * .414], .966, .132, .122, bark, M.x);
  }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) {
    if (i === 3 && k === 1) continue;
    const c = vary(pick(grey), .15);
    const x = -.139 + .616 * j + (i % 2) * .076;
    const z = k * .423 - .135 + range(-.034, .035);
    local([x, .214 + .217 * i, z], range(-.046, .046), () => box([0, 0, 0], .592, .217, .424, c, M.rock, .027));
  }
  crate([-.121, .017, -.587], .39, .118);
  for (let j = 0; j < 15; j++) lump([range(.278, .93), .07, range(.525, .698)], range(.063, .149), .09, .09, pick(grey), M.rock, 5);
}
function desk() {
  for (const k of [-1, 1]) {
    for (const q of [-1, 1]) box([k * .606, .269, .288 * q], .09, .689, .097, oak, M.y, .012);
    beam([k * .625, .294, -.245], [k * .625, .65, .192], .078, .068, oak);
    box([0, .52, k * .288], 1.29, .12, .06, bark, M.x);
  }
  for (let j = 0; j < 4; j++) box([0, .627, (j - 1.5) * .21], 1.468, .075, .209, vary(birch), M.x, .013);
  for (const t of [-1, 1]) {
    const side = t * .357;
    const a = [0, .748, -.163], b = [0, .692, .253];
    const p = [side, .798, -.166], q = [side, .741, .284];
    box([side * .51, .703, .05], .39, .068, .508, 0x642e1e, M.y, .013);
    for (let j = 0; j < 4; j++) {
      const v1 = [0, .064 - (j * .014), 0];
      quad(plus(a, v1), plus(p, v1), plus(q, v1), plus(b, v1), j ? 0xc6a478 : 0xe3ca94, M.cloth);
    }
    for (let j = 0; j < 7; j++) {
      const col = 0x634231;
      const n = mix(plus(a, [0, .072, 0]), plus(b, [0, .072, 0]), .16 + .096 * j);
      const m = mix(plus(p, [0, .072, 0]), plus(q, [0, .072, 0]), .16 + .096 * j);
      rod(mix(n, m, .138), mix(n, m, range(.76, .94)), .005, .005, col, M.y, 4, false);
    }
  }
  lamp([-.532, .78, -.188], .957);
  rod([.479, .666, -.083], [.479, .774, -.083], .094, .071, iron, M.metal, 7);
  const a = [.48, .759, -.092], b = [.67, 1.249, -.102];
  rod(a, b, .009, .006, 0xc8b896, M.cloth, 4);
  for (let j = 0; j < 9; j++) {
    const p = mix(a, b, .21 + .081 * j), q = plus(p, [.021, .055, 0]);
    for (const s of [-1, 1]) tri(p, q, plus(p, [s * .081 * sin(j * .334), .056, .01]), 0xe6d7b2, M.cloth);
  }
  cask([-.326, 0, .646], .218, .424);
}

import { CANDLES } from '../../src/render/sanctuaryScene.js';
function research() {
  piece('tool:raft', () => local(tools.raft, .18, () => {
    for (let j = -2; j <= 2; j++) {
      rod([j * .127, 0, -.617], [j * .127, 0, range(.539, .665)], .068, .068, vary(birch), M.z, 7);
    }
    for (const z of [-.391, .383]) {
      box([0, .056, z], .771, .086, .097, oak, M.x);
      for (const x of [-.256, .252]) box([x, .059, z], .063, .087, .121, 0x59422e, M.cloth);
    }
    rod([-.274, .12, .55], [.172, .132, -.487], .026, .025, bark, M.z, 6);
  }));
  piece('tool:rope', () => local(tools.rope, sites.tent.yaw, () => {
    for (let n = 0; n < 4; n++) {
      const p = Array.from({ length: 15 }, (_, i) => [.123 * cos(i * TAU / 14), .212 * sin(i * TAU / 14), n * .024]);
      line(p, .021, vary(0xc39a64), M.cloth, 5);
    }
    rod([0, .176, 0], [.056, -.335, .067], .019, .018, birch, M.cloth, 6);
    box([0, .176, .041], .181, .076, .143, bark, M.cloth);
  }));
  piece('tool:mask', () => local(tools.mask, sites.armoury.yaw, () => {
    lump([0, 0, 0], .17, .218, .104, 0x9c8f72, M.metal);
    for (const s of [-1, 1]) {
      rod([s * .072, .049, .083], [s * .072, .049, .124], .052, .057, bronze, M.metal, 8);
      rod([s * .072, .049, .121], [s * .072, .049, .13], .043, .043, 0x1b2324, M.gem, 8);
    }
    rod([0, -.076, .096], [0, -.092, .221], .04, .071, iron, M.metal, 8);
  }));
  piece('tool:lantern', () => lamp(tools.lantern, 1.39));
  piece('tool:picks', () => local(tools.picks, sites.armoury.yaw, () => {
    for (const s of [-1, 1]) {
      rod([s * .24, -.465, .16], [-s * .175, .436, s * .05], .028, .036, birch, M.y, 7);
      line([[-s * .497, .254, s * .043], [-s * .185, .433, s * .054], [s * .106, .432, s * .074]], .053, 0x727477, M.metal, 6);
    }
  }));
}
function memorials() {
  for (const [i, c] of Object.keys(CANDLES).entries()) {
    piece('lamp:' + c, () => {
      const angle = (i - 3) * .279;
      const p = at(sites.stone, Math.sin(angle) * .912, .172, Math.cos(angle) * .772);
      local(p, 0, () => {
        rod([0, -.154, 0], [0, .023, 0], .111, .082, 0x52463a, M.rock, 7);
        rod([0, 0, 0], [0, .19, 0], .06, .051, 0xd8c49a, M.cloth, 8);
        chip([0, .251, 0], .051, .098, .052, 0xffffcc, M.heart);
      });
    });
  }
  piece('heart', () => local(sites.armoury.at, sites.armoury.yaw, () => {
    const p = [0, 1.77, 1.254];
    chip(p, .137, .246, .114, 0xffffff, M.heart);
    for (let j = 0; j < 4; j++) {
      const q = k => [.184 * cos(k * 1.571), 1.772 + .29 * sin(k * 1.571), 1.251];
      rod(q(j), q(j + 1), .024, .024, bronze, M.metal, 5);
    }
  }));
}
function projects() {
  for (const [id, fn] of Object.entries({ herbGarden: garden, stoneYard: yard, scribeDesk: desk })) {
    const p = plots[id];
    piece('build:' + id, () => local(p.at, p.yaw, fn));
  }
  research();
  memorials();
}

export { projects };

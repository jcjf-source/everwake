/**
 * The colours of the stone a ruin is built of inside: what each set's walls, posts, sills, piers and standing
 * pieces are tinted with, and which carving of a length of wall or a corner stands where (carvedRuinStone.js), so
 * the walls stand apart from the floor, one ruin from another, and one room from the next.
 * render/interiorRuins.js dresses the building with it. A look only. Pure; unit tested.
 *
 * A tint is multiplied into a model's colours (glFigures.js), in linear light: so it is how much of the lantern's
 * light each of red, green and blue the stone gives back. The carved pieces are cut in a pale neutral stone with
 * their own moss, ivy, soot and paint (which a tint leans but does not hide); the tall sculpted pieces of each set
 * (ruinSets.js) take the same tint whole.
 */

/** The gentle lean each set gives what is not its stone (the gilt inlay of a heart's floor). */
export const SET_TINT = Object.freeze({ ashlar: Object.freeze([0.98, 0.97, 0.86]), cloister: Object.freeze([1.08, 1.07, 1.04]) });

/** The sets of stone, and the parts of a building that are tinted. */
export const STONE_SETS = Object.freeze(['ashlar', 'cloister']);
export const STONE_PARTS = Object.freeze(['course', 'post', 'sill', 'pier', 'column', 'tall', 'pillar', 'arch', 'gate', 'rubble']);
/** The kinds of room a wall may stand in (interiorRuins.js ROOM_KINDS' names, and what is not a chamber). */
export const STONE_ROOMS = Object.freeze(['court', 'crypt', 'store', 'camp', 'chapel', 'guardroom', 'passage', 'hall']);

/**
 * Each set's stone, part by part. Ashlar: rough blocks under lichen: cool, dark, grey-green. Cloister: carved
 * limestone: pale, warm, the colour of cream and honey. Within a set the parts differ: the low courses are the
 * body of the wall, the posts and pillars a paler dressed stone, the tall pieces a little deeper so the caps stand
 * out on them, the arches the palest (a doorway is found by its colour), piers and columns between.
 */
const BASE = Object.freeze({
  ashlar: Object.freeze({
    course: [0.66, 0.79, 0.70], post: [0.76, 0.86, 0.80], sill: [0.86, 0.94, 0.86], pier: [0.66, 0.80, 0.76], column: [0.70, 0.84, 0.80],
    tall: [0.68, 0.89, 0.79], pillar: [0.86, 1.00, 0.96], arch: [0.98, 1.08, 0.98], gate: [1.02, 1.16, 1.14], rubble: [0.56, 0.70, 0.62],
  }),
  cloister: Object.freeze({
    course: [1.24, 1.06, 0.80], post: [1.42, 1.26, 1.00], sill: [1.46, 1.32, 1.08], pier: [1.30, 1.14, 0.90], column: [1.36, 1.20, 0.94],
    tall: [1.30, 1.10, 0.82], pillar: [1.48, 1.30, 1.02], arch: [1.60, 1.44, 1.16], gate: [1.56, 1.50, 1.36], rubble: [1.10, 0.96, 0.74],
  }),
});

/** What each kind of room does to its walls: a crypt is cold and damp, a guardroom sooted by its braziers, a chapel pale under old plaster, a passage dark. */
const ROOM = Object.freeze({
  court: [1.0, 1.05, 0.94],
  crypt: [0.76, 0.90, 1.10],
  store: [1.12, 0.98, 0.80],
  camp: [1.0, 0.88, 0.78],
  chapel: [1.16, 1.10, 1.04],
  guardroom: [0.98, 0.84, 0.76],
  passage: [0.78, 0.80, 0.86],
  hall: [1, 1, 1],
});

/** No channel of a tint goes below or above these: nothing black, nothing blown out. */
export const TINT_MIN = 0.4;
export const TINT_MAX = 1.75;

/** How bright a tint is to the eye (the weights of linear light). */
export const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
/** How warm a tint is: its red over its blue. */
export const warmth = ([r, , b]) => r / b;

const clamp = (v) => Math.max(TINT_MIN, Math.min(TINT_MAX, v));

/**
 * The tint of one piece of a ruin's stone.
 * @param {object} of
 * @param {'ashlar'|'cloister'} of.set the set the ruin is built of
 * @param {string} of.part one of STONE_PARTS
 * @param {string} [of.room] the kind of room it stands in (STONE_ROOMS)
 * @param {boolean} [of.outer] solid ground lies behind it: damper and darker than a wall between two rooms
 * @param {boolean} [of.door] it stands by a doorway: of a paler, dressed stone
 * @param {boolean} [of.heart] it is the heart's: its hall is of the best stone
 * @param {number} [of.wear] 0 … 1, the site's dice for this run of wall: how weathered (dark) or clean (pale)
 * @param {number} [of.hue] 0 … 1, the site's dice for this length: towards rust (0) or towards green-grey (1)
 * @returns {[number, number, number]}
 */
export function stoneTint({ set, part, room = 'hall', outer = false, door = false, heart = false, wear = 0.5, hue = 0.5 }) {
  const base = (BASE[set] ?? BASE.ashlar)[part] ?? BASE.ashlar.course;
  const of = ROOM[room] ?? ROOM.hall;
  // A doorway, a sill and the gate are less their room's than a length of wall is: they are to be found.
  const share = part === 'gate' ? 0.15 : part === 'arch' || part === 'sill' ? 0.4 : door ? 0.6 : 1;
  // Weathering: a run of wall is up to a quarter darker or lighter than its neighbour, and leans to rust or to green.
  const value = (0.76 + 0.48 * wear) * (outer ? 0.92 : 1.04) * (door ? 1.1 : 1) * (heart ? 1.08 : 1);
  const lean = (hue - 0.5) * 0.32;
  const k = [1 - lean, 1 + lean * 0.35, 1 + lean * 0.8];
  return /** @type {[number, number, number]} */ (base.map((v, i) => clamp(v * (1 + (of[i] - 1) * share) * value * k[i])));
}

/** The carvings of a length of wall's low courses (carvedRuinStone.js). */
export const COURSE_KEYS = Object.freeze(['ruinCourse', 'ruinCourseB', 'ruinCourseC', 'ruinCourseMoss', 'ruinCourseIvy', 'ruinCourseSoot', 'ruinCoursePlaster', 'ruinCourseBand', 'ruinCourseDressed']);
const PLAIN = Object.freeze(['ruinCourse', 'ruinCourseB', 'ruinCourseC']);

/**
 * Which carving a length of wall's low courses are: dressed stone by a doorway, a band of red stone round the heart,
 * painted plaster in a chapel, soot in a guardroom and a camp, moss on ashlar and ivy on a cloister (most of all in
 * the court, open to the sky, and in a crypt's damp), and plain weathered blocks between.
 * @param {object} of
 * @param {'ashlar'|'cloister'} of.set
 * @param {string} [of.room] the kind of room (STONE_ROOMS)
 * @param {boolean} [of.door] it ends at a doorway
 * @param {boolean} [of.heart]
 * @param {number} of.roll 0 … 1, the site's dice for this length
 * @param {number} [of.byRun] 0 … 1, the site's dice for its run of wall
 */
export function courseKey({ set, room = 'hall', door = false, heart = false, roll, byRun = roll }) {
  const plain = PLAIN[Math.min(2, Math.floor(roll * 3))];
  const pick = (roll * 7.31) % 1; // (a second throw from the same dice)
  const green = set === 'cloister' ? 'ruinCourseIvy' : 'ruinCourseMoss';
  if (door) return 'ruinCourseDressed';
  if (heart && room === 'chapel') return pick < 0.45 ? 'ruinCoursePlaster' : pick < 0.8 ? 'ruinCourseBand' : plain;
  if (heart) return pick < 0.62 ? 'ruinCourseBand' : pick < 0.8 ? green : plain;
  if (room === 'chapel') return pick < 0.6 ? 'ruinCoursePlaster' : pick < 0.75 ? green : plain;
  if (room === 'guardroom') return pick < 0.6 ? 'ruinCourseSoot' : plain;
  if (room === 'camp') return pick < 0.38 ? 'ruinCourseSoot' : pick < 0.55 ? green : plain;
  if (room === 'store') return byRun < 0.45 ? 'ruinCourseBand' : pick < 0.2 ? green : plain;
  const share = room === 'court' ? 0.66 : room === 'crypt' ? 0.55 : room === 'passage' ? 0.45 : 0.36;
  return pick < share ? green : plain;
}

/** The carvings of the block a wall ends or turns on. */
export const POST_KEYS = Object.freeze(['ruinPost', 'ruinPostMoss', 'ruinPostDoor']);

/** Which carving a corner's block is: a doorway's jamb of dressed stone with a dark band, a mossed one now and then (more on ashlar), or plain. */
export function postKey({ set, door = false, roll }) {
  if (door) return 'ruinPostDoor';
  return roll < (set === 'ashlar' ? 0.45 : 0.2) ? 'ruinPostMoss' : 'ruinPost';
}

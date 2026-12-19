/**
 * What the wonders leave (docs/GAME_DESIGN.md § Wildsongs): pieces made by
 * the land, never rolled, carrying no affixes. A wonder answered after its
 * song is learned and raised (the third answer in that country and on)
 * leaves the next of its country's pieces, in the order listed here, and
 * nothing once they are all given (systems/wonders.js `wonderGift`).
 *
 * Each is a bargain shaped like its wonder's puzzle: a line of its own and
 * a real cost, tuned in the battle lab to stand level with the plain piece
 * of its slot or a little above (never past the best rider). Three carry a
 * `verse` as well: another verse of a fight song, sung in the song's place
 * while the piece is worn (systems/wildsongs.js songBattleRules): never
 * more, only different. Those are plain pieces otherwise.
 *
 * Data only: the fields are described in data/items.js, which joins these
 * lists, freezes and checks them. `wonder` is the country whose wonder
 * leaves it.
 */
export const LANDMADE = [
  // The White Hind: meet her as she turns. Quick once moving, slow to set off.
  { id: 'hindHairCord', name: 'Hind-hair cord', kind: 'charm', wonder: 'emberwood', rules: { attackReach: 1, firstQuick: 2, blockPlus: 1, slowStart: 1 }, about: 'White hair, plaited tight. It is warm, and it never tangles.' },
  // The Bell Below: the teeth close on what hauls the bell.
  { id: 'bellChainMail', name: 'Bell-chain mail', kind: 'armor', wonder: 'drownmoor', defense: 2, battleCards: { brace: 3, holdFast: 1, dodge: 1 }, rules: { guardPlus: 1, blockPlus: 1, thorns: 3, startBleed: 1 }, about: 'Wet links from the chain under the moss. Some of them have teeth.' },
  // The Last Peal: the dead fall into step, slowly.
  { id: 'creakingMail', name: 'Creaking mail', kind: 'armor', wonder: 'barrowdowns', defense: 2, battleCards: { brace: 3, holdFast: 1 }, rules: { guardPlus: 1, blockPlus: 1, startWard: 5, slowStart: 2 }, about: 'Old rings that creak a moment after you move.' },
  { id: 'turnedPealToken', name: 'Turned-peal token', kind: 'charm', wonder: 'barrowdowns', rules: { blockPlus: 1 }, verse: { song: 'barrowdowns', name: 'the turned verse', ranks: [{ guardWard: 2 }, { guardWard: 3, thorns: 2 }] }, about: 'Three notches and a fourth, cut the wrong way round.' },
  // A Fallen Star: across every pane, never turning back.
  { id: 'starGlassBead', name: 'Star-glass bead', kind: 'charm', wonder: 'ashlands', rules: { firstQuick: 3, blockPlus: 1, slowStart: 1 }, about: 'Black glass with something beating in it. It will not go back the way it came.' },
  { id: 'cinderShard', name: 'Cinder shard', kind: 'offhand', wonder: 'ashlands', defense: 1, battleCards: { spark: 1 }, rules: { guardPlus: 2 }, verse: { song: 'ashlands', name: 'the ember verse', ranks: [{ startFocus: 3, spellHush: 1 }, { startFocus: 5, spellHush: 2 }] }, about: 'A splinter of the star, still warm. It hums when you breathe out.' },
  { id: 'panedJerkin', name: 'Glass-paned jerkin', kind: 'armor', wonder: 'ashlands', defense: 2, battleCards: { brace: 3, holdFast: 1, dodge: 1 }, rules: { guardPlus: 1 }, verse: { song: 'ashlands', name: 'the long verse', ranks: [{ firstQuick: 2 }, { firstQuick: 3, draw: 1 }] }, about: 'Leather sewn over thin black panes. They tick as they cool.' },
  // The Second Tracks: the one behind you keeps what you had.
  { id: 'twoTrackBuckler', name: 'Two-track buckler', kind: 'offhand', wonder: 'palereach', defense: 1, battleCards: { bash: 1, brace: 1 }, rules: { guardPlus: 2, keepMore: 1, slowStart: 1 }, about: 'Its rim shows two sets of prints, one a step behind the other.' },
  // The Night Garden: the caps light, and everything sees them.
  { id: 'capLantern', name: 'Cap-light lantern', kind: 'offhand', wonder: 'gloamwood', defense: 1, battleCards: { brand: 1, veil: 1 }, rules: { guardPlus: 2, glowStart: 2, startFocus: 2, loudMore: 1 }, about: 'A ring of caps grown round a stick. They light when you are still.' },
];

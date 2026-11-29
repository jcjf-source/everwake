/**
 * Lore fragments (W12; design: docs/EXPLORATION_REWORK.md §9.3). Gameplay
 * data only: an event's `lore` effect records a fragment for good
 * (`game.progress.lore`, kept through death; systems/leads.js), the
 * journal and the sanctuary show what has been read (ui/leadText.js).
 *
 * The premise: the shrines were built by an order that put the land to
 * sleep. The sleep is ending: that is the Wake, and it stirs wherever
 * people walk. Years ago an expedition company went to find out why.
 * Their camps, wrecks and notes are scattered across the Wilds, thicker
 * towards the place they were heading. None of them came back.
 *
 * A fragment has an `id`, its `number` (1–10, the order they make sense
 * in; they can be found in any order), a `title` and its `text`. Where
 * each is found: unique site events (data/events/*.js) and lead sites
 * (data/leads.js, data/events/lead.js). The tenth, `setPiece`, belongs to
 * the set piece in the Deep Frontier (W13 onwards) and can't be found yet.
 */

export const LORE = Object.freeze([
  {
    id: 'wrenJournal',
    number: 1,
    title: 'Wren Hale’s journal',
    text: 'Fourth week out. The captain says the old stones are failing one by one and that is why the country is the way it is. The men say it was always like this. I am to scout ahead, write down the way, and come back. I intend to.',
  },
  {
    id: 'companyLedger',
    number: 2,
    title: 'The Corran Company ledger',
    text: 'Forty names, and against each one a wage, a kit and a share. The last line is the destination, written in the captain’s hand: “Where the order went last.” Someone has since crossed out every name but one.',
  },
  {
    id: 'orderVow',
    number: 3,
    title: 'The wardens’ vow',
    text: 'We are the wardens of the long sleep. Each stone is a stitch, and we are the thread. Three rings we keep, and a word for each. While one of us keeps watch, what walks here walks unseen.',
  },
  {
    id: 'tornPage',
    number: 4,
    title: 'The torn page',
    text: 'I have kept a count. On the days we marched together the ground was bad by noon. On the days I went ahead alone it was quiet until dusk. I showed the captain my tally. She said a scout sees what he walks into and calls it a pattern, and tore this out of my hands.',
  },
  {
    id: 'cacheManifest',
    number: 5,
    title: 'The cache manifest',
    text: 'Left here: salt, rope, oil, two crates of shot. Left for whoever comes after us, because we will not be back this way. The captain has decided. We go on, all of us together, whatever Hale’s numbers say.',
  },
  {
    id: 'keepersRecord',
    number: 6,
    title: 'The keeper’s record',
    text: 'How it was done: not with a blade or a fire. The first of us went in past the third ring and sang, and did not come back, and the land lay down. We who keep the outer stones have never heard the song. We are told it has not stopped.',
  },
  {
    id: 'captainsLog',
    number: 7,
    title: 'Captain Corran’s log',
    text: 'The barges are lost and half the company with them. The water stood up. I will not write down what was in it. Hale has gone ahead alone, against orders. I am too tired to be angry. I hope he finds it before we do.',
  },
  {
    id: 'wrensLastCamp',
    number: 8,
    title: 'Wren Hale’s last entry',
    text: 'I have seen it. There is no singing. There is a hollow in the ground, and something lying in it that is not the land, only under it. I do not think it sleeps the way they meant it to. I am going down.',
  },
  {
    id: 'hollowMouth',
    number: 9,
    title: 'The hollow mouth',
    text: 'Cut into the rock in the old marks, worn almost smooth, and under them, later, in a plainer hand: the last of us did not die. They went down to keep the song, and the stone kept them. Whoever reads this is above them. Walk softly.',
  },
  {
    id: 'theHeart',
    number: 10,
    title: 'The heart of the land',
    text: 'At the centre, at last, the reason the land has slept.',
    setPiece: true,
  },
].map((d) => Object.freeze(d)));

export const LORE_IDS = Object.freeze(LORE.map((d) => d.id));
const BY_ID = Object.freeze(Object.fromEntries(LORE.map((d) => [d.id, d])));

/** The fragment `id`, or null. */
export const loreDef = (id) => (typeof id === 'string' && Object.hasOwn(BY_ID, id) ? BY_ID[id] : null);

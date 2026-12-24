/** The Leviathan comes up once a tide, on the first cast-off after the third
 * chain. It is a sight of the last fight rather than a fight to win: it holds
 * for a few turns, never takes the last of the hull, and dives. Breaking its
 * first phase leaves a scar that counts at the red eye.
 *
 * `ship.surfaced` is the only record: absent until it has been met, then
 * 'dived' or 'scarred'. A new tide begins without it (fleet.js season). */
export const SURFACING={id:'shadow',chains:3,rank:4,turns:4,scar:10};
// A round under the older station rules does about two thirds of a card turn's work.
const ROUNDS=6;

/** Is it waiting for this cast-off? Only off a safe berth, so that whatever is
 * left of the ship has a dock right behind it, and never on top of a convoy. */
export const surfaces=(s,secure)=>s.chains>=SURFACING.chains && !s.finished && !s.surfaced && !s.convoy && secure;

/** The turns it holds for in the fight under way, or 0 in any other. */
export const holdOf=s=>s.quarry!==SURFACING.id?0:s.bells?SURFACING.turns:ROUNDS;

/** The hull of the Leviathan at the red eye, less the scar. */
export const scarred=(s,type,hp)=>type==='abyss' && s.surfaced==='scarred'?Math.round(hp*(1-SURFACING.scar/100)):hp;

/** The depth of hull that has to go for a scar: its first phase of four. */
export const scarAt=maxHp=>Math.floor(maxHp*3/4);

/** What it leaves behind, once it dives or the ship breaks away. */
export function dive(s,b,left) {
  s.surfaced=b.phase>0 || b.hp<=scarAt(b.maxHp)?'scarred':'dived';
  s.crossing=0;
  const mark=s.surfaced==='scarred'?` A plate is gone from its flank. It will have ${SURFACING.scar}% less hull at the red eye.`:'';
  return (left?'You break away. The Leviathan goes under without following.':'The Leviathan dives. The water closes over it.')
    +mark+' The dock is still alongside if the hull needs mending.';
}

export const surfacedFits=s=>s.surfaced===undefined ||
  ['dived','scarred'].includes(s.surfaced) && s.chains>=SURFACING.chains;

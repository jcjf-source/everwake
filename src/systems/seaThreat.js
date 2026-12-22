/** Fleet encounters scale with the waters, never with the captain's
 * purchases. The second tide and later voyages continue linearly. */
export function enemyHull(base,rank,boss=false) {
  const depth=Math.min(6,rank);
  const extra=depth*(depth-1);
  return base+rank*10+extra*2+(boss?20+rank*6+extra*3:0);
}

export function enemyGunnery(rank,boss=false) {
  return Math.floor(rank*.9)+Number(boss)+(rank>=3 && boss?1:0);
}

// A new face of the hull or carapace turns towards the ship each round.
// The first accurate harpoon penetrates. A full broadside smashes the
// plating so a following chain shot, mortar or harpoon can hit the gap.
export function armourRating(b) {
  if (!b.rank) return 0;
  return Math.min(9,b.boss?b.rank+b.phase:b.rank-1);
}
export const armour=b=>b.shattered?0:armourRating(b);
export const afterArmour=(b,hit)=>hit?Math.max(1,hit-armour(b)):hit;
export function opensArmour(b,id) {
  if (!armour(b)) return false;
  if (id==='maul') return true;
  return id==='spear'?b.pos+b.facing===b.weak:id==='guns' && b.pos===b.enemy;
}

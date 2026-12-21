/** The sea moves only as the ship covers distance. Each front is
 * continuous over adjacent hexes. Preview and execution sample the
 * same field at the mile on which the ship will reach a given hex. */
export function squallAt(w,h,mile) {
  const beat=mile/60;
  const x=h.q+h.r*.5, y=h.r*.866;
  const a=(w.seedNumber&255)/41;
  const b=((w.seedNumber>>>8)&255)/41;
  return Math.sin(x*.14+y*.07+a-beat)+Math.cos(y*.205-b+beat*.61)
    +.46*Math.sin(x*.34-y*.28+b+beat*.29)>1.02;
}
export function weatherStep(w,s,at,mile,wake) {
  const squall=squallAt(w,at,mile);
  const change=s.quiet ? -(mile%2) : Number(mile%6===0);
  const next=Math.max(0,Math.min(99,wake+change));
  return {wake:next,storm:squall||next>=70};
}
export const patrolRange=(s,wake)=>s.quiet ? Number(wake>=70) : wake>=70 ? 3:1;

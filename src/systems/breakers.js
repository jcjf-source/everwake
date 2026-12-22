/** A breaker comes from the sea, independently of the enemy salvo. The
 * crest is committed before the captain moves. No clocks, no fresh roll
 * after firing, and no knowledge of the captain's next position. */
import { submerged } from './navalIntents.js';

export function breakerForecast(ship,b,roll) {
  // A saved engagement from before the deep seas keeps its old rules.
  if (b.rank==null) return null;
  const close=ship.wake>=70;
  const storm=b.rough;
  if (!b.boss) {
    if (b.rank===0 && !close) return null;
    if (b.rank<2 && !close && b.round%2===1) return null;
    if (b.rank>=2 && b.rank<4 && !storm && !close && (b.round+b.rank)%3===0) return null;
  }
  // The crest starts somewhere on the current hull. A crest just
  // astern can instead be taken on the bow by coming about in place.
  const offset=(roll>>>10)%3-1;
  const lane=b.pos+offset;
  const tide=close?4:ship.wake>=34?2:0;
  const height=5+2*b.rank+tide+Number(storm)*2+(b.boss?3+b.phase:0);
  return {lane,height};
}

export function breakerAt(ship) {
  const b=ship.battle;
  if (!b?.breaker || b.breach || submerged(b)) return null;
  const {lane,height}=b.breaker;
  const station=[b.pos-b.facing,b.pos,b.pos+b.facing].indexOf(lane);
  const riding=station===2 && !ship.damage[2];
  const power=Math.max(2,height-(ship.ranks?.keel??0));
  return {lane,station,riding,power,hit:station<0||riding?0:power};
}

export function breakerText(wave) {
  if(!wave) return '';
  const status=wave.station<0?'Clear':wave.riding?'Bow riding':wave.station===2?'Mend bow or brace':'Meet with bow or brace';
  return 'Breaker · '+(wave.lane+1)+' · '+wave.power+' force · '+status;
}

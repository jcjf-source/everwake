/** A breaker comes from the sea, independently of the enemy salvo. The
 * crest is committed before the captain moves. No clocks, no fresh roll
 * after firing, and no knowledge of the captain's next position. */
import { COAST } from '../data/seaRules.js';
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
  // The pull around a guardian runs the whole width of the channel.
  // Riding over the crest clears it. Away from the crest, only leftover
  // guard can absorb the drag. The force locks in before powder is fired.
  // The Keeper pulls a reef channel dry. A captain can ride the
  // crest or use the sheltered side to offset part of the drag.
  const keeper=b.sea===COAST && b.kind==='kraken';
  const pull=b.kind==='leviathan'?10+2*b.phase+tide:keeper?4+b.phase:
    Math.max(0,Math.ceil((b.rank-1)/2))+(b.rank>=3?b.phase:0);
  const drag=b.boss?pull+Math.max(0,b.round-10):0;
  return {lane,height,drag};
}

export function breakerAt(ship) {
  const b=ship.battle;
  if (!b?.breaker || b.breach || submerged(b)) return null;
  const {lane,height}=b.breaker;
  const station=[b.pos-b.facing,b.pos,b.pos+b.facing].indexOf(lane);
  const riding=station===2 && !ship.damage[2];
  const power=Math.max(2,height-(ship.ranks?.keel??0));
  const drag=riding?0:b.breaker.drag??0;
  return {lane,station,riding,power,hit:station<0||riding?0:power,drag};
}

export function breakerText(wave) {
  if(!wave) return '';
  const status=wave.station<0?(wave.drag?'Brace for drag':'Clear'):wave.riding?'Ride · +1 crew next · −8 Wake':
    wave.station===2?'Mend bow or brace':'Meet with bow or brace';
  const force=wave.power+(wave.drag?' + '+wave.drag+' drag':' force');
  return 'Breaker '+(wave.lane+1)+' · '+force+' · '+status;
}

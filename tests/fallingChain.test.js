import test from 'node:test';
import assert from 'node:assert/strict';
import { chainAt, chainForecast, chainText, RESONANCE } from '../src/systems/fallingChain.js';
import { engageFleet, incoming, issue, lanes, helmPreview, maxHull } from '../src/systems/naval.js';
import { boundary } from '../src/systems/navalIntents.js';
import { lastWatch, lastWatchFits } from '../src/systems/lastWatch.js';
import { causeOf, recoveryPlan } from '../src/ui/lastWatch.js';
import { deck } from '../src/ui/navalDeck.js';
import { deckSound } from '../src/ui/navalAudio.js';
import { firePlan } from '../src/render/firing.js';
import { serializeGame } from '../src/systems/persistence.js';
import { launchFixture, issueOrder } from '../tools/sim/shoreFixtures.mjs';

const {world,shipyard,resume}=launchFixture('iron');
const equip=()=>{
  const g=shipyard(6);
  issueOrder(g,'cast');
  const mark=world.chart.marks.find(m=>m.id==='abyss');
  g.ship.at=g.player.position=mark.at;
  g.memory.reveal(mark.at,4);
  issueOrder(g,'mark.abyss');
  return g;
};

test('falling chains start at the third guardian and descend earlier in deep water',()=>{
  for(let rank=0;rank<7;rank++) for(let phase=0;phase<3;phase++) {
    const b={rank,phase,pos:4,kind:rank===6?'leviathan':'queen'};
    assert.equal(chainForecast(b,25),null);
    b.boss=true;
    const available=rank===6 || (rank>=4 && phase>0) || (rank>=2 && phase===2);
    for(let i=0;i<3;i++) {
      const drop=chainForecast(b,i<<20);
      assert.equal(!!drop,available);
      if(drop) assert.deepEqual(drop,{lane:3+i,rang:false});
    }
  }
});

test('the iron survives mist, moves independently of the helm and stops at submergence',()=>{
  const s=equip().ship,b=s.battle;
  b.guard=0;
  b.breaker=null;
  b.interrupted=true;
  b.falling.lane=lanes(b)[0];
  const chain=chainAt(b);
  assert.ok(issue(s,'mist'));
  assert.equal(b.targets.length,0);
  assert.equal(incoming(s).loss,chain.power);
  assert.match(deck(s),/Falling chain/);
  assert.match(chainText(chain),/Chain falls on 3/);
  const before=structuredClone(s);
  assert.equal(helmPreview(s,'right').loss,0);
  assert.deepEqual(s,before);
  assert.ok(issue(s,'right'));
  assert.equal(chainAt(b).lane,chain.lane);
  assert.equal(incoming(s).loss,0);
  assert.match(chainText(chainAt(b)),/Clear/);
  b.hp=boundary(b);
  assert.equal(chainAt(b),null);
  assert.doesNotMatch(deck(s),/Falling chain/);
});

test('only the first audible shot empowers the fall, even after crew reload a gun',()=>{
  const s=equip().ship,b=s.battle;
  b.crew=10;
  b.targets=[b.pos];
  const before=chainAt(b);
  b.muffled=true;
  assert.ok(issue(s,'guns'));
  assert.equal(s.wake,0);
  assert.deepEqual(chainAt(b),before);
  assert.ok(issue(s,'chain'));
  assert.equal(b.targets.length,0);
  const ringing=chainAt(b);
  assert.equal(ringing.power,before.power+RESONANCE);
  assert.match(chainText(ringing),/Ringing/);
  b.used=[];
  assert.ok(issue(s,'guns'));
  assert.deepEqual(chainAt(b),ringing);
  const end=firePlan(s,'end',0);
  assert.deepEqual(end.falling,ringing);
  const cues=[];
  const play=deckSound(s,'end');
  b.guard=200;
  issue(s,'end');
  play({play:(...row)=>cues.push(row)});
  assert.ok(cues.some(([name,,ring])=>name==='seaIron' && ring===1));
  assert.equal(chainAt(b).rang,false);
});

test('guard and station damage agree with the last watch even when all three hazards overlap',()=>{
  const s=equip().ship;
  s.fleet.push(6);
  s.hullId=6;
  s.hull=maxHull(s);
  const b=engageFleet(s,'leviathan',311,6,true);
  b.interrupted=true;
  b.targets=[b.pos];
  b.breaker.lane=b.falling.lane=b.pos;
  const chain=chainAt(b);
  for (let guard=0;guard<85;guard++) {
    b.guard=guard;
    const start=s.hull;
    const {wave,harm,loss}=incoming(s);
    const log=lastWatch(world,s,'end');
    assert.equal(Object.values(log.hits).reduce((a,n)=>a+n,0),loss);
    assert.equal(log.hits.fire,Math.max(0,b.power-guard));
    assert.equal(log.hits.crest,Math.min(wave.hit,Math.max(0,wave.hit+b.power-guard)));
    assert.equal(log.hits.chain,Math.min(chain.hit,harm[1]));
    const copy=structuredClone(s);
    issue(copy,'end');
    assert.equal(start-copy.hull,loss);
    assert.equal(copy.damage[1],harm[1]>0);
  }
  b.guard=b.power+incoming(s).wave.hit;
  b.breaker.drag=0;
  s.hull=1;
  const log=s.lastWatch={...lastWatch(world,s,'end'),sank:true};
  s.losses++;
  assert.ok(lastWatchFits(s));
  assert.match(causeOf(log)[1],/violet/);
  s.ranks.keel=6;
  s.ranks.struts=6;
  assert.equal(recoveryPlan(s,log)[0].tab,'escorts');
  s.carvings[0]=1;
  assert.equal(recoveryPlan(s,log)[0].tab,'prows');
  log.hits.chain=-1;
  assert.equal(lastWatchFits(s),false);
});

test('a falling lane and resonance persist across reload, old saves can finish their current round',()=>{
  const g=equip();
  assert.ok(issue(g.ship,'guns'));
  const snapshot=serializeGame(g);
  const saved=resume(snapshot);
  assert.deepEqual(incoming(saved.ship),incoming(g.ship));
  assert.ok(chainAt(saved.ship.battle).rang);
  for(const bad of [{lane:8,rang:true},{lane:2.5,rang:true},{lane:0,rang:1},{lane:null},7]) {
    const data=structuredClone(snapshot);
    data.zones.drownedReach.ship.battle.falling=bad;
    assert.throws(()=>resume(data));
  }
  delete snapshot.zones.drownedReach.ship.battle.falling;
  const old=resume(snapshot).ship;
  assert.equal(chainAt(old.battle),null);
  old.battle.guard=200;
  issue(old,'end');
  assert.ok(chainAt(old.battle));
});

/** Freeze Reach saves as test fixtures (tests/reachSaves.test.js).
 *
 *   node tools/sim/fleet.mjs everwake --bells --overworld --tune=2 --samples
 *   node tools/sim/reachFixtures.mjs <tag> [folder of samples]
 *
 * Every fixture ever written has to load for good, so nothing here replaces
 * one: a new tag adds a new set beside the old. Two are in the middle of a
 * fight, because that is where a change of rules bites first. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import '../previewReach.js?orders';
import { createTurnSystem } from '../../src/core/game.js';
import { parseSave, serializeGame } from '../../src/systems/persistence.js';
import { resume } from '../../src/bells/encounter.js';
import { example } from '../../src/bells/example.js';
import { battleChoice } from './policy.mjs';

const [tag,from='shots/bells']=process.argv.slice(2);
if(!tag) throw Error('Name the set, for example the date');
const out=new URL('../../tests/fixtures/reach/',import.meta.url);
mkdirSync(out,{recursive:true});
const turns=createTurnSystem();
const act=(game,a)=>{const r=turns.perform(game,a);if(!r.ok) throw Error(r.error??r.reason);};
function volley(game) {
  const {seed,round}=game.ship.battle,{state,rig}=resume(game.ship);
  const plan=example(state,rig);
  act(game,{type:'fleet',id:'bells.play',detail:{seed,round,slots:plan.slots.map(c=>c?.ship??c?.card??null),keep:plan.keep??null}});
}

for(const [name,sample,rounds] of [['early','guardian-1',2],['middle','captain-4',1],['late','leviathan',2],['harbour','final-dock',0]]) {
  const file=new URL(tag+'-'+name+'.json.gz',out);
  if(existsSync(file)) throw Error(file.pathname+' is already frozen');
  const r=parseSave(readFileSync(from+'/'+sample+'.json','utf8'));
  if(!r.ok) throw Error(sample+' '+r.error);
  const {game}=r;
  for(let i=0;i<rounds && game.ship.battle;i++) volley(game);
  for(let turn=game.battle?.turn();game.battle && game.battle.turn()<=turn+rounds-1;) act(game,battleChoice(game,{spend:'free'}));
  if(!!rounds!==!!(game.ship.battle || game.battle)) throw Error(name+' is not in its fight any more');
  game.log.splice(0,Math.max(0,game.log.length-12));
  const text=JSON.stringify(serializeGame(game,{savedAt:'2026-12-24T12:00:00.000Z'}));
  if(!parseSave(text).ok) throw Error(name+' does not load');
  writeFileSync(file,gzipSync(text,{level:9}));
  console.log(name,sample,text.length+' bytes');
}

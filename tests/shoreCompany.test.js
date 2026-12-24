import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_TYPES, ENEMY_TYPE_IDS, validateEnemyType } from '../src/data/enemies.js';
import { COMPANIES } from '../src/data/enemies/shoreTypes.js';
import { REGIONS } from '../src/data/archipelago.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame } from '../src/systems/persistence.js';
import { launchFixture, issueOrder } from '../tools/sim/shoreFixtures.mjs';
import { battleEnemies, briefIntent, describeIntent, inspectEnemy } from '../src/ui/battleText.js';
import { landingTitle } from '../src/ui/landingTitle.js';
import { battleChoice } from '../tools/sim/policy.mjs';

const {resume,shore,world}=launchFixture();
const turns=createTurnSystem();
const tryOrder=(game,id)=>turns.perform(game,{type:'fleet',id}).ok;
const clone=g=>resume(serializeGame(g));

test('eighteen island-only enemies with distinct patterns and no first-land placement',()=>{
  assert.equal(COMPANIES.flat().length,18);
  for(const [sea,row] of COMPANIES.entries()) {
    const sites=REGIONS[sea].flatMap(id=>world.chart.sites[id]);
    for (const type of row) {
      assert.ok(!ENEMY_TYPE_IDS.includes(type.id));
      assert.equal(ENEMY_TYPES[type.id],type);
      assert.ok(Object.isFrozen(type.pattern) && Object.isFrozen(type));
      assert.deepEqual(validateEnemyType(type),[]);
      assert.ok(sites.some(site=>site.foes.includes(type.id)));
    }
    assert.ok(row[2].staged.length>=2);
    assert.deepEqual(sites.at(-1).foes,[row[2].id]);
    assert.ok(sites.filter(site=>site.foes.includes(row[2].id)).length===1);
  }
});

test('guards and all six phase fights reload with their true stats, intentions and party rules',()=>{
  for(let sea=0;sea<6;sea++) for(const index of [1,2,3]) {
    let g=shore(sea,index,sea+1,['shields','hooks','lamps'][sea%3]);
    issueOrder(g,'site.'+index);
    const b=g.battle;
    const foe=b.enemies()[0];
    assert.equal(foe.type,COMPANIES[sea][[0,1,0,2][index]].id);
    assert.equal(foe.maxHealth,world.companies[foe.type].health);
    assert.equal(foe.attack,world.companies[foe.type].attack);
    assert.equal(tryOrder(g,'launch'),false);
    g=clone(g);
    assert.deepEqual(g.battle.serialize(),b.serialize());
    let phase=0;
    for(let i=0;g.battle && index===3 && i<180;i++) {
      const result=turns.perform(g,battleChoice(g,{spend:'free'}));
      assert.ok(result.ok,result.error);
      const current=g.battle?.enemies()[0];
      const next=current && ENEMY_TYPES[foe.type].phases.filter(p=>current.health/current.maxHealth<p.below).length;
      if(next>phase) {
        phase=next;
        g=clone(g);
        const d=ENEMY_TYPES[foe.type];
        const title=landingTitle(g.ship,g.battle);
        assert.equal(title.share,(next+1)/d.staged.length);
        assert.ok(title.label.endsWith(d.staged[next]));
      }
    }
    if(index===3) {
      assert.equal(phase,ENEMY_TYPES[foe.type].phases.length,foe.type);
      assert.equal(g.battle,null);
      assert.ok(!g.ship.raid);
      assert.ok(clone(g));
    }
  }
});

test('Mourning watch reads the last action and describes the actual reply through a reload',()=>{
  for(const index of [2,3]) {
    const g=shore(5,index);
    issueOrder(g,'site.'+index);
    const b=g.battle;
    const foe=b.enemies()[0];
    const {guard,still}=foe.intent.answers;
    assert.match(briefIntent(b,foe),/▸ Wait/);
    assert.ok(describeIntent(b,foe).includes('+'+still.rage+' Rage'));
    assert.ok(turns.perform(g,{type:'battleBasic',kind:'guard'}).ok);
    const copy=clone(g).battle;
    const watched=copy.enemies()[0];
    assert.equal(copy.previewAnswers(watched.id).now,'guard');
    assert.ok(describeIntent(copy,watched).includes('open to +'+guard.open));
    assert.match(briefIntent(copy,watched,true),/▸ Guard · no hit/);
  }
});

test('a tapped captain keeps its tactics; a first-land boss leaves its story out',()=>{
  for(const index of [2,3]) {
    const g=shore(5,index);
    issueOrder(g,'site.'+index);
    for(const row of battleEnemies(g.battle)) {
      const said=inspectEnemy(row);
      assert.ok(said.startsWith(row.name+' '));
      assert.ok(said.endsWith('\n'+ENEMY_TYPES[row.type].behaviour));
    }
  }
  const row={type:'ironKeeper',name:'Iron-keeper',intentText:'will strike · your block meets it'};
  assert.equal(inspectEnemy(row),'Iron-keeper will strike\nYour block meets it');
});

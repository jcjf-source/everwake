import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPANIES } from '../src/data/enemies/shoreTypes.js';
import { REGIONS } from '../src/data/archipelago.js';
import { hexToPixel } from '../src/world/hex.js';
import '../src/render/shoreFigures.js';
import { encounterArt } from '../src/render/enemyArt.js';
import { buildModel } from '../src/render/figureModels.js';
import { LINEUP_PLAYER, lineupHex, lineupTiles, lineupTiltView } from '../src/render/battleArt.js';
import { giantView, onGiant } from '../src/render/giantBattle.js';
import { islandArena } from '../src/render/islandArena.js';
import { BASE_HEX_SIZE as B } from '../src/render/camera.js';
import { project } from '../src/render/tiltView.js';

test('island models sit on their boots and have a matching Canvas fallback and valid buffers',()=>{
  for(const {id,shore} of COMPANIES.flat()) {
    const art=encounterArt(id);
    assert.equal(!!art.captain,shore.role===2);
    assert.equal(typeof art.draw,'function');
    const g=buildModel(id);
    g.computeBoundingBox();
    assert.ok(Math.abs(g.boundingBox.min.y)<1e-5);
    assert.ok(Math.abs(g.boundingBox.max.y-art.top)<1e-5);
    assert.ok(g.index.count>0 && g.index.count<36000);
    const count=g.attributes.position.count;
    assert.ok(g.index.array.every(i=>i<count));
    for(const key of ['position','normal','color','aGlow','aMat']) {
      assert.equal(g.attributes[key].count,count,id+' '+key);
      assert.ok(g.attributes[key].array.every(Number.isFinite));
    }
    g.dispose();
  }
});

const screens=[[1280,800,76,425],[390,844,85,401],[844,390,48,214],[320,568,45,150]];
const foe=lineupHex(0);
const rise=(v,at,h)=>{
  const p=hexToPixel(at,B);
  return project(v,p.x,p.y,v.heightAt(at)+h*B);
};
test('each captain fits on the causeway, stands above the player and takes taps from helm to boots',()=>{
  for(const [i,row] of COMPANIES.entries()) for(const [w,h,top,foot] of screens) {
    const arena=islandArena({shore:REGIONS[i].at(-1),chains:i});
    assert.equal(arena.sea,i);
    const base=lineupTiltView(lineupTiles(1),w,h,88,'rocky',h-foot,top,1);
    const type=row[2].id;
    const v=giantView(base,LINEUP_PLAYER,foe,{type,pose:'idle'},top,foot);
    const head=rise(v,foe,encounterArt(type).top*v.giant.scale);
    const boots=v.toScreen(foe);
    const hero=rise(v,LINEUP_PLAYER,1.12*v.giant.hero);
    assert.ok(head.y>=top-2 && head.x>0 && head.x<w);
    if(h>600) assert.ok((boots.y-head.y)/(foot-hero.y)>5);
    assert.ok(onGiant(v,boots,head.x,head.y+4));
    assert.ok(onGiant(v,boots,boots.x,boots.y-5));
    assert.ok(!onGiant(v,boots,hero.x,hero.y));
    const pillars=arena.backdrop(v,0).figures;
    assert.ok(pillars.every(f=>Number.isFinite(f.x+f.z)));
    assert.equal(pillars.filter(f=>f.light).length,2);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { launchFixture } from '../tools/sim/shoreFixtures.mjs';
import { REGIONS } from '../src/data/archipelago.js';
import { port } from '../src/world/seaChart.js';
import { FOG } from '../src/world/mapMemory.js';
import { islandStatus, shoreTags } from '../src/ui/shore.js';
import { createOutposts } from '../src/render/shoreSites.js';
import { beachCamera, createBeachCamera } from '../src/render/beachCamera.js';
import { createTiltView, makeHeightAt } from '../src/render/tiltView.js';
import { createCamera, initialZoom, centerOnHex } from '../src/render/camera.js';
import { hexToScreen } from '../src/render/gridView.js';
import { buildModel } from '../src/render/figureModels.js';
import { mapFigures } from '../src/render/figurePlace.js';
import { shoreColour, coastFeature } from '../src/render/coastStyle.js';
import { tileFill } from '../src/render/terrainStyle.js';

const {shore,world}=launchFixture();
function disembark(g,id) {
  g.ship.sites=[];
  g.ship.shore=id;
  const {land,water}=port(world,id).landing;
  g.ship.at=water;
  g.player.position=land;
  g.memory.observe(land,g.memory.sight);
  return land;
}

test('each landing fits the hero and mooring, with separate markers over the roofs across six bearings',()=>{
  const g=shore(5,1);
  const out=createOutposts();
  for(const [width,height] of [[320,640],[390,844],[844,390],[1280,800]]) {
    for(let i=0;i<6;i++) for(const id of REGIONS.flat()) {
      const at=disembark(g,id);
      const c=centerOnHex(createCamera({angle:i*Math.PI/3,zoom:initialZoom(width,height)}),at);
      const fit=beachCamera(c,g,{width,height},true);
      const v=createTiltView(fit,width,height,makeHeightAt(world.has,world.tileAt,g.memory,0));
      const lookup=out.prepare(g,{view:v,boat:g.ship,player:at});
      for(const site of world.chart.sites[id]) if(g.memory.isKnown(site.at)) lookup(site.at,0);
      const tags=shoreTags(v,g,hexToScreen,out.height);
      for(const tag of tags) {
        assert.ok(tag.x>=12 && tag.x<=width-12 && tag.y>=12 && tag.y<=height-12,id);
        assert.ok(tags.every(a=>a===tag || Math.hypot(tag.x-a.x,tag.y-a.y)>=24),id);
      }
      for(const point of [at,g.ship.at]) {
        const {x,y}=v.toScreen(point);
        assert.ok(x>12 && x<width-12 && y>40 && y<height-50,id);
      }
    }
  }
});

test('casting off restores the sea zoom and still respects a deliberate zoom in on the island',()=>{
  const g=shore(0,1),screen={width:320,height:640};
  const lens=createBeachCamera();
  const c=createCamera({zoom:1.4});
  disembark(g,'crown');
  const arrival=lens(c,g,screen,true);
  assert.ok(arrival.zoom<c.zoom && arrival.minZoom<c.minZoom);
  g.ship.shore=null;
  const outside=lens(arrival,g,screen,true);
  assert.equal(outside.zoom,c.zoom);
  assert.equal(outside.minZoom,c.minZoom);
  disembark(g,'crown');
  const zoomed={...lens(outside,g,screen,true),zoom:1.8};
  g.ship.shore=null;
  assert.equal(lens(zoomed,g,screen,true).zoom,1.8);
});

test('towers, flags and stores obey fog and cleared state. The traveller can stand inside a tower',()=>{
  const g=shore(5,1),s=g.ship;
  const player=disembark(g,'fleet');
  const sites=world.chart.sites.fleet;
  const view=createTiltView(centerOnHex(createCamera(),player),1280,800);
  const frame={view,player,harbour:true,boat:{aboard:false},tileAt:world.tileAt,cells:sites.map(t=>t.at)};
  const out=createOutposts();
  function draw(st) {
    const scene={...frame,player:g.player.position,fog:{stateAt:()=>st}};
    delete scene.boat;
    return mapFigures({...scene,outpost:out.prepare(g,{...scene,boat:frame.boat})}).figures;
  }
  assert.equal(draw(FOG.UNKNOWN).filter(f=>f.key.startsWith('pier:')).length,0);
  assert.ok(draw(FOG.REMEMBERED).find(f=>f.key==='pier:tower50').veil>0);
  const visible=()=>draw(FOG.VISIBLE).map(f=>f.key);
  assert.ok(visible().includes('pier:stores') && visible().includes('boneMarine'));
  assert.equal(islandStatus(s).meter.text,'Sentries 0/2');
  s.sites.push('fleet.1','fleet.2');
  assert.equal(islandStatus(s).meter.text,'Face captain');
  assert.equal(visible().filter(k=>k==='pier:flag').length,2);
  g.player.position=sites[3].at;
  assert.ok(!visible().some(k=>k.startsWith('pier:tower')));
  g.player.position=player;
  s.sites.push('fleet.0','fleet.3');
  assert.equal(islandStatus(s).meter.text,'Dock secure');
  assert.ok(visible().includes('pier:tower51') && visible().includes('pier:empty'));
});

test('each sea has a distinct map wash and low-cost scenery. Palms stop at the frost line',()=>{
  const sand=REGIONS.map(row=>({island:row[0],terrain:'sand',q:0,r:1,elevation:.1,feature:'palms'}));
  assert.equal(new Set(sand.map(tile=>tileFill(tile))).size,6);
  assert.equal(new Set(sand.map(tile=>shoreColour(tile).join())).size,6);
  assert.equal(coastFeature(sand[0]),'palms');
  assert.equal(coastFeature(sand[2]),null);
  const keys=['flag','cloth','stores','empty','boards',...[1,2,3,5].map(n=>'shore'+n)];
  for(let sea=0;sea<6;sea++) for(const held of [0,1]) keys.push('tower'+sea+held);
  for(const key of keys) {
    const model=buildModel('pier:'+key);
    assert.ok(model.index.count<6000 && model.boundingBox.max.y>0,key);
    assert.ok(model.attributes.position.array.every(Number.isFinite));
    model.dispose();
  }
});

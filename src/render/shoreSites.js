/** Stores, ruins and fortified landings, visible both from water and on
 * foot. Positions are in the same units as the overworld figures. */
import { supplyModel } from './figureModels.js';
import { ENEMY_MODEL_TOP, hexWorld } from './figurePlace.js';
import { BASE_HEX_SIZE as B } from './camera.js';
import { brass, sculpture, ember } from './seaSculpture.js';
import { LIVERIES } from './shoreRegalia.js';
import { shoreTower } from './shoreTowers.js';
import { shoreKey, entrance, ruinModel } from './islandModels.js';
import { lightTower } from './beaconArt.js';
import { burning } from '../world/seaWeather.js';
import { isleModel } from './carvedHarbour.js';
import { isleLook } from '../data/harbourLevels.js';
import { strand } from './shoreLooks.js';
import { shoreStyle } from './coastStyle.js';
import { encounterArt } from './enemyArt.js';
import { flagship, regionOf } from '../data/archipelago.js';
import { nellAboard, stranded } from '../data/wanderers.js';
import { guestKey, guestModel } from './coldLantern.js';
import { hexDistance, hexEquals } from '../world/hex.js';

const patina=brass(0x745045),rope=0xbf9866,oak=0x613c35,pitch=0x281823;
const sides=[-1,1];
function jetty() {
  const g=sculpture(false),p=g.part({scale:.01});
  for(let i=-3;i<=3;i++) p.box([11*i,3,0],[10,6,i%2?64:71],i%3?oak:0x835442);
  for(const a of sides) for(const b of sides) {
    p.beam([38*a,-8,29*b],[38*a,30,29*b],6,pitch);
    p.beam([38*a,20,29*b],[38*a,25,29*b],7,rope);
  }
  return g.finish();
}

function cache(done) {
  const g=sculpture(false),p=g.part({scale:.01});
  p.box([0,5,0],[114,14,68],oak);
  p.box([0,16,0],[91,11,62],pitch);
  p.box([0,33,0],[89,27,61],oak);
  const lid=g.part({scale:.01,at:[0,.51,done?-.32:0]});
  lid.box([0,done?22:0,0],[96,done?55:13,done?15:66],0x87442e);
  if (!done) p.box([0,45,0],[90,5,63],ember(0xffd584));
  for(const a of sides) {
    p.box([29*a,31,0],[11,40,65],patina);
    lid.box([29*a,done?22:0,0],[11,done?58:19,done?18:71],brass(rope));
  }
  p.box([0,36,34],[17,18,8],brass(0xdcab57));
  return g.finish();
}

function standard(secure) {
  const g=sculpture(false),p=g.part({scale:.01});
  const flame=ember(secure?0x8bf4dd:0xff5932);
  p.beam([0,0,0],[0,22,0],30,0x443343,21);
  p.beam([0,12,0],[0,151,0],5,patina,3);
  p.beam([-4,137,0],[58,137,0],4,rope);
  p.spike([0,144,0],[0,174,0],9,flame);
  p.sheet([[4,134,2],[53,134,2],[53,81,14],[28,53,8],[3,83,3]],secure?0x386769:0x721d26);
  p.sheet([[15,101,8],[29,125,5],[44,105,10],[29,79,10]],flame);
  return g.finish();
}

supplyModel('pier:stores',()=>cache(false));
supplyModel('pier:empty',()=>cache(true));
supplyModel('pier:cloth',()=>standard(false));
supplyModel('pier:flag',()=>standard(true));
supplyModel('pier:boards',jetty);
supplyModel('pier:beacon',lightTower);
supplyModel(shoreKey(0,true,true),()=>ruinModel(0,true));
for(const i of [1,2,3,5]) supplyModel('pier:shore'+i,()=>strand(i));
for (let i=0;i<LIVERIES.length;i++) for(const secure of [0,1]) {
  supplyModel('pier:tower'+i+secure,()=>shoreTower(i,!!secure));
}
for (let i=0;i<LIVERIES.length;i++) {
  supplyModel(shoreKey(i,true),()=>ruinModel(i));
  supplyModel(shoreKey(i,false),()=>entrance(i));
  supplyModel(guestKey(i),()=>guestModel(i));
}

const number=h=>h.q*65536+h.r;
function survey(world) {
  const {chart}=world;
  const positions=new Map();
  for(const light of chart.beacons?.lights??[]) positions.set(number(light.land),{light});
  for (const [id,sites] of Object.entries(chart.sites)) {
    for(const site of sites) positions.set(number(site.at),{site,sea:regionOf(id),major:flagship(id),id});
  }
  for(const [id,place] of Object.entries(chart.inland??{})) {
    const sea=regionOf(id);
    positions.set(number(place.at),{site:place,sea,place});
  }
  return positions;
}

// The lighthouse stands back in its hex, as it did in ruins (figurePlace.js).
const TOWER_BACK=.32;

/** Record the actual silhouette height so tags are anchored above
 * the landmark, regardless of map rotation, zoom or the coastal slope. */
export function createOutposts() {
  let chart,positions;
  const peaks=new Map();
  function prepare(game,frame) {
    const {view,player,boat}=frame;
    if(!game.world.chart) return;
    if(chart!==game.world.chart) {
      chart=game.world.chart;
      positions=survey(game.world);
    }
    peaks.clear();
    const hero=player && hexWorld(player);
    const {ship:s}=game;
    const isle=isleLook(s);
    const tower=isle.lighthouse>1 && game.world.landmarks?.find(l=>l.id==='lighthouse').at;
    if(tower && game.memory.isKnown(tower)) {
      const {x,z}=hexWorld(tower);
      frame.beam={x,y:view.heightAt(tower)/B,z:z-TOWER_BACK,level:isle.lighthouse};
    }
    return (h,veil,tile)=>{
      const entry=positions.get(number(h));
      // Lantern Isle's own landmarks stand where the ruins stood.
      const mended=!entry && isleModel(tile?.feature,isle);
      if(mended) {
        const {x,z}=hexWorld(h);
        return [{...mended,x,y:view.heightAt(h)/B,z:z-(tile.feature==='lighthouse'?TOWER_BACK:0),turn:0,lit:1,bright:1,ghost:false,veil}];
      }
      if(!entry && tile?.feature==='palms' && shoreStyle(tile)?.barren) {
        const key='pier:shore'+regionOf(tile.island);
        return player && hexEquals(player,h)?[]:[{key,...hexWorld(h),y:view.heightAt(h)/B,turn:h.q*2.75,lit:1,bright:1,ghost:false,veil}];
      }
      if(!entry) return null;
      if(entry.light) {
        if(!burning(s,entry.light) || player && !boat.aboard && hexEquals(player,h)) return null;
        return [{key:'pier:beacon',...hexWorld(h),y:view.heightAt(h)/B,turn:-.48,lit:1,bright:1.26,ghost:false,veil,
          light:{color:0xffd381,power:3.4,reach:4,y:2.19,pulse:'breathe',byDay:.76}}];
      }
      const {sea,major,site}=entry;
      const {x,z}=hexWorld(h);
      const y=view.heightAt(h)/B;
      const same=player && hexEquals(player,h);
      const near=player && hexDistance(player,h)<=1;
      const done=s.sites.includes(site.id);
      const color=done?0x77ffcc:LIVERIES[sea][3];
      const beacon={color,power:done?2.2:1.8,reach:2.4,y:1.13,pulse:'breathe',byDay:.75};
      const figures=[];
      const add=(key,scale,turn,extra)=>figures.push({key,x,y,z,turn,scale,lit:1,bright:1.13,ghost:false,veil,...extra});
      let height=0;
      if(site.index===0 && stranded(s,entry.id)) {
        // The lamp has gone out. Only the approaching player sheds light.
        const turn=hero && !same?Math.atan2(z-hero.z,hero.x-x):-.95;
        add(guestKey(sea),1.68,turn,{x:x-(same?.62:.29),z:z-.14});
        if(!same) add(done?'pier:empty':'pier:stores',.59,-.42,{x:x+.31,z:z+.21});
        height=1.23;
      } else if(same) {
        // Keep the occupied hex clickable. At a ruin the traveller's
        // lantern is the only light on the boards.
        add('pier:boards',1,-.1,site.ruin?{}:{light:{...beacon,power:.9}});
      } else if(entry.place) {
        const size=near?.61:1.14;
        height=size*(site.ruin && sea===3?2.95:2.6);
        add(shoreKey(sea,site.ruin,nellAboard(s)),size,-.38,site.ruin?{}:{light:{...beacon,y:size,power:2.7}});
      } else if(site.index===3) {
        const target=major?1.44:1;
        const size=near?.62:target;
        height=size*(sea===5?3.25:3.04);
        add('pier:tower'+sea+Number(done),size,-.27+sea*.11,{light:{...beacon,y:1.38*size}});
      } else if(!site.index) {
        height=done?.8:.62;
        add(done?'pier:empty':'pier:stores',.87,-.48,done?{}:{light:{...beacon,color:0xffc666,y:.46}});
      } else if(done || view.size<17 || boat.aboard) {
        height=1.53;
        add(done?'pier:flag':'pier:cloth',.88,-.42,{light:beacon});
      } else {
        const type=site.foes[0];
        const top=encounterArt(type)?.top ?? ENEMY_MODEL_TOP[type] ?? 1;
        const scale=near?.89:1.15;
        height=scale*top;
        add('pier:boards',1,.01);
        add(type,scale,hero?Math.atan2(z-hero.z,hero.x-x):-.88,
          {y:y+.052,light:{...beacon,power:1.28}});
      }
      peaks.set(site.id,height);
      return figures;
    };
  }
  return {prepare,height:site=>peaks.get(site.id)??0};
}

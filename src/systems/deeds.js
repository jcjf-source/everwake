/** The deed on an island with no story place of its own (data/islandDeeds.js): done beside the first sentry, instead of
 * fighting it. Only charts drawn since 2026-12-24 offer one, and never on a captain's first landing or under an oath,
 * which asks for every fight. */
import { DEEDS, deedCost, deedGift } from '../data/islandDeeds.js';
import { STORIES } from '../data/islandStories.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { sworn } from '../data/banners.js';
import { cleared, firstLanding, near } from '../world/seaChart.js';

/** The deed waiting on this island, or null. `terms` is its cost and gain on one line. */
export function deedTask(game) {
  const {ship:s,world:w,player}=game,deed=DEEDS[s?.shore];
  if(!deed || w.generatorVersion<4 || firstLanding(s) || cleared(s,s.shore) || sworn(s)) return null;
  const site=w.chart.sites[s.shore][1];
  if(s.sites.includes(site.id)) return null;
  const cost=deedCost(deed),gift=deedGift(deed);
  return {deed,site,title:STORIES[s.shore].deed,cost,gift,terms:cost+' · '+gift,foe:ENEMY_TYPES[site.foes[0]].name.toLowerCase(),
    nearby:near(site.at,player.position),blocked:player.health<=(deed.cost.health??0)};
}

export function doDeed(game) {
  const {ship:s,player}=game,{deed,site}=deedTask(game);
  player.health-=deed.cost.health??0;
  s.bank+=deed.gift.silver??0;
  if(deed.gift.pearls) s.pearls=(s.pearls??0)+deed.gift.pearls;
  s.sites.push(site.id);
  (s.deeds??=[]).push(s.shore);
  s.note=deed.line;
}

export const deedsFit=(s,w)=>s.deeds===undefined || w.generatorVersion>=4
  && Array.isArray(s.deeds) && new Set(s.deeds).size===s.deeds.length
  && s.deeds.every(id=>typeof id==='string' && Object.hasOwn(DEEDS,id) && s.sites.includes(id+'.1'));

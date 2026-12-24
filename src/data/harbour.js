/** Lantern Isle, building by building. Each has two steps, and each step a
 * service. None of them adds damage or guard, so a captain who sails past
 * is not behind. Nobody lives here: the crew mends it between voyages. */
import { BEACON_RANGE, LAMP_RANGE } from '../world/seaWeather.js';
import { BUILDING_IDS, SLIPWAY_WINS, works } from './harbourLevels.js';

export const BUILDINGS={
  refuge:{name:'Keepers’ cottages',steps:[
    {verb:'Mend the roofs',silver:40,drills:4,chains:1,text:'Change your first mate on any beach.'},
    {verb:'Light the windows',silver:300,pearls:30,drills:8,chains:3,
      text:'Send a second officer ashore. Your first mate stays with the ship.'}]},
  forge:{name:'Workshop',steps:[
    {verb:'Clear the bench',silver:60,chains:1,text:'Open Captain’s deck at sea, once each voyage.'},
    {verb:'Rebuild the forge',silver:360,pearls:30,chains:3,
      text:'Change your deck and fittings at sea whenever the ship is stopped.'}]},
  beacon:{name:'Lighthouse',steps:[
    {verb:'Set the lens',silver:80,chains:1,text:'The three signals of a sea are on your chart when you enter it.'},
    {verb:'Raise the beam',silver:480,pearls:30,chains:4,
      text:'Each fortress burns as a beacon once its guardian has fallen.'}]},
  chart:{name:'Chart room',steps:[
    {verb:'Mend the dome',silver:70,chains:2,
      text:'Call a pilot at sea, once each voyage. Go to your nearest dock with your cargo.'},
    {verb:'Finish the charts',silver:420,pearls:30,chains:4,
      text:'Call a pilot at sea at any time. Go to any secure dock with your cargo.'}]},
  yard:{name:'Shipyard',steps:[
    {verb:'Raise the crane',silver:100,chains:2,text:'Every dock stocks one more repair kit.'},
    {verb:'Open the slipway',silver:520,pearls:30,chains:5,
      text:`Every ship you own counts at least ${SLIPWAY_WINS} wins, for roles, posts and refits.`}]},
};
export const LAMP={name:'The great lamp',verb:'Light the great lamp',silver:500,pearls:100,
  text:`Lit beacons shelter ${LAMP_RANGE} miles of water instead of ${BEACON_RANGE}.`};

/** Drills come from wins and outposts, so what was spent on the cottages is
 * worked out from what stands, as it is for the launch. */
export const harbourDrills=s=>s.harbour?BUILDING_IDS.reduce((n,id)=>
  n+BUILDINGS[id].steps.slice(0,works(s,id)).reduce((sum,step)=>sum+(step.drills??0),0),0):0;

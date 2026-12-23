// Each place has a position, a heading in radians and a scale. The modeller,
// lighting, picking, camera and water all use the same coordinates.
const point=(x,y,z,yaw=0,s=1)=>({at:[x,y,z],yaw,s});
export const designs=[
  {
    id:'steps',name:'Lantern Steps',number:'I',
    short:'A hearth on the old lighthouse stair.',
    story:'The fire is still burning on the landing. Nell has left a place beside it for you.',
    hearth:point(-.42,.78,1.25), eye:[0,2.12,0], width:18.55, tilt:.455,
    sites:{
      beacon:point(.18,2.25,-2.95,.18,.96), chart:point(-4.03,1.63,-1.76,.42,.98),
      forge:point(4.25,1.62,-1.75,-.5,.98), refuge:point(-4.48,.78,1.53,.44,.95),
      yard:point(4.55,.78,1.84,-.48,1.02), boat:point(1.35,.015,5.84,.16,1.5),
    },
    // The last radius measures the island along the camera axis.
    rocks:[[0,0,.76,7.18,4.12], [0,-2.21,1.61,6.06,2.69],[.1,-3.13,2.23,2.24,1.77]],
    pines:[[-5.02,1.63,-2.9,3.83],[-3.1,1.63,-3.78,3.49],[-2.32,1.63,-2.4,2.54],[-5.54,1.63,-2.04,2.34],[-5.72,.78,-1.44,2.93],
      [2.97,1.63,-3.78,4.11],[4.51,1.63,-3.2,3.61],[5.89,.78,-.79,3.19],[-6.08,.78,.34,3.16],[-5.64,.78,-.27,2.63],
      [6.61,.78,.73,2.59],[6.04,.78,.42,1.84],[-6.6,.78,1.05,1.631],[1.672,1.63,-2.36,2.373]],
    docks:[[-2.1,4.3,1.3,3.2,0],[.95,4.13,6.66,1.11,0],[4.71,3.69,2.02,1.82,-.14]],
    banner:[-2.03,1.64,-1,2.2], jetty:[-2.14,.77,4.78],
    ties:[[-.712,.765,4.54],[3.13,.765,4.46]],
  },
  {
    id:'bridge',name:'Chainbridge',number:'II',
    short:'Two sea stacks, one crossing for the crew.',
    story:'When a swell comes through the gap, the old chains hum. You can hear them from a mile offshore.',
    hearth:point(-3.27,1.18,1.3),eye:[0,2.22,.36],width:19.55,tilt:.392,
    sites:{
      beacon:point(-4.36,2.83,-2,.28,1.05),chart:point(4.19,2.66,-2.12,-.4,1.11),
      forge:point(6.164,1.26,.694,-.51,.914),refuge:point(-5.82,1.18,.83,.51,.86),
      yard:point(3.69,.79,3.68,-.28,.893),boat:point(-.46,.015,4.28,-.24,1.55),
    },
    rocks:[[-4.88,-.23,1.16,3.17,3.43],[-4.62,-2.25,2.81,2.63,2.17],[4.91,-.42,1.24,3.3,3.56],[4.48,-2.32,2.64,2.75,2.16],[4.63,3.37,.77,2.48,1.83]],
    pines:[[-6.6,2.83,-2.28,3.4],[-5.32,2.83,-3.36,3.08],[-2.24,1.18,-.91,2.33],[-7.216,1.18,-.702,3.341],
      [2.16,1.26,-.4,2.26],[6.05,2.66,-3.16,3.36],[6.39,2.66,-1.88,3.71],[7.674,1.26,.524,2.76],
      [3.01,2.66,-3.26,3.44],[7.2,1.26,-1.26,3.276],[-6.784,1.18,.346,1.69]],
    docks:[[-4.4,3.24,4.75,1.48,.08],[-2.6,3.94,1.23,2.94,.04],[2.37,4.09,1.06,4.34,-.18],[4.26,4.83,3.37,1.23,0]],
    banner:[2.57,2.65,-1.99,2.36], jetty:[-2.69,.77,4.73],
    ties:[[-2.482,.74,3.494],[2.01,.74,4.263]],
  },
  {
    id:'keel',name:'The Last Keel',number:'III',
    short:'A harbour in the ribs of a wreck.',
    story:'The wreck has been here longer than the stair. Tonight you can hear a kettle singing in the captain’s quarters.',
    hearth:point(.16,1.42,1.28),eye:[.46,2.12,.22],width:20.14,tilt:.435,
    sites:{
      beacon:point(4.61,2.62,-.97,-.36,.88),chart:point(-4.97,2.49,-1.33,.52,.95),
      forge:point(2.1,1.44,-1.26,-.46,.86),refuge:point(-2.21,1.43,-1.08,.29,.97),
      yard:point(-4.75,.77,3.32,.41,.96),boat:point(1.16,.015,5.67,.14,1.59),
    },
    rocks:[[.2,-.92,.65,7.43,3.48],[-4.84,2.96,.72,2.48,1.97],[5.95,1.51,.7,1.89,2.27]],
    pines:[[-6.7,.72,2.62,2.16],[6.24,.7,2.62,2.16],[7.32,.72,1.75,1.74]],
    docks:[[-4.69,3.23,4.1,2.87,0],[-.05,3.8,8.04,1.67,0],[3.75,4.09,1.17,3.12,.14]],
    banner:[-7.314,3.65,-.927,1.922], jetty:[3.93,.77,4.82],
    ties:[[-1.19,.757,4.39],[3.071,.757,4.48]],
  },
];
export function offset({at:[x,y,z],yaw,s},dx,dy,dz) {
  return [x+s*(Math.cos(yaw)*dx+Math.sin(yaw)*dz),y+dy*s,z+s*(Math.cos(yaw)*dz-Math.sin(yaw)*dx)];
}
export const lensHeight=4.03;
for (const plan of designs)plan.sites.fire=plan.hearth;
export const stations={
  beacon:{name:'Lighthouse',nav:'Beacon',look:[0,2.42,0],span:8.15,cost:[4,2,2],
    ruin:'The steps still reach the gallery. A single shard of red glass sits in the frame.',
    work:'Set the lens',effect:'Spot squalls before they reach Gull Rock. Keep the timber on deck dry.',
    done:'The beam reaches the second pillar. The dark lanterns on the quay catch its light in turn.'},
  yard:{name:'Shipyard',nav:'Shipyard',look:[0,1.23,.32],span:7.1,cost:[5,3,0],
    ruin:'The old winch holds its line. The arm above it is split down to the pin.',
    work:'Raise the crane',effect:'Carry a spare repair kit. Save a bar of iron if the winch breaks at Bell Reef.',
    done:'Your crew can lift the Skiff clear of the water. A spare kit waits on the foredeck.'},
  forge:{name:'Workshop',nav:'Workshop',look:[0,1.23,.18],span:6.95,cost:[3,4,0],
    ruin:'Someone wrapped the tools in old sailcloth. The handles are still dry.',
    work:'Rebuild the forge',effect:'Tune Tack to cost one less crew on its first play.',
    done:'A new block runs along the boom. One pair of hands can now do the work of two.'},
  fire:{name:'The hearth',nav:'Hearth',look:[0,.68,0],span:4.69},
  chart:{name:'Chart room',nav:'Charts',look:[0,1.34,0],span:6.85,cost:[3,1,2],
    ruin:'Through a hole in the copper roof you can make out one familiar star.',
    work:'Mend the dome',effect:'Mark a hidden wreck on the next passage and salvage two extra timber.',
    done:'A line of blue ink leads to a wreck beyond the reef. The tide will uncover it at dawn.'},
  refuge:{name:'Keepers’ cottages',nav:'Cottages',look:[.12,1,.38],span:6.65,cost:[4,1,0],
    ruin:'Nell still sleeps in the boat. She has kept the key to this door on a length of twine.',
    work:'Make a home',effect:'Nell joins you at the fire and marks a cache of sea glass on your chart.',
    done:'“I used to leave mine burning in the window for the next one down. I still put it there.”'},
  boat:{name:'Lantern Skiff',nav:'Skiff',look:[0,1,0],span:6.86},
};
export const projects=Object.keys(stations).filter(id=>stations[id].cost);

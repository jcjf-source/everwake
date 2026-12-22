/** The yards' lofting book. Dimensions describe physical structures,
 * never the number of guns that actually fire or damage they can deal.
 * Masts in order from the stern: X, height, half-yard, suit of sails. */
const plans={
  1:{paint:0x14696e,trim:0xd79a43,wood:0x82432a,canvas:0xf5ddb0,hem:0x218879,
    length:98,beam:24,deck:23,stern:7,bow:6,rig:[[-23,155,63,'lateen']],jib:1,device:'kite'},
  2:{paint:0x264466,trim:0xe6a856,wood:0x703727,canvas:0xe6cf9b,hem:0x9f3e29,
    length:107,beam:30,deck:28,stern:12,bow:10,rig:[[-72,127,33,'gaff'],[-8,163,63,'gaff']],jib:1,device:'moon'},
  3:{paint:0x6f2437,trim:0xe8a556,wood:0x7c4026,canvas:0xe4d1af,hem:0xab3531,
    length:111,beam:33,deck:32,stern:14,bow:10,rig:[[-36,183,55,'square'],[49,157,40,'square']],jib:1,device:'bolt'},
  4:{paint:0x233544,trim:0xd19145,wood:0x3c3d48,canvas:0x762233,hem:0xe1a35a,
    length:119,beam:38,deck:37,stern:19,bow:14,rig:[[-79,146,30,'gaff'],[-12,180,48,'square'],[60,149,34,'square']],
    jib:1,device:'cross',iron:true},
  5:{paint:0x0a4b54,trim:0xe4ab56,wood:0x68392a,canvas:0x1a7581,hem:0xedd496,
    length:120,beam:36,deck:35,stern:14,bow:14,rig:[[-81,157,39,'square'],[-8,194,51,'square'],[67,164,39,'square']],
    jib:2,device:'dawn',bright:true},
  6:{paint:0x105953,trim:0xffbc4a,wood:0x423622,canvas:0xffe2a4,hem:0x228579,
    length:123,beam:40,deck:39,stern:20,bow:20,rig:[[-80,172,39,'wing'],[0,196,0,'tower'],[78,172,39,'wing']],
    device:'dawn',bright:true,iron:true},
  corsair:{paint:0x59162c,trim:0xc97129,wood:0x423035,canvas:0x241e2b,hem:0xd4451e,
    length:112,beam:29,deck:24,stern:15,bow:12,rig:[[-16,154,74,'lateen']],device:'eye',jib:2,torn:true},
  raider:{paint:0x582a1e,trim:0xb77234,wood:0x47312b,canvas:0x97402b,hem:0xf2b853,
    length:106,beam:34,deck:31,stern:20,bow:6,rig:[[-46,146,46,'square'],[35,129,35,'gaff']],device:'fork',torn:true},
  ghost:{paint:0x23304c,trim:0x788c9a,wood:0x252236,canvas:0x397785,hem:0x8df4d7,
    length:112,beam:31,deck:31,stern:26,bow:13,rig:[[-76,124,28,'gaff'],[-20,172,43,'square'],[43,144,37,'square']],
    device:'moon',jib:1,torn:true,lantern:0x48facc},
  queen:{paint:0x80202f,trim:0xf4a134,wood:0x713424,canvas:0xac3821,hem:0xefb045,
    length:119,beam:40,deck:30,stern:14,bow:6,rig:[[-28,174,0,'tower'],[70,137,37,'fan']],
    device:'crown',lantern:0xff9129},
  ironclad:{paint:0x402432,trim:0xbb6637,wood:0x30313f,canvas:0x871f16,hem:0x974d27,
    length:122,beam:42,deck:42,stern:6,bow:1,rig:[],iron:true,device:'bolt',lantern:0xff420a},
  admiral:{paint:0x23112e,trim:0xb89669,wood:0x262137,canvas:0x281e3a,hem:0xb995de,
    length:122,beam:36,deck:38,stern:16,bow:14,rig:[[-79,142,38,'square'],[-2,183,51,'square'],[69,153,35,'square']],
    jib:2,device:'cross',lantern:0xb56bff,iron:true},
};

export const RAIDERS=Object.keys(plans).filter(key=>!Number(key));

/** Only changes the shipwright can see warrant rebuilding the mesh. */
export function shipPlan(kind,ship) {
  const id=kind||ship.hullId;
  const hostile=!!kind;
  const p=plans[id];
  const ranks=hostile?{}:ship.ranks??{};
  const slots=hostile?[]:ship.slots??[];
  const rank=field=>ranks[field]??0;
  const refit=hostile?0:ship.refits?.[id]??0;
  const base={1:0,2:2,3:3,4:5,5:5,6:6,corsair:4,raider:3,ironclad:7,admiral:8,queen:4,ghost:5}[id];
  const guns=Math.min(9,base+Math.ceil(rank('guns')/2));
  const point=id===2||rank('point')>0;
  const plated=Math.ceil(rank('keel')/2);
  const silks=rank('silks')>=2;
  const cargo=rank('hold')>0;
  const banner=hostile?null:ship.banner??null;
  const prow=hostile?null:ship.prow??null;
  const carving=prow===null?0:ship.carvings?.[prow]??0;
  const mortar=slots.includes('mortar'),ram=slots.includes('ram');
  const key=[id,refit,guns,point,plated,silks,cargo,banner,prow,carving,mortar,ram].join('/');
  return {...p,id,hostile,key,refit,guns,point,plated,silks,cargo,banner,prow,carving,mortar,ram,
    lantern:p.lantern??0xff9a2d};
}

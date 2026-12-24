/** What the open water itself does in each of the six seas, in the order of
 * seaRules.js (COAST to MOURNING). `noise`: miles sailed per point of Wake at
 * full sail. `hear`: how far a marked patrol hears full sail below 70 Wake.
 * `squall`: how strong the front must be before it rains (lower is wetter).
 * `lightning`: whether a thunderhead can strike. `line` is said on entering,
 * and again on the chart. Plain rows, with nothing worked out on loading, so
 * the public game's bundle leaves them out (audio/seaBed.js reaches this far). */
export const WATERS=[
  {line:'Home water. Patrols hear you at 1 nm.',noise:6,hear:1,squall:1.02,lightning:true},
  {line:'Raiders in the wreckage. Patrols hear you at 2 nm.',noise:6,hear:2,squall:1.02,lightning:true},
  {line:'Sound carries. No lightning, but +1 Wake every 2 nm.',noise:2,hear:1,squall:1.02,lightning:false},
  {line:'Sail into the rain. More squalls here, and they cool the guns.',noise:6,hear:1,squall:.62,lightning:true},
  {line:'Kelp drags at a broken ship. Mend faults or gain 2 Wake a mile in it.',noise:6,hear:1,squall:1.02,lightning:true},
  {line:'Nothing moves but you. No squalls. Patrols hear you at 2 nm.',noise:6,hear:2,squall:Infinity,lightning:true},
];

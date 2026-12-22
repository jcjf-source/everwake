/** Low silhouettes at the waterline. These share the boat's swell and
 * don't move the encounters themselves between sailing orders. */
export function carvedContacts({part,C,box,cyl,ico,torus,beam,sheet}) {
  const timber=C(102,57,31),oak=C(183,111,58),rope=C(255,205,137);
  const dark=C(38,47,60),brass=C(235,159,60),glow=C(251,230,127);
  const rust=C(215,57,29),surf=C(201,245,224),green=C(39,152,131);
  function wreck() {
    const out=[part(box(.73,.24,.54,-.13,.05,0,.16),timber),
      beam([-.3,-.05,.1],[-.58,.96,.16],.065,oak,.04),
      beam([-.69,.61,.14],[.19,.88,0],.033,timber),
      part(sheet([-.43,.69,.1],[.16,.84,0],[-.1,.52,.09],[-.09,.33,.09],[-.34,.43,.11]),rope),
      part(box(.34,.31,.34,.49,.12,-.29,-.27),oak),
      part(box(.37,.055,.37,.49,.2,-.29,-.27),brass)];
    for (const side of [-1,1]) {
      out.push(beam([-.58,.36,.31*side],[.31,0,.35*side],.045,oak));
      for(let i=0;i<4;i++) {
        const x=-.55+i*.23;
        out.push(beam([x,-.08,.25*side],[x-.04,.43-.091*i,.36*side],.05,timber));
      }
    }
    return out;
  }
  function float(bell) {
    const out=[part(cyl(.34,.28,.32,0,.12,0,{seg:10}),bell?brass:timber),
      part(cyl(.42,.42,.085,0,.14,0),bell?dark:rope),
      part(torus(.46,.034,0,.045,0),surf,.15)];
    if (bell) {
      out.push(part(ico(.34,.32,.34,0,.27,0),brass),
        part(cyl(.21,.19,.15,0,.59,0),dark),
        part(cyl(.14,.14,.19,0,.73,0),glow,.95));
      for (const side of [-1,1]) out.push(part(ico(.095,.098,.03,0,.31,side*.325),dark));
    } else {
      out.push(beam([0,.25,0],[0,1.08,0],.03,timber),
        part(sheet([0,1.07,0],[.33,1.02,.08],[.73,.91,.12],[.3,.77,.04],[0,.77,0]),green,.25),
        part(ico(.076,.076,.076,0,1.11,0),glow,.9));
    }
    return out;
  }
  function beast(abyss=false) {
    const hide=abyss?C(71,41,86):C(20,79,93);
    const spine=abyss?C(173,94,184):C(61,174,164);
    const out=[
      part(ico(.61,.24,.34,0,.095,0),hide),
      part(ico(.33,.19,.29,.43,.19,0),spine),
      part(ico(.35,.12,.33,.45,.08,0),hide),
      part(ico(.35,.15,.27,-.5,.035,0),spine),
      part(sheet([-.42,.2,0],[-.5,.74,0],[-.18,.56,0],[.11,.22,0]),hide),
    ];
    for(const side of [-1,1]) {
      out.push(part(ico(.075,.058,.047,.52,.23,.265*side),rust,.92),
        part(ico(.029,.03,.023,.54,.24,.302*side),glow,1),
        part(sheet([.14,.24,.19*side],[-.09,.08,.67*side],[-.34,.02,.23*side]),spine),
        beam([.28,.30,.16*side],[.06,.54,.32*side],.064,rope,.007));
      if (abyss) {
        const a=[-.34,0,.44*side],b=[-.52,.56,.62*side],c=[-.32,.95,.65*side];
        out.push(beam(a,b,.145,hide,.12),beam(b,c,.12,spine,.073),
          beam(c,[-.03,.82,.62*side],.073,spine,.01));
      }
    }
    return out;
  }
  return {
    'coast:wreck':wreck,'coast:bell':()=>float(true),'coast:cask':()=>float(false),
    'coast:stalker':()=>beast(),'coast:monster':()=>beast(true),
  };
}

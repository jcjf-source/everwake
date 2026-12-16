/**
 * Physical coordinates shared by the modeller, camera and moving effects.
 * X runs east, +Y up and +Z downstream, towards the viewer.
 */
const sites = {
  tent: { at: [-5.28, .04, 3.28], yaw: .67, centre: [-4.61, .84, 3.15], zoom: 2.58 },
  workbench: { at: [-4.46, .67, -3.56], yaw: .69, centre: [-3.68, 1.32, -2.87], zoom: 1.73 },
  stone: { at: [-2.05, .04, .27], yaw: .28, centre: [-1.61, 1.15, .37], zoom: 3.02 },
  hearth: { at: [.4, .04, -.23], yaw: 0, centre: [.7, .66, -.17], zoom: 2.3 },
  gate: { at: [1.82, 1.28, -4.95], yaw: -.12, centre: [1.74, 2.78, -4.74], zoom: 1.86 },
  armoury: { at: [5.62, .04, .24], yaw: -.61, centre: [5.33, 1.05, .24], zoom: 1.89 },
};
const seat = { at: [1.773, .125, .014], yaw: -1.103, scale: 1.082, lantern: [.347, .084, .471] };
const lanternAt = at(seat, ...seat.lantern.map(n => n * seat.scale));
const plots = {
  herbGarden: { at: [4.32, .06, 3.93], yaw: -.36, w: 2.24, d: 1.22 },
  stoneYard: { at: [1.53, .06, 4.84], yaw: .26, w: 1.86, d: 1.21 },
  scribeDesk: { at: [-3.46, .055, 5.274], yaw: .41, w: 1.48, d: .88 },
};
const tools = {
  raft: [-.81, -.173, 5.31], rope: at(sites.tent, -.518, .544, 1.014), mask: at(sites.armoury, -1.18, .791, 1.064),
  lantern: at(sites.workbench, -1.711, .768, 1.025), picks: at(sites.armoury, 1.21, .47, 1.13),
};
const marks = {
  home: [2.74, .04, 1.18, 1.92, -.36],
  guard: [-2.88, .04, 1.28, 1.12, .22],
  seal1: [-.18, 1.24, -4.14, 1.35, .21],
  seal2: [3.75, 1.26, -4.33, 1.32, -.34],
  seal3: [3.49, .07, .67, 1.13, -.18],
  warden: [...sites.stone.at, 2.35, sites.stone.yaw],
};
// The water descends two shallow ledges before the long drop.
const riverX = z => -3.46 + .39 * z + .24 * Math.sin(z * 1.46 + .46) + .016 * z * z;
const riverWidth = z => .49 + .065 * Math.sin(z * 3.1 + .4) + .12 * Math.sin(z * .72 - 1) + .16 * Math.exp(-((z - 6.8) ** 2) / .44);
const ease = (a, b, x) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const waterY = z => -.145 - .018 * z + .4 * (1 - ease(-.98, -.68, z)) + .165 * (1 - ease(1.29, 1.53, z));
const ledge = 6.96;
// Local offsets rotate with the building, including the lights and smoke.
function at(site, x, y, z) {
  const a = Math.cos(site.yaw), b = Math.sin(site.yaw);
  return [site.at[0] + x * a + z * b, site.at[1] + y, site.at[2] + z * a - x * b];
}

export { sites, seat, lanternAt, plots, tools, marks, riverX, riverWidth, waterY, ledge, at };

/** Indexed by the peak Wake. Colours are in the stage shaders' display space. */
const skies = [
  { name: 'dawn',  light: [1.02, .97, .92], rim: [1, .72, .38], mist: [.36, .56, .69] },
  { name: 'dusk',  light: [.89, .80, .93], rim: [1, .49, .34], mist: [.36, .39, .62] },
  { name: 'moon',  light: [.60, .77, .98], rim: [.26, .88, 1], mist: [.24, .53, .70] },
  { name: 'rain',  light: [.81, .93, .92], rim: [.91, 1, .64], mist: [.30, .50, .49] },
  { name: 'storm', light: [.79, .81, .96], rim: [1, .35, .18], mist: [.30, .37, .50] },
];

/** A prevailing west wind. Integrate the gusts analytically so particles
 * move with the trees without jumping backwards when a gust dies down.
 * Both values depend only on the scene clock, including after a pause.
 */
function windAt(t, wake) {
  const mean = .43 + .66 * wake;
  const a = .84 * t, b = 1.93 * t, c = 3.41 * t;
  const gust = 1 + .52 * Math.sin(a) + .27 * Math.sin(b) + .13 * Math.sin(c);
  const drift = t + .52 / .84 * (1 - Math.cos(a)) + .27 / 1.93 * (1 - Math.cos(b)) + .13 / 3.41 * (1 - Math.cos(c));
  return { speed: mean * gust, travel: mean * drift };
}

export { skies, windAt };

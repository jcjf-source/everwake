/** Small hand-drawn silhouettes for flat maps and devices without WebGL. */
import { hexToScreen } from './gridView.js';

// Centred in a 40-unit hex. Each layer is a filled outline.
const wood = '#905335', sail = '#f8e3b7', slate = '#263e47', roof = '#b74a31', mint = '#65ad8c';
const quay = [[wood, 'M-17 -7H17V7H-17Z'], ['#dca35d', 'M-15 -6H-11V6H-15ZM-9 -6H-5V6H-9ZM-3 -6H1V6H-3ZM3 -6H7V6H3ZM9 -6H13V6H9Z']];
const layers = {
  quay, pier: quay,
  skiff: [
    [wood, 'M-16 5H16L10 13H-10Z'], [slate, 'M-3 -16H-1V6H-3Z'],
    [sail, 'M-4 -12L-14 3H-4ZM1 -14Q11 -6 12 3L6 1 1 4Z'], [roof, 'M-2 -16L8 -14 -2 -11Z'],
  ],
  lighthouse: [
    [slate, 'M-12 14L-5 7H8L13 14Z'], [sail, 'M-4 -7H4L8 11H-8Z'],
    [roof, 'M-5 -3H5L6 2H-6ZM-7 -12L-2 -18 6 -14Z'],
    [slate, 'M-6 -12H5V-7H7V-5H-7V-7H-6ZM-2 11V7Q0 4 2 7V11Z'],
  ],
  cottages: [[sail, 'M-14 -1H-1V11H-14ZM0 -5H13V7H0Z'], [roof, 'M-16 0L-8 -9 1 0ZM-2 -4L6 -13 15 -4Z'],
    [wood, 'M-10 11V4H-6V11ZM4 7V0H8V7Z']],
  palms: [[wood, 'M-5 14Q-1 2 -4 -6L-1 -6Q3 3 0 14Z'],
    ['#1b694b', 'M-3 -6Q-9 -14 -15 -4L-4 -5Q-13 -3 -10 6L-2 -4Q4 -6 11 4Q9 -9 -3 -6Z'],
    [mint, 'M-3 -6Q-4 -16 6 -15L-1 -6Q9 -15 14 -6Z']],
  coral: [['#f38f69', 'M-3 9L-5 2 -11 0 -13 -8 -10 -8 -8 -3 -4 -3 -4 -12 -1 -12 0 1 5 -2 5 -8 8 -8 8 -4 12 -7 11 -2 3 4 2 9Z']],
  kelp: [['#24634e', 'M-4 8Q-12 -3 -4 -10L-2 4Q5 -2 1 -14Q10 -6 3 8Z']],
  arch: [[sail, 'M-13 12V-9H13V12H6V-3H-6V12Z']],
};
const paths = new Map();

export function drawCoastFeatures(ctx, view, tiles) {
  if (view.size < 9) return;
  const scale = view.size / 20;
  for (const tile of tiles) {
    const id = tile.feature;
    if (!id || !layers[id]) continue;
    if (!paths.has(id)) paths.set(id, layers[id].map(([colour, d]) => [colour, new Path2D(d)]));
    const p = hexToScreen(view, tile);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#142535b0';
    ctx.lineWidth = 1.3;
    for (const [colour, path] of paths.get(id)) {
      ctx.stroke(path);
      ctx.fillStyle = colour;
      ctx.fill(path);
    }
    ctx.restore();
  }
}

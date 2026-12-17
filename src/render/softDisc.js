/** A radial fade in local coordinates, reusable at any screen position and scale. */
export function softGradient(ctx, centre, rim) {
  const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  fill.addColorStop(0, centre);
  fill.addColorStop(1, rim);
  return fill;
}

/** Keep the paint inside a round path on the destination, even if a browser
 * mishandles transparency when copying images between canvases. */
export function drawSoftDisc(ctx, fill, x, y, rx, ry, alpha = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

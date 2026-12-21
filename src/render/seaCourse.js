/** Trace one continuous course on the sea or the overview. Land retains
 * the usual per-step route markers. Coordinates are in screen space. */
export function drawCourse(ctx,points,colour,width,dash=[8,6]) {
  if (points.length<2) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x,points[0].y);
  for (let i=1;i<points.length-1;i++) {
    const p=points[i],b=points[i+1];
    ctx.quadraticCurveTo(p.x,p.y,(p.x+b.x)/2,(p.y+b.y)/2);
  }
  ctx.lineTo(points.at(-1).x,points.at(-1).y);
  ctx.strokeStyle='#09202f9c';
  ctx.lineWidth=width+2;
  ctx.stroke();
  ctx.strokeStyle=colour;
  ctx.lineWidth=width;
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}

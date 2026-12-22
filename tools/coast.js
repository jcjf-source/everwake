/** Chart the generated coast in isolation. No game, save, or movement actions. */
import { DROWNED_REACH } from '../src/data/zones.js';
import './enableReach.js';
import { SEA } from '../src/data/reach.js';
import { createZoneWorld } from '../src/world/zones.js';
import { normalizeSeed, randomSeed } from '../src/world/seed.js';
import { findPath } from '../src/world/pathfinding.js';
import { drawGrid } from '../src/render/gridRenderer.js';
import { fitView, hexToScreen, visibleHexes } from '../src/render/gridView.js';
import { tileFill } from '../src/render/terrainStyle.js';

const get = selector => document.querySelector(selector);
const canvas = get('canvas'), input = get('#seed');
let world, land, routes, destinations;
let selected = 2; // Gull Rock, the short crossing beyond the harbour mouth.

for (const sea of ['coastal', 'reef', 'kelp', 'open', 'deep', 'abyss']) {
  const label = document.createElement('span');
  label.textContent = SEA[sea].name;
  label.style.setProperty('--colour', tileFill({ sea }));
  get('.key').append(label);
}

function draw() {
  const { clientWidth: width, clientHeight: height } = canvas;
  const dpr = Math.min(3, devicePixelRatio);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const view = fitView(land, width, height, { margin: Math.max(30, width * 0.065) });
  const cells = visibleHexes(view, width, height, world.has);
  drawGrid(ctx, { width, height, cells, view, tileAt: world.tileAt, harbour: true, overview: true, ui: {} });
  const route = routes[selected];
  if (route.found) {
    ctx.beginPath();
    for (const h of route.path) {
      const { x, y } = hexToScreen(view, h);
      ctx.lineTo(x, y);
    }
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = '#041a31bb';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.setLineDash([2, 6]);
    ctx.strokeStyle = '#ffdb8a';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  destinations.forEach(({ pin }, i) => {
    const { x, y } = hexToScreen(view, world.islands[i].landing.water);
    pin.style.left = x + 'px';
    pin.style.top = y + 'px';
  });
}

function choose(index) {
  selected = index;
  const island = world.islands[index], route = routes[index];
  get('h2').textContent = island.name;
  get('#kind').textContent = island.major ? 'Major island' : 'Minor island';
  get('#area').textContent = island.size + ' land hexes';
  get('#line').textContent = island.line;
  get('#route').textContent = !route.found ? 'No water route' : route.cost ? route.cost + ' hexes from the harbour' : 'Home harbour';
  destinations.forEach(({ pin, row }, i) => {
    for (const el of [pin, row]) el.setAttribute('aria-pressed', String(i === index));
  });
  draw();
}

function chart(seed) {
  input.value = seed;
  input.setCustomValidity('');
  world = createZoneWorld(seed, DROWNED_REACH.id);
  land = world.cells.filter(h => world.tileAt(h).island);
  const home = world.islands[0].landing.water;
  routes = world.islands.map(i => findPath(home, i.landing.water, { costOf: h => world.isSailable(h) ? 1 : Infinity }));
  get('#pins').replaceChildren();
  get('#islands').replaceChildren();
  destinations = world.islands.map((island, i) => {
    const row = document.createElement('button'), pin = document.createElement('button');
    pin.className = 'pin';
    pin.textContent = String(i + 1);
    pin.title = island.name;
    pin.setAttribute('aria-label', island.name);
    row.className = 'island';
    const number = document.createElement('b'), distance = document.createElement('small');
    number.textContent = pin.textContent;
    distance.textContent = !routes[i].found ? 'Blocked' : routes[i].cost ? routes[i].cost + ' hexes' : 'Home';
    row.append(number, island.name, distance);
    for (const el of [pin, row]) el.addEventListener('click', () => choose(i));
    get('#pins').append(pin);
    get('#islands').append(row);
    return { pin, row };
  });
  choose(selected);
  history.replaceState(null, '', '?' + new URLSearchParams({ seed }));
}

input.addEventListener('input', () => input.setCustomValidity(''));
get('form').addEventListener('submit', e => {
  e.preventDefault();
  const result = normalizeSeed(input.value);
  if (result.ok) chart(result.seed);
  else { input.setCustomValidity(result.error); input.reportValidity(); }
});
get('#random').addEventListener('click', () => chart(randomSeed()));
chart(normalizeSeed(new URLSearchParams(location.search).get('seed')).seed ?? 'everwake');
new ResizeObserver(draw).observe(canvas);

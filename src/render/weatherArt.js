/**
 * Weather drawn over the map (prototype, `?weather=storm`): a storm sky,
 * cloud shadows drifting over the land, rain, and lightning now and then.
 *
 * It is drawn on its own canvas above the map, so the map is only redrawn
 * when something changes (as before) while the weather animates on its own.
 * Purely visual: weather has no effect on play yet. Everything is a
 * function of the time `t` (seconds), so a frame can be drawn at any
 * moment; with `motion: false` (the player prefers reduced motion) a still
 * storm is drawn once, without lightning.
 */
import { hashCoords } from '../core/hash.js';

/** Frames per second for the weather canvas; plenty for rain and kinder to phone batteries. */
export const WEATHER_FPS = 30;

const RAIN_DROPS = 260;
const FALL_SPEED = 900; // px per second for the nearest drops
const WIND = 0.32; // horizontal drift per unit of fall
const STRIKE_EVERY = 7; // seconds: one chance of lightning per period
const FLASH_TIME = 0.45; // seconds a flash takes to fade

/**
 * When, in the period holding `t`, lightning strikes (or null), and where.
 * Deterministic in t, so every frame agrees on the same strike.
 */
export function lightningAt(t) {
  const period = Math.floor(t / STRIKE_EVERY);
  if (hashCoords(period, 7, 901) < 0.35) return null; // about two periods in three have a strike
  const start = period * STRIKE_EVERY + hashCoords(period, 7, 902) * (STRIKE_EVERY - FLASH_TIME);
  const age = t - start;
  if (age < 0 || age > FLASH_TIME) return null;
  return { period, age, strength: 1 - age / FLASH_TIME, x: 0.15 + 0.7 * hashCoords(period, 7, 903) };
}

/**
 * @param {CanvasRenderingContext2D} ctx context scaled to CSS pixels
 * @param {number} width
 * @param {number} height
 * @param {number} t seconds
 * @param {{ motion?: boolean }} [opts]
 */
export function drawStorm(ctx, width, height, t, { motion = true } = {}) {
  ctx.clearRect(0, 0, width, height);
  const time = motion ? t : 0;

  // A low, dark sky over the far side of the map.
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, 'rgba(6,10,15,0.72)');
  sky.addColorStop(0.4, 'rgba(10,16,24,0.22)');
  sky.addColorStop(1, 'rgba(10,16,24,0.12)');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Cloud shadows: big soft dark patches drifting with the wind.
  const reach = width + 600;
  for (let i = 0; i < 4; i++) {
    const r = Math.max(width, height) * (0.28 + 0.12 * hashCoords(i, 1, 910));
    const x = ((hashCoords(i, 2, 911) * reach + time * (14 + 8 * i)) % reach) - 300;
    const y = height * (0.15 + 0.7 * hashCoords(i, 3, 912));
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(4,7,10,0.32)');
    g.addColorStop(1, 'rgba(4,7,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Mist along the far edge.
  const mist = ctx.createLinearGradient(0, 0, 0, height * 0.3);
  mist.addColorStop(0, 'rgba(150,168,184,0.16)');
  mist.addColorStop(1, 'rgba(150,168,184,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, width, height * 0.3);

  // Lightning: a flash over everything and a bolt in the far sky.
  const strike = motion ? lightningAt(t) : null;
  if (strike) {
    ctx.fillStyle = `rgba(200,214,255,${0.22 * strike.strength})`;
    ctx.fillRect(0, 0, width, height);
    drawBolt(ctx, strike, width, height);
  }

  // Rain: two layers, far drops short and faint, near drops long and brighter.
  const count = Math.round(RAIN_DROPS * Math.min(2, (width * height) / (900 * 600)));
  const far = new Path2D();
  const near = new Path2D();
  const span = height + 80;
  for (let i = 0; i < count; i++) {
    const depth = hashCoords(i, 4, 920); // 0 far … 1 near
    const len = 10 + 22 * depth;
    const speed = FALL_SPEED * (0.55 + 0.45 * depth);
    const y = ((hashCoords(i, 5, 921) * span + time * speed) % span) - 40;
    const x = ((hashCoords(i, 6, 922) * (width + 200) + (y + 40) * WIND) % (width + 200)) - 100;
    const p = depth > 0.6 ? near : far;
    p.moveTo(x, y);
    p.lineTo(x + len * WIND, y + len);
  }
  ctx.lineCap = 'round';
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(196,212,226,0.28)';
  ctx.stroke(far);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(206,220,232,0.42)';
  ctx.stroke(near);
}

function drawBolt(ctx, strike, width, height) {
  const path = new Path2D();
  let x = strike.x * width;
  let y = -10;
  path.moveTo(x, y);
  const bottom = height * (0.22 + 0.12 * hashCoords(strike.period, 8, 930));
  for (let i = 0; y < bottom; i++) {
    x += (hashCoords(strike.period, i, 931) - 0.5) * 36;
    y += 18 + 16 * hashCoords(strike.period, i, 932);
    path.lineTo(x, y);
    if (hashCoords(strike.period, i, 933) > 0.78) {
      // A short fork.
      path.moveTo(x, y);
      path.lineTo(x + (hashCoords(strike.period, i, 934) - 0.5) * 60, y + 26);
      path.moveTo(x, y);
    }
  }
  ctx.save();
  ctx.globalAlpha = strike.strength;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(170,196,255,0.45)';
  ctx.stroke(path);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgb(244,248,255)';
  ctx.stroke(path);
  ctx.restore();
}

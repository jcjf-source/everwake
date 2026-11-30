/**
 * The weather drawn over the map (systems/weather.js says which): a fine
 * drizzle, rain under drifting cloud shadows, fog banks rolling over the
 * land, or a storm (a dark sky, heavy rain and lightning now and then).
 * Clear draws nothing.
 *
 * It is drawn on its own canvas above the map, so the map is only redrawn
 * when something changes (as before) while the weather animates on its own.
 * Everything is a function of the time `t` (seconds), so a frame can be
 * drawn at any moment; with `motion: false` (the player prefers reduced
 * motion) the weather is drawn still, without lightning.
 *
 * A change of weather is not a cut: `drawWeatherBlend` draws the look
 * going and the look coming over one another, the first fading as the
 * second comes in (main.js gives it how far along the change is, by
 * `weatherFade`), so rain thins out or thickens and fog rolls in.
 */
import { hashCoords } from '../core/hash.js';

/** Frames per second for the weather canvas; plenty for rain and kinder to phone batteries. */
export const WEATHER_FPS = 30;

/** The kinds drawn (data/weather.js WEATHER_KINDS). */
export const WEATHER_LOOKS = Object.freeze(['clear', 'drizzle', 'rain', 'fog', 'storm']);

/** Every look drawn: the weather's, and the red sky of a Wakestorm coming (systems/wakestorm.js). */
export const SKY_LOOKS = Object.freeze([...WEATHER_LOOKS, 'wakestorm']);

const RAIN_DROPS = 260;
const FALL_SPEED = 900; // px per second for the nearest drops
const WIND = 0.32; // horizontal drift per unit of fall

/**
 * How each kind looks: `sky` the darkening at the far edge (0: none), `clouds`
 * the strength of the cloud shadows, `mist` of the far-edge mist, `drops` the
 * share of RAIN_DROPS, `speed` of FALL_SPEED, `wind` of WIND, `rain` the drops'
 * brightness, `fog` the strength of fog banks, `lightning`.
 */
const LOOKS = Object.freeze({
  drizzle: { sky: 0.25, clouds: 0.35, mist: 0.6, drops: 0.35, speed: 0.55, wind: 0.4, rain: 0.6, fog: 0, lightning: false },
  rain: { sky: 0.6, clouds: 0.75, mist: 0.8, drops: 0.8, speed: 0.85, wind: 0.7, rain: 0.9, fog: 0, lightning: false },
  fog: { sky: 0.2, clouds: 0, mist: 1.6, drops: 0, speed: 0, wind: 0, rain: 0, fog: 1, lightning: false },
  storm: { sky: 1, clouds: 1, mist: 1, drops: 1, speed: 1, wind: 1, rain: 1, fog: 0, lightning: true },
  wakestorm: { sky: 0.7, clouds: 0.8, mist: 0.6, drops: 0, speed: 0, wind: 0, rain: 0, fog: 0, lightning: false, red: 1 },
});

/**
 * Draw weather `kind` ('clear' clears the canvas).
 * @param {CanvasRenderingContext2D} ctx context scaled to CSS pixels
 * @param {number} width
 * @param {number} height
 * @param {number} t seconds
 * @param {string} kind
 * @param {{ motion?: boolean }} [opts]
 */
export function drawWeather(ctx, width, height, t, kind, { motion = true } = {}) {
  ctx.clearRect(0, 0, width, height);
  const look = LOOKS[kind];
  if (look) drawLook(ctx, width, height, t, look, { motion });
}

/** How long a change of weather takes to come in, in seconds. */
export const WEATHER_FADE = 3.5;

/** How far a change of weather that began `since` seconds ago has come: 0…1, eased at both ends. */
export function weatherFade(since, duration = WEATHER_FADE) {
  const x = Math.min(1, Math.max(0, since / duration));
  return x * x * (3 - 2 * x);
}

/**
 * Draw the change from weather `from` to weather `to`, `k` of the way along
 * (0: all `from`, 1: all `to`; either may be 'clear'): each look at its
 * share of strength, the one over the other.
 */
export function drawWeatherBlend(ctx, width, height, t, from, to, k, { motion = true } = {}) {
  ctx.clearRect(0, 0, width, height);
  const share = Math.min(1, Math.max(0, k));
  if (LOOKS[from] && share < 1) drawLook(ctx, width, height, t, LOOKS[from], { motion, alpha: 1 - share });
  if (LOOKS[to] && share > 0) drawLook(ctx, width, height, t, LOOKS[to], { motion, alpha: share });
}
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

/** A storm (drawWeather with 'storm'). */
export function drawStorm(ctx, width, height, t, { motion = true } = {}) {
  ctx.clearRect(0, 0, width, height);
  drawLook(ctx, width, height, t, LOOKS.storm, { motion });
}

/** Draw one LOOKS entry over what is there, at `alpha` of its strength (the caller clears the canvas). */
function drawLook(ctx, width, height, t, look, { motion, alpha = 1 }) {
  ctx.save();
  ctx.globalAlpha = alpha;
  drawLookAt(ctx, width, height, t, look, { motion });
  ctx.restore();
}

function drawLookAt(ctx, width, height, t, look, { motion }) {
  const time = motion ? t : 0;

  // A low, dark sky over the far side of the map.
  if (look.sky > 0) {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, `rgba(6,10,15,${0.72 * look.sky})`);
    sky.addColorStop(0.4, `rgba(10,16,24,${0.22 * look.sky})`);
    sky.addColorStop(1, `rgba(10,16,24,${0.12 * look.sky})`);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
  }

  // The Wakestorm coming: a red sky that breathes, slow pulses of light rolling down from the far edge.
  if (look.red) {
    const breath = motion ? 0.5 + 0.5 * Math.sin(time * 1.3) : 0.5;
    const red = ctx.createLinearGradient(0, 0, 0, height);
    red.addColorStop(0, `rgba(150,18,12,${0.5 + 0.15 * breath})`);
    red.addColorStop(0.45, `rgba(120,20,16,${0.2 + 0.08 * breath})`);
    red.addColorStop(1, `rgba(90,14,12,${0.14 + 0.05 * breath})`);
    ctx.fillStyle = red;
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 2 && motion; i++) {
      const y = ((time * 70 + i * height * 0.6) % (height * 1.2)) - height * 0.1;
      const band = ctx.createLinearGradient(0, y - 60, 0, y + 60);
      band.addColorStop(0, 'rgba(255,90,60,0)');
      band.addColorStop(0.5, 'rgba(255,90,60,0.08)');
      band.addColorStop(1, 'rgba(255,90,60,0)');
      ctx.fillStyle = band;
      ctx.fillRect(0, y - 60, width, 120);
    }
  }

  // Cloud shadows: big soft dark patches drifting with the wind.
  const reach = width + 600;
  for (let i = 0; i < 4 && look.clouds > 0; i++) {
    const r = Math.max(width, height) * (0.28 + 0.12 * hashCoords(i, 1, 910));
    const x = ((hashCoords(i, 2, 911) * reach + time * (14 + 8 * i)) % reach) - 300;
    const y = height * (0.15 + 0.7 * hashCoords(i, 3, 912));
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(4,7,10,${0.32 * look.clouds})`);
    g.addColorStop(1, 'rgba(4,7,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Mist along the far edge.
  const mist = ctx.createLinearGradient(0, 0, 0, height * 0.3);
  mist.addColorStop(0, `rgba(150,168,184,${Math.min(0.5, 0.16 * look.mist)})`);
  mist.addColorStop(1, 'rgba(150,168,184,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, width, height * 0.3);

  // Fog: a pale veil, thicker towards the far side, and soft banks rolling slowly across.
  if (look.fog > 0) {
    const veil = ctx.createLinearGradient(0, 0, 0, height);
    veil.addColorStop(0, `rgba(196,206,212,${0.42 * look.fog})`);
    veil.addColorStop(0.55, `rgba(196,206,212,${0.16 * look.fog})`);
    veil.addColorStop(1, `rgba(196,206,212,${0.1 * look.fog})`);
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, width, height);
    const span = width + 800;
    for (let i = 0; i < 7; i++) {
      const w = width * (0.5 + 0.4 * hashCoords(i, 1, 940));
      const h = height * (0.1 + 0.08 * hashCoords(i, 2, 941));
      const x = ((hashCoords(i, 3, 942) * span + time * (6 + 5 * hashCoords(i, 4, 943))) % span) - 400;
      const y = height * (0.08 + 0.85 * hashCoords(i, 5, 944)) + Math.sin(time * 0.2 + i) * 6;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, h / w);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w / 2);
      g.addColorStop(0, `rgba(214,222,226,${0.3 * look.fog})`);
      g.addColorStop(1, 'rgba(214,222,226,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-w / 2, -w / 2, w, w);
      ctx.restore();
    }
  }

  // Lightning: a flash over everything and a bolt in the far sky.
  const strike = motion && look.lightning ? lightningAt(t) : null;
  if (strike) {
    ctx.fillStyle = `rgba(200,214,255,${0.22 * strike.strength})`;
    ctx.fillRect(0, 0, width, height);
    drawBolt(ctx, strike, width, height);
  }

  // Rain: two layers, far drops short and faint, near drops long and brighter.
  if (look.drops <= 0) return;
  const wind = WIND * look.wind;
  const count = Math.round(RAIN_DROPS * look.drops * Math.min(2, (width * height) / (900 * 600)));
  const far = new Path2D();
  const near = new Path2D();
  const span = height + 80;
  for (let i = 0; i < count; i++) {
    const depth = hashCoords(i, 4, 920); // 0 far … 1 near
    const len = (10 + 22 * depth) * (0.4 + 0.6 * look.speed);
    const speed = FALL_SPEED * look.speed * (0.55 + 0.45 * depth);
    const y = ((hashCoords(i, 5, 921) * span + time * speed) % span) - 40;
    const x = ((hashCoords(i, 6, 922) * (width + 200) + (y + 40) * wind) % (width + 200)) - 100;
    const p = depth > 0.6 ? near : far;
    p.moveTo(x, y);
    p.lineTo(x + len * wind, y + len);
  }
  ctx.lineCap = 'round';
  ctx.lineWidth = 1;
  ctx.strokeStyle = `rgba(196,212,226,${0.28 * look.rain})`;
  ctx.stroke(far);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = `rgba(206,220,232,${0.42 * look.rain})`;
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
  ctx.globalAlpha *= strike.strength; // (times the look's own share, while the weather is changing)
  ctx.lineJoin = 'round';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(170,196,255,0.45)';
  ctx.stroke(path);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgb(244,248,255)';
  ctx.stroke(path);
  ctx.restore();
}

/**
 * The landscape beyond the cloud banks belongs to the country underfoot.
 * Never sample tiles under the fog, even when the camera is panned away.
 * Canvas and WebGL share a single matted image. The art is cropped once per
 * viewport, never scaled by a pinch, and doesn't repaint on ambient frames.
 */
import { countryDef } from '../data/countries.js';

/** Cover the screen, keeping the skyline in the upper quarter even on ultrawide monitors. */
export function horizonCrop(width, height, artWidth, artHeight) {
  const scale = Math.max(width / artWidth, height / artHeight);
  const w = width / scale;
  const h = height / scale;
  return { x: (artWidth - w) * 0.5, y: (artHeight - h) * 0.14, w, h };
}

function paint(image, width, height) {
  const c = document.createElement('canvas');
  const scale = Math.min(1, 1120 / width, 900 / height);
  const w = c.width = Math.max(1, Math.round(width * scale));
  const h = c.height = Math.max(1, Math.round(height * scale));
  const g = c.getContext('2d');
  if (!g) return null;
  const crop = horizonCrop(w, h, image.naturalWidth, image.naturalHeight);
  g.drawImage(image, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
  // Leave the sky luminous, bank the forests in mist and sink the foreground
  // into shadow. The ground reads as the only place one can stand.
  const shade = g.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, '#101e29a8');
  shade.addColorStop(0.13, '#19343d4d');
  shade.addColorStop(0.31, '#112f37a8');
  shade.addColorStop(0.54, '#0c2026d6');
  shade.addColorStop(0.8, '#09191dc7');
  shade.addColorStop(1, '#030c10ed');
  g.fillStyle = shade;
  g.fillRect(0, 0, w, h);
  return c;
}

export function createHorizon(onReady) {
  let current = null;
  let picture = null;
  let size = '';
  return (country, width, height) => {
    if (!country || !width || !height) return null;
    if (current?.country !== country) {
      const place = countryDef(country);
      if (!place) return null;
      const image = new Image();
      current = { country, image };
      image.onload = () => {
        // Keep the last landscape while the next one is on the way.
        if (current.image !== image) return;
        size = '';
        onReady();
      };
      image.src = new URL(`../../assets/lands/${place.id}.webp`, import.meta.url);
    }
    const { image } = current;
    if (image.complete && image.naturalWidth && size !== `${country}:${width}x${height}`) {
      picture = paint(image, width, height);
      size = `${country}:${width}x${height}`;
    }
    return picture;
  };
}

export function drawHorizon(ctx, { horizon, width, height, weather }) {
  ctx.drawImage(horizon, 0, 0, width, height);
  if (weather === 'storm') {
    ctx.fillStyle = '#101d3180';
    ctx.fillRect(0, 0, width, height);
  }
}

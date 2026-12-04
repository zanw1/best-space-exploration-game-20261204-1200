// Pre-rendered art: everything static is painted once onto offscreen
// canvases during the loading sequence, so a play frame is a handful of
// drawImage blits instead of hundreds of gradient and path operations.
// The Reach does not change between frames — only the camera does.

import { WORLD_WIDTH, WORLD_HEIGHT, PALETTE } from './config.js';

const SS = 2; // supersample factor for sprites: crisp at zoom, cheap to bake

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round(w));
  canvas.height = Math.max(2, Math.round(h));
  return canvas;
}

// ---- World background: gradient wash, nebulae, chart grid ----------------

const BG_SCALE = 0.5;

export function bakeBackground() {
  const w = WORLD_WIDTH * BG_SCALE;
  const h = WORLD_HEIGHT * BG_SCALE;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, PALETTE.spaceTop);
  gradient.addColorStop(1, PALETTE.spaceBottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  const blobs = [
    [900, 500, 520, PALETTE.nebulaViolet],
    [2400, 1500, 620, PALETTE.nebulaTeal],
    [1750, 300, 420, PALETTE.nebulaEmber],
  ];
  for (const [x, y, radius, color] of blobs) {
    const sx = x * BG_SCALE;
    const sy = y * BG_SCALE;
    const r = radius * BG_SCALE;
    const radial = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    radial.addColorStop(0, color);
    radial.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = radial;
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  ctx.strokeStyle = 'rgba(122, 196, 255, 0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = 0; gx <= WORLD_WIDTH; gx += 200) {
    ctx.moveTo(gx * BG_SCALE, 0);
    ctx.lineTo(gx * BG_SCALE, h);
  }
  for (let gy = 0; gy <= WORLD_HEIGHT; gy += 200) {
    ctx.moveTo(0, gy * BG_SCALE);
    ctx.lineTo(w, gy * BG_SCALE);
  }
  ctx.stroke();
  return { canvas, scale: BG_SCALE };
}

// ---- Planet sprites: body, surface, terminator and rings, baked ---------

function mulberryLike(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mixHex(hex, other, amount) {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(other.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * amount);
  const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * amount);
  const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * amount);
  return `rgb(${r}, ${g}, ${bl})`;
}

function paintPlanetSurface(ctx, planet, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (planet.kind === 'gas giant' || planet.kind === 'ocean') {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = r * 0.12;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.ellipse(cx, cy + i * r * 0.45, r * 1.05, r * 0.22, 0.12, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (planet.kind === 'barren' || planet.kind === 'lava') {
    const rng = mulberryLike(planet.seed);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let i = 0; i < 7; i++) {
      const px = cx + (rng() - 0.5) * r * 1.4;
      const py = cy + (rng() - 0.5) * r * 1.4;
      ctx.beginPath();
      ctx.arc(px, py, r * (0.08 + rng() * 0.1), 0, Math.PI * 2);
      ctx.fill();
    }
    if (planet.kind === 'lava') {
      ctx.strokeStyle = 'rgba(255, 190, 90, 0.55)';
      ctx.lineWidth = Math.max(1.2, r * 0.045);
      const lava = mulberryLike(planet.seed + 31);
      for (let i = 0; i < 4; i++) {
        const y0 = cy + (lava() - 0.5) * r * 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.8, y0);
        ctx.bezierCurveTo(cx - r * 0.3, y0 + r * 0.3, cx + r * 0.3, y0 - r * 0.3, cx + r * 0.8, y0 + r * 0.15);
        ctx.stroke();
      }
    }
  } else if (planet.kind === 'storm') {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = r * 0.1;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.55, 0.4, 0.4 + Math.PI * 1.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.3, 2.4, 2.4 + Math.PI);
    ctx.stroke();
  } else if (planet.kind === 'crystal') {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1.5;
    const rng = mulberryLike(planet.seed + 7);
    for (let i = 0; i < 5; i++) {
      const px = cx + (rng() - 0.5) * r * 1.3;
      const py = cy + (rng() - 0.5) * r * 1.3;
      ctx.beginPath();
      ctx.moveTo(px, py - r * 0.22);
      ctx.lineTo(px + r * 0.08, py + r * 0.1);
      ctx.lineTo(px - r * 0.08, py + r * 0.1);
      ctx.closePath();
      ctx.stroke();
    }
  } else if (planet.kind === 'fungal') {
    const rng = mulberryLike(planet.seed + 53);
    for (let i = 0; i < 26; i++) {
      const px = cx + (rng() - 0.5) * r * 1.6;
      const py = cy + (rng() - 0.5) * r * 1.6;
      const glow = ctx.createRadialGradient(px, py, 0, px, py, r * 0.16);
      glow.addColorStop(0, 'rgba(214, 255, 150, 0.5)');
      glow.addColorStop(1, 'rgba(214, 255, 150, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(px - r * 0.16, py - r * 0.16, r * 0.32, r * 0.32);
    }
  } else if (planet.kind === 'aurora') {
    for (let i = 0; i < 3; i++) {
      const band = ctx.createLinearGradient(cx - r, cy - r + i * r * 0.5, cx + r, cy - r * 0.4 + i * r * 0.5);
      band.addColorStop(0, 'rgba(120, 255, 220, 0)');
      band.addColorStop(0.5, 'rgba(120, 255, 220, 0.30)');
      band.addColorStop(1, 'rgba(190, 140, 255, 0)');
      ctx.fillStyle = band;
      ctx.fillRect(cx - r, cy - r + i * r * 0.45, r * 2, r * 0.34);
    }
  } else if (planet.kind === 'ice' || planet.kind === 'desert') {
    const rng = mulberryLike(planet.seed + 91);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    for (let i = 0; i < 6; i++) {
      const px = cx + (rng() - 0.5) * r * 1.5;
      const py = cy + (rng() - 0.5) * r * 1.5;
      ctx.beginPath();
      ctx.ellipse(px, py, r * (0.12 + rng() * 0.16), r * 0.07, rng() * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function bakePlanetSprite(planet, charted) {
  const extent = planet.radius * (planet.ringed ? 2.05 : 1.12);
  const side = Math.ceil(extent * 2 * SS);
  const canvas = makeCanvas(side, side);
  const ctx = canvas.getContext('2d');
  const cx = side / 2;
  const cy = side / 2;
  const r = planet.radius * SS;
  if (planet.ringed) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.35);
    ctx.strokeStyle = charted ? 'rgba(220, 190, 255, 0.55)' : 'rgba(150, 155, 175, 0.4)';
    ctx.lineWidth = r * 0.16;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.7, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = charted ? 'rgba(220, 190, 255, 0.25)' : 'rgba(150, 155, 175, 0.2)';
    ctx.lineWidth = r * 0.08;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.95, r * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  const gradient = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r);
  if (charted) {
    gradient.addColorStop(0, mixHex(planet.color, '#ffffff', 0.55));
    gradient.addColorStop(0.55, planet.color);
    gradient.addColorStop(1, mixHex(planet.color, '#000000', 0.65));
  } else {
    gradient.addColorStop(0, '#5a6274');
    gradient.addColorStop(0.6, '#3a4152');
    gradient.addColorStop(1, '#232838');
  }
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  if (charted) paintPlanetSurface(ctx, planet, cx, cy, r);
  ctx.fillStyle = 'rgba(4, 6, 18, 0.28)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.15, Math.PI * 1.15);
  ctx.fill();
  ctx.strokeStyle = charted ? 'rgba(255, 255, 255, 0.25)' : 'rgba(160, 175, 205, 0.4)';
  ctx.lineWidth = 1.5 * SS * 0.75;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  return { canvas, extent };
}

// ---- Asteroid sprites: a handful of silhouettes in ore and spent states --

export function bakeAsteroidSprites() {
  const variants = [];
  for (let v = 0; v < 6; v++) {
    const rng = mulberryLike(4000 + v * 131);
    const points = [];
    const n = 7;
    for (let i = 0; i < n; i++) points.push(0.72 + rng() * 0.38);
    for (const withOre of [true, false]) {
      const side = 48 * SS;
      const canvas = makeCanvas(side, side);
      const ctx = canvas.getContext('2d');
      const c = side / 2;
      const r = 22 * SS;
      ctx.fillStyle = withOre ? '#8d8578' : '#5d594f';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const rr = r * points[i];
        if (i === 0) ctx.moveTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr);
        else ctx.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (withOre) {
        ctx.fillStyle = 'rgba(255, 210, 122, 0.85)';
        const flecks = mulberryLike(900 + v * 17);
        for (let i = 0; i < 4; i++) {
          const px = c + (flecks() - 0.5) * r * 1.1;
          const py = c + (flecks() - 0.5) * r * 1.1;
          ctx.fillRect(px, py, 3, 3);
        }
      }
      variants.push({ canvas, ore: withOre });
    }
  }
  return variants;
}

// ---- Station sprite: rings and spokes; the hub light stays dynamic ------

export function bakeStationSprite(station) {
  const extent = station.radius * 1.18;
  const side = Math.ceil(extent * 2 * SS);
  const canvas = makeCanvas(side, side);
  const ctx = canvas.getContext('2d');
  const c = side / 2;
  const r = station.radius * SS;
  ctx.strokeStyle = '#7ac4ff';
  ctx.lineWidth = 5 * SS * 0.7;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2 * SS * 0.7;
  ctx.strokeStyle = 'rgba(122, 196, 255, 0.5)';
  ctx.beginPath();
  ctx.arc(c, c, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(a);
    ctx.fillStyle = '#ffc857';
    ctx.fillRect(-3 * SS * 0.7, -r - 6 * SS * 0.7, 6 * SS * 0.7, 12 * SS * 0.7);
    ctx.restore();
  }
  ctx.fillStyle = '#2c4a6e';
  ctx.beginPath();
  ctx.arc(c, c, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
  return { canvas, extent };
}

// Bake the whole set for a built map. Called by the loading sequence so the
// cost lands on the loading screen, not on the first play frame.
export function bakeSprites(state) {
  const planets = new Map();
  for (const planet of state.map.planets) {
    planets.set(`${planet.id}:0`, bakePlanetSprite(planet, false));
    planets.set(`${planet.id}:1`, bakePlanetSprite(planet, true));
  }
  return {
    background: bakeBackground(),
    planets,
    asteroids: bakeAsteroidSprites(),
    station: bakeStationSprite(state.map.station),
  };
}

// The asteroid variant a given rock wears for its whole life, from its seed.
export function asteroidVariant(sprites, rock) {
  const variants = sprites.asteroids;
  const index = Math.abs(rock.seed || 0) % 6;
  return variants[index * 2 + (rock.oreLeft > 0 ? 0 : 1)];
}

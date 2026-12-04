// Canvas rendering: the Reach itself — starfield, nebulae, worlds, the
// station, the skiff — and every panel of the ship's interface.

import { CANVAS_WIDTH, CANVAS_HEIGHT, PALETTE, BRIEFING } from './config.js';
import { clampNumber } from './random.js';
import { LOG_COLORS } from './log.js';
import { formatClock } from './random.js';
import { countCharted, countDiscoverable } from './starmap.js';
import { driftSpeed } from './ship.js';
import { cargoValue, nearStation } from './economy.js';
import { nearestHarvestable } from './scanner.js';

export function drawGame(ctx, state, timeMs) {
  drawSpace(ctx, state, timeMs);
  drawAsteroids(ctx, state);
  drawWrecksAndAnomalies(ctx, state, timeMs);
  drawStation(ctx, state, timeMs);
  drawPlanets(ctx, state, timeMs);
  drawScanPulse(ctx, state);
  drawParticles(ctx, state);
  drawShip(ctx, state);
  drawNavMarker(ctx, state);
}

function toScreen(state, x, y) {
  const cam = state.camera;
  return { x: (x - cam.x) * cam.zoom, y: (y - cam.y) * cam.zoom };
}

function drawSpace(ctx, state, timeMs) {
  const gradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
  gradient.addColorStop(0, PALETTE.spaceTop);
  gradient.addColorStop(1, PALETTE.spaceBottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  // Nebula washes, fixed to the world so they read as places.
  drawNebula(ctx, state, 900, 500, 520, PALETTE.nebulaViolet);
  drawNebula(ctx, state, 2400, 1500, 620, PALETTE.nebulaTeal);
  drawNebula(ctx, state, 1750, 300, 420, PALETTE.nebulaEmber);
  // Parallax starfield.
  const cam = state.camera;
  for (const star of state.map.stars) {
    const sx = (((star.x - cam.x * star.parallax) % 3400) + 3400) % 3400 / 3400 * CANVAS_WIDTH;
    const sy = (((star.y - cam.y * star.parallax) % 2200) + 2200) % 2200 / 2200 * CANVAS_HEIGHT;
    const twinkle = 0.55 + 0.45 * Math.sin(timeMs / 700 + star.twinkle);
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = '#e8f0ff';
    ctx.fillRect(sx, sy, star.size, star.size);
  }
  ctx.globalAlpha = 1;
  // Faint chart grid: the Reach is a map, not a void.
  ctx.strokeStyle = 'rgba(122, 196, 255, 0.05)';
  ctx.lineWidth = 1;
  const grid = 200;
  const startX = -((cam.x * cam.zoom) % (grid * cam.zoom));
  for (let x = startX; x < CANVAS_WIDTH; x += grid * cam.zoom) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CANVAS_HEIGHT);
    ctx.stroke();
  }
  const startY = -((cam.y * cam.zoom) % (grid * cam.zoom));
  for (let y = startY; y < CANVAS_HEIGHT; y += grid * cam.zoom) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CANVAS_WIDTH, y);
    ctx.stroke();
  }
}

function drawNebula(ctx, state, x, y, radius, color) {
  const s = toScreen(state, x, y);
  const r = radius * state.camera.zoom;
  if (s.x < -r || s.x > CANVAS_WIDTH + r || s.y < -r || s.y > CANVAS_HEIGHT + r) return;
  const gradient = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2);
}

function drawPlanets(ctx, state, timeMs) {
  for (const planet of state.map.planets) {
    const s = toScreen(state, planet.x, planet.y);
    const r = planet.radius * state.camera.zoom;
    if (s.x < -r - 80 || s.x > CANVAS_WIDTH + r + 80 || s.y < -r - 80 || s.y > CANVAS_HEIGHT + r + 80) continue;
    if (planet.ringed) drawPlanetRing(ctx, s.x, s.y, r);
    const gradient = ctx.createRadialGradient(s.x - r * 0.35, s.y - r * 0.35, r * 0.1, s.x, s.y, r);
    if (planet.charted) {
      gradient.addColorStop(0, lighten(planet.color, 0.55));
      gradient.addColorStop(0.55, planet.color);
      gradient.addColorStop(1, shade(planet.color, 0.35));
    } else {
      gradient.addColorStop(0, '#5a6274');
      gradient.addColorStop(0.6, '#3a4152');
      gradient.addColorStop(1, '#232838');
    }
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.fill();
    // Surface character per kind: bands, craters, storms.
    drawPlanetSurface(ctx, planet, s.x, s.y, r, timeMs);
    // Night terminator: the lit side faces the Reach's sun, top-left.
    ctx.fillStyle = 'rgba(4, 6, 18, 0.28)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, Math.PI * 0.15, Math.PI * 1.15);
    ctx.fill();
    ctx.strokeStyle = planet.charted ? 'rgba(255, 255, 255, 0.25)' : 'rgba(160, 175, 205, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.stroke();
    // Label: name when charted, “?” while uncharted.
    ctx.textAlign = 'center';
    if (planet.charted) {
      ctx.fillStyle = '#eaf2ff';
      ctx.font = `bold ${Math.max(13, 15 * state.camera.zoom)}px sans-serif`;
      ctx.fillText(planet.name, s.x, s.y - r - 10);
      ctx.fillStyle = '#9fd8e8';
      ctx.font = `${Math.max(11, 12 * state.camera.zoom)}px sans-serif`;
      const yieldText = planet.yieldLeft > 0
        ? `${planet.resource} · ${planet.yieldLeft}/${planet.yieldTotal} left · ${planet.price} cr`
        : `${planet.resource} · depleted`;
      ctx.fillText(yieldText, s.x, s.y + r + 18);
    } else {
      ctx.fillStyle = '#c8d2e8';
      ctx.font = `bold ${Math.max(15, 18 * state.camera.zoom)}px sans-serif`;
      ctx.fillText('?  UNCHARTED', s.x, s.y - r - 10);
      ctx.fillStyle = '#8fa3c8';
      ctx.font = `${Math.max(11, 12 * state.camera.zoom)}px sans-serif`;
      ctx.fillText('scan to chart this world', s.x, s.y + r + 18);
    }
  }
}

function drawPlanetRing(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.35);
  ctx.strokeStyle = 'rgba(220, 190, 255, 0.55)';
  ctx.lineWidth = r * 0.16;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.7, r * 0.42, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(220, 190, 255, 0.25)';
  ctx.lineWidth = r * 0.08;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.95, r * 0.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawPlanetSurface(ctx, planet, x, y, r, timeMs) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  if (planet.kind === 'gas giant' || planet.kind === 'ocean') {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = r * 0.12;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.ellipse(x, y + i * r * 0.45, r * 1.05, r * 0.22, 0.12, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (planet.kind === 'barren' || planet.kind === 'lava') {
    const rng = mulberryLike(planet.seed);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let i = 0; i < 7; i++) {
      const cx = x + (rng() - 0.5) * r * 1.4;
      const cy = y + (rng() - 0.5) * r * 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, r * (0.08 + rng() * 0.1), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (planet.kind === 'storm') {
    const swirl = timeMs / 2400 + planet.seed;
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = r * 0.1;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.55, swirl, swirl + Math.PI * 1.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.3, swirl + 2, swirl + 2 + Math.PI);
    ctx.stroke();
  } else if (planet.kind === 'crystal') {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1.5;
    const rng = mulberryLike(planet.seed + 7);
    for (let i = 0; i < 5; i++) {
      const cx = x + (rng() - 0.5) * r * 1.3;
      const cy = y + (rng() - 0.5) * r * 1.3;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.22);
      ctx.lineTo(cx + r * 0.08, cy + r * 0.1);
      ctx.lineTo(cx - r * 0.08, cy + r * 0.1);
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Tiny deterministic PRNG from a seed, for stable surface detail.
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

function lighten(hex, amount) {
  return mixHex(hex, '#ffffff', amount);
}

function shade(hex, amount) {
  return mixHex(hex, '#000000', 1 - amount);
}

function mixHex(hex, other, amount) {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(other.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * amount);
  const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * amount);
  const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * amount);
  return `rgb(${r}, ${g}, ${bl})`;
}

function drawAsteroids(ctx, state) {
  for (const rock of state.map.asteroids) {
    const s = toScreen(state, rock.x, rock.y);
    const r = rock.radius * state.camera.zoom;
    if (s.x < -r - 20 || s.x > CANVAS_WIDTH + r + 20 || s.y < -r - 20 || s.y > CANVAS_HEIGHT + r + 20) continue;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(rock.angle);
    ctx.fillStyle = rock.oreLeft > 0 ? '#8d8578' : '#5d594f';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const points = 7;
    for (let i = 0; i < points; i++) {
      const a = (i / points) * Math.PI * 2;
      const rr = r * (0.75 + ((i * 37) % 10) / 40);
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    if (rock.oreLeft > 0) {
      ctx.fillStyle = '#ffd27a';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ore', s.x, s.y + r + 12);
    }
  }
}

function drawWrecksAndAnomalies(ctx, state, timeMs) {
  for (const wreck of state.map.wrecks) {
    const s = toScreen(state, wreck.x, wreck.y);
    const r = wreck.radius * state.camera.zoom;
    if (s.x < -r - 60 || s.x > CANVAS_WIDTH + r + 60 || s.y < -r - 60 || s.y > CANVAS_HEIGHT + r + 60) continue;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(0.5);
    ctx.fillStyle = wreck.salvaged ? '#4a4f5e' : '#aab4c8';
    ctx.fillRect(-r * 0.9, -r * 0.25, r * 1.8, r * 0.5);
    ctx.fillRect(-r * 0.3, -r * 0.7, r * 0.6, r * 0.45);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.strokeRect(-r * 0.9, -r * 0.25, r * 1.8, r * 0.5);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = wreck.charted ? '#eaf2ff' : '#c8d2e8';
    ctx.font = `bold ${Math.max(12, 13 * state.camera.zoom)}px sans-serif`;
    ctx.fillText(wreck.charted ? wreck.name : '?  UNCHARTED WRECK', s.x, s.y - r - 8);
    if (wreck.charted && !wreck.salvaged) {
      ctx.fillStyle = '#ffc857';
      ctx.font = '12px sans-serif';
      ctx.fillText(`salvage ${wreck.salvage} cr — hold H nearby`, s.x, s.y + r + 16);
    }
  }
  for (const anomaly of state.map.anomalies) {
    const s = toScreen(state, anomaly.x, anomaly.y);
    const r = anomaly.radius * state.camera.zoom;
    if (s.x < -r - 60 || s.x > CANVAS_WIDTH + r + 60 || s.y < -r - 60 || s.y > CANVAS_HEIGHT + r + 60) continue;
    const pulse = 0.6 + 0.4 * Math.sin(timeMs / 500);
    ctx.save();
    ctx.globalAlpha = 0.5 * pulse;
    ctx.strokeStyle = '#ff9a3d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r * (1 + 0.15 * pulse), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(timeMs / 3000);
    ctx.strokeStyle = anomaly.charted ? '#ffc857' : '#8fa3c8';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.5);
      ctx.lineTo(0, -r);
      ctx.stroke();
    }
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = anomaly.charted ? '#ffc857' : '#c8d2e8';
    ctx.font = `bold ${Math.max(12, 13 * state.camera.zoom)}px sans-serif`;
    ctx.fillText(anomaly.charted ? anomaly.name : '?  ANOMALY', s.x, s.y - r - 10);
  }
}

function drawStation(ctx, state, timeMs) {
  const station = state.map.station;
  const s = toScreen(state, station.x, station.y);
  const r = station.radius * state.camera.zoom;
  if (s.x < -r - 120 || s.x > CANVAS_WIDTH + r + 120 || s.y < -r - 120 || s.y > CANVAS_HEIGHT + r + 120) return;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(timeMs / 9000);
  ctx.strokeStyle = '#7ac4ff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(122, 196, 255, 0.5)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#ffc857';
    ctx.fillRect(-3, -r - 6, 6, 12);
  }
  ctx.restore();
  ctx.fillStyle = '#2c4a6e';
  ctx.beginPath();
  ctx.arc(s.x, s.y, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd27a';
  const blink = Math.sin(timeMs / 300) > 0;
  if (blink) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eaf2ff';
  ctx.font = `bold ${Math.max(13, 15 * state.camera.zoom)}px sans-serif`;
  ctx.fillText(station.name, s.x, s.y - r - 12);
  ctx.fillStyle = '#7ac4ff';
  ctx.font = `${Math.max(11, 12 * state.camera.zoom)}px sans-serif`;
  ctx.fillText(state.docked ? 'DOCKED — F to undock · fuel fills here' : 'dock with F — refuel · sell · upgrade', s.x, s.y + r + 18);
  if (nearStation(state) && !state.docked) {
    ctx.fillStyle = 'rgba(122, 196, 255, 0.12)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 26, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawShip(ctx, state) {
  const ship = state.ship;
  const s = toScreen(state, ship.x, ship.y);
  const zoom = state.camera.zoom;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(ship.heading + Math.PI / 2);
  // Engine flame: visible thrust and drift.
  if (ship.thrusting) {
    const flicker = 14 + Math.random() * 10;
    const flame = ctx.createLinearGradient(0, 10, 0, 10 + flicker + 14);
    flame.addColorStop(0, '#ffd27a');
    flame.addColorStop(0.5, '#ff7a3d');
    flame.addColorStop(1, 'rgba(255, 122, 61, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-5, 10);
    ctx.lineTo(0, 10 + flicker + 12);
    ctx.lineTo(5, 10);
    ctx.closePath();
    ctx.fill();
  }
  // The Wayfinder: a sleek survey dart with a dish and twin solar wings.
  ctx.fillStyle = '#dfe9ff';
  ctx.strokeStyle = '#5a6b8f';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(7, 8);
  ctx.lineTo(16, 12);
  ctx.lineTo(10, 4);
  ctx.lineTo(4, 10);
  ctx.lineTo(-4, 10);
  ctx.lineTo(-10, 4);
  ctx.lineTo(-16, 12);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7ac4ff';
  ctx.beginPath();
  ctx.arc(0, -4, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffc857';
  ctx.beginPath();
  ctx.arc(0, -11, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawScanPulse(ctx, state) {
  const pulse = state.scanner.pulse;
  if (!pulse) return;
  const s = toScreen(state, pulse.x, pulse.y);
  const r = pulse.radius * state.camera.zoom;
  const fade = 1 - pulse.radius / pulse.maxRadius;
  ctx.save();
  ctx.globalAlpha = Math.max(0, fade) * 0.8;
  ctx.strokeStyle = '#7ddc8a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = Math.max(0, fade) * 0.25;
  ctx.strokeStyle = '#7ddc8a';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r * 0.85, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7ddc8a';
  ctx.font = 'bold 13px sans-serif';
  // Label under the pulse, so it never collides with a station or banner above.
  ctx.fillText('SCANNING…', s.x, s.y + r + 20);
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const s = toScreen(state, p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;
}

function drawNavMarker(ctx, state) {
  const target = state.input.navTarget;
  if (!target) return;
  const s = toScreen(state, target.x, target.y);
  ctx.save();
  ctx.strokeStyle = '#ffc857';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s.x, s.y, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s.x - 16, s.y);
  ctx.lineTo(s.x - 6, s.y);
  ctx.moveTo(s.x + 6, s.y);
  ctx.lineTo(s.x + 16, s.y);
  ctx.moveTo(s.x, s.y - 16);
  ctx.lineTo(s.x, s.y - 6);
  ctx.moveTo(s.x, s.y + 6);
  ctx.lineTo(s.x, s.y + 16);
  ctx.stroke();
  ctx.restore();
}

// ---- Interface: HUD, discovery log, minimap, banner, dock shop, screens ----

export function drawHud(ctx, state) {
  drawTopBar(ctx, state);
  drawDiscoveryLog(ctx, state);
  drawMinimap(ctx, state);
  drawHelpStrip(ctx, state);
  if (state.banner.visible) drawBanner(ctx, state);
  if (state.docked) drawDockPanel(ctx, state);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function drawTopBar(ctx, state) {
  panel(ctx, 12, 12, CANVAS_WIDTH - 24, 56);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.hudGold;
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('EMBERLIGHT SURVEY', 26, 30);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '12px sans-serif';
  ctx.fillText('SS Wayfinder · the Ember Reach', 26, 50);
  // Fuel gauge.
  drawGauge(ctx, 300, 24, 170, 16, state.fuel / state.maxFuel, state.fuel < 25 ? PALETTE.fuelLow : '#7ddc8a', `FUEL ${Math.floor(state.fuel)} / ${state.maxFuel}`);
  // Resource figures.
  const figures = [
    { label: 'CREDITS', value: `${state.credits} cr`, color: PALETTE.hudGold },
    { label: 'CARGO', value: `${state.cargo.units}/${state.cargo.capacity}`, color: PALETTE.hudCyan },
    { label: 'CHARTED', value: `${countCharted(state.map).total}/${countDiscoverable(state.map)}`, color: '#c98bd6' },
    { label: 'SCORE', value: `${state.score}`, color: PALETTE.hudText },
  ];
  let x = 500;
  for (const fig of figures) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '11px sans-serif';
    ctx.fillText(fig.label, x, 28);
    ctx.fillStyle = fig.color;
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(fig.value, x, 50);
    x += 130;
  }
  // Expedition clock.
  ctx.textAlign = 'right';
  ctx.fillStyle = state.timeLeft < 60 ? PALETTE.hudRed : PALETTE.hudText;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(formatClock(state.timeLeft), CANVAS_WIDTH - 26, 32);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '11px sans-serif';
  ctx.fillText('EXPEDITION CLOCK', CANVAS_WIDTH - 26, 52);
  ctx.textAlign = 'left';
}

function drawGauge(ctx, x, y, w, h, fraction, color, label) {
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w * clampNumber(fraction, 0, 1), h, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + h + 12);
}

function drawDiscoveryLog(ctx, state) {
  const x = CANVAS_WIDTH - 312;
  const y = 84;
  const w = 300;
  const h = 218;
  panel(ctx, x, y, w, h);
  ctx.fillStyle = PALETTE.hudGold;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('DISCOVERY LOG', x + 12, y + 18);
  const entries = state.log.latest(7);
  ctx.font = '12px sans-serif';
  let lineY = y + 42;
  if (entries.length === 0) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('No discoveries yet — scan the dark.', x + 12, lineY);
  }
  for (const entry of entries) {
    ctx.fillStyle = LOG_COLORS[entry.type] || PALETTE.hudText;
    const wrapped = wrapText(ctx, `${entry.at}  ${entry.text}`, w - 24);
    for (const line of wrapped.slice(0, 2)) {
      ctx.fillText(line, x + 12, lineY);
      lineY += 15;
    }
    lineY += 4;
    if (lineY > y + h - 12) break;
  }
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawMinimap(ctx, state) {
  const w = 200;
  const h = 126;
  const x = 12;
  const y = CANVAS_HEIGHT - h - 12;
  panel(ctx, x, y, w, h);
  ctx.fillStyle = PALETTE.hudGold;
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('CHART — EMBER REACH', x + 10, y + 14);
  const sx = (wx) => x + 10 + (wx / 3200) * (w - 20);
  const sy = (wy) => y + 26 + (wy / 2000) * (h - 36);
  for (const planet of state.map.planets) {
    ctx.fillStyle = planet.charted ? planet.color : '#5a6274';
    ctx.beginPath();
    ctx.arc(sx(planet.x), sy(planet.y), planet.charted ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
    if (!planet.charted) {
      ctx.fillStyle = '#c8d2e8';
      ctx.font = '9px sans-serif';
      ctx.fillText('?', sx(planet.x) - 2, sy(planet.y) - 7);
    }
  }
  ctx.fillStyle = '#7ac4ff';
  ctx.fillRect(sx(state.map.station.x) - 3, sy(state.map.station.y) - 3, 6, 6);
  for (const wreck of state.map.wrecks) {
    if (!wreck.charted) continue;
    ctx.fillStyle = '#ffc857';
    ctx.fillRect(sx(wreck.x) - 2, sy(wreck.y) - 2, 4, 4);
  }
  // Viewport rectangle.
  const cam = state.camera;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(sx(cam.x), sy(cam.y), (CANVAS_WIDTH / cam.zoom / 3200) * (w - 20), (CANVAS_HEIGHT / cam.zoom / 2000) * (h - 36));
  // The skiff.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx(state.ship.x), sy(state.ship.y), 3.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawHelpStrip(ctx, state) {
  const harvestable = state.phase === 'playing' ? nearestHarvestable(state) : null;
  let hint = 'WASD fly · SPACE scan · H harvest · F dock · click map to mark';
  if (harvestable) {
    const name = harvestable.kind === 'planet'
      ? `${harvestable.target.name} — hold H to harvest ${harvestable.target.resource}`
      : harvestable.kind === 'wreck'
        ? `${harvestable.target.name} — hold H to salvage`
        : 'asteroid field — hold H to mine ore';
    hint = `▸ ${name}`;
  } else if (nearStation(state) && !state.docked) {
    hint = '▸ In dock range — press F to dock at Lantern Station';
  }
  ctx.fillStyle = 'rgba(8, 12, 30, 0.7)';
  ctx.fillRect(12, CANVAS_HEIGHT - 34, ctx.measureText(hint).width + 260, 22);
  ctx.fillStyle = PALETTE.hudCyan;
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(hint, 20, CANVAS_HEIGHT - 23);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.textAlign = 'right';
  ctx.fillText(`drift ${Math.round(driftSpeed(state.ship))} u/s · M mute · P pause`, CANVAS_WIDTH - 20, CANVAS_HEIGHT - 23);
  ctx.textAlign = 'left';
}

function drawBanner(ctx, state) {
  const w = 560;
  const x = (CANVAS_WIDTH - w) / 2;
  const y = 84;
  ctx.save();
  ctx.globalAlpha = Math.min(1, state.banner.until);
  panel(ctx, x, y, w, 64);
  ctx.fillStyle = PALETTE.hudGold;
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(state.banner.title, CANVAS_WIDTH / 2, y + 22);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '13px sans-serif';
  ctx.fillText(state.banner.subtitle, CANVAS_WIDTH / 2, y + 44);
  ctx.restore();
  ctx.textAlign = 'left';
}

function drawDockPanel(ctx, state) {
  const w = 460;
  const h = 268;
  const x = (CANVAS_WIDTH - w) / 2;
  const y = CANVAS_HEIGHT - h - 52;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.hudGold;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('LANTERN STATION — OUTFITTER', x + 16, y + 24);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '12px sans-serif';
  ctx.fillText(`Fuel refills automatically while docked · ${1} cr per unit · hold value ${cargoValue(state.cargo)} cr`, x + 16, y + 44);
  let lineY = y + 74;
  for (const upgrade of state.upgrades) {
    const owned = upgrade.owned;
    const afford = state.credits >= upgrade.price;
    ctx.fillStyle = owned ? PALETTE.hudGreen : afford ? PALETTE.hudText : PALETTE.hudDim;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`[${upgrade.key}]  ${upgrade.name}`, x + 16, lineY);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '12px sans-serif';
    ctx.fillText(upgrade.desc, x + 200, lineY);
    ctx.textAlign = 'right';
    ctx.fillStyle = owned ? PALETTE.hudGreen : PALETTE.hudGold;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(owned ? 'INSTALLED' : `${upgrade.price} cr`, x + w - 16, lineY);
    ctx.textAlign = 'left';
    lineY += 30;
  }
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '12px sans-serif';
  ctx.fillText('Press 1–4 to buy · F to undock and fly on', x + 16, y + h - 20);
}

// ---- Full-screen states ----

export function drawTitleScreen(ctx, state) {
  drawGame(ctx, state, 0);
  ctx.fillStyle = 'rgba(5, 8, 20, 0.72)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const cx = CANVAS_WIDTH / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudGold;
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText('EMBERLIGHT SURVEY', cx, 170);
  ctx.fillStyle = PALETTE.hudCyan;
  ctx.font = '20px sans-serif';
  ctx.fillText('Chart the Ember Reach before the expedition clock runs out', cx, 210);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '15px sans-serif';
  let y = 280;
  for (const line of BRIEFING) {
    ctx.fillText(line, cx, y);
    y += 28;
  }
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '14px sans-serif';
  y += 18;
  const controls = [
    'W / ↑ thrust (burns fuel)      A D / ← → turn      S / ↓ brake',
    'SPACE scan pulse      H harvest beside a world      F dock at the station',
    '1–4 buy upgrades while docked      Click the map to mark a destination',
  ];
  for (const line of controls) {
    ctx.fillText(line, cx, y);
    y += 24;
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  const blink = Math.floor(performance.now() / 600) % 2 === 0;
  if (blink) ctx.fillText('— PRESS ENTER TO LAUNCH —', cx, y + 36);
  ctx.textAlign = 'left';
}

export function drawPausedScreen(ctx, state) {
  ctx.fillStyle = 'rgba(5, 8, 20, 0.6)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText('EXPEDITION PAUSED', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 10);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('Press P to resume · the clock is holding', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 28);
  ctx.textAlign = 'left';
}

export function drawGameOverScreen(ctx, state, summary) {
  ctx.fillStyle = 'rgba(5, 8, 20, 0.78)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const cx = CANVAS_WIDTH / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudGold;
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('EXPEDITION COMPLETE', cx, 180);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '20px sans-serif';
  ctx.fillText(`The Wayfinder returns with ${summary.worldsCharted} of ${summary.worldsTotal} worlds charted.`, cx, 230);
  const rows = [
    ['FINAL SCORE', `${summary.score}`],
    ['Discoveries', `${summary.discoveries}`],
    ['Credits earned', `${summary.credits} cr`],
    ['Cargo still aboard', `${summary.cargoLeft} units`],
  ];
  let y = 300;
  for (const [label, value] of rows) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(label, cx - 20, y);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(value, cx + 20, y);
    y += 40;
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  const blink = Math.floor(performance.now() / 600) % 2 === 0;
  if (blink) ctx.fillText('— PRESS R TO FLY AGAIN —', cx, y + 30);
  ctx.textAlign = 'left';
}

// Canvas rendering, v2: the world is blitted from pre-rendered sprites
// (baked at load), the camera carries trauma shake and the interface is
// drawn from cached layouts — a frame is blits and text, not gradients.

import { CANVAS_WIDTH, CANVAS_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT, PALETTE, BRIEFING, CONTROLS, LOADING_TIPS, SCAN_CHARGE_SECONDS, FLARE_WARNING_SECONDS } from './config.js';
import { clampNumber, formatClock } from './random.js';
import { LOG_COLORS } from './log.js';
import { driftSpeed } from './ship.js';
import { cargoValue, nearStation } from './economy.js';
import { nearestHarvestable, scannerRadius } from './scanner.js';
import { asteroidVariant } from './sprites.js';
import { shakeOffset, easeOutCubic, easeInCubic, easeOutBack, easeOutExpo, countUpValue, flashAlpha } from './tween.js';
import { floaterRise, floaterAlpha } from './particles.js';
import { currentStep, guidanceProgress } from './guidance.js';
import { flareSecondsLeft } from './events.js';
import { drawFlareTelegraph, drawImpactFrame, drawDomainGrade, drawFlareSparks, hashRand } from './fx.js';

export function drawGame(ctx, state, timeMs) {
  const shake = shakeOffset(state);
  ctx.save();
  if (shake.x || shake.y || shake.rot) {
    ctx.translate(CANVAS_WIDTH / 2 + shake.x, CANVAS_HEIGHT / 2 + shake.y);
    ctx.rotate(shake.rot);
    ctx.translate(-CANVAS_WIDTH / 2, -CANVAS_HEIGHT / 2);
  }
  drawSpace(ctx, state, timeMs);
  drawAsteroids(ctx, state);
  drawWrecksAndAnomalies(ctx, state, timeMs);
  drawStation(ctx, state, timeMs);
  drawPlanets(ctx, state, timeMs);
  drawFlareTelegraphs(ctx, state);
  drawScanPulse(ctx, state);
  drawParticles(ctx, state);
  drawRings(ctx, state);
  drawShip(ctx, state);
  drawFlareAftermath(ctx, state);
  drawFloaters(ctx, state);
  drawNavMarker(ctx, state);
  ctx.restore();
}

function toScreen(state, x, y) {
  const cam = state.camera;
  return { x: (x - cam.x) * cam.zoom, y: (y - cam.y) * cam.zoom };
}

function drawSpace(ctx, state, timeMs) {
  const cam = state.camera;
  const sprites = state.sprites;
  if (!sprites) {
    const gradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    gradient.addColorStop(0, PALETTE.spaceTop);
    gradient.addColorStop(1, PALETTE.spaceBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    return;
  }
  // World background: one blit of the visible region of the baked chart.
  const viewW = CANVAS_WIDTH / cam.zoom;
  const viewH = CANVAS_HEIGHT / cam.zoom;
  const bg = sprites.background;
  ctx.drawImage(
    bg.canvas,
    cam.x * bg.scale, cam.y * bg.scale, viewW * bg.scale, viewH * bg.scale,
    0, 0, CANVAS_WIDTH, CANVAS_HEIGHT,
  );
  // Stars: points straight from the chart data, three parallax depths
  // under one fill style, each twinkling on its own phase. A few hundred
  // small rects cost almost nothing; the pre-rendered full-screen tiles
  // this replaced cost ~17ms a frame in blits on software renderers —
  // measured, not guessed (tools/layerprobe.mjs).
  ctx.fillStyle = '#e8f0ff';
  for (const star of state.map.stars) {
    const sx = ((star.x - cam.x * star.parallax) % CANVAS_WIDTH + CANVAS_WIDTH) % CANVAS_WIDTH;
    const sy = ((star.y - cam.y * star.parallax) % CANVAS_HEIGHT + CANVAS_HEIGHT) % CANVAS_HEIGHT;
    ctx.globalAlpha = (0.3 + star.size * 0.24) * (0.72 + 0.28 * Math.sin(timeMs / 900 + star.twinkle));
    ctx.fillRect(sx, sy, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

function drawPlanets(ctx, state, timeMs) {
  const zoom = state.camera.zoom;
  for (const planet of state.map.planets) {
    const s = toScreen(state, planet.x, planet.y);
    const r = planet.radius * zoom;
    if (s.x < -r - 190 || s.x > CANVAS_WIDTH + r + 190 || s.y < -r - 190 || s.y > CANVAS_HEIGHT + r + 190) continue;
    const sprite = state.sprites?.planets.get(`${planet.id}:${planet.charted ? 1 : 0}`);
    if (sprite) {
      const size = sprite.extent * 2 * zoom;
      ctx.drawImage(sprite.canvas, s.x - size / 2, s.y - size / 2, size, size);
    }
    // Living touches the bake cannot hold: a storm's slow swirl, an aurora
    // world's shimmer — one cheap overlay each, only for those kinds.
    if (planet.charted && planet.kind === 'storm') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.20)';
      ctx.lineWidth = Math.max(1.5, r * 0.07);
      const swirl = timeMs / 2600 + planet.seed;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r * 0.55, swirl, swirl + Math.PI * 1.1);
      ctx.stroke();
      ctx.restore();
    } else if (planet.charted && planet.kind === 'aurora') {
      ctx.save();
      ctx.globalAlpha = 0.10 + 0.06 * Math.sin(timeMs / 800 + planet.seed);
      ctx.fillStyle = '#8ffce0';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y - r * 0.3, r * 0.95, r * 0.3, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.textAlign = 'center';
    if (planet.charted) {
      ctx.fillStyle = '#eaf2ff';
      ctx.font = `bold ${Math.max(13, 15 * zoom)}px sans-serif`;
      ctx.fillText(planet.name, s.x, s.y - r - 10);
      ctx.fillStyle = '#9fd8e8';
      ctx.font = `${Math.max(11, 12 * zoom)}px sans-serif`;
      const yieldText = planet.yieldLeft > 0
        ? `${planet.resource} · ${planet.yieldLeft}/${planet.yieldTotal} left · ${planet.price} cr`
        : `${planet.resource} · depleted`;
      ctx.fillText(yieldText, s.x, s.y + r + 18);
    } else {
      ctx.fillStyle = '#c8d2e8';
      ctx.font = `bold ${Math.max(15, 18 * zoom)}px sans-serif`;
      ctx.fillText('?  UNCHARTED', s.x, s.y - r - 10);
      ctx.fillStyle = '#8fa3c8';
      ctx.font = `${Math.max(11, 12 * zoom)}px sans-serif`;
      ctx.fillText('scan to chart this world', s.x, s.y + r + 18);
    }
  }
}

function drawAsteroids(ctx, state) {
  const zoom = state.camera.zoom;
  for (const rock of state.map.asteroids) {
    const s = toScreen(state, rock.x, rock.y);
    const r = rock.radius * zoom;
    if (s.x < -r - 30 || s.x > CANVAS_WIDTH + r + 30 || s.y < -r - 30 || s.y > CANVAS_HEIGHT + r + 30) continue;
    const sprite = state.sprites ? asteroidVariant(state.sprites, rock) : null;
    if (sprite) {
      const size = rock.radius * 2.2 * zoom;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(rock.angle);
      ctx.drawImage(sprite.canvas, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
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
  if (nearStation(state) && !state.docked) {
    ctx.fillStyle = 'rgba(122, 196, 255, 0.12)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 26, 0, Math.PI * 2);
    ctx.fill();
  }
  const sprite = state.sprites?.station;
  if (sprite) {
    const size = sprite.extent * 2 * state.camera.zoom;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(timeMs / 9000);
    ctx.drawImage(sprite.canvas, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  ctx.fillStyle = '#ffd27a';
  if (Math.sin(timeMs / 300) > 0) {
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
}

function drawShip(ctx, state) {
  const ship = state.ship;
  const s = toScreen(state, ship.x, ship.y);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(ship.heading + Math.PI / 2 + ship.roll * 0.55);
  // Engine flame: length follows the smoothed flame value, so the plume
  // spools up and settles instead of snapping on and off. The flicker is
  // a seeded hash of the animation clock — the same frame always draws
  // the same flame, so screenshots stay reproducible.
  if (ship.flame > 0.03) {
    const flicker = 12 + hashRand(Math.floor(state.animT * 24), 5) * 8;
    const length = (10 + flicker + 12) * ship.flame;
    const flame = ctx.createLinearGradient(0, 10, 0, 10 + length);
    flame.addColorStop(0, '#ffd27a');
    flame.addColorStop(0.5, '#ff7a3d');
    flame.addColorStop(1, 'rgba(255, 122, 61, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-5, 10);
    ctx.lineTo(0, 10 + length);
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

// While a flare counts down, every world's shadow wears its warning
// indicator (fx.js): the disc on screen is exactly the disc the flare
// rule checks, so shelter reads at a glance. Drawn over the worlds,
// under everything the player steers by.
function drawFlareTelegraphs(ctx, state) {
  const left = flareSecondsLeft(state);
  if (left < 0 || state.phase !== 'playing') return;
  const u = 1 - left / FLARE_WARNING_SECONDS;
  const zoom = state.camera.zoom;
  for (const planet of state.map.planets) {
    const s = toScreen(state, planet.x, planet.y);
    const r = (planet.radius + 130) * zoom;
    if (s.x < -r - 20 || s.x > CANVAS_WIDTH + r + 20 || s.y < -r - 20 || s.y > CANVAS_HEIGHT + r + 20) continue;
    drawFlareTelegraph(ctx, s.x, s.y, r, u, state.animT);
  }
}

// The flare's aftermath: seeded sparks off the hull for the half-second
// after a hit — a pure function of the time since the impact, replayed
// identically every frame it is drawn.
function drawFlareAftermath(ctx, state) {
  const age = state.animT - state.fx.impactAt;
  if (age < 0 || age > 0.62) return;
  const s = toScreen(state, state.fx.impactX, state.fx.impactY);
  drawFlareSparks(ctx, s.x, s.y, age);
}

function drawScanPulse(ctx, state) {
  // The wind-up: light gathers into the dish, contracting faster and
  // faster (easeInCubic) until the pulse releases.
  if (state.scanner.charge > 0) {
    const progress = 1 - state.scanner.charge / SCAN_CHARGE_SECONDS;
    const s = toScreen(state, state.ship.x, state.ship.y);
    // The indicator before the wave: a dashed ring at the pulse's full
    // reach, shown while the charge gathers — the spell-indicator
    // contract, the area promised before the effect fires.
    ctx.save();
    ctx.globalAlpha = 0.22 * (1 - progress);
    ctx.strokeStyle = '#7ddc8a';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(s.x, s.y, scannerRadius(state.scanner) * state.camera.zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    const r = (15 + 40 * (1 - easeInCubic(progress))) * state.camera.zoom;
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.55 * progress;
    ctx.strokeStyle = '#7ddc8a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#eafff0';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 2 + 3 * progress, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const pulse = state.scanner.pulse;
  if (!pulse) return;
  const s = toScreen(state, pulse.x, pulse.y);
  const r = pulse.radius * state.camera.zoom;
  const fade = 1 - pulse.radius / pulse.maxRadius;
  // Hard colour tiers — dark edge, main colour, white core — the energy
  // reads as a drawn stroke, not a glow gradient.
  ctx.save();
  const tiers = [
    { width: 7, style: `rgba(20, 60, 36, ${0.5 * fade})` },
    { width: 3.2, style: `rgba(125, 220, 138, ${0.9 * fade})` },
    { width: 1.3, style: `rgba(234, 255, 240, ${0.95 * fade})` },
  ];
  for (const tier of tiers) {
    ctx.strokeStyle = tier.style;
    ctx.lineWidth = tier.width;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7ddc8a';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('SCANNING…', s.x, s.y + r + 20);
}

// Shockwave rings: born bright, out on an easeOutExpo curve, thinning as
// they grow — and at the end of their life they break into segments and
// come apart instead of fading politely away.
function drawRings(ctx, state) {
  const zoom = state.camera.zoom;
  for (const ring of state.rings.slots) {
    if (!ring.alive) continue;
    const s = toScreen(state, ring.x, ring.y);
    const k = Math.min(1, ring.t / ring.duration);
    const r = ring.maxRadius * easeOutExpo(k) * zoom;
    if (r < 2) continue;
    ctx.save();
    ctx.globalAlpha = Math.pow(1 - k, 1.4);
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = Math.max(0.5, 3.4 * (1 - k));
    if (k < 0.55) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const breakup = (k - 0.55) / 0.45; // 0 → intact, 1 → mostly gaps
      const segments = 7;
      const span = (Math.PI * 2) / segments;
      for (let i = 0; i < segments; i++) {
        const start = i * span + ring.x * 0.01;
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, start, start + span * (1 - breakup * 0.85));
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function drawParticles(ctx, state) {
  const zoom = state.camera.zoom;
  for (const p of state.particles.slots) {
    if (!p.alive) continue;
    const s = toScreen(state, p.x, p.y);
    if (s.x < -10 || s.x > CANVAS_WIDTH + 10 || s.y < -10 || s.y > CANVAS_HEIGHT + 10) continue;
    // A spark holds its brightness, then collapses at the end of its life
    // — shrinking fast in its last moments instead of fading linearly.
    const lr = p.life / p.maxLife;
    ctx.globalAlpha = Math.min(1, lr * 2.4);
    const size = p.size * zoom * (0.35 + 0.65 * lr);
    ctx.fillStyle = p.color;
    if (p.shape === 1) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, size, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(s.x - size, s.y - size, size * 2, size * 2);
    }
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state) {
  ctx.textAlign = 'center';
  for (const f of state.floaters.slots) {
    if (!f.alive) continue;
    const s = toScreen(state, f.x, f.y);
    ctx.save();
    ctx.globalAlpha = floaterAlpha(f);
    ctx.fillStyle = f.color;
    ctx.font = `bold ${f.size}px sans-serif`;
    ctx.fillText(f.text, s.x, s.y - floaterRise(f));
    ctx.restore();
  }
  ctx.textAlign = 'left';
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
  drawGuidanceTracker(ctx, state);
  drawFlareWarning(ctx, state);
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
  drawGauge(ctx, 300, 24, 170, 16, state.fuel / state.maxFuel, state.fuel < 25 ? PALETTE.fuelLow : '#7ddc8a', `FUEL ${Math.floor(state.fuel)} / ${state.maxFuel}`);
  const figures = [
    { label: 'CREDITS', value: `${state.credits} cr`, color: PALETTE.hudGold },
    { label: 'CARGO', value: `${state.cargo.units}/${state.cargo.capacity}`, color: PALETTE.hudCyan },
    { label: 'CHARTED', value: `${state.counts.charted}/${state.counts.total}`, color: '#c98bd6' },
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

// The log's wrapped lines are laid out once per log change, not per frame:
// measureText is the most expensive call in the old HUD and the text only
// changes when an entry lands.
const logLayoutCache = { version: -1, lines: [] };

function layoutLog(ctx, state) {
  if (logLayoutCache.version === state.log.version) return logLayoutCache.lines;
  ctx.font = '12px sans-serif';
  const lines = [];
  for (const entry of state.log.latest(7)) {
    const wrapped = wrapText(ctx, `${entry.at}  ${entry.text}`, 276);
    for (const line of wrapped.slice(0, 2)) {
      lines.push({ text: line, color: LOG_COLORS[entry.type] || PALETTE.hudText });
    }
  }
  logLayoutCache.version = state.log.version;
  logLayoutCache.lines = lines;
  return lines;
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
  const lines = layoutLog(ctx, state);
  ctx.font = '12px sans-serif';
  let lineY = y + 42;
  if (lines.length === 0) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('No discoveries yet — scan the dark.', x + 12, lineY);
  }
  for (const line of lines) {
    ctx.fillStyle = line.color;
    ctx.fillText(line.text, x + 12, lineY);
    lineY += 16;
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
  const sx = (wx) => x + 10 + (wx / WORLD_WIDTH) * (w - 20);
  const sy = (wy) => y + 26 + (wy / WORLD_HEIGHT) * (h - 36);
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
  for (const anomaly of state.map.anomalies) {
    if (!anomaly.charted) continue;
    ctx.fillStyle = '#ff9a3d';
    ctx.fillRect(sx(anomaly.x) - 2, sy(anomaly.y) - 2, 4, 4);
  }
  const cam = state.camera;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(sx(cam.x), sy(cam.y), (CANVAS_WIDTH / cam.zoom / WORLD_WIDTH) * (w - 20), (CANVAS_HEIGHT / cam.zoom / WORLD_HEIGHT) * (h - 36));
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx(state.ship.x), sy(state.ship.y), 3.5, 0, Math.PI * 2);
  ctx.fill();
}

const hintWidthCache = new Map();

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
  ctx.font = '12px sans-serif';
  let hintWidth = hintWidthCache.get(hint);
  if (hintWidth === undefined) {
    hintWidth = ctx.measureText(hint).width;
    if (hintWidthCache.size > 24) hintWidthCache.clear();
    hintWidthCache.set(hint, hintWidth);
  }
  ctx.fillStyle = 'rgba(8, 12, 30, 0.7)';
  ctx.fillRect(224, CANVAS_HEIGHT - 34, hintWidth + 24, 22);
  ctx.fillStyle = PALETTE.hudCyan;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(hint, 236, CANVAS_HEIGHT - 23);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.textAlign = 'right';
  ctx.fillText(`drift ${Math.round(driftSpeed(state.ship))} u/s · M mute · P pause`, CANVAS_WIDTH - 20, CANVAS_HEIGHT - 23);
  ctx.textAlign = 'left';
}

// The guidance tracker: the current objective, its coach's hint and a
// checkbox that pops a tick when a step lands.
function drawGuidanceTracker(ctx, state) {
  if (state.phase !== 'playing' || state.docked) return;
  const step = currentStep(state);
  if (!step) return;
  const progress = guidanceProgress(state);
  const w = 520;
  const x = (CANVAS_WIDTH - w) / 2;
  const y = 80;
  ctx.save();
  ctx.globalAlpha = 0.96;
  panel(ctx, x, y, w, 52);
  const pop = state.guidance.popT > 0 ? 1 + state.guidance.popT * 0.9 : 1;
  ctx.strokeStyle = PALETTE.hudGreen;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 14, y + 16, 18, 18);
  if (state.guidance.popT > 0) {
    ctx.save();
    ctx.translate(x + 23, y + 25);
    ctx.scale(pop, pop);
    ctx.strokeStyle = PALETTE.hudGreen;
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.lineTo(-1, 5);
    ctx.lineTo(6, -5);
    ctx.stroke();
    ctx.restore();
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 13.5px sans-serif';
  ctx.fillText(step.label, x + 44, y + 19);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '11.5px sans-serif';
  ctx.fillText(step.hint, x + 44, y + 38);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.hudGold;
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText(`GUIDANCE ${progress.step + 1}/${progress.total} · T to dismiss`, x + w - 12, y + 19);
  ctx.restore();
  ctx.textAlign = 'left';
}

function drawFlareWarning(ctx, state) {
  const left = flareSecondsLeft(state);
  if (left < 0 || state.phase !== 'playing') return;
  const cx = CANVAS_WIDTH / 2;
  const urgent = left < 4;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = urgent && Math.floor(state.animT * 4) % 2 === 0 ? '#ffffff' : PALETTE.hudRed;
  ctx.font = 'bold 21px sans-serif';
  ctx.fillText(`☀ SOLAR FLARE — ${left.toFixed(1)}s — DOCK OR TAKE SHELTER`, cx, 152);
  ctx.restore();
  ctx.textAlign = 'left';
}

function drawBanner(ctx, state) {
  const banner = state.banner;
  const w = 560;
  const x = (CANVAS_WIDTH - w) / 2;
  const enter = easeOutBack(Math.min(1, banner.age / 0.38));
  // Stack under whatever else owns the top strip: the guidance tracker,
  // then the flare countdown.
  let baseY = 84;
  if (currentStep(state) && !state.docked) baseY = 146;
  if (flareSecondsLeft(state) >= 0) baseY += 56;
  const y = baseY - (1 - enter) * 26;
  ctx.save();
  ctx.globalAlpha = Math.min(1, banner.until, banner.age / 0.15 + 0.2);
  panel(ctx, x, y, w, 64);
  ctx.fillStyle = PALETTE.hudGold;
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(banner.title, CANVAS_WIDTH / 2, y + 22);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '13px sans-serif';
  ctx.fillText(banner.subtitle, CANVAS_WIDTH / 2, y + 44);
  ctx.restore();
  ctx.textAlign = 'left';
}

function drawDockPanel(ctx, state) {
  const w = 480;
  const rows = state.upgrades.length;
  const h = 108 + rows * 30;
  const x = (CANVAS_WIDTH - w) / 2;
  const slide = easeOutCubic(Math.min(1, (state.animT - state.dockedAt) / 0.35));
  const y = CANVAS_HEIGHT - h - 52 + (1 - slide) * 30;
  ctx.save();
  ctx.globalAlpha = slide;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.hudGold;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('LANTERN STATION — OUTFITTER', x + 16, y + 24);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '12px sans-serif';
  ctx.fillText(`Fuel refills automatically while docked · 1 cr per unit · hold value ${cargoValue(state.cargo)} cr`, x + 16, y + 44);
  let lineY = y + 74;
  state.upgrades.forEach((upgrade, i) => {
    const rowRect = { x: x + 8, y: lineY - 14, w: w - 16, h: 28 };
    state.uiRows.push({ ...rowRect, action: 'buy', key: upgrade.key, index: i });
    const hovered = state.input.mouse.x >= rowRect.x && state.input.mouse.x <= rowRect.x + rowRect.w
      && state.input.mouse.y >= rowRect.y && state.input.mouse.y <= rowRect.y + rowRect.h;
    if (hovered && !upgrade.owned) {
      ctx.fillStyle = 'rgba(122, 196, 255, 0.13)';
      ctx.beginPath();
      ctx.roundRect(rowRect.x, rowRect.y, rowRect.w, rowRect.h, 6);
      ctx.fill();
    }
    const owned = upgrade.owned;
    const afford = state.credits >= upgrade.price;
    ctx.fillStyle = owned ? PALETTE.hudGreen : afford ? PALETTE.hudText : PALETTE.hudDim;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`[${upgrade.key}]  ${upgrade.name}`, x + 16, lineY);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '12px sans-serif';
    ctx.fillText(upgrade.desc, x + 208, lineY);
    ctx.textAlign = 'right';
    ctx.fillStyle = owned ? PALETTE.hudGreen : PALETTE.hudGold;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(owned ? 'INSTALLED' : `${upgrade.price} cr`, x + w - 16, lineY);
    ctx.textAlign = 'left';
    lineY += 30;
  });
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '12px sans-serif';
  ctx.fillText('Press 1–6 or click a row to buy · F to undock and fly on', x + 16, y + h - 18);
  ctx.restore();
}

// ---- Encounters: the choice modal ---------------------------------------

export function drawEventModal(ctx, state) {
  const active = state.events.active;
  if (!active) return;
  ctx.fillStyle = 'rgba(4, 6, 16, 0.62)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  // The domain move: while a hail is open, the Reach itself is graded
  // violet-to-ember under the panel — the other party's weather, eased
  // in over half a second from the moment the transmission arrived.
  drawDomainGrade(ctx, easeOutCubic(Math.min(1, (state.animT - (active.at || 0)) / 0.5)));
  const w = 620;
  const enter = easeOutBack(Math.min(1, (state.animT - (active.at || 0)) / 0.3));
  const bodyLines = wrapText(ctx, active.body, w - 64);
  const h = 128 + bodyLines.length * 19 + active.options.length * 44;
  const x = (CANVAS_WIDTH - w) / 2;
  const y = (CANVAS_HEIGHT - h) / 2 - 20 + (1 - enter) * 18;
  ctx.save();
  ctx.globalAlpha = Math.min(1, enter + 0.25);
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.hudGold;
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(active.title, CANVAS_WIDTH / 2, y + 28);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '13.5px sans-serif';
  let lineY = y + 58;
  for (const line of bodyLines) {
    ctx.fillText(line, CANVAS_WIDTH / 2, lineY);
    lineY += 19;
  }
  lineY += 12;
  ctx.textAlign = 'left';
  active.options.forEach((option, i) => {
    const rowRect = { x: x + 18, y: lineY - 17, w: w - 36, h: 36 };
    state.uiRows.push({ ...rowRect, action: 'event', index: i });
    const hovered = state.input.mouse.x >= rowRect.x && state.input.mouse.x <= rowRect.x + rowRect.w
      && state.input.mouse.y >= rowRect.y && state.input.mouse.y <= rowRect.y + rowRect.h;
    ctx.fillStyle = hovered && option.enabled ? 'rgba(255, 200, 87, 0.16)' : 'rgba(122, 196, 255, 0.07)';
    ctx.strokeStyle = option.enabled ? PALETTE.hudBorder : 'rgba(122, 140, 170, 0.25)';
    ctx.beginPath();
    ctx.roundRect(rowRect.x, rowRect.y, rowRect.w, rowRect.h, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = option.enabled ? PALETTE.hudText : PALETTE.hudDim;
    ctx.font = 'bold 13.5px sans-serif';
    const note = option.enabled ? '' : (option.disabledNote || '');
    ctx.fillText(`[${i + 1}]  ${option.label}${note}`, rowRect.x + 14, lineY + 1);
    lineY += 44;
  });
  ctx.restore();
  ctx.textAlign = 'left';
}

// ---- Loading --------------------------------------------------------------

export function drawLoadingScreen(ctx, state) {
  const gradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
  gradient.addColorStop(0, '#070a20');
  gradient.addColorStop(1, '#150e2e');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  // Sparse starfield straight from the chart data — no twinkle maths, this
  // screen has work to do.
  ctx.fillStyle = '#dfe9ff';
  for (let i = 0; i < state.map.stars.length; i += 2) {
    const star = state.map.stars[i];
    ctx.globalAlpha = 0.25 + star.parallax * 0.6;
    ctx.fillRect((star.x * 0.4) % CANVAS_WIDTH, (star.y * 0.4) % CANVAS_HEIGHT, star.size, star.size);
  }
  ctx.globalAlpha = 1;
  const cx = CANVAS_WIDTH / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(122, 196, 255, 0.5)';
  ctx.font = '15px sans-serif';
  ctx.fillText('L A N T E R N   C A R T O G R A P H Y   G U I L D', cx, 218);
  ctx.fillStyle = PALETTE.hudGold;
  ctx.font = 'bold 58px sans-serif';
  ctx.fillText('EMBERLIGHT SURVEY', cx, 268);
  ctx.fillStyle = PALETTE.hudCyan;
  ctx.font = '17px sans-serif';
  ctx.fillText('Chart the Ember Reach before the expedition clock runs out', cx, 308);
  // Progress: a ruled chart-line that fills gold as the systems come up.
  const barW = 520;
  const barX = cx - barW / 2;
  const barY = 392;
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(barX, barY, barW, 14);
  ctx.fillStyle = PALETTE.hudGold;
  ctx.fillRect(barX + 2, barY + 2, (barW - 4) * clampNumber(state.loading.progress, 0, 1), 10);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(state.loading.label, cx, barY + 36);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '13px sans-serif';
  ctx.fillText(`${Math.round(state.loading.progress * 100)}%`, cx, barY + 60);
  const tip = LOADING_TIPS[state.loading.tipIndex % LOADING_TIPS.length];
  ctx.fillStyle = '#a9bcdf';
  ctx.font = 'italic 14.5px sans-serif';
  ctx.fillText(`“ ${tip} ”`, cx, 560);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '12px sans-serif';
  ctx.fillText('All charts are drawn locally. No signal leaves the skiff.', cx, CANVAS_HEIGHT - 36);
  ctx.textAlign = 'left';
}

// ---- Menus ------------------------------------------------------------------

const TITLE_ITEMS = [
  { label: 'LAUNCH EXPEDITION', action: 'launch' },
  { label: 'HOW TO FLY', action: 'help' },
  { label: 'SOUND', action: 'sound' },
  { label: 'PARTICLES', action: 'particles' },
];

const PAUSE_ITEMS = [
  { label: 'RESUME', action: 'resume' },
  { label: 'RESTART EXPEDITION', action: 'restart' },
  { label: 'SOUND', action: 'sound' },
  { label: 'QUIT TO TITLE', action: 'title' },
];

// Shared menu renderer: staggered entrance, hover + keyboard selection,
// a gold rule that grows under the chosen row. Rows are registered for the
// main loop's click handling.
function drawMenuItems(ctx, state, items, selected, cx, startY, rowH) {
  items.forEach((item, i) => {
    const delay = i * 0.07;
    const k = easeOutCubic(clampNumber((state.menu.animT - delay) / 0.3, 0, 1));
    const y = startY + i * rowH + (1 - k) * 14;
    const w = 380;
    const rect = { x: cx - w / 2, y: y - rowH / 2 + 4, w, h: rowH - 8 };
    state.uiRows.push({ ...rect, action: item.action, index: i, menu: true });
    const label = item.action === 'sound'
      ? `SOUND: ${state.audio.muted ? 'OFF' : 'ON'}`
      : item.action === 'particles'
        ? `PARTICLES: ${densityName(state.fx.density)}`
        : item.label;
    ctx.save();
    ctx.globalAlpha = k;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (i === selected) {
      ctx.fillStyle = 'rgba(255, 200, 87, 0.10)';
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 8);
      ctx.fill();
      ctx.fillStyle = PALETTE.hudGold;
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText(`▸ ${label} ◂`, cx, y);
      ctx.fillRect(cx - 60 * k, y + rowH / 2 - 6, 120 * k, 2);
    } else {
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = '19px sans-serif';
      ctx.fillText(label, cx, y);
    }
    ctx.restore();
  });
  ctx.textAlign = 'left';
}

export function drawTitleScreen(ctx, state) {
  drawGame(ctx, state, state.animT * 1000);
  const fade = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
  fade.addColorStop(0, 'rgba(5, 8, 20, 0.74)');
  fade.addColorStop(0.6, 'rgba(5, 8, 20, 0.85)');
  fade.addColorStop(1, 'rgba(5, 8, 20, 0.92)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const cx = CANVAS_WIDTH / 2;
  const enter = easeOutCubic(Math.min(1, state.menu.animT / 0.5));
  ctx.save();
  ctx.globalAlpha = enter;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(122, 196, 255, 0.55)';
  ctx.font = '14px sans-serif';
  ctx.fillText('L A N T E R N   C A R T O G R A P H Y   G U I L D   P R E S E N T S', cx, 108);
  ctx.fillStyle = 'rgba(122, 196, 255, 0.35)';
  ctx.font = 'bold 62px sans-serif';
  ctx.fillText('EMBERLIGHT SURVEY', cx + 2, 160 + 2);
  ctx.fillStyle = PALETTE.hudGold;
  ctx.fillText('EMBERLIGHT SURVEY', cx, 160);
  ctx.fillStyle = PALETTE.hudCyan;
  ctx.font = '19px sans-serif';
  ctx.fillText('Chart the Ember Reach before the expedition clock runs out', cx, 204);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '14.5px sans-serif';
  let y = 252;
  for (const line of BRIEFING) {
    ctx.fillText(line, cx, y);
    y += 25;
  }
  ctx.restore();
  if (state.menu.helpOpen) {
    drawHelpOverlay(ctx, state);
  } else {
    drawMenuItems(ctx, state, TITLE_ITEMS, state.menu.titleIndex, cx, 428, 52);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '12.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('↑ ↓ or mouse to choose · ENTER to confirm · gamepad flies too — stick + A · one tank, ten minutes, fourteen sites', cx, CANVAS_HEIGHT - 30);
    ctx.textAlign = 'left';
  }
}

function drawHelpOverlay(ctx, state) {
  const w = 640;
  const h = 430;
  const x = (CANVAS_WIDTH - w) / 2;
  const y = 300;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.hudGold;
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('HOW TO FLY THE WAYFINDER', CANVAS_WIDTH / 2, y + 30);
  ctx.font = '13.5px sans-serif';
  let lineY = y + 68;
  for (const control of CONTROLS) {
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hudCyan;
    ctx.font = 'bold 13.5px sans-serif';
    ctx.fillText(control.keys, CANVAS_WIDTH / 2 - 16, lineY);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '13.5px sans-serif';
    ctx.fillText(control.action, CANVAS_WIDTH / 2 + 16, lineY);
    lineY += 27;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '12.5px sans-serif';
  ctx.fillText('Dock to sell and refit. Encounters will hail you — answer with 1 / 2 or a click.', CANVAS_WIDTH / 2, y + h - 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('— ENTER or ESC to return —', CANVAS_WIDTH / 2, y + h - 20);
  ctx.textAlign = 'left';
}

export function drawPausedScreen(ctx, state) {
  ctx.fillStyle = 'rgba(5, 8, 20, 0.62)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const cx = CANVAS_WIDTH / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText('EXPEDITION PAUSED', cx, 268);
  ctx.font = '14.5px sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('The clock is holding. The Reach waits with it.', cx, 302);
  drawMenuItems(ctx, state, PAUSE_ITEMS, state.menu.pauseIndex, cx, 372, 50);
  ctx.textAlign = 'left';
}

export function drawGameOverScreen(ctx, state, summary) {
  ctx.fillStyle = 'rgba(5, 8, 20, 0.8)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const cx = CANVAS_WIDTH / 2;
  const since = state.animT - state.overAt;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.hudCyan;
  ctx.font = '14px sans-serif';
  ctx.fillText('T H E   W A Y F I N D E R   R E T U R N S', cx, 128);
  ctx.fillStyle = PALETTE.hudGold;
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('EXPEDITION COMPLETE', cx, 172);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(summary.rank, cx, 222);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '17px sans-serif';
  ctx.fillText(`The Wayfinder returns with ${summary.worldsCharted} of ${summary.worldsTotal} worlds charted — ${summary.sitesCharted} of ${summary.sitesTotal} sites in all.`, cx, 258);
  const rows = [
    ['FINAL SCORE', countUpValue(since, 1.1, summary.score)],
    ['Discoveries', countUpValue(since - 0.15, 1.0, summary.discoveries)],
    ['Credits earned', `${countUpValue(since - 0.3, 1.0, summary.credits)} cr`],
    ['Cargo still aboard', `${summary.cargoLeft} units`],
  ];
  let y = 322;
  rows.forEach(([label, value], i) => {
    const k = easeOutCubic(clampNumber((since - i * 0.12) / 0.4, 0, 1));
    ctx.save();
    ctx.globalAlpha = k;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(label, cx - 20, y);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${value}`, cx + 20, y);
    ctx.restore();
    y += 42;
  });
  const rowRect = { x: cx - 130, y: y + 6, w: 260, h: 40 };
  state.uiRows.push({ ...rowRect, action: 'restart' });
  const hovered = state.input.mouse.x >= rowRect.x && state.input.mouse.x <= rowRect.x + rowRect.w
    && state.input.mouse.y >= rowRect.y && state.input.mouse.y <= rowRect.y + rowRect.h;
  ctx.save();
  ctx.globalAlpha = easeOutCubic(clampNumber((since - 0.5) / 0.4, 0, 1));
  ctx.fillStyle = hovered ? 'rgba(255, 200, 87, 0.16)' : 'rgba(122, 196, 255, 0.08)';
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.beginPath();
  ctx.roundRect(rowRect.x, rowRect.y, rowRect.w, rowRect.h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FLY AGAIN  (R)', cx, rowRect.y + 21);
  ctx.restore();
  ctx.textAlign = 'left';
}

// The flash beat, drawn over the world and the HUD alike: a wash of the
// beat's colour at the alpha the timing layer currently holds. (A canvas
// vignette used to live here too; it was measured at ~1–3ms a frame on
// software renderers and cut — the Reach is dark enough at the edges.)
export function drawFlashOverlay(ctx, state) {
  const alpha = flashAlpha(state);
  if (alpha <= 0.004) return;
  ctx.fillStyle = `rgba(${state.fx.flash.color}, ${alpha.toFixed(3)})`;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
}

// The impact frame, drawn over world and HUD alike in the first fifth of
// a second after a flare hit: one inverted beat, then the ray burst at
// the point of impact (fx.js holds the pure timing law).
export function drawImpactOverlay(ctx, state) {
  const age = state.animT - state.fx.impactAt;
  if (age < 0 || age >= 0.18) return;
  const s = toScreen(state, state.fx.impactX, state.fx.impactY);
  drawImpactFrame(ctx, s.x, s.y, age);
}

// Names for the particle-density knob's four stops.
function densityName(density) {
  if (density <= 0.25) return 'LOW';
  if (density <= 0.5) return 'MEDIUM';
  if (density <= 1) return 'HIGH';
  return 'ULTRA';
}


// The survey skiff: thrust, drift and fuel. Thrust is the only thing that
// spends fuel, so every burn is a decision about where the Reach is worth it.

import { WORLD_WIDTH, WORLD_HEIGHT } from './config.js';
import { clampNumber } from './random.js';
import { held } from './input.js';

export function createShip() {
  return {
    x: 520,
    y: 1000,
    vx: 0,
    vy: 0,
    heading: -Math.PI / 2,
    thrusting: false,
    braking: false,
    thrustPower: 260,
    turnRate: 2.6,
    radius: 14,
    flame: 0,
    roll: 0, // visual banking while turning, eased toward the turn input
  };
}

export function steerShip(ship, input, dt, engineMultiplier) {
  ship.thrusting = false;
  ship.braking = false;
  let turning = 0;
  if (held(input, 'left')) { ship.heading -= ship.turnRate * dt; turning -= 1; }
  if (held(input, 'right')) { ship.heading += ship.turnRate * dt; turning += 1; }
  // Banking: the hull leans into a turn and settles level out of it. Purely
  // visual — the flight model never reads the roll.
  const targetRoll = turning * 0.38;
  ship.roll += (targetRoll - ship.roll) * Math.min(1, dt * 9);
  if (held(input, 'thrust')) {
    const power = ship.thrustPower * engineMultiplier;
    ship.vx += Math.cos(ship.heading) * power * dt;
    ship.vy += Math.sin(ship.heading) * power * dt;
    ship.thrusting = true;
    ship.flame = 1;
  } else {
    ship.flame = Math.max(0, ship.flame - dt * 4);
  }
  if (held(input, 'brake')) {
    ship.braking = true;
    const damp = Math.exp(-2.2 * dt);
    ship.vx *= damp;
    ship.vy *= damp;
  }
  // Gentle drag keeps drift readable without killing momentum.
  const drag = Math.exp(-0.12 * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  const maxSpeed = 340;
  if (speed > maxSpeed) {
    ship.vx = (ship.vx / speed) * maxSpeed;
    ship.vy = (ship.vy / speed) * maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = clampNumber(ship.x, 40, WORLD_WIDTH - 40);
  ship.y = clampNumber(ship.y, 40, WORLD_HEIGHT - 40);
}

// Soft collision: bounce off a planet's edge instead of clipping through it.
export function bounceOffWorld(ship, body) {
  const dx = ship.x - body.x;
  const dy = ship.y - body.y;
  const d = Math.hypot(dx, dy);
  const minDistance = body.radius + ship.radius + 2;
  if (d > 0 && d < minDistance) {
    const nx = dx / d;
    const ny = dy / d;
    ship.x = body.x + nx * minDistance;
    ship.y = body.y + ny * minDistance;
    const into = ship.vx * nx + ship.vy * ny;
    if (into < 0) {
      ship.vx -= into * nx * 1.6;
      ship.vy -= into * ny * 1.6;
    }
    return true;
  }
  return false;
}

// Fuel burn for one frame of thrust, in fuel units per second.
export function thrustFuelPerSecond() {
  return 6;
}

// How far the skiff drifts in one frame at its current velocity (for the
// HUD's drift readout).
export function driftSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

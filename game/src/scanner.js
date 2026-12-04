// Scanning and discovery: a pulse goes out, grey “?” marks turn into named
// worlds, and every first chart lands in the log with a bonus.

import {
  SCAN_COST_FUEL,
  SCAN_COOLDOWN_SECONDS,
  SCAN_BASE_RADIUS,
  DISCOVERY_BONUS_CREDITS,
  DISCOVERY_BONUS_SCORE,
} from './config.js';
import { distanceBetween } from './random.js';

export function createScanner() {
  return {
    cooldown: 0,
    pulse: null, // { x, y, radius, maxRadius } while a pulse is expanding
    radiusBonus: 0,
  };
}

export function scannerRadius(scanner) {
  return SCAN_BASE_RADIUS + scanner.radiusBonus;
}

export function canScan(state) {
  return (
    state.phase === 'playing' &&
    state.scanner.cooldown <= 0 &&
    state.fuel >= SCAN_COST_FUEL &&
    !state.docked
  );
}

export function fireScan(state) {
  if (!canScan(state)) return false;
  state.fuel -= SCAN_COST_FUEL;
  state.scanner.cooldown = SCAN_COOLDOWN_SECONDS;
  state.scanner.pulse = {
    x: state.ship.x,
    y: state.ship.y,
    radius: 10,
    maxRadius: scannerRadius(state.scanner),
  };
  state.audio.ping();
  return true;
}

// Advance the pulse; anything it touches is charted, first-time finds pay.
export function updateScanner(state, dt) {
  const scanner = state.scanner;
  scanner.cooldown = Math.max(0, scanner.cooldown - dt);
  if (!scanner.pulse) return;
  const pulse = scanner.pulse;
  pulse.radius += 520 * dt;
  revealWithin(state, pulse.x, pulse.y, pulse.radius);
  if (pulse.radius >= pulse.maxRadius) scanner.pulse = null;
}

function revealWithin(state, x, y, radius) {
  const map = state.map;
  for (const planet of map.planets) {
    if (!planet.charted && distanceBetween(x, y, planet.x, planet.y) <= radius + planet.radius) {
      chartPlanet(state, planet);
    }
  }
  for (const wreck of map.wrecks) {
    if (!wreck.charted && distanceBetween(x, y, wreck.x, wreck.y) <= radius + wreck.radius) {
      wreck.charted = true;
      state.discoveries += 1;
      state.credits += DISCOVERY_BONUS_CREDITS;
      state.score += DISCOVERY_BONUS_SCORE;
      state.log.add('discovery', `Wreck charted — ${wreck.name}: salvage ${wreck.salvage} cr. ${wreck.note}`);
      state.banner.show(`WRECK FOUND — ${wreck.name}`, `Salvage it up close for ${wreck.salvage} credits`);
      state.audio.discovery();
    }
  }
  for (const anomaly of map.anomalies) {
    if (!anomaly.charted && distanceBetween(x, y, anomaly.x, anomaly.y) <= radius + anomaly.radius) {
      anomaly.charted = true;
      state.discoveries += 1;
      state.credits += anomaly.bonus;
      state.score += DISCOVERY_BONUS_SCORE;
      state.log.add('discovery', `Anomaly charted — ${anomaly.name}: +${anomaly.bonus} cr. ${anomaly.note}`);
      state.banner.show(`ANOMALY CHARTED — ${anomaly.name}`, anomaly.note);
      state.audio.discovery();
    }
  }
}

function chartPlanet(state, planet) {
  planet.charted = true;
  planet.discoveredAt = state.elapsed;
  state.discoveries += 1;
  state.credits += DISCOVERY_BONUS_CREDITS;
  state.score += DISCOVERY_BONUS_SCORE;
  state.log.add(
    'discovery',
    `Discovered ${planet.name} — ${planet.kind}, rich in ${planet.resource} (${planet.price} cr/unit).`,
  );
  state.banner.show(
    `NEW DISCOVERY — ${planet.name}`,
    `${planet.kind} world · ${planet.resource} · ${planet.price} cr per unit`,
  );
  state.audio.discovery();
}

// Harvesting beside a world and salvaging a wreck: hold H, fill the hold.

import { HARVEST_RANGE } from './config.js';

export function nearestHarvestable(state) {
  const { ship, map } = state;
  for (const planet of map.planets) {
    if (!planet.charted || planet.yieldLeft <= 0) continue;
    const d = distanceBetween(ship.x, ship.y, planet.x, planet.y) - planet.radius;
    if (d <= HARVEST_RANGE) return { kind: 'planet', target: planet };
  }
  for (const rock of map.asteroids) {
    if (rock.oreLeft <= 0) continue;
    const d = distanceBetween(ship.x, ship.y, rock.x, rock.y) - rock.radius;
    if (d <= HARVEST_RANGE) return { kind: 'asteroid', target: rock };
  }
  for (const wreck of map.wrecks) {
    if (!wreck.charted || wreck.salvaged) continue;
    const d = distanceBetween(ship.x, ship.y, wreck.x, wreck.y) - wreck.radius;
    if (d <= HARVEST_RANGE) return { kind: 'wreck', target: wreck };
  }
  return null;
}

export function harvestTick(state, dt) {
  const found = nearestHarvestable(state);
  if (!found || state.cargo.units >= state.cargo.capacity) return;
  state.harvestProgress += dt;
  if (state.harvestProgress < 0.9) return;
  state.harvestProgress = 0;
  if (found.kind === 'planet') {
    const planet = found.target;
    planet.yieldLeft -= 1;
    state.cargo.units += 1;
    state.cargo.load.push({ name: planet.resource, price: planet.price });
    state.score += 10;
    state.log.add('harvest', `Harvested 1 ${planet.resource} from ${planet.name} (${planet.yieldLeft} left).`);
    state.audio.harvest();
  } else if (found.kind === 'asteroid') {
    const rock = found.target;
    rock.oreLeft -= 1;
    state.cargo.units += 1;
    state.cargo.load.push({ name: 'belt ore', price: 8 });
    state.score += 10;
    state.log.add('harvest', 'Mined 1 belt ore from the asteroid field.');
    state.audio.harvest();
  } else {
    const wreck = found.target;
    wreck.salvaged = true;
    state.credits += wreck.salvage;
    state.score += wreck.salvage;
    state.log.add('discovery', `Salvaged ${wreck.name} for ${wreck.salvage} credits.`);
    state.banner.show(`SALVAGED — ${wreck.name}`, `+${wreck.salvage} credits recovered from the wreck`);
    state.audio.discovery();
  }
}

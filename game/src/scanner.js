// Scanning and discovery: a pulse goes out, grey “?” marks turn into named
// worlds, and every first chart lands in the log with a bonus.

import {
  SCAN_COOLDOWN_SECONDS,
  SCAN_BASE_RADIUS,
  SCAN_CHARGE_SECONDS,
  DISCOVERY_BONUS_CREDITS,
  DISCOVERY_BONUS_SCORE,
} from './config.js';
import { distanceBetween } from './random.js';
import { burst, spawnFloater, harvestStream, spawnRing } from './particles.js';
import { hitStop, triggerFlash, easeOutExpo } from './tween.js';
import { refreshCounts } from './state.js';

export function createScanner() {
  return {
    cooldown: 0,
    charge: 0, // wind-up seconds left before the pulse releases
    pulse: null, // { x, y, radius, maxRadius, age, duration } while expanding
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
    state.scanner.charge <= 0 &&
    state.fuel >= state.scanCost &&
    !state.docked
  );
}

export function fireScan(state) {
  if (!canScan(state)) return false;
  state.fuel -= state.scanCost;
  state.scanner.cooldown = SCAN_COOLDOWN_SECONDS;
  // The pulse gathers before it flies: a breath of contraction, then the
  // release. Nothing in the Reach moves at constant speed.
  state.scanner.charge = SCAN_CHARGE_SECONDS;
  return true;
}

// Advance the charge, then the pulse. The front expands on an easeOutExpo
// curve — leaping out of the gate, settling at the rim — and everything it
// passes is charted at the moment the wavefront reaches it, so a scan
// visibly sweeps the dark instead of blinking it all on at once.
export function updateScanner(state, dt) {
  const scanner = state.scanner;
  scanner.cooldown = Math.max(0, scanner.cooldown - dt);
  if (scanner.charge > 0) {
    scanner.charge -= dt;
    if (scanner.charge <= 0) {
      scanner.charge = 0;
      const cellsOwned = state.upgrades.some((u) => u.apply === 'cells' && u.owned);
      scanner.pulse = {
        x: state.ship.x,
        y: state.ship.y,
        radius: 6,
        maxRadius: scannerRadius(scanner),
        age: 0,
        duration: 0.62 * (cellsOwned ? 0.77 : 1),
      };
      state.audio.ping();
    }
    return;
  }
  if (!scanner.pulse) return;
  const pulse = scanner.pulse;
  pulse.age += dt;
  const k = Math.min(1, pulse.age / pulse.duration);
  pulse.radius = Math.max(6, pulse.maxRadius * easeOutExpo(k));
  revealWithin(state, pulse.x, pulse.y, pulse.radius);
  if (k >= 1) scanner.pulse = null;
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
      discoveryJuice(state, wreck.x, wreck.y);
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
      discoveryJuice(state, anomaly.x, anomaly.y);
    }
  }
}

// The moment a find lands, the beats fire together: hit-stop freezes a
// breath, a shockwave ring tears out and breaks up at the rim, a gold
// burst in hard colour tiers, the numbers pop where they happened, and a
// wash of light crosses the frame. Feel only — the rewards themselves
// were already granted by the caller.
function discoveryJuice(state, x, y) {
  hitStop(state, 0.045);
  triggerFlash(state, '255, 200, 87', 0.2, 0.28);
  spawnRing(state.rings, x, y, { maxRadius: 66, color: '#ffc857', duration: 0.5 });
  burst(state.particles, x, y, {
    count: 14,
    ramp: ['#fff6dd', '#ffc857', '#b06a1e'],
    speed: 120,
    life: 0.7,
    density: state.fx.density,
  });
  spawnFloater(state.floaters, x, y - 24, `+${DISCOVERY_BONUS_SCORE}`, '#ffc857', 15);
  refreshCounts(state);
}

function chartPlanet(state, planet) {
  planet.charted = true;
  planet.discoveredAt = state.elapsed;
  state.discoveries += 1;
  state.credits += DISCOVERY_BONUS_CREDITS;
  state.score += DISCOVERY_BONUS_SCORE;
  state.log.add(
    'discovery',
    `Discovered ${planet.name} — ${planet.kind}, rich in ${planet.resource} (${planet.price} cr/unit). ${planet.flavor}`,
  );
  state.banner.show(
    `NEW DISCOVERY — ${planet.name}`,
    `${planet.kind} world · ${planet.resource} · ${planet.price} cr per unit`,
  );
  state.audio.discovery();
  discoveryJuice(state, planet.x, planet.y);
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
  // Matter on the move: a stream of motes runs from the site to the hold
  // while the scoop works, tinted with what is being gathered.
  const tint = found.kind === 'planet' ? found.target.color : found.kind === 'wreck' ? '#ffc857' : '#ffd27a';
  harvestStream(state.particles, found.target.x, found.target.y, state.ship.x, state.ship.y, tint, state.fx.density);
  if (state.harvestProgress < state.harvestSeconds) return;
  state.harvestProgress = 0;
  if (found.kind === 'planet') {
    const planet = found.target;
    planet.yieldLeft -= 1;
    state.cargo.units += 1;
    state.cargo.load.push({ name: planet.resource, price: planet.price });
    state.score += 10;
    state.guidance.flags.harvested = true;
    state.log.add('harvest', `Harvested 1 ${planet.resource} from ${planet.name} (${planet.yieldLeft} left).`);
    spawnFloater(state.floaters, state.ship.x, state.ship.y - 26, `+1 ${planet.resource}`, '#7ddc8a', 13);
    state.audio.harvest();
  } else if (found.kind === 'asteroid') {
    const rock = found.target;
    rock.oreLeft -= 1;
    state.cargo.units += 1;
    state.cargo.load.push({ name: 'belt ore', price: 8 });
    state.score += 10;
    state.guidance.flags.harvested = true;
    state.log.add('harvest', 'Mined 1 belt ore from the asteroid field.');
    spawnFloater(state.floaters, state.ship.x, state.ship.y - 26, '+1 belt ore', '#7ddc8a', 13);
    state.audio.harvest();
  } else {
    const wreck = found.target;
    wreck.salvaged = true;
    state.credits += wreck.salvage;
    state.score += wreck.salvage;
    state.log.add('discovery', `Salvaged ${wreck.name} for ${wreck.salvage} credits.`);
    state.banner.show(`SALVAGED — ${wreck.name}`, `+${wreck.salvage} credits recovered from the wreck`);
    burst(state.particles, wreck.x, wreck.y, { count: 18, ramp: ['#fff6dd', '#ffc857', '#b06a1e'], speed: 140, density: state.fx.density });
    spawnRing(state.rings, wreck.x, wreck.y, { maxRadius: 58, color: '#ffc857', duration: 0.5 });
    spawnFloater(state.floaters, wreck.x, wreck.y - 24, `+${wreck.salvage} cr`, '#ffc857', 15);
    state.audio.discovery();
  }
}

// The station economy: sell the hold, buy fuel, buy upgrades. Credits are
// the expedition's score and its fuel at once — spending is the strategy.

import { REFUEL_PRICE_PER_UNIT, UPGRADE_DEFS, DOCK_RANGE, SCAN_COST_WITH_CELLS, HARVEST_SECONDS_WITH_SCOOP } from './config.js';
import { distanceBetween } from './random.js';
import { spawnFloater, spawnRing } from './particles.js';
import { triggerFlash } from './tween.js';

export function createCargo(capacity) {
  return { units: 0, capacity, load: [] };
}

export function cargoValue(cargo) {
  return cargo.load.reduce((sum, item) => sum + item.price, 0);
}

export function nearStation(state) {
  const station = state.map.station;
  return distanceBetween(state.ship.x, state.ship.y, station.x, station.y) - station.radius <= DOCK_RANGE;
}

export function dockAtStation(state) {
  if (state.docked || !nearStation(state)) return false;
  state.docked = true;
  state.dockedAt = state.animT;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.audio.dock();
  spawnRing(state.rings, state.map.station.x, state.map.station.y, { maxRadius: 120, color: '#7ac4ff', duration: 0.6 });
  state.guidance.flags.docked = true;
  const value = cargoValue(state.cargo);
  if (value > 0) {
    state.credits += value;
    state.score += value;
    state.log.add('sale', `Sold ${state.cargo.units} units at ${state.map.station.name} for ${value} credits.`);
    spawnFloater(state.floaters, state.map.station.x, state.map.station.y - 84, `+${value} cr`, '#ffc857', 17);
    state.cargo.units = 0;
    state.cargo.load = [];
  } else {
    state.log.add('info', `Docked at ${state.map.station.name}. Hold is empty — nothing to sell.`);
  }
  state.banner.show(`DOCKED — ${state.map.station.name}`, 'Fuel, sell and upgrade here · press F to undock');
  return true;
}

export function undock(state) {
  if (!state.docked) return;
  state.docked = false;
  state.log.add('info', `Undocked from ${state.map.station.name}. The Reach is waiting.`);
  state.audio.undock();
}

export function refuelTick(state, dt) {
  if (!state.docked) return;
  if (state.fuel >= state.maxFuel) return;
  const rate = 14; // fuel units per second while docked
  const want = Math.min(rate * dt, state.maxFuel - state.fuel);
  const afford = Math.min(want, state.credits / REFUEL_PRICE_PER_UNIT);
  if (afford <= 0) return;
  state.fuel += afford;
  // Charge whole credits for fractional fuel: the debt accumulates until a
  // full credit is owed, so refuelling is never free and never overcharges.
  state.refuelDebt = (state.refuelDebt || 0) + afford * REFUEL_PRICE_PER_UNIT;
  const pay = Math.floor(state.refuelDebt);
  if (pay > 0) {
    state.credits -= pay;
    state.refuelDebt -= pay;
  }
}

// Upgrades: one-time purchases, each bought at most once per expedition.

export function createUpgrades() {
  return UPGRADE_DEFS.map((def) => ({ ...def, owned: false }));
}

export function buyUpgrade(state, key) {
  if (!state.docked) return false;
  const upgrade = state.upgrades.find((u) => u.key === key);
  if (!upgrade || upgrade.owned) return false;
  if (state.credits < upgrade.price) {
    state.log.add('warning', `Cannot afford ${upgrade.name} (${upgrade.price} cr).`);
    state.audio.denied();
    return false;
  }
  state.credits -= upgrade.price;
  upgrade.owned = true;
  if (upgrade.apply === 'tank') state.maxFuel += 40;
  if (upgrade.apply === 'scanner') state.scanner.radiusBonus += 160;
  if (upgrade.apply === 'engine') state.engineMultiplier += 0.35;
  if (upgrade.apply === 'cargo') state.cargo.capacity += 4;
  if (upgrade.apply === 'cells') state.scanCost = SCAN_COST_WITH_CELLS;
  if (upgrade.apply === 'scoop') state.harvestSeconds = HARVEST_SECONDS_WITH_SCOOP;
  state.guidance.flags.bought = true;
  state.log.add('info', `Installed ${upgrade.name} — ${upgrade.desc}.`);
  state.banner.show(`UPGRADE INSTALLED — ${upgrade.name}`, upgrade.desc);
  triggerFlash(state, '255, 200, 87', 0.16, 0.3);
  spawnRing(state.rings, state.ship.x, state.ship.y, { maxRadius: 84, color: '#ffc857', duration: 0.5 });
  state.audio.fanfare();
  return true;
}

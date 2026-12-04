// Central expedition state: one object the loop, the systems and the
// renderer all read, so the rules live in one place.

import {
  EXPEDITION_SECONDS,
  START_FUEL,
  START_CARGO_CAPACITY,
} from './config.js';
import { buildStarMap } from './starmap.js';
import { createShip } from './ship.js';
import { createScanner } from './scanner.js';
import { createCargo, createUpgrades } from './economy.js';
import { createDiscoveryLog, createBanner } from './log.js';
import { createAudio } from './audio.js';
import { createInput, resetInput } from './input.js';

export function createGameState() {
  const map = buildStarMap();
  return {
    phase: 'title', // title | playing | paused | over
    map,
    ship: createShip(),
    scanner: createScanner(),
    cargo: createCargo(START_CARGO_CAPACITY),
    upgrades: createUpgrades(),
    log: createDiscoveryLog(),
    banner: createBanner(),
    audio: createAudio(),
    input: createInput(),
    fuel: START_FUEL,
    maxFuel: START_FUEL,
    credits: 0,
    score: 0,
    discoveries: 0,
    elapsed: 0,
    timeLeft: EXPEDITION_SECONDS,
    engineMultiplier: 1,
    docked: false,
    harvestProgress: 0,
    refuelDebt: 0,
    lowFuelWarned: false,
    camera: { x: 0, y: 0, zoom: 1 },
    particles: [],
    navHint: '',
  };
}

export function resetExpedition(state) {
  // Keep the input and audio objects: the key listeners were bound to this
  // input at load, so replacing it would send every later key to a dead
  // object and the skiff would never answer the helm again.
  const keepInput = state.input;
  const keepAudio = state.audio;
  const fresh = createGameState();
  for (const key of Object.keys(fresh)) state[key] = fresh[key];
  state.input = keepInput;
  state.audio = keepAudio;
  resetInput(state.input);
  state.phase = 'playing';
  state.log.add('info', `Expedition launched. Chart ${state.map.planets.length} worlds in ${state.map.planets.length + state.map.wrecks.length + state.map.anomalies.length} sites before the clock runs out.`);
  state.log.add('info', 'Scan with SPACE. Uncharted worlds show as grey “?”.');
  state.banner.show('EXPEDITION LAUNCHED', 'Chart the Ember Reach — the clock is running');
}

// Expedition end: score tallies discoveries, credits and cargo sold.
export function expeditionSummary(state) {
  const charted = state.map.planets.filter((p) => p.charted).length;
  return {
    score: state.score,
    credits: state.credits,
    discoveries: state.discoveries,
    worldsCharted: charted,
    worldsTotal: state.map.planets.length,
    cargoLeft: state.cargo.units,
  };
}

export function isExpeditionOver(state) {
  return state.timeLeft <= 0 || state.fuel <= 0;
}

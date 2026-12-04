// Central expedition state: one object the loop, the systems and the
// renderer all read, so the rules live in one place. v2 adds the feel and
// presentation state beside the rules: loading, menus, guidance, events,
// shake, tweens, pooled particles and the baked sprite set.

import {
  EXPEDITION_SECONDS,
  START_FUEL,
  START_CARGO_CAPACITY,
  SCAN_COST_FUEL,
  HARVEST_SECONDS,
  SURVEY_RANKS,
} from './config.js';
import { buildStarMap, countCharted, countDiscoverable } from './starmap.js';
import { createShip } from './ship.js';
import { createScanner } from './scanner.js';
import { createCargo, createUpgrades } from './economy.js';
import { createDiscoveryLog, createBanner } from './log.js';
import { createAudio } from './audio.js';
import { createInput, resetInput } from './input.js';
import { createShake, createFlash } from './tween.js';
import { createParticles, createFloaters, createRings } from './particles.js';
import { createEvents } from './events.js';
import { createGuidance } from './guidance.js';

export function createGameState() {
  const map = buildStarMap();
  return {
    phase: 'loading', // loading | title | playing | paused | over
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
    scanCost: SCAN_COST_FUEL,
    harvestSeconds: HARVEST_SECONDS,
    docked: false,
    dockedAt: 0, // animT when the current docking began (panel slide-in)
    harvestProgress: 0,
    refuelDebt: 0,
    lowFuelWarned: false,
    camera: { x: 0, y: 0, zoom: 1 },
    counts: { charted: 0, total: countDiscoverable(map) },
    // v2 presentation and systems state.
    sprites: null, // baked by the loading sequence, then kept across runs
    loading: { progress: 0, label: 'Waking the Wayfinder…', tipIndex: 0, tipTime: 0, done: false },
    fx: {
      shake: createShake(),
      hitStop: 0,
      flash: createFlash(),
      impactAt: -10, // animT of the last flare impact (the impact-frame beat)
      impactX: 0, // where the flare landed, world space (ray burst origin)
      impactY: 0,
      density: 1, // particle density knob 0.25–2 (title menu setting)
      cinema: { level: 0, target: 0 }, // letterbox bars, eased toward target
    },
    tweens: [],
    particles: createParticles(),
    rings: createRings(),
    floaters: createFloaters(),
    events: createEvents(),
    guidance: createGuidance(),
    menu: { titleIndex: 0, pauseIndex: 0, helpOpen: false, animT: 0 },
    transition: { t: 0 }, // seconds since the current phase began (fade-in)
    animT: 0, // free-running animation clock, advances even when paused
    overAt: 0, // animT when the debrief opened (drives the count-up)
    uiRows: [], // clickable rows registered by the renderer each frame
    exhaustAcc: 0, // thrust-exhaust spawn accumulator (steady at any fps)
    bumpCooldown: 0, // collision-juice rate limiter
  };
}

// Charted counts change only when something is charted: refresh them there
// instead of filtering the whole map every frame for the HUD.
export function refreshCounts(state) {
  state.counts.charted = countCharted(state.map).total;
  state.counts.total = countDiscoverable(state.map);
}

export function resetExpedition(state) {
  // Keep the input and audio objects: the key listeners were bound to this
  // input at load, so replacing it would send every later key to a dead
  // object and the skiff would never answer the helm again. The baked
  // sprites also survive: the Reach is seed-fixed, so the art stays valid.
  const keepInput = state.input;
  const keepAudio = state.audio;
  const keepSprites = state.sprites;
  const keepDensity = state.fx.density; // a setting, not run state
  const fresh = createGameState();
  for (const key of Object.keys(fresh)) state[key] = fresh[key];
  state.input = keepInput;
  state.audio = keepAudio;
  state.sprites = keepSprites;
  state.fx.density = keepDensity;
  resetInput(state.input);
  state.phase = 'playing';
  state.transition.t = 0;
  refreshCounts(state);
  state.log.add('info', `Expedition launched. Chart ${state.map.planets.length} worlds in ${state.counts.total} sites before the clock runs out.`);
  state.log.add('info', 'Scan with SPACE. Uncharted worlds show as grey “?”.');
  state.banner.show('EXPEDITION LAUNCHED', 'Chart the Ember Reach — the clock is running');
}

// Expedition end: score tallies discoveries, credits and cargo sold.
export function expeditionSummary(state) {
  const charted = state.map.planets.filter((p) => p.charted).length;
  const sites = countCharted(state.map).total;
  const rank = SURVEY_RANKS.find((r) => sites >= r.min) || SURVEY_RANKS[SURVEY_RANKS.length - 1];
  return {
    score: state.score,
    credits: state.credits,
    discoveries: state.discoveries,
    worldsCharted: charted,
    worldsTotal: state.map.planets.length,
    sitesCharted: sites,
    sitesTotal: state.counts.total,
    rank: rank.title,
    cargoLeft: state.cargo.units,
  };
}

export function isExpeditionOver(state) {
  return state.timeLeft <= 0 || state.fuel <= 0;
}

// Every phase change goes through here so the renderer's fade-in and the
// menus' entrance animations restart together.
export function setPhase(state, phase) {
  state.phase = phase;
  state.transition.t = 0;
  state.menu.animT = 0;
  if (phase === 'over') state.overAt = state.animT;
}

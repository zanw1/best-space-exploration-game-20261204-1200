// Emberlight Survey — bootstrap and the game loop, v2. A fixed-step
// simulation (120 Hz, accumulator) so the flight model is identical at any
// refresh rate; discrete input (menus, clicks, one-shot keys) is handled
// once per frame so no press can fall between steps. The loading sequence
// bakes the sprite set in slices, one per frame, behind the progress bar.

import { CANVAS_WIDTH, CANVAS_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT } from './config.js';
import { clampNumber } from './random.js';
import { createGameState, resetExpedition, expeditionSummary, isExpeditionOver, setPhase, refreshCounts } from './state.js';
import { bindInput, wasPressed, endFrameInput, updateNavMarker, mouseIn, pollGamepad, held } from './input.js';
import { steerShip, bounceOffWorld, thrustFuelPerSecond, driftSpeed } from './ship.js';
import { fireScan, updateScanner, harvestTick } from './scanner.js';
import { dockAtStation, undock, refuelTick, buyUpgrade } from './economy.js';
import {
  drawGame, drawHud, drawTitleScreen, drawPausedScreen, drawGameOverScreen,
  drawLoadingScreen, drawEventModal, drawFlashOverlay, drawImpactOverlay,
} from './render.js';
import { drawLetterbox } from './fx.js';
import { sceneFromUrl, stageScene } from './scenes.js';
import { startThrustHum, stopThrustHum, startAmbientPad } from './audio.js';
import { bakeBackground, bakePlanetSprite, bakeAsteroidSprites, bakeStationSprite } from './sprites.js';
import { updateParticles, updateFloaters, updateRings, exhaustPuff, burst } from './particles.js';
import { updateTweens, updateShake, updateHitStop, updateFlash, addTrauma } from './tween.js';
import { updateEvents, chooseEventOption, eventModalOpen } from './events.js';
import { updateGuidance, dismissGuidance } from './guidance.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const statusLine = document.getElementById('status');
const state = createGameState();
let summary = null;
let stagedScene = false;
// Test hook (read-only from the outside): lets an automated playtest read
// the expedition state. The game never reads it back.
window.__emberlight = state;

bindInput(state.input, canvas);
fitCanvasToWindow();
window.addEventListener('resize', fitCanvasToWindow);

function fitCanvasToWindow() {
  const scale = Math.min(window.innerWidth / CANVAS_WIDTH, window.innerHeight / CANVAS_HEIGHT);
  canvas.style.width = `${Math.floor(CANVAS_WIDTH * scale)}px`;
  canvas.style.height = `${Math.floor(CANVAS_HEIGHT * scale)}px`;
}

// ---- Loading: bake the Reach in slices, one honest step per frame --------

const spritesInProgress = { planets: new Map() };
const bootQueue = [];

function queueBootSteps() {
  const loading = state.loading;
  const planets = state.map.planets;
  bootQueue.push(() => {
    loading.progress = 0.07;
    loading.label = 'Plotting the Ember Reach…';
    spritesInProgress.background = bakeBackground();
  });
  bootQueue.push(() => {
    loading.progress = 0.18;
    loading.label = 'Inking the chart grid…';
  });
  for (let i = 0; i < planets.length; i += 3) {
    const slice = planets.slice(i, i + 3);
    bootQueue.push(() => {
      for (const planet of slice) {
        spritesInProgress.planets.set(`${planet.id}:0`, bakePlanetSprite(planet, false));
        spritesInProgress.planets.set(`${planet.id}:1`, bakePlanetSprite(planet, true));
      }
      loading.progress = 0.18 + 0.62 * ((i + slice.length) / planets.length);
      loading.label = 'Painting worlds — ink, ice and ember…';
    });
  }
  bootQueue.push(() => {
    loading.progress = 0.9;
    loading.label = 'Raising Lantern Station…';
    spritesInProgress.asteroids = bakeAsteroidSprites();
    spritesInProgress.station = bakeStationSprite(state.map.station);
  });
  bootQueue.push(() => {
    state.sprites = spritesInProgress;
    loading.progress = 1;
    loading.label = 'Charts ready';
    loading.done = true;
    setPhase(state, 'title');
  });
}

// A staged scene (?scene=…) is a frozen moment for screenshots: bake at
// once, compose the moment, hold the clock.
const scene = sceneFromUrl();
if (scene) {
  state.sprites = {
    background: bakeBackground(),
    planets: (() => {
      const baked = new Map();
      for (const planet of state.map.planets) {
        baked.set(`${planet.id}:0`, bakePlanetSprite(planet, false));
        baked.set(`${planet.id}:1`, bakePlanetSprite(planet, true));
      }
      return baked;
    })(),
    asteroids: bakeAsteroidSprites(),
    station: bakeStationSprite(state.map.station),
  };
  state.loading.done = true;
  state.loading.progress = 1;
  resetExpedition(state);
  stagedScene = stageScene(state, scene);
  refreshCounts(state);
  updateCamera(1, true);
} else {
  queueBootSteps();
  updateCamera(1, true);
}

// ---- The loop ---------------------------------------------------------------

const STEP = 1 / 120;
let accumulator = 0;
let lastTime = performance.now();
let statusClock = 99;

function frame(now) {
  requestAnimationFrame(frame);
  const frameDt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  state.animT += frameDt;
  state.transition.t += frameDt;
  state.menu.animT += frameDt;

  if (state.phase === 'loading') {
    state.loading.tipTime += frameDt;
    if (state.loading.tipTime > 3.6) {
      state.loading.tipTime = 0;
      state.loading.tipIndex += 1;
    }
    const step = bootQueue.shift();
    if (step) step();
  }

  // Feel systems run on frame time, not sim time: shake decays and tweens
  // land even while hit-stop holds the world still.
  updateHitStop(state, frameDt);
  updateFlash(state, frameDt);
  updateTweens(state, frameDt);
  updateShake(state, frameDt);

  if (!stagedScene && state.phase !== 'loading') {
    pollGamepad(state.input);
    // Cinema bars breathe toward their target on frame time: open while
    // a hail holds the world or the debrief is up, gone in open flight.
    const cinema = state.fx.cinema;
    cinema.target = eventModalOpen(state) || state.phase === 'over' ? 1 : 0;
    cinema.level += (cinema.target - cinema.level) * (1 - Math.exp(-5 * frameDt));
    if (Math.abs(cinema.target - cinema.level) < 0.002) cinema.level = cinema.target;
    handleFrameInput();
    if (state.fx.hitStop <= 0) {
      accumulator += frameDt;
      let steps = 0;
      while (accumulator >= STEP && steps < 12) {
        simulate(STEP);
        accumulator -= STEP;
        steps += 1;
      }
      if (steps === 12) accumulator = 0;
    }
  }

  draw(now);
  updateMenuHover();
  endFrameInput(state.input);
}
requestAnimationFrame(frame);

// ---- Discrete input: menus, clicks, one-shot keys (once per frame) ---------

const TITLE_ACTIONS = ['launch', 'help', 'sound', 'particles'];
const PAUSE_ACTIONS = ['resume', 'restart', 'sound', 'title'];

function handleFrameInput() {
  const input = state.input;
  if (wasPressed(input, 'KeyM')) toggleMute();
  if (input.mouse.clicked) handleClick();

  if (state.phase === 'title') {
    if (state.menu.helpOpen) {
      if (wasPressed(input, 'Enter') || wasPressed(input, 'Escape')) {
        state.menu.helpOpen = false;
        state.audio.uiSelect();
      }
      return;
    }
    if (wasPressed(input, 'ArrowUp') || wasPressed(input, 'KeyW')) moveMenu('titleIndex', TITLE_ACTIONS.length, -1);
    if (wasPressed(input, 'ArrowDown') || wasPressed(input, 'KeyS')) moveMenu('titleIndex', TITLE_ACTIONS.length, 1);
    if (wasPressed(input, 'Enter')) activateMenu(TITLE_ACTIONS[state.menu.titleIndex]);
    return;
  }

  if (state.phase === 'paused') {
    if (wasPressed(input, 'KeyP') || wasPressed(input, 'Escape')) {
      setPhase(state, 'playing');
      return;
    }
    if (wasPressed(input, 'ArrowUp') || wasPressed(input, 'KeyW')) moveMenu('pauseIndex', PAUSE_ACTIONS.length, -1);
    if (wasPressed(input, 'ArrowDown') || wasPressed(input, 'KeyS')) moveMenu('pauseIndex', PAUSE_ACTIONS.length, 1);
    if (wasPressed(input, 'Enter')) activateMenu(PAUSE_ACTIONS[state.menu.pauseIndex]);
    return;
  }

  if (state.phase === 'over') {
    if (wasPressed(input, 'KeyR') || wasPressed(input, 'Enter')) startExpedition();
    return;
  }

  if (state.phase !== 'playing') return;

  if (wasPressed(input, 'KeyP') || wasPressed(input, 'Escape')) {
    setPhase(state, 'paused');
    stopThrustHum(state.audio);
    return;
  }
  if (eventModalOpen(state)) {
    if (wasPressed(input, 'Digit1')) chooseEventOption(state, 0);
    if (wasPressed(input, 'Digit2')) chooseEventOption(state, 1);
    return;
  }
  if (wasPressed(input, 'KeyT')) dismissGuidance(state);
  if (wasPressed(input, 'KeyF')) {
    if (state.docked) undock(state);
    else dockAtStation(state);
  }
  if (state.docked) {
    for (let n = 1; n <= 6; n++) {
      if (wasPressed(input, `Digit${n}`)) buyUpgrade(state, `${n}`);
    }
  } else if (wasPressed(input, 'Space')) {
    fireScan(state);
  }
}

function moveMenu(key, count, delta) {
  state.menu[key] = (state.menu[key] + delta + count) % count;
  state.audio.uiMove();
}

function activateMenu(action) {
  state.audio.uiSelect();
  if (action === 'launch' || action === 'restart') startExpedition();
  else if (action === 'help') state.menu.helpOpen = true;
  else if (action === 'sound') toggleMute();
  else if (action === 'particles') cycleDensity();
  else if (action === 'resume') setPhase(state, 'playing');
  else if (action === 'title') {
    summary = null;
    stopThrustHum(state.audio);
    setPhase(state, 'title');
  }
}

// The particle-density knob: four stops, cycled from the title menu. It
// scales how many sparks the pooled effects spawn — never what they mean.
const DENSITY_STOPS = [0.25, 0.5, 1, 2];

function cycleDensity() {
  const current = DENSITY_STOPS.indexOf(state.fx.density);
  state.fx.density = DENSITY_STOPS[(current + 1) % DENSITY_STOPS.length];
  state.log.add('info', `Particle density ${state.fx.density}×.`);
}

function toggleMute() {
  const muted = state.audio.toggleMute();
  state.log.add('info', muted ? 'Sound muted.' : 'Sound on.');
}

function startExpedition() {
  state.audio.ensure();
  resetExpedition(state);
  setPhase(state, 'playing');
  summary = null;
  startAmbientPad(state.audio);
}

// Clicks resolve against the rows the renderer registered last frame —
// exactly what was on screen when the player clicked.
function handleClick() {
  const input = state.input;
  const cx = input.mouse.clickX;
  const cy = input.mouse.clickY;
  const row = state.uiRows.find((r) => cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h);
  if (state.phase === 'title') {
    if (state.menu.helpOpen) {
      state.menu.helpOpen = false;
      state.audio.uiSelect();
      return;
    }
    if (row && row.menu) activateMenu(row.action);
    return;
  }
  if (state.phase === 'paused') {
    if (row && row.menu) activateMenu(row.action);
    return;
  }
  if (state.phase === 'over') {
    if (row && row.action === 'restart') startExpedition();
    return;
  }
  if (state.phase !== 'playing') return;
  if (eventModalOpen(state)) {
    if (row && row.action === 'event') chooseEventOption(state, row.index);
    return;
  }
  if (row && row.action === 'buy') {
    buyUpgrade(state, row.key);
    return;
  }
  if (!row) updateNavMarker(input, state.camera, state.camera.zoom);
}

// Hovering a menu row selects it, so mouse and keyboard never disagree.
function updateMenuHover() {
  if (state.phase !== 'title' && state.phase !== 'paused') return;
  if (state.menu.helpOpen) return;
  const key = state.phase === 'title' ? 'titleIndex' : 'pauseIndex';
  for (const row of state.uiRows) {
    if (!row.menu) continue;
    if (mouseIn(state.input, row.x, row.y, row.w, row.h) && state.menu[key] !== row.index) {
      state.menu[key] = row.index;
      state.audio.uiMove();
    }
  }
}

// ---- Simulation: one fixed step of the expedition ---------------------------

function simulate(dt) {
  if (state.phase === 'title') {
    updateCamera(dt, false);
    return;
  }
  if (state.phase !== 'playing') return;

  state.banner.tick(dt);
  state.bumpCooldown = Math.max(0, state.bumpCooldown - dt);

  // An open hail freezes the world: the choice is the game right now. The
  // sparks already flying still settle.
  if (eventModalOpen(state)) {
    updateParticles(state.particles, dt);
    updateRings(state.rings, dt);
    updateFloaters(state.floaters, dt);
    return;
  }

  state.elapsed += dt;
  state.log.elapsed = state.elapsed;
  state.timeLeft -= dt;

  updateEvents(state, dt);
  updateGuidance(state, dt);

  // Docking and the station economy.
  if (state.docked) {
    refuelTick(state, dt);
    state.ship.thrusting = false;
    stopThrustHum(state.audio);
  } else {
    steerShip(state.ship, state.input, dt, state.engineMultiplier);
    if (state.ship.thrusting) state.guidance.flags.burned = true;
    if (state.ship.thrusting && state.fuel > 0) {
      state.fuel = Math.max(0, state.fuel - thrustFuelPerSecond() * dt);
      state.exhaustAcc += dt;
      const exhaustInterval = 1 / (30 * state.fx.density);
      while (state.exhaustAcc >= exhaustInterval) {
        state.exhaustAcc -= exhaustInterval;
        exhaustPuff(state.particles, state.ship);
      }
      startThrustHum(state.audio);
    } else {
      stopThrustHum(state.audio);
    }
    if (held(state.input, 'harvest')) harvestTick(state, dt);
    else state.harvestProgress = 0;
  }

  if (state.input.navTarget) {
    const dx = state.input.navTarget.x - state.ship.x;
    const dy = state.input.navTarget.y - state.ship.y;
    if (Math.hypot(dx, dy) < 60) state.input.navTarget = null;
  }

  updateScanner(state, dt);

  // Collisions, with a voice: a real impact shakes the hull and knocks
  // sparks off it, rate-limited so grinding along a limb stays quiet.
  const speedBefore = driftSpeed(state.ship);
  let bumped = false;
  for (const planet of state.map.planets) bumped = bounceOffWorld(state.ship, planet) || bumped;
  bumped = bounceOffWorld(state.ship, state.map.station) || bumped;
  for (const rock of state.map.asteroids) {
    rock.angle += rock.spin * dt;
    bumped = bounceOffWorld(state.ship, rock) || bumped;
  }
  if (bumped && speedBefore > 120 && state.bumpCooldown <= 0) {
    state.bumpCooldown = 0.25;
    addTrauma(state, 0.22);
    burst(state.particles, state.ship.x, state.ship.y, { count: 8, color: '#aab4c8', speed: 90, life: 0.4 });
    state.audio.thud();
  }

  // Low-fuel warning, once per crossing.
  if (state.fuel < 25 && !state.lowFuelWarned) {
    state.lowFuelWarned = true;
    state.log.add('warning', 'Fuel low — make for Lantern Station or the expedition strands.');
    state.banner.show('FUEL LOW', 'Burn carefully — the station is the only refill');
    state.audio.alarm();
  }
  if (state.fuel > 30) state.lowFuelWarned = false;

  updateParticles(state.particles, dt);
  updateRings(state.rings, dt);
  updateFloaters(state.floaters, dt);
  updateCamera(dt, false);

  if (isExpeditionOver(state)) {
    summary = expeditionSummary(state);
    setPhase(state, 'over');
    stopThrustHum(state.audio);
    state.audio.fanfare();
    state.log.add('info', `Expedition over — final score ${summary.score}.`);
  }
}

function updateCamera(dt, snap) {
  const zoom = state.camera.zoom;
  const viewW = CANVAS_WIDTH / zoom;
  const viewH = CANVAS_HEIGHT / zoom;
  const maxX = Math.max(0, WORLD_WIDTH - viewW);
  const maxY = Math.max(0, WORLD_HEIGHT - viewH);
  // Aim a little ahead of the drift, so the skiff flies into open frame.
  const goalX = clampNumber(state.ship.x + state.ship.vx * 0.35 - viewW / 2, 0, maxX);
  const goalY = clampNumber(state.ship.y + state.ship.vy * 0.35 - viewH / 2, 0, maxY);
  if (snap) {
    state.camera.x = goalX;
    state.camera.y = goalY;
    return;
  }
  const k = 1 - Math.exp(-6 * dt);
  state.camera.x += (goalX - state.camera.x) * k;
  state.camera.y += (goalY - state.camera.y) * k;
}

// ---- Draw ---------------------------------------------------------------------

function draw(now) {
  state.uiRows.length = 0;
  if (state.phase === 'loading') {
    drawLoadingScreen(ctx, state);
  } else if (state.phase === 'title') {
    drawTitleScreen(ctx, state);
  } else {
    drawGame(ctx, state, now);
    drawHud(ctx, state);
    drawFlashOverlay(ctx, state);
    drawImpactOverlay(ctx, state);
    if (eventModalOpen(state)) drawEventModal(ctx, state);
    if (state.phase === 'paused') drawPausedScreen(ctx, state);
    if (state.phase === 'over') drawGameOverScreen(ctx, state, summary || expeditionSummary(state));
    drawLetterbox(ctx, state.fx.cinema.level);
  }
  // The spoken status line changes at most once a second; writing it to
  // the DOM every frame was pure waste.
  const clockSecond = Math.ceil(state.timeLeft);
  if (statusLine && clockSecond !== statusClock) {
    statusClock = clockSecond;
    statusLine.textContent =
      `Emberlight Survey: fuel ${Math.floor(state.fuel)}, credits ${state.credits}, ` +
      `cargo ${state.cargo.units} of ${state.cargo.capacity}, ${state.discoveries} discoveries, ` +
      `${clockSecond} seconds left.`;
  }
}

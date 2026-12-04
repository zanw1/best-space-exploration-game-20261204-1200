// Emberlight Survey — bootstrap and the game loop. Wires input, systems and
// rendering together; the rules themselves live in the system modules.

import { CANVAS_WIDTH, CANVAS_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT } from './config.js';
import { createGameState, resetExpedition, expeditionSummary, isExpeditionOver } from './state.js';
import { bindInput, wasPressed, endFrameInput, updateNavMarker } from './input.js';
import { steerShip, bounceOffWorld, thrustFuelPerSecond } from './ship.js';
import { fireScan, updateScanner, harvestTick } from './scanner.js';
import { dockAtStation, undock, refuelTick, buyUpgrade } from './economy.js';
import { drawGame, drawHud, drawTitleScreen, drawPausedScreen, drawGameOverScreen } from './render.js';
import { sceneFromUrl, stageScene } from './scenes.js';
import { startThrustHum, stopThrustHum } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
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

// A staged scene (?scene=…) is a frozen moment for screenshots: the world
// renders, the clock holds, the ship keeps its flame.
const scene = sceneFromUrl();
if (scene) {
  resetExpedition(state);
  stagedScene = stageScene(state, scene);
  if (stagedScene) updateCamera(state);
} else {
  updateCamera(state);
}

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  if (!stagedScene) update(dt);
  draw(now);
  endFrameInput(state.input);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function update(dt) {
  const input = state.input;
  if (state.phase === 'title') {
    if (wasPressed(input, 'Enter')) {
      state.audio.ensure();
      resetExpedition(state);
      summary = null;
    }
    updateCamera(state);
    return;
  }
  if (state.phase === 'over') {
    if (wasPressed(input, 'KeyR')) {
      resetExpedition(state);
      summary = null;
    }
    return;
  }
  if (wasPressed(input, 'KeyP')) {
    state.phase = state.phase === 'paused' ? 'playing' : 'paused';
  }
  if (wasPressed(input, 'KeyM')) {
    const muted = state.audio.toggleMute();
    state.log.add('info', muted ? 'Sound muted.' : 'Sound on.');
  }
  if (state.phase === 'paused') return;
  if (state.phase !== 'playing') return;

  state.elapsed += dt;
  state.log.elapsed = state.elapsed;
  state.timeLeft -= dt;
  state.banner.tick(dt);

  // Docking and the station economy.
  if (wasPressed(input, 'KeyF')) {
    if (state.docked) undock(state);
    else dockAtStation(state);
  }
  if (state.docked) {
    refuelTick(state, dt);
    for (const key of ['Digit1', 'Digit2', 'Digit3', 'Digit4']) {
      if (wasPressed(input, key)) buyUpgrade(state, key.slice(-1));
    }
  }

  // Flying: thrust burns fuel, and an empty tank ends the expedition.
  if (!state.docked) {
    steerShip(state.ship, input, dt, state.engineMultiplier);
    if (state.ship.thrusting && state.fuel > 0) {
      state.fuel = Math.max(0, state.fuel - thrustFuelPerSecond() * dt);
      spawnExhaust(state);
      startThrustHum(state.audio);
    } else {
      stopThrustHum(state.audio);
    }
    if (wasPressed(input, 'Space')) fireScan(state);
    if (input.harvest) harvestTick(state, dt);
    else state.harvestProgress = 0;
  } else {
    state.ship.thrusting = false;
    stopThrustHum(state.audio);
  }

  updateNavMarker(input, state.camera, state.camera.zoom);
  if (input.navTarget) {
    const dx = input.navTarget.x - state.ship.x;
    const dy = input.navTarget.y - state.ship.y;
    if (Math.hypot(dx, dy) < 60) input.navTarget = null;
  }

  updateScanner(state, dt);
  for (const planet of state.map.planets) bounceOffWorld(state.ship, planet);
  bounceOffWorld(state.ship, state.map.station);
  for (const rock of state.map.asteroids) {
    rock.angle += rock.spin * dt;
    bounceOffWorld(state.ship, rock);
  }

  // Low-fuel warning, once per crossing.
  if (state.fuel < 25 && !state.lowFuelWarned) {
    state.lowFuelWarned = true;
    state.log.add('warning', 'Fuel low — make for Lantern Station or the expedition strands.');
    state.banner.show('FUEL LOW', 'Burn carefully — the station is the only refill');
    state.audio.alarm();
  }
  if (state.fuel > 30) state.lowFuelWarned = false;

  updateParticles(state, dt);
  updateCamera(state);

  if (isExpeditionOver(state)) {
    summary = expeditionSummary(state);
    state.phase = 'over';
    stopThrustHum(state.audio);
    state.log.add('info', `Expedition over — final score ${summary.score}.`);
  }
}

function updateCamera(state) {
  const zoom = state.camera.zoom;
  const viewW = CANVAS_WIDTH / zoom;
  const viewH = CANVAS_HEIGHT / zoom;
  state.camera.x = clamp(state.ship.x - viewW / 2, 0, Math.max(0, WORLD_WIDTH - viewW));
  state.camera.y = clamp(state.ship.y - viewH / 2, 0, Math.max(0, WORLD_HEIGHT - viewH));
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function spawnExhaust(state) {
  const ship = state.ship;
  const backX = ship.x - Math.cos(ship.heading) * 16;
  const backY = ship.y - Math.sin(ship.heading) * 16;
  for (let i = 0; i < 2; i++) {
    state.particles.push({
      x: backX + (Math.random() - 0.5) * 6,
      y: backY + (Math.random() - 0.5) * 6,
      vx: -Math.cos(ship.heading) * 60 + (Math.random() - 0.5) * 30,
      vy: -Math.sin(ship.heading) * 60 + (Math.random() - 0.5) * 30,
      life: 0.5,
      maxLife: 0.5,
      color: Math.random() > 0.5 ? '#ff9a3d' : '#ffd27a',
    });
  }
  if (state.particles.length > 160) state.particles.splice(0, state.particles.length - 160);
}

function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function draw(now) {
  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  if (state.phase === 'title') {
    drawTitleScreen(ctx, state);
  } else if (state.phase === 'paused') {
    drawGame(ctx, state, now);
    drawHud(ctx, state);
    drawPausedScreen(ctx, state);
  } else if (state.phase === 'over') {
    drawGame(ctx, state, now);
    drawHud(ctx, state);
    drawGameOverScreen(ctx, state, summary || expeditionSummary(state));
  } else {
    drawGame(ctx, state, now);
    drawHud(ctx, state);
  }
  if (statusLine) {
    statusLine.textContent =
      `Emberlight Survey: fuel ${Math.floor(state.fuel)}, credits ${state.credits}, ` +
      `cargo ${state.cargo.units} of ${state.cargo.capacity}, ${state.discoveries} discoveries, ` +
      `${Math.ceil(state.timeLeft)} seconds left.`;
  }
}

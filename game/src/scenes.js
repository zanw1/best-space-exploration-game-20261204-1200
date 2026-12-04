// Screenshot staging: ?scene=cover|scan|station|map puts the game into a
// rich, deterministic moment so its own code renders the cover and the
// other shots. Playing the game never uses these paths.

import { refreshCounts } from './state.js';

export function sceneFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get('scene') || '';
}

function chartWorld(state, index) {
  const planet = state.map.planets[index];
  if (!planet || planet.charted) return;
  planet.charted = true;
  planet.discoveredAt = state.elapsed;
  state.discoveries += 1;
  state.credits += 40;
  state.score += 50;
  state.log.add('discovery', `Discovered ${planet.name} — ${planet.kind}, rich in ${planet.resource} (${planet.price} cr/unit).`);
}

function harvestFrom(state, index, units) {
  const planet = state.map.planets[index];
  if (!planet) return;
  for (let i = 0; i < units && planet.yieldLeft > 0 && state.cargo.units < state.cargo.capacity; i++) {
    planet.yieldLeft -= 1;
    state.cargo.units += 1;
    state.cargo.load.push({ name: planet.resource, price: planet.price });
    state.score += 10;
  }
  state.log.add('harvest', `Harvested ${units} ${planet.resource} from ${planet.name}.`);
}

export function stageScene(state, scene) {
  if (!scene) return false;
  state.phase = 'playing';
  // A staged frame is a portrait, not a first flight: guidance retires and
  // the charted counts are refreshed once the moment is composed.
  state.guidance.done = true;
  state.elapsed = 187;
  state.timeLeft = 600 - 187;
  state.log.elapsed = state.elapsed;
  if (scene === 'cover') {
    // The cover: the skiff beside the ringed giant, a scan going out,
    // several worlds charted, the log full, the numbers alive.
    chartWorld(state, 4); // Hollow Choir, the ringed gas giant
    chartWorld(state, 0); // Cinderfall
    chartWorld(state, 3); // Tideglass
    chartWorld(state, 1); // Veyl
    chartWorld(state, 6); // Gloamspire
    state.map.wrecks[0].charted = true;
    state.discoveries += 1;
    state.log.add('discovery', 'Wreck charted — the Silent Choir: salvage 60 cr. A derelict choir-ship, its hymn-banks still warm.');
    harvestFrom(state, 4, 3);
    harvestFrom(state, 0, 2);
    state.credits = 236;
    state.score = 486;
    state.fuel = 73;
    const giant = state.map.planets[4];
    state.ship.x = giant.x + 250;
    state.ship.y = giant.y + 20;
    state.ship.heading = -3.06;
    state.ship.vx = -30;
    state.ship.vy = -2;
    state.ship.thrusting = true;
    state.ship.flame = 1;
    state.scanner.pulse = { x: state.ship.x, y: state.ship.y, radius: 190, maxRadius: 340, speed: 520 };
    state.banner.show('NEW DISCOVERY — Tideglass', 'ice world · frost crystal · 15 cr per unit');
    state.log.add('info', 'Route set: Veyl next — tide pearls pay 16 cr a unit.');
    state.log.add('info', 'Fuel 73 — Lantern Station is two burns back.');
    return true;
  }
  if (scene === 'scan') {
    chartWorld(state, 0);
    chartWorld(state, 5);
    state.map.anomalies[0].charted = true;
    state.discoveries += 1;
    state.credits += 80;
    state.score += 50;
    state.log.add('discovery', 'Anomaly charted — the Ember Gate: +80 cr. A ring of old light that hums when scanned.');
    state.credits = 154;
    state.score = 312;
    state.fuel = 61;
    const anomaly = state.map.anomalies[0];
    state.ship.x = anomaly.x - 260;
    state.ship.y = anomaly.y - 60;
    state.ship.heading = Math.PI * 0.1;
    state.ship.thrusting = true;
    state.ship.flame = 1;
    state.scanner.pulse = { x: state.ship.x, y: state.ship.y, radius: 300, maxRadius: 340, speed: 520 };
    state.banner.show('ANOMALY CHARTED — the Ember Gate', 'A ring of old light that hums when scanned.');
    state.log.add('info', 'Scan pulse out — the Gate answered. Two worlds left uncharted nearby.');
    return true;
  }
  if (scene === 'station') {
    chartWorld(state, 2);
    chartWorld(state, 7);
    chartWorld(state, 5);
    harvestFrom(state, 2, 4);
    harvestFrom(state, 7, 2);
    // The hold was sold on docking: clear it so the log and the HUD agree.
    state.cargo.units = 0;
    state.cargo.load = [];
    state.credits = 148;
    state.score = 344;
    state.fuel = 34;
    const station = state.map.station;
    state.ship.x = station.x + 10;
    state.ship.y = station.y + 4;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.docked = true;
    state.upgrades[0].owned = true;
    state.maxFuel = 140;
    state.banner.show('DOCKED — Lantern Station', 'Fuel, sell and upgrade here · press F to undock');
    state.log.add('sale', 'Sold 6 units at Lantern Station for 74 credits.');
    state.log.add('info', 'Installed Auxiliary Tank — +40 max fuel.');
    state.log.add('info', 'Hold is empty. Threnody still holds storm charge.');
    return true;
  }
  if (scene === 'map') {
    // A wide view: zoom out, many worlds charted, the chart full.
    state.elapsed = 342;
    state.timeLeft = 600 - 342;
    state.log.elapsed = state.elapsed;
    state.map.planets.forEach((planet, i) => {
      if (i !== 1 && i !== 6) chartWorld(state, i);
    });
    state.map.wrecks[1].charted = true;
    state.discoveries += 1;
    state.map.anomalies[1].charted = true;
    state.discoveries += 1;
    harvestFrom(state, 0, 2);
    state.credits = 402;
    state.score = 731;
    state.fuel = 88;
    state.ship.x = 1600;
    state.ship.y = 1000;
    state.ship.heading = -Math.PI * 0.4;
    state.ship.vx = 60;
    state.ship.vy = 20;
    state.camera.zoom = 0.62;
    state.banner.show('NEW DISCOVERY — Threnody', 'storm world · storm charge · 17 cr per unit');
    state.log.add('discovery', 'Anomaly charted — Widow’s Lantern: +70 cr. A lone beacon blinking a cartographer’s code.');
    state.log.add('info', 'Eight worlds charted. The far dark still hides two.');
    return true;
  }
  return false;
}

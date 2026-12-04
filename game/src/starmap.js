// The Ember Reach itself: a seeded star map of worlds, the home station,
// asteroid belts, derelict wrecks and anomalies worth scanning for.

import {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  PLANET_DEFS,
  WRECK_DEFS,
  ANOMALY_DEFS,
  STATION_NAME,
} from './config.js';
import { mulberry32, rangeRandom } from './random.js';

export const MAP_SEED = 20261204;

export function buildStarMap() {
  const rng = mulberry32(MAP_SEED);
  const planets = PLANET_DEFS.map((def, index) => {
    const ring = 380 + index * 165;
    const angle = (index / PLANET_DEFS.length) * Math.PI * 2 + rangeRandom(rng, -0.3, 0.3);
    const cx = WORLD_WIDTH / 2;
    const cy = WORLD_HEIGHT / 2;
    const x = cx + Math.cos(angle) * ring * 1.35;
    const y = cy + Math.sin(angle) * ring * 0.85;
    return {
      id: `planet-${index}`,
      name: def.name,
      kind: def.kind,
      resource: def.resource,
      flavor: def.flavor || '',
      color: def.color,
      price: def.price,
      x: Math.max(180, Math.min(WORLD_WIDTH - 180, x)),
      y: Math.max(180, Math.min(WORLD_HEIGHT - 180, y)),
      radius: def.kind === 'gas giant' ? 86 : rangeRandom(rng, 42, 62),
      yieldLeft: def.yieldUnits,
      yieldTotal: def.yieldUnits,
      charted: false,
      discoveredAt: null,
      ringed: def.kind === 'gas giant',
      seed: Math.floor(rng() * 100000),
    };
  });

  const station = {
    id: 'station',
    name: STATION_NAME,
    x: 420,
    y: WORLD_HEIGHT / 2,
    radius: 64,
    charted: true,
  };

  const asteroids = [];
  for (let belt = 0; belt < 2; belt++) {
    const bx = belt === 0 ? 1150 : 2350;
    const by = belt === 0 ? 620 : 1420;
    for (let i = 0; i < 16; i++) {
      asteroids.push({
        id: `rock-${belt}-${i}`,
        x: bx + rangeRandom(rng, -260, 260),
        y: by + rangeRandom(rng, -130, 130),
        radius: rangeRandom(rng, 10, 22),
        spin: rangeRandom(rng, -0.4, 0.4),
        angle: rangeRandom(rng, 0, Math.PI * 2),
        oreLeft: 2,
        charted: false,
        seed: Math.floor(rng() * 100000),
      });
    }
  }

  const wrecks = WRECK_DEFS.map((def, index) => ({
    id: `wreck-${index}`,
    name: def.name,
    note: def.note,
    salvage: def.salvage,
    x: index === 0 ? 2680 : 700,
    y: index === 0 ? 420 : 1620,
    radius: 30,
    charted: false,
    salvaged: false,
  }));

  const anomalies = ANOMALY_DEFS.map((def, index) => ({
    id: `anomaly-${index}`,
    name: def.name,
    note: def.note,
    bonus: def.bonus,
    x: index === 0 ? 2900 : 520,
    y: index === 0 ? 1650 : 330,
    radius: 34,
    charted: false,
    resolved: false,
  }));

  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 130; i++) {
      stars.push({
        x: rng() * WORLD_WIDTH,
        y: rng() * WORLD_HEIGHT,
        size: layer === 0 ? 1 : layer === 1 ? 1.6 : 2.4,
        twinkle: rangeRandom(rng, 0, Math.PI * 2),
        parallax: 0.25 + layer * 0.25,
      });
    }
  }

  return { planets, station, asteroids, wrecks, anomalies, stars };
}

// Lookups over the built map: what is near a point, what is still unknown.

export function findNearestPlanet(map, x, y, maxDistance) {
  let best = null;
  let bestDistance = maxDistance;
  for (const planet of map.planets) {
    const dx = planet.x - x;
    const dy = planet.y - y;
    const d = Math.sqrt(dx * dx + dy * dy) - planet.radius;
    if (d < bestDistance) {
      bestDistance = d;
      best = planet;
    }
  }
  return best;
}

export function countCharted(map) {
  const worlds = map.planets.filter((p) => p.charted).length;
  const wrecks = map.wrecks.filter((w) => w.charted).length;
  const anomalies = map.anomalies.filter((a) => a.charted).length;
  return { worlds, wrecks, anomalies, total: worlds + wrecks + anomalies };
}

export function countDiscoverable(map) {
  return map.planets.length + map.wrecks.length + map.anomalies.length;
}

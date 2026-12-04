// Emberlight Survey — tuning constants, palette and fiction.
// A survey skiff charts the Ember Reach: fuel and the expedition clock make
// every route a decision, scanning turns grey unknowns into named worlds.

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 800;
export const WORLD_WIDTH = 3200;
export const WORLD_HEIGHT = 2000;

export const EXPEDITION_SECONDS = 600;
export const START_FUEL = 100;
export const START_CARGO_CAPACITY = 6;
export const SCAN_COST_FUEL = 4;
export const SCAN_COOLDOWN_SECONDS = 3;
export const SCAN_BASE_RADIUS = 340;
export const HARVEST_RANGE = 26;
export const DOCK_RANGE = 90;
export const REFUEL_PRICE_PER_UNIT = 1;
export const DISCOVERY_BONUS_CREDITS = 40;
export const DISCOVERY_BONUS_SCORE = 50;

// Palette: deep-space indigo, ember gold for discoveries, cyan for systems.
export const PALETTE = {
  spaceTop: '#0a0d24',
  spaceBottom: '#1a1033',
  nebulaTeal: 'rgba(46, 190, 178, 0.10)',
  nebulaViolet: 'rgba(146, 96, 220, 0.12)',
  nebulaEmber: 'rgba(232, 122, 54, 0.08)',
  hudPanel: 'rgba(8, 12, 30, 0.82)',
  hudBorder: 'rgba(122, 196, 255, 0.35)',
  hudText: '#dfe9ff',
  hudDim: '#8fa3c8',
  hudGold: '#ffc857',
  hudCyan: '#7ac4ff',
  hudGreen: '#7ddc8a',
  hudRed: '#ff7a6e',
  fuelLow: '#ff9a3d',
};

// Original names for the Ember Reach. Nothing here is borrowed from any
// commercial game: the Reach, its worlds and the skiff are invented.
export const SHIP_NAME = 'SS Wayfinder';
export const STATION_NAME = 'Lantern Station';
export const REGION_NAME = 'the Ember Reach';

export const PLANET_DEFS = [
  { name: 'Cinderfall', kind: 'lava', resource: 'magma ore', color: '#e8632c', yieldUnits: 5, price: 14 },
  { name: 'Veyl', kind: 'ocean', resource: 'tide pearls', color: '#2f8fd0', yieldUnits: 5, price: 16 },
  { name: 'Brassmoor', kind: 'desert', resource: 'brass sand', color: '#d9a441', yieldUnits: 4, price: 10 },
  { name: 'Tideglass', kind: 'ice', resource: 'frost crystal', color: '#9fd8e8', yieldUnits: 5, price: 15 },
  { name: 'Hollow Choir', kind: 'gas giant', resource: 'choir gas', color: '#c98bd6', yieldUnits: 6, price: 12 },
  { name: 'Pale March', kind: 'barren', resource: 'pale regolith', color: '#b9b3a4', yieldUnits: 4, price: 9 },
  { name: 'Gloamspire', kind: 'crystal', resource: 'gloam shards', color: '#7de3c0', yieldUnits: 5, price: 18 },
  { name: 'Threnody', kind: 'storm', resource: 'storm charge', color: '#8f7be8', yieldUnits: 5, price: 17 },
];

export const WRECK_DEFS = [
  { name: 'the Silent Choir', salvage: 60, note: 'A derelict choir-ship, its hymn-banks still warm.' },
  { name: 'Kite of Ash', salvage: 45, note: 'A courier kite, scorched, its log buoy intact.' },
];

export const ANOMALY_DEFS = [
  { name: 'the Ember Gate', bonus: 80, note: 'A ring of old light that hums when scanned.' },
  { name: 'Widow’s Lantern', bonus: 70, note: 'A lone beacon blinking a cartographer’s code.' },
];

export const UPGRADE_DEFS = [
  { key: '1', name: 'Auxiliary Tank', desc: '+40 max fuel', price: 60, apply: 'tank' },
  { key: '2', name: 'Long-Range Scanner', desc: '+160 scan radius', price: 70, apply: 'scanner' },
  { key: '3', name: 'Ion Drive Mk II', desc: '+35% thrust', price: 80, apply: 'engine' },
  { key: '4', name: 'Cargo Racks', desc: '+4 cargo space', price: 50, apply: 'cargo' },
];

// Controls shown on the title screen and the in-game help strip.
export const CONTROLS = [
  { keys: 'W / ↑', action: 'Main thrust (burns fuel)' },
  { keys: 'A D / ← →', action: 'Turn the skiff' },
  { keys: 'S / ↓', action: 'Brake against drift' },
  { keys: 'SPACE', action: 'Scan pulse — chart what is near' },
  { keys: 'H', action: 'Harvest beside a world (hold)' },
  { keys: 'F', action: 'Dock at Lantern Station' },
  { keys: '1–4', action: 'Buy an upgrade while docked' },
  { keys: 'M', action: 'Mute / unmute sound' },
  { keys: 'P', action: 'Pause the expedition' },
];

export const BRIEFING = [
  'One skiff, one tank of fuel, eight worlds to chart.',
  'Uncharted worlds show as grey “?” — scan them to learn what they hold.',
  'Harvest, sell at Lantern Station, upgrade, and push further out.',
  'Fuel is life: every burn spends it, and only the station refills it.',
];

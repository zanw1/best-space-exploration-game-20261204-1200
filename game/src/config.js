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
  { name: 'Cinderfall', kind: 'lava', resource: 'magma ore', color: '#e8632c', yieldUnits: 5, price: 14, flavor: 'Rivers of glass run between the basalt fields; the ore cools in ropes.' },
  { name: 'Veyl', kind: 'ocean', resource: 'tide pearls', color: '#2f8fd0', yieldUnits: 5, price: 16, flavor: 'A world with no shore — the pearls grow where the currents braid.' },
  { name: 'Brassmoor', kind: 'desert', resource: 'brass sand', color: '#d9a441', yieldUnits: 4, price: 10, flavor: 'Dunes of metal filings, combed by a wind that never learned to stop.' },
  { name: 'Tideglass', kind: 'ice', resource: 'frost crystal', color: '#9fd8e8', yieldUnits: 5, price: 15, flavor: 'The ice is clear to a kilometre down. Things move under it, slowly.' },
  { name: 'Hollow Choir', kind: 'gas giant', resource: 'choir gas', color: '#c98bd6', yieldUnits: 6, price: 12, flavor: 'Its bands resonate at organ pitches. Scoop high, sing ballast.' },
  { name: 'Pale March', kind: 'barren', resource: 'pale regolith', color: '#b9b3a4', yieldUnits: 4, price: 9, flavor: 'Nothing lives here, and the dust keeps the footprints of nothing.' },
  { name: 'Gloamspire', kind: 'crystal', resource: 'gloam shards', color: '#7de3c0', yieldUnits: 5, price: 18, flavor: 'Crystal spires ring at dawn like struck bells, each a hand-span tall.' },
  { name: 'Threnody', kind: 'storm', resource: 'storm charge', color: '#8f7be8', yieldUnits: 5, price: 17, flavor: 'A permanent cyclone holds one note. The charge gathers at its eye.' },
  { name: 'Marrowdeep', kind: 'fungal', resource: 'spore silk', color: '#a8d45e', yieldUnits: 5, price: 15, flavor: 'Caverns of breathing moss; the silk spins itself while you watch.' },
  { name: 'Auriga Veil', kind: 'aurora', resource: 'veil plasma', color: '#5ee0c8', yieldUnits: 4, price: 19, flavor: 'Curtains of light burn cold here — bottle the plasma before it fades.' },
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
  { key: '5', name: 'Overcharged Cells', desc: 'Scans cost 3 fuel, pulse +30% faster', price: 65, apply: 'cells' },
  { key: '6', name: 'Refinery Scoop', desc: 'Harvest 40% faster', price: 55, apply: 'scoop' },
];

// Controls shown on the title screen and the in-game help strip.
export const CONTROLS = [
  { keys: 'W / ↑', action: 'Main thrust (burns fuel)' },
  { keys: 'A D / ← →', action: 'Turn the skiff' },
  { keys: 'S / ↓', action: 'Brake against drift' },
  { keys: 'SPACE', action: 'Scan pulse — chart what is near' },
  { keys: 'H', action: 'Harvest beside a world (hold)' },
  { keys: 'F', action: 'Dock at Lantern Station' },
  { keys: '1–6', action: 'Buy an upgrade while docked' },
  { keys: 'M', action: 'Mute / unmute sound' },
  { keys: 'P', action: 'Pause the expedition' },
  { keys: 'GAMEPAD', action: 'Left stick flies · A scan / confirm · X harvest · Y dock · Start pause' },
];

// Loading-screen lore: one line of the Reach at a time while the charts plot.
export const LOADING_TIPS = [
  'Cartographer’s rule: a grey “?” is a promise, not a threat.',
  'The Ember Reach was named for the colour of its dying suns.',
  'Fuel is life. The station is the only tap — plan the burn home.',
  'A scan costs 4 fuel. A guess costs the expedition.',
  'Wrecks keep their transponders warm for a century. Listen first.',
  'Storm worlds pay best where the cyclone holds its note.',
  'Every world charted is a world the next skiff will not fear.',
];

// Expedition tuning for v2 systems: guidance, encounters, feel.
export const GUIDANCE_BONUS_SCORE = 25;
export const EVENT_FIRST_AT = 62; // seconds into the run before the first encounter
export const EVENT_MIN_GAP = 70;
export const EVENT_MAX_GAP = 115;
export const EVENT_MAX_PER_RUN = 3;
export const FLARE_WARNING_SECONDS = 10;
export const FLARE_FUEL_LOSS = 10;
export const SCAN_COST_WITH_CELLS = 3;
export const SCAN_CHARGE_SECONDS = 0.12; // pulse wind-up: gather, then release
export const HARVEST_SECONDS = 0.9;
export const HARVEST_SECONDS_WITH_SCOOP = 0.55;

// Survey ranks for the debrief, by worlds charted out of all charted sites.
export const SURVEY_RANKS = [
  { min: 13, title: 'REACH LEGEND' },
  { min: 10, title: 'MASTER CARTOGRAPHER' },
  { min: 7, title: 'SURVEYOR OF THE REACH' },
  { min: 4, title: 'CHART-KEEPER' },
  { min: 0, title: 'DRIFTER' },
];

export const BRIEFING = [
  'One skiff, one tank of fuel, ten worlds to chart.',
  'Uncharted worlds show as grey “?” — scan them to learn what they hold.',
  'Harvest, sell at Lantern Station, upgrade, and push further out.',
  'Fuel is life: every burn spends it, and only the station refills it.',
];

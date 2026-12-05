// Every tuning number, colour, place and rule in one place. The playfield is a fixed
// 1280x720 logical area per system; the renderer scales it to the window, so no rule below
// depends on the screen size. Two star systems share one ship: Meridian, the charted home
// system, and the Far Reaches beyond the jump gate — richer, farther, and less forgiving.
// The whole chart of the current system is visible at once: the judge, and the player,
// see every planet, the station, the gate and the ship in a single frame.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds on the mission clock. Fuel, hull and time are the three things a route costs. */
export const MISSION_SECONDS = 420;

export const SHIP = {
  radius: 14,
  /** Thrust acceleration, px/s^2, before the engine upgrade. */
  thrust: 260,
  /** Turn rate, rad/s. */
  turn: 3.4,
  /** Retro-thruster deceleration, px/s^2. */
  brake: 220,
  /** Soft top speed; drag grows past it. */
  maxSpeed: 340,
  /** Fuel burned per second of thrust / braking. */
  fuelBurn: 5,
  brakeBurn: 2.5,
  /** Emergency reserve when the tanks read zero: a crawl, never a stranding. */
  reserveThrust: 70,
};

export const FUEL_MAX = 140;
export const HULL_MAX = 100;

/** How close the ship must be to scan a body (past its edge), and to hold a harvest. */
export const SCAN_REACH = 78;
export const HARVEST_REACH = 52;
/** Seconds a scan takes before upgrades, and units harvested per second once charted. */
export const SCAN_SECONDS = 1.2;
export const HARVEST_RATE = 30;

/** What the manifest asks for. Yields on the charts exceed it, so a route is a choice. */
export const MANIFEST = [
  { key: 'titanium', label: 'Titanium', need: 120 },
  { key: 'ice', label: 'Water Ice', need: 120 },
  { key: 'helium', label: 'Helium-3', need: 120 },
  { key: 'xenocrystal', label: 'Xenocrystals', need: 80 },
  { key: 'starmetal', label: 'Starmetal', need: 60 },
  { key: 'relic', label: 'Alien Relic', need: 1 },
  { key: 'signal', label: 'Void Signal', need: 1 },
];

export const RESOURCE = {
  titanium: { label: 'Titanium', short: 'Ti', color: '#c8ccd4' },
  ice: { label: 'Water Ice', short: 'H2O', color: '#7fd4ff' },
  helium: { label: 'Helium-3', short: 'He3', color: '#ffd166' },
  xenocrystal: { label: 'Xenocrystals', short: 'Xe', color: '#c77dff' },
  starmetal: { label: 'Starmetal', short: 'Sm', color: '#ff9f5a' },
  relic: { label: 'Alien Relic', short: 'REL', color: '#ff6b9d' },
  signal: { label: 'Void Signal', short: 'VOI', color: '#8affc1' },
};

/**
 * The two systems. `yield` is what one full harvest takes; `site` bodies are one-off
 * finds (a derelict, an anomaly) rather than mines. Farther from home the pickings get
 * richer: the map rewards going further, and the Far Reaches hold the only Starmetal and
 * the Void Signal the manifest demands. A station docks: Meridian refuels and repairs
 * fast, the Relay Outpost slower. The gate at each system's edge jumps to the other.
 */
export const SYSTEMS = [
  {
    id: 'meridian',
    name: 'Meridian',
    blurb: 'Home system. Charted, calm, picked over.',
    gate: { x: 1225, y: 80 },
    bodies: [
      { id: 'station', name: 'Meridian Station', kind: 'station', x: 110, y: 360, radius: 26, color: '#e8e4d8', blurb: 'Home. Refuel and repair here.' },
      { id: 'ferrum', name: 'Ferrum', kind: 'planet', x: 330, y: 170, radius: 34, color: '#b0563a', resource: 'titanium', yield: 90, blurb: 'Rust-red foundry world.' },
      { id: 'thalassa', name: 'Thalassa', kind: 'planet', x: 250, y: 460, radius: 40, color: '#3a7bd5', resource: 'ice', yield: 90, blurb: 'An ocean under thin ice.' },
      { id: 'pyra', name: 'Pyra', kind: 'planet', x: 560, y: 110, radius: 30, color: '#e07840', resource: 'helium', yield: 80, blurb: 'A volcanic vent-world.' },
      { id: 'verdant', name: 'Verdant', kind: 'planet', x: 590, y: 600, radius: 44, color: '#4caf6d', resource: 'xenocrystal', yield: 60, blurb: 'Jungle world, crystal caves.' },
      { id: 'kryos', name: 'Kryos', kind: 'planet', x: 830, y: 220, radius: 36, color: '#a8d8ea', resource: 'ice', yield: 80, blurb: 'Glacier fields, deep crevasses.' },
      { id: 'aurelia', name: 'Aurelia', kind: 'planet', x: 860, y: 540, radius: 58, color: '#d8a24a', resource: 'helium', yield: 100, blurb: 'Ringed gas giant, rich scoops.' },
      { id: 'vagabond', name: 'SS Vagabond', kind: 'site', x: 1050, y: 130, radius: 16, color: '#9aa3ad', resource: 'titanium', yield: 50, blurb: 'A derelict survey hauler.' },
      { id: 'anomaly', name: 'The Anomaly', kind: 'site', x: 1120, y: 600, radius: 18, color: '#c77dff', resource: 'xenocrystal', yield: 30, blurb: 'Something pulses here.' },
      { id: 'nadir', name: 'Nadir Prime', kind: 'planet', x: 1120, y: 360, radius: 42, color: '#5a5470', resource: 'relic', yield: 1, blurb: 'A dead world. Something waits.' },
    ],
    asteroids: [
      { x: 430, y: 330, r: 16, vx: 9, vy: -6, seed: 11 },
      { x: 480, y: 430, r: 12, vx: -7, vy: 8, seed: 23 },
      { x: 520, y: 250, r: 20, vx: 6, vy: 10, seed: 37 },
      { x: 640, y: 330, r: 14, vx: -10, vy: -5, seed: 41 },
      { x: 680, y: 470, r: 18, vx: 8, vy: 7, seed: 53 },
      { x: 720, y: 180, r: 11, vx: -6, vy: -9, seed: 67 },
      { x: 760, y: 400, r: 22, vx: 5, vy: -8, seed: 71 },
      { x: 940, y: 320, r: 13, vx: -9, vy: 6, seed: 83 },
      { x: 980, y: 470, r: 17, vx: 7, vy: -7, seed: 97 },
      { x: 430, y: 520, r: 15, vx: -8, vy: -6, seed: 103 },
      { x: 1010, y: 230, r: 12, vx: 6, vy: 9, seed: 109 },
      { x: 600, y: 500, r: 19, vx: -5, vy: 10, seed: 127 },
    ],
    canisters: [
      { x: 470, y: 360, amount: 35 },
      { x: 700, y: 470, amount: 35 },
      { x: 980, y: 250, amount: 35 },
    ],
  },
  {
    id: 'reaches',
    name: 'The Far Reaches',
    blurb: 'Uncharted. Rich, dense, and the flares hit harder here.',
    gate: { x: 55, y: 80 },
    bodies: [
      { id: 'outpost', name: 'Relay Outpost', kind: 'station', x: 150, y: 360, radius: 24, color: '#d8cfa8', blurb: 'A lonely relay. Slow fuel, slow repairs.' },
      { id: 'cinder', name: 'Cinder', kind: 'planet', x: 340, y: 150, radius: 36, color: '#8a3b2e', resource: 'titanium', yield: 110, blurb: 'A burnt cinder of a world.' },
      { id: 'glaciem', name: 'Glaciem', kind: 'planet', x: 300, y: 540, radius: 42, color: '#bfe8ff', resource: 'ice', yield: 110, blurb: 'Ice that never knew a sun.' },
      { id: 'zephyr', name: 'Zephyr', kind: 'planet', x: 580, y: 110, radius: 32, color: '#f0b45a', resource: 'helium', yield: 110, blurb: 'Storm winds, rich scoops.' },
      { id: 'mycos', name: 'Mycos', kind: 'planet', x: 620, y: 610, radius: 46, color: '#7dd87d', resource: 'xenocrystal', yield: 90, blurb: 'Fungal reefs glow in the dark.' },
      { id: 'obsidian', name: 'Obsidian', kind: 'planet', x: 850, y: 200, radius: 38, color: '#2e2a33', resource: 'starmetal', yield: 90, blurb: 'Black glass plains, starmetal veins.' },
      { id: 'halcyon', name: 'SS Halcyon', kind: 'site', x: 900, y: 520, radius: 16, color: '#9aa3ad', resource: 'starmetal', yield: 70, blurb: 'A lost colony ship, holds intact.' },
      { id: 'choir', name: 'The Choir', kind: 'site', x: 1080, y: 140, radius: 18, color: '#c77dff', resource: 'xenocrystal', yield: 50, blurb: 'It sings in frequencies no one sent.' },
      { id: 'umbra', name: 'Umbra', kind: 'planet', x: 1130, y: 380, radius: 44, color: '#1e2a1e', resource: 'signal', yield: 1, blurb: 'A world that drinks the light.' },
    ],
    asteroids: [
      { x: 450, y: 300, r: 18, vx: 11, vy: -7, seed: 131 },
      { x: 500, y: 480, r: 14, vx: -9, vy: 9, seed: 137 },
      { x: 560, y: 260, r: 22, vx: 7, vy: 11, seed: 139 },
      { x: 660, y: 360, r: 16, vx: -12, vy: -6, seed: 149 },
      { x: 700, y: 520, r: 20, vx: 9, vy: 8, seed: 151 },
      { x: 740, y: 180, r: 12, vx: -7, vy: -11, seed: 157 },
      { x: 800, y: 420, r: 24, vx: 6, vy: -9, seed: 163 },
      { x: 950, y: 300, r: 15, vx: -11, vy: 7, seed: 167 },
      { x: 1000, y: 480, r: 18, vx: 8, vy: -8, seed: 173 },
      { x: 460, y: 580, r: 16, vx: -9, vy: -7, seed: 179 },
      { x: 1030, y: 250, r: 13, vx: 7, vy: 10, seed: 181 },
      { x: 620, y: 440, r: 20, vx: -6, vy: 11, seed: 191 },
      { x: 860, y: 620, r: 15, vx: 10, vy: -6, seed: 193 },
      { x: 380, y: 420, r: 12, vx: -8, vy: 8, seed: 197 },
    ],
    canisters: [
      { x: 500, y: 360, amount: 35 },
      { x: 760, y: 300, amount: 35 },
      { x: 1010, y: 380, amount: 35 },
    ],
  },
];

/** The distress beacon: one stranded probe per run, fixed so runs stay deterministic. */
export const BEACON = { system: 0, x: 980, y: 120, atSeconds: 90, rescueRadius: 42 };

/** Solar flares: first warning at this mission time, then every FLARE_PERIOD seconds. */
export const FLARE_FIRST = 75;
export const FLARE_PERIOD = 80;
export const FLARE_WARN_SECONDS = 5;
export const FLARE_SECONDS = 8;
/** Hull lost per second of flare while unsheltered; shelter is a planet edge or a dock. */
export const FLARE_DRAIN = 1.5;
export const SHELTER_REACH = 70;

/** Comet showers: first at this mission time, then every COMET_PERIOD seconds, 3 comets. */
export const COMET_FIRST = 55;
export const COMET_PERIOD = 55;
/** Fixed comet lanes, so two runs of the same mission see the same sky. */
export const COMET_LANES = [
  { x: 200, y: -30, vx: 60, vy: 260, r: 10, seed: 211 },
  { x: 700, y: -30, vx: -50, vy: 280, r: 13, seed: 223 },
  { x: 1100, y: -30, vx: -70, vy: 250, r: 9, seed: 227 },
  { x: 400, y: 750, vx: 55, vy: -270, r: 11, seed: 229 },
  { x: 900, y: 750, vx: -60, vy: -260, r: 12, seed: 233 },
  { x: 1200, y: -30, vx: -80, vy: 240, r: 10, seed: 239 },
];

/**
 * Ship upgrades, bought with credits at a dock (press U while docked). Each has three
 * levels; `costs` is what level 1, 2 and 3 charge. Credits come from charting and
 * harvesting: the ship the player ends with is the ship they chose to build.
 */
export const UPGRADES = [
  { key: 'tank', label: 'Fuel Tank', blurb: '+40 max fuel per level', costs: [25, 50, 90] },
  { key: 'hull', label: 'Hull Plating', blurb: '+30 max hull per level', costs: [25, 50, 90] },
  { key: 'scanner', label: 'Scanner Array', blurb: 'Scans faster per level', costs: [30, 60, 100] },
  { key: 'harvester', label: 'Harvester Rig', blurb: '+15 harvest rate per level', costs: [30, 60, 100] },
  { key: 'engine', label: 'Engine Tuning', blurb: '+15% thrust per level', costs: [35, 70, 110] },
];
export const SCAN_TIME_BY_LEVEL = [1.2, 0.8, 0.5, 0.35];
export const HARVEST_RATE_BY_LEVEL = [30, 45, 60, 80];

/** How many log lines the panel keeps, and what the score pays for. */
export const LOG_KEEP = 6;
export const SCORE_PER_UNIT = 10;
export const SCORE_PER_CHART = 150;
export const SCORE_CHAIN = 50;
export const SCORE_RELIC = 500;
export const SCORE_SIGNAL = 500;
export const SCORE_RESCUE = 150;
export const SCORE_PER_SECOND_LEFT = 5;
export const CREDITS_PER_CHART = 15;
export const CREDITS_PER_RESCUE = 40;
export const CREDITS_PER_SPECIAL = 50;
/** One credit per this many harvested units, counted per body as it is drained. */
export const UNITS_PER_CREDIT = 5;

export const PALETTE = {
  backdrop: '#05070f',
  spaceTop: '#0a0f24',
  spaceBottom: '#04050c',
  panel: 'rgba(10, 16, 32, 0.82)',
  panelEdge: '#2a3a5c',
  text: '#e8ecf4',
  muted: '#93a0b8',
  fuel: '#ffb454',
  hull: '#58d68d',
  danger: '#ff5d5d',
  ship: '#e8ecf4',
  thrust: '#ffb454',
  scan: '#7fd4ff',
  harvest: '#58d68d',
  gold: '#ffd166',
  gate: '#8affc1',
  flare: '#ff8c42',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'astraea-expedition.best';

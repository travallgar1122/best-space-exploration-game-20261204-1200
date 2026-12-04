// KESTREL REACH — Survey of the Ember Belt.
// Every tuning number, colour and site definition in one place. The playfield is a fixed
// 1280x800 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. The map lives on the left (x 0..944); the discovery log owns the right
// strip (x 952..1280); the HUD owns the top bar (y 0..68).

export const FIELD = { width: 1280, height: 800, mapRight: 944, hudHeight: 68, logLeft: 952 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Mission length, in sols. One sol is a mission day; the clock is the real budget. */
export const MISSION_SOLS = 14;
/** Sols that pass per real second of flight. */
export const SOLS_PER_SECOND = 0.03;
/** Sols a scan costs, and sols a harvest costs. Time is a route decision, not wallpaper. */
export const SCAN_SOL_COST = 0.15;
export const HARVEST_SOL_COST = 0.4;
export const REFUEL_SOL_COST = 0.3;

export const SHIP = {
  radius: 13,
  /** Thrust acceleration, px/s^2. */
  accel: 250,
  /** Top speed the drag lets the ship hold, px/s. */
  maxSpeed: 265,
  /** Exponential drag, per second, so drift decays but never quite stops. */
  drag: 0.22,
  /** Brake deceleration, px/s^2, while Space is held. */
  brake: 420,
  /** Fuel burned per second at full thrust. */
  thrustFuel: 3.0,
  /** Fuel burned per second just keeping the lights on. */
  idleFuel: 0.12,
  hull: 100,
  fuel: 100,
};

/** How close the ship must be to scan a site, in pixels from the site's centre. */
export const SCAN_RANGE = 150;
/** How close the ship must be to dock and harvest, in pixels from the site's edge. */
export const DOCK_GAP = 30;

export const ASTEROID = {
  /** Rocks drifting inside the Ember Belt. */
  count: 14,
  minRadius: 9,
  maxRadius: 22,
  maxSpeed: 26,
  /** Hull lost on a rock hit, and the fuel that leaks with it. */
  hullDamage: 12,
  fuelDamage: 6,
  /** Seconds of mercy after a hit before the next rock can hurt the ship. */
  grace: 1.2,
};

/** The anomaly's drain field: inside this radius fuel bleeds away. */
export const ANOMALY = { radius: 110, fuelDrain: 7 };

/** Credits each resource unit is worth when the mission is scored. */
export const VALUE = { he3: 6, ore: 3 };

/** Colours for the fiction: deep space, ember orange, survey teal. */
export const COLORS = {
  space: '#070b1a',
  spaceEdge: '#0b1230',
  hud: '#0d1531',
  hudLine: '#2a3a6e',
  text: '#dfe7ff',
  dim: '#8fa0cc',
  faint: '#5c6c9e',
  fuel: '#ffb347',
  hull: '#7fe08a',
  he3: '#7fe3ff',
  ore: '#e8b06a',
  credits: '#ffd94d',
  accent: '#ff8a3d',
  teal: '#4de3c2',
  danger: '#ff5d6c',
  selected: '#ffe9a8',
  panel: 'rgba(10, 16, 38, 0.88)',
  panelLine: '#33457f',
};

/**
 * The seven survey sites. Anchors are fixed so the map always reads the same way;
 * the seeded jitter in world.js only nudges them a little, so every seed keeps the
 * same geography: near sites are cheap, far sites pay more, the anomaly pays most.
 * yield: { he3, ore, bonus } — bonus is flat credits for the discovery itself.
 */
export const SITES = [
  {
    id: 'vireo',
    name: 'Vireo Prime',
    kind: 'planet',
    anchor: [205, 185],
    radius: 46,
    color: '#4fae6d',
    colorDark: '#2c6b41',
    yield: { he3: 34, ore: 12, bonus: 40 },
    hazard: 'Calm skies',
    blurb: 'A green world breathing under thin cloud. Helium-3 vents glow along its equator.',
  },
  {
    id: 'cinder',
    name: 'Cinder Rock',
    kind: 'asteroid',
    anchor: [455, 140],
    radius: 34,
    color: '#c98a4b',
    colorDark: '#7a4e26',
    yield: { he3: 8, ore: 58, bonus: 30 },
    hazard: 'Loose rubble',
    blurb: 'A slag-heap moon, rich in ore. Its craters still hold the heat of old impacts.',
  },
  {
    id: 'hollow',
    name: 'Hollow Moon',
    kind: 'moon',
    anchor: [725, 165],
    radius: 38,
    color: '#b9c4d6',
    colorDark: '#6d7a90',
    yield: { he3: 18, ore: 32, bonus: 45 },
    hazard: 'Thin light',
    blurb: 'A pale moon with a hollow ring — the survey ping comes back a beat too late.',
  },
  {
    id: 'meridian',
    name: 'SS Meridian',
    kind: 'derelict',
    anchor: [880, 400],
    radius: 30,
    color: '#9fb4ff',
    colorDark: '#54649e',
    yield: { he3: 26, ore: 20, bonus: 120 },
    hazard: 'Dead ship',
    blurb: 'A derelict surveyor, dark for forty years. Her cargo manifest is still legible.',
  },
  {
    id: 'shiver',
    name: 'The Shiver',
    kind: 'anomaly',
    anchor: [815, 650],
    radius: 34,
    color: '#c07fff',
    colorDark: '#6d3fb0',
    yield: { he3: 62, ore: 6, bonus: 90 },
    hazard: 'DRAINS FUEL',
    blurb: 'Something cold folds the dark here. The tanks bleed — but the yield is enormous.',
  },
  {
    id: 'thaw',
    name: 'Thaw',
    kind: 'moon',
    anchor: [470, 655],
    radius: 40,
    color: '#7fd4e8',
    colorDark: '#3f7d92',
    yield: { he3: 44, ore: 22, bonus: 60 },
    hazard: 'Ice fog',
    blurb: 'An ice moon thawing at the edges. Helium-3 sleeps under the meltwater lakes.',
  },
  {
    id: 'ember',
    name: 'Ember Belt',
    kind: 'belt',
    anchor: [560, 385],
    radius: 52,
    color: '#ff9a4d',
    colorDark: '#a34d16',
    yield: { he3: 16, ore: 48, bonus: 70 },
    hazard: 'ROCK FIELD',
    blurb: 'The belt that gave the system its name. Ore everywhere — and rocks that bite.',
  },
];

/** Home station: refuel here, free, for a little time. Not a survey site. */
export const HOME = {
  name: 'Port Kestrel',
  anchor: [105, 690],
  radius: 34,
  color: '#ffd94d',
  colorDark: '#8a6d1d',
  blurb: 'Home berth. Tanks topped up, coffee hot, manifest stamped.',
};

/** Win target: survey every site. Credits are the score, not the gate. */
export const WIN_SURVEYS = SITES.length;

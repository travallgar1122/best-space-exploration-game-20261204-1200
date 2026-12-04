// The game's rules and state, with no drawing and no browser in it: the survey ship, the
// seven sites, the asteroid belt, the anomaly, fuel and the mission clock. step() advances
// one fixed step and returns what happened as bit flags, so the caller can react without the
// world knowing about screens or sound. Nothing here allocates after createWorld returns.
import {
  ANOMALY, ASTEROID, DOCK_GAP, FIELD, HARVEST_SOL_COST, HOME, MISSION_SOLS,
  REFUEL_SOL_COST, SCAN_RANGE, SCAN_SOL_COST, SHIP, SITES, SOLS_PER_SECOND,
  VALUE, WIN_SURVEYS,
} from './config.js';
import { createRandom, range } from './random.js';
import { addLog, createLog } from './log.js';
import { createShip, stepShip } from './ship.js';

export const EVENT_SCAN = 1;
export const EVENT_HARVEST = 2;
export const EVENT_HIT = 4;
export const EVENT_REFUEL = 8;
export const EVENT_OVER = 16;
export const EVENT_WIN = 32;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(seed) {
  const random = createRandom(seed);
  // Starfield and nebulae are fixed at creation from the seed, so every frame and
  // every screenshot of one seed shows the same sky.
  const stars = [];
  for (let i = 0; i < 220; i += 1) {
    stars.push({
      x: range(random, 0, FIELD.mapRight),
      y: range(random, FIELD.hudHeight, FIELD.height),
      r: range(random, 0.6, 2.1),
      tw: range(random, 0, Math.PI * 2),
      bright: range(random, 0.35, 1),
    });
  }
  const nebulae = [];
  for (let i = 0; i < 5; i += 1) {
    nebulae.push({
      x: range(random, 60, FIELD.mapRight - 60),
      y: range(random, 110, FIELD.height - 60),
      r: range(random, 130, 260),
      hue: [8, 28, 210, 280, 160][i],
      alpha: range(random, 0.05, 0.09),
    });
  }
  // Sites sit near their anchors with a small seeded nudge; the map's geography
  // stays readable on every seed.
  const sites = SITES.map((def) => ({
    ...def,
    x: def.anchor[0] + range(random, -14, 14),
    y: def.anchor[1] + range(random, -14, 14),
    scanned: false,
    harvested: false,
    seed: Math.floor(random() * 100000),
  }));
  const home = {
    ...HOME,
    x: HOME.anchor[0] + range(random, -8, 8),
    y: HOME.anchor[1] + range(random, -8, 8),
  };
  // The belt's rocks drift slowly around the Ember Belt site.
  const belt = sites.find((s) => s.id === 'ember');
  const rocks = [];
  for (let i = 0; i < ASTEROID.count; i += 1) {
    const angle = random() * Math.PI * 2;
    const dist = range(random, 55, 165);
    rocks.push({
      x: belt.x + Math.cos(angle) * dist,
      y: belt.y + Math.sin(angle) * dist,
      vx: range(random, -ASTEROID.maxSpeed, ASTEROID.maxSpeed),
      vy: range(random, -ASTEROID.maxSpeed, ASTEROID.maxSpeed),
      r: range(random, ASTEROID.minRadius, ASTEROID.maxRadius),
      spin: range(random, -0.8, 0.8),
      rot: range(random, 0, Math.PI * 2),
      seed: Math.floor(random() * 100000),
    });
  }
  const anomaly = sites.find((s) => s.id === 'shiver');

  const state = {
    seed,
    stars,
    nebulae,
    sites,
    home,
    rocks,
    log: createLog(),
    ship: createShip(home.x, home.y, home.radius),
    he3: 0,
    ore: 0,
    credits: 0,
    surveyed: 0,
    sol: 0,
    elapsed: 0,
    selected: null,
    scanReport: null,
    over: false,
    won: false,
    overReason: '',
    grace: 0,
    stranded: 0,
    refuelCooldown: 0,
  };

  function reset() {
    state.ship.x = home.x;
    state.ship.y = home.y - home.radius - 26;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.heading = -Math.PI / 2;
    state.ship.fuel = SHIP.fuel;
    state.ship.hull = SHIP.hull;
    state.ship.thrusting = false;
    state.ship.speed = 0;
    state.he3 = 0;
    state.ore = 0;
    state.credits = 0;
    state.surveyed = 0;
    state.sol = 0;
    state.elapsed = 0;
    state.selected = null;
    state.scanReport = null;
    state.over = false;
    state.won = false;
    state.overReason = '';
    state.grace = 0;
    state.stranded = 0;
    state.refuelCooldown = 0;
    state.log.entries.length = 0;
    for (const site of sites) {
      site.scanned = false;
      site.harvested = false;
    }
    addLog(state.log, 0, 'LAUNCH', 'Kestrel clears Port Kestrel. Seven sites wait in the Ember Belt.');
  }

  function nearestSite(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const site of sites) {
      const d = distance(x, y, site.x, site.y) - site.radius;
      if (d < bestD) { bestD = d; best = site; }
    }
    return best;
  }

  function endMission(won, reason) {
    if (state.over) return won ? EVENT_WIN : EVENT_OVER;
    state.over = true;
    state.won = won;
    state.overReason = reason;
    return won ? EVENT_WIN : EVENT_OVER;
  }

  /** Scan the selected site (or the nearest in range): reveals yield, costs time. */
  function scan() {
    if (state.over) return 0;
    const target = state.selected ?? nearestSite(state.ship.x, state.ship.y, SCAN_RANGE);
    if (!target) return 0;
    if (distance(state.ship.x, state.ship.y, target.x, target.y) > SCAN_RANGE + target.radius) return 0;
    if (target.scanned) {
      state.scanReport = { site: target, fresh: false, at: state.elapsed };
      return EVENT_SCAN;
    }
    target.scanned = true;
    state.sol += SCAN_SOL_COST;
    state.scanReport = { site: target, fresh: true, at: state.elapsed };
    addLog(state.log, state.sol, `SCAN — ${target.name}`, target.blurb);
    return EVENT_SCAN;
  }

  /** Dock and harvest a scanned site in reach: takes its yield, costs fuel and time. */
  function harvest() {
    if (state.over) return 0;
    const target = state.selected ?? nearestSite(state.ship.x, state.ship.y, DOCK_GAP + 60);
    if (!target || !target.scanned || target.harvested) return 0;
    if (distance(state.ship.x, state.ship.y, target.x, target.y) > target.radius + DOCK_GAP + SHIP.radius) return 0;
    target.harvested = true;
    state.surveyed += 1;
    state.he3 += target.yield.he3;
    state.ore += target.yield.ore;
    const gained = target.yield.he3 * VALUE.he3 + target.yield.ore * VALUE.ore + target.yield.bonus;
    state.credits += gained;
    state.ship.fuel = Math.max(0, state.ship.fuel - 6);
    state.sol += HARVEST_SOL_COST;
    addLog(
      state.log, state.sol,
      `SURVEYED — ${target.name}`,
      `+${target.yield.he3} He-3 · +${target.yield.ore} ore · +${gained} cr. ${target.name} is on the charts.`,
    );
    if (state.surveyed >= WIN_SURVEYS) return EVENT_HARVEST | endMission(true, 'All seven sites surveyed. The Ember Belt is on the charts.');
    return EVENT_HARVEST;
  }

  /** Refuel at home: full tanks for a little mission time. */
  function refuel() {
    if (state.over || state.refuelCooldown > 0) return 0;
    if (distance(state.ship.x, state.ship.y, home.x, home.y) > home.radius + DOCK_GAP + SHIP.radius) return 0;
    if (state.ship.fuel > 96) return 0;
    state.ship.fuel = SHIP.fuel;
    state.sol += REFUEL_SOL_COST;
    state.refuelCooldown = 1;
    addLog(state.log, state.sol, 'REFUEL — Port Kestrel', 'Tanks full. The belt is still out there.');
    return EVENT_REFUEL;
  }

  /**
   * Advance one fixed step. `input` is { up, down, left, right, brake }.
   * Returns bit flags of what happened this step.
   */
  function step(dt, input) {
    if (state.over) return 0;
    let events = 0;
    stepShip(state.ship, input, dt);
    state.elapsed += dt;
    state.sol += SOLS_PER_SECOND * dt;
    if (state.grace > 0) state.grace -= dt;
    if (state.refuelCooldown > 0) state.refuelCooldown -= dt;

    // Rocks drift and wrap around the belt; a hit costs hull and fuel.
    for (const rock of rocks) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rot += rock.spin * dt;
      const dx = rock.x - belt.x;
      const dy = rock.y - belt.y;
      const d = Math.hypot(dx, dy);
      if (d > 190) {
        rock.x = belt.x - (dx / d) * 180;
        rock.y = belt.y - (dy / d) * 180;
      }
      if (state.grace <= 0 && distance(state.ship.x, state.ship.y, rock.x, rock.y) < rock.r + SHIP.radius - 2) {
        state.ship.hull -= ASTEROID.hullDamage;
        state.ship.fuel = Math.max(0, state.ship.fuel - ASTEROID.fuelDamage);
        state.grace = ASTEROID.grace;
        // Knock the ship clear so one rock cannot hit twice in a row.
        const nx = (state.ship.x - rock.x) / (distance(state.ship.x, state.ship.y, rock.x, rock.y) || 1);
        const ny = (state.ship.y - rock.y) / (distance(state.ship.x, state.ship.y, rock.x, rock.y) || 1);
        state.ship.vx += nx * 120;
        state.ship.vy += ny * 120;
        addLog(state.log, state.sol, 'ROCK STRIKE', `Hull ${Math.max(0, Math.round(state.ship.hull))}%. The belt bites back.`);
        events |= EVENT_HIT;
      }
    }

    // The Shiver drinks fuel from any ship that lingers inside its field.
    const anomalyD = distance(state.ship.x, state.ship.y, anomaly.x, anomaly.y);
    if (anomalyD < ANOMALY.radius + anomaly.radius) {
      state.ship.fuel = Math.max(0, state.ship.fuel - ANOMALY.fuelDrain * dt);
    }

    // Stranded: out of fuel, adrift, nowhere near home. Three seconds to hope.
    const homeD = distance(state.ship.x, state.ship.y, home.x, home.y);
    if (state.ship.fuel <= 0 && homeD > home.radius + DOCK_GAP + SHIP.radius) {
      state.stranded += dt;
      if (state.stranded > 3) {
        addLog(state.log, state.sol, 'STRANDED', 'Tanks dry, adrift in the dark. Mission control calls it.');
        return events | endMission(false, 'Out of fuel, adrift far from Port Kestrel.');
      }
    } else {
      state.stranded = 0;
    }

    if (state.ship.hull <= 0) {
      addLog(state.log, state.sol, 'HULL BREACH', 'Kestrel breaks apart in the belt. No survivors to debrief.');
      return events | endMission(false, 'Hull destroyed in the Ember Belt.');
    }
    if (state.sol >= MISSION_SOLS) {
      return events | endMission(false, `Sol ${MISSION_SOLS} — the mission window closed with ${WIN_SURVEYS - state.surveyed} site(s) unsurveyed.`);
    }
    return events;
  }

  reset();
  return { state, reset, step, scan, harvest, refuel, nearestSite };
}

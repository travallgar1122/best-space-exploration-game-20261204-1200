// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot (thrust
// toward the nearest unfinished site, scan in range, dock to harvest, refuel when the
// tanks run low), so the frame is what a short game really looks like and the same seed
// always gives the same frame.
import { STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 10;
const END_LIMIT_SECONDS = 900;
const SAMPLE = STEP;

/** Pick the site the autopilot should chase: nearest unfinished, or home when thirsty. */
function pickTarget(state) {
  const ship = state.ship;
  if (ship.fuel < 28) return { site: null, home: true };
  let best = null;
  let bestD = Infinity;
  for (const site of state.sites) {
    if (site.harvested) continue;
    const d = Math.hypot(ship.x - site.x, ship.y - site.y);
    if (d < bestD) { bestD = d; best = site; }
  }
  if (!best) return { site: null, home: false };
  return { site: best, home: false };
}

/**
 * One step of steering: thrust against the gap between the velocity we want (toward
 * the target, slowing as we arrive) and the velocity we have. Returns the input.
 */
function steer(state, targetX, targetY) {
  const ship = state.ship;
  const dx = targetX - ship.x;
  const dy = targetY - ship.y;
  const dist = Math.hypot(dx, dy) || 1;
  const want = Math.min(240, dist * 1.1);
  const wx = (dx / dist) * want;
  const wy = (dy / dist) * want;
  const ex = wx - ship.vx;
  const ey = wy - ship.vy;
  const dead = 12;
  return {
    up: ey < -dead, down: ey > dead, left: ex < -dead, right: ex > dead, brake: false,
  };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'end') {
    // Title scene: a few seconds of idle drift so the starfield and ship settle.
    for (let i = 0; i < START_SECONDS / SAMPLE; i += 1) {
      world.step(SAMPLE, { up: false, down: false, left: false, right: false, brake: false });
    }
    return SCREEN_TITLE;
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const steps = Math.floor(limit / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const pick = pickTarget(state);
    const tx = pick.home ? state.home.x : pick.site.x;
    const ty = pick.home ? state.home.y : pick.site.y;
    const input = steer(state, tx, ty);
    const events = world.step(SAMPLE, input);
    // Act on what the step found, the way a player would.
    if (pick.site) {
      const site = pick.site;
      const d = Math.hypot(state.ship.x - site.x, state.ship.y - site.y);
      state.selected = site;
      if (!site.scanned && d < 150 + site.radius) world.scan();
      else if (site.scanned && !site.harvested && d < site.radius + 30 + 13) world.harvest();
    } else if (pick.home) {
      const d = Math.hypot(state.ship.x - state.home.x, state.ship.y - state.home.y);
      if (d < state.home.radius + 30 + 13) world.refuel();
    }
    if (events & (EVENT_OVER | EVENT_WIN)) break;
    if (state.over) break;
  }
  if (name === 'end' && !state.over) {
    // The autopilot never finished: let the clock run the mission out instead of
    // leaving the end shot on a live frame.
    for (let i = 0; i < END_LIMIT_SECONDS / SAMPLE && !state.over; i += 1) {
      world.step(SAMPLE, { up: false, down: false, left: false, right: false, brake: true });
    }
  }
  return state.over ? SCREEN_OVER : SCREEN_PLAY;
}

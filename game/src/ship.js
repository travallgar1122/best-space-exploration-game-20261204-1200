// The survey ship's flight model: thrust with drift, a brake, soft map edges. Pure
// numbers in, pure numbers out — no drawing, no browser, so the autopilot and the
// play-test harness can fly the same ship the player does.
import { FIELD, SHIP } from './config.js';

/** A fresh ship, parked beside home station. */
export function createShip(homeX, homeY, homeRadius) {
  return {
    x: homeX,
    y: homeY - homeRadius - 26,
    vx: 0,
    vy: 0,
    heading: -Math.PI / 2,
    fuel: SHIP.fuel,
    hull: SHIP.hull,
    thrusting: false,
    speed: 0,
  };
}

/**
 * Advance the ship one fixed step. `input` is { up, down, left, right, brake }.
 * Returns true while the main thruster is firing.
 */
export function stepShip(ship, input, dt) {
  const ax = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const ay = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(ax, ay);
  const thrusting = len > 0;
  if (thrusting) {
    const nx = ax / len;
    const ny = ay / len;
    ship.vx += nx * SHIP.accel * dt;
    ship.vy += ny * SHIP.accel * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.thrustFuel * dt);
    ship.heading = Math.atan2(ship.vy, ship.vx);
  } else if (input.brake) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 0) {
      const drop = Math.min(speed, SHIP.brake * dt);
      ship.vx -= (ship.vx / speed) * drop;
      ship.vy -= (ship.vy / speed) * drop;
    }
  }
  // Drag: drift decays, so the ship never slides forever.
  const drag = Math.exp(-SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // The map's edges are soft walls: bounce, don't trap.
  if (ship.x < 16) { ship.x = 16; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > FIELD.mapRight - 16) { ship.x = FIELD.mapRight - 16; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < FIELD.hudHeight + 16) { ship.y = FIELD.hudHeight + 16; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > FIELD.height - 16) { ship.y = FIELD.height - 16; ship.vy = -Math.abs(ship.vy) * 0.5; }
  ship.fuel = Math.max(0, ship.fuel - SHIP.idleFuel * dt);
  ship.thrusting = thrusting;
  ship.speed = Math.hypot(ship.vx, ship.vy);
  return thrusting;
}

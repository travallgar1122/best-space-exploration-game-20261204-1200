// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the system's layout. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { FIELD, STEP } from './config.js';
import { createWorld, EVENT_HARVEST, EVENT_HIT, EVENT_OVER, EVENT_REFUEL, EVENT_SCAN, EVENT_WIN } from './world.js';
import {
  ACTION_CONFIRM, ACTION_HARVEST, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART,
  ACTION_SCAN, attachInput, createInput, takeActions, takeClick,
} from './input.js';
import { createAudio } from './audio.js';
import { BUTTONS, createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const input = createInput();
const audio = createAudio();
attachInput(input, canvas);

let screen = SCREEN_TITLE;
let elapsed = 0;
let muted = false;

function announce(text) {
  status.textContent = text;
}

function react(events) {
  if (events & EVENT_SCAN) {
    audio.scan();
    const report = world.state.scanReport;
    if (report) announce(`Scan of ${report.site.name}: Helium-3 ${report.site.yield.he3}, ore ${report.site.yield.ore}.`);
  }
  if (events & EVENT_HARVEST) {
    audio.discovery();
    announce(`Surveyed. ${world.state.surveyed} of 7 sites charted, ${world.state.credits} credits.`);
  }
  if (events & EVENT_HIT) audio.hit();
  if (events & EVENT_REFUEL) audio.refuel();
  if (events & EVENT_WIN) {
    screen = SCREEN_OVER;
    announce(`Mission complete. All seven sites surveyed, ${world.state.credits} credits.`);
  } else if (events & EVENT_OVER) {
    screen = SCREEN_OVER;
    announce(`Mission failed. ${world.state.overReason}`);
  }
}

function startGame() {
  world.reset();
  screen = SCREEN_PLAY;
  announce('Launched. Survey seven sites before Sol 14. Click a site to select it, E to scan.');
}

function clickButton(x, y) {
  for (const button of BUTTONS) {
    if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) return button.id;
  }
  return null;
}

function handleClick(click) {
  const button = clickButton(click.x, click.y);
  if (button === 'sound') {
    muted = audio.toggleMute();
    return;
  }
  if (button === 'restart') {
    startGame();
    return;
  }
  if (button === 'pause') {
    if (screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
    else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    return;
  }
  if (screen === SCREEN_TITLE) {
    audio.ensure();
    startGame();
    return;
  }
  if (screen !== SCREEN_PLAY) return;
  // Select the nearest site (or home) to the click, within a generous radius.
  const state = world.state;
  let best = null;
  let bestD = 60;
  for (const site of state.sites) {
    const d = Math.hypot(click.x - site.x, click.y - site.y) - site.radius;
    if (d < bestD) { bestD = d; best = site; }
  }
  state.selected = best;
  if (best) announce(`${best.name} selected. Press E to scan, D to dock and harvest.`);
}

function handleActions(actions) {
  if (actions & ACTION_MUTE) muted = audio.toggleMute();
  if (actions & ACTION_RESTART) {
    audio.ensure();
    startGame();
    return;
  }
  if (actions & ACTION_PAUSE) {
    if (screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
    else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    return;
  }
  if (actions & ACTION_CONFIRM) {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      audio.ensure();
      startGame();
    }
    return;
  }
  if (screen !== SCREEN_PLAY) return;
  if (actions & ACTION_SCAN) react(world.scan());
  if (actions & ACTION_HARVEST) {
    let events = world.harvest();
    if (!events) events = world.refuel();
    react(events);
  }
}

function frame(now) {
  const dt = Math.min(MAX_FRAME, (now - frame.last) / 1000 || 0);
  frame.last = now;
  const click = takeClick(input);
  if (click) handleClick(click);
  handleActions(takeActions(input));
  if (screen === SCREEN_PLAY) {
    let accumulator = dt;
    while (accumulator > 0) {
      const step = Math.min(STEP, accumulator);
      react(world.step(step, input));
      accumulator -= step;
      if (world.state.over) break;
    }
    audio.setThrust(input.up || input.down || input.left || input.right ? 1 : 0);
  } else {
    audio.setThrust(0);
  }
  elapsed += dt;
  renderer.render(world.state, screen, elapsed, muted);
  requestAnimationFrame(frame);
}
frame.last = performance.now();

// The debug hook the play-test harness reads: live state, no secrets.
window.__kestrel = {
  get state() { return screen === SCREEN_TITLE ? 'title' : screen === SCREEN_PAUSED ? 'paused' : screen === SCREEN_OVER ? 'over' : 'playing'; },
  get fuel() { return Math.round(world.state.ship.fuel * 10) / 10; },
  get hull() { return Math.round(world.state.ship.hull); },
  get speed() { return Math.round(world.state.ship.speed); },
  get surveyed() { return world.state.surveyed; },
  get credits() { return world.state.credits; },
  get sol() { return Math.round(world.state.sol * 10) / 10; },
  get logEntries() { return world.state.log.entries.length; },
  get won() { return world.state.won; },
  get selected() { return world.state.selected?.name ?? null; },
  get scanReport() { return world.state.scanReport?.site.name ?? null; },
  get shipX() { return Math.round(world.state.ship.x); },
  get shipY() { return Math.round(world.state.ship.y); },
};

if (shot) {
  // Shot mode: stage the scene from the real rules, paint it twice, and say ready.
  screen = stageShot(shot, world);
  renderer.render(world.state, screen, 0.5, false);
  renderer.render(world.state, screen, 0.5, false);
  window.__shotReady = true;
  window.__shotInfo = {
    shot,
    screen: screen === SCREEN_TITLE ? 'title' : screen === SCREEN_OVER ? 'over' : 'play',
    surveyed: world.state.surveyed,
    credits: world.state.credits,
    fuel: Math.round(world.state.ship.fuel),
    logEntries: world.state.log.entries.length,
    scanReport: world.state.scanReport?.site.name ?? null,
  };
} else {
  requestAnimationFrame(frame);
}

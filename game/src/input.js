// Keyboard and mouse: the thrust keys, the action keys, and clicks that select a site
// or press a HUD button. The game reads this, never the DOM directly, so the autopilot
// can drive the same interface the player uses.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_SCAN = 16;
export const ACTION_HARVEST = 32;

/** Fresh input state: held thrust keys, one-shot actions, and the mouse. */
export function createInput() {
  return {
    up: false, down: false, left: false, right: false, brake: false,
    actions: 0,
    mouseX: -1, mouseY: -1,
    clicked: false, clickX: 0, clickY: 0,
  };
}

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyR: ACTION_RESTART,
  KeyM: ACTION_MUTE,
  KeyE: ACTION_SCAN,
  KeyD: ACTION_HARVEST,
};

function keyDown(input, code) {
  switch (code) {
    case 'ArrowUp': case 'KeyW': input.up = true; return;
    case 'ArrowDown': case 'KeyS': input.down = true; return;
    case 'ArrowLeft': case 'KeyA': input.left = true; return;
    case 'ArrowRight': input.right = true; return;
    case 'Space': input.brake = true; return;
    default: {
      const action = KEY_ACTIONS[code];
      if (action !== undefined) input.actions |= action;
    }
  }
}

function keyUp(input, code) {
  switch (code) {
    case 'ArrowUp': case 'KeyW': input.up = false; return;
    case 'ArrowDown': case 'KeyS': input.down = false; return;
    case 'ArrowLeft': case 'KeyA': input.left = false; return;
    case 'ArrowRight': case 'KeyD': input.right = false; return;
    case 'Space': input.brake = false; return;
    default: return;
  }
}

/** Wire the canvas and window to the input state. Returns a detach function. */
export function attachInput(input, canvas) {
  const onDown = (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) keyDown(input, event.code);
  };
  const onUp = (event) => keyUp(input, event.code);
  const onMove = (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * FIELD.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * FIELD.height;
  };
  const onClick = (event) => {
    const rect = canvas.getBoundingClientRect();
    input.clicked = true;
    input.clickX = ((event.clientX - rect.left) / rect.width) * FIELD.width;
    input.clickY = ((event.clientY - rect.top) / rect.height) * FIELD.height;
  };
  const onBlur = () => {
    input.up = false; input.down = false; input.left = false;
    input.right = false; input.brake = false;
  };
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMove);
  canvas.addEventListener('click', onClick);
  return () => {
    window.removeEventListener('keydown', onDown);
    window.removeEventListener('keyup', onUp);
    window.removeEventListener('blur', onBlur);
    canvas.removeEventListener('mousemove', onMove);
    canvas.removeEventListener('click', onClick);
  };
}

/** Take and clear the one-shot actions queued since the last read. */
export function takeActions(input) {
  const actions = input.actions;
  input.actions = 0;
  return actions;
}

/** Take and clear a queued click, if any. Returns null when there was none. */
export function takeClick(input) {
  if (!input.clicked) return null;
  input.clicked = false;
  return { x: input.clickX, y: input.clickY };
}

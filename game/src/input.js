// Keyboard and pointer input. Held keys give thrust, steering and braking; one-shot
// presses (launch, scan, jump, shop, codex, pause, mute, restart) are queued as bit flags
// and taken once by the loop, so a press between two frames is never lost and never
// counted twice. A click during play sets a navigation waypoint; a click on a title or
// game-over screen launches instead.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_MUTE = 8;
export const ACTION_RESTART = 16;
export const ACTION_JUMP = 32;
export const ACTION_SHOP = 64;
export const ACTION_CODEX = 128;
export const ACTION_BUY_1 = 256;
export const ACTION_BUY_2 = 512;
export const ACTION_BUY_3 = 1024;
export const ACTION_BUY_4 = 2048;
export const ACTION_BUY_5 = 4096;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const THRUST = new Set(['ArrowUp', 'KeyW']);
const BRAKE = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const SCAN = new Set(['KeyE']);
const JUMP = new Set(['KeyG']);
const SHOP = new Set(['KeyU']);
const CODEX = new Set(['KeyC']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const RESTART = new Set(['KeyR']);
const BUY = new Map([
  ['Digit1', ACTION_BUY_1],
  ['Digit2', ACTION_BUY_2],
  ['Digit3', ACTION_BUY_3],
  ['Digit4', ACTION_BUY_4],
  ['Digit5', ACTION_BUY_5],
]);

export function createInput(target) {
  let left = false;
  let right = false;
  let thrust = false;
  let brake = false;
  let actions = 0;
  let click = null;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (THRUST.has(event.code)) thrust = true;
    else if (BRAKE.has(event.code)) brake = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (SCAN.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SCAN;
    } else if (JUMP.has(event.code)) {
      if (!event.repeat) actions |= ACTION_JUMP;
    } else if (SHOP.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SHOP;
    } else if (CODEX.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CODEX;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (BUY.has(event.code)) {
      if (!event.repeat) actions |= BUY.get(event.code);
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (THRUST.has(event.code)) thrust = false;
    else if (BRAKE.has(event.code)) brake = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    thrust = false;
    brake = false;
  });
  target.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    click = { x: event.clientX, y: event.clientY };
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    turn() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    thrusting() {
      return thrust;
    },
    braking() {
      return brake;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last click's client coordinates, if any, since the last call. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}

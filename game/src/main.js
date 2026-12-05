// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over. Two overlays sit above play:
// the upgrade shop (U, at a dock: the clock waits while you spend) and the codex (C).
//
// A click during play sets a navigation waypoint: while the player holds thrust, the ship
// steers itself toward it. Clicking again moves it; steering by hand clears it.
//
// ?seed=N is accepted for compatibility and ignored: the charts are fixed, so every run of the
// same scene is the same game. ?shot=start|play|discovery|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import {
  createWorld, EVENT_BUY, EVENT_COLLECT, EVENT_COMPLETE, EVENT_DISCOVERY, EVENT_DOCK,
  EVENT_FAIL, EVENT_FLARE, EVENT_HIT, EVENT_JUMP, EVENT_RESCUE, EVENT_SCAN_DONE,
  EVENT_SCAN_TICK, angleDifference,
} from './world.js';
import {
  ACTION_BUY_1, ACTION_BUY_2, ACTION_BUY_3, ACTION_BUY_4, ACTION_BUY_5, ACTION_CODEX,
  ACTION_CONFIRM, ACTION_JUMP, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_SCAN,
  ACTION_SHOP, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld();
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** What the shot was, in one line a screenshot run can read back. */
function shotSummary(scene) {
  const state = world.state;
  const charted = state.systems.reduce((n, s) => n + s.bodies.filter((b) => b.charted).length, 0);
  const lastLog = state.log.length > 0 ? state.log[state.log.length - 1].text : 'no log yet';
  return `shot=${shot} screen=${scene.screen} status=${state.status} score=${Math.floor(state.score)} charted=${charted} fuel=${Math.floor(state.ship.fuel)} hull=${Math.floor(state.ship.hull)} timeLeft=${Math.ceil(state.timeLeft)} log=${lastLog}`;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, performance.now() / 1000, world.fuelMax(), world.hullMax(), scene.overlays);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      status.textContent = shotSummary(scene);
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let shopOpen = false;
  let codexOpen = false;
  let accumulator = 0;
  let last = performance.now();
  let scanQueued = false;
  let jumpQueued = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each find.
  function announce(message) {
    status.textContent = message;
  }

  function answerEvents(events) {
    if (events & EVENT_SCAN_TICK) audio.scanTick();
    if (events & EVENT_SCAN_DONE) audio.scanDone();
    if (events & EVENT_COLLECT) audio.collect();
    if (events & EVENT_DISCOVERY) audio.discovery();
    if (events & EVENT_HIT) audio.alarm();
    if (events & EVENT_DOCK) audio.dock();
    if (events & EVENT_COMPLETE) audio.discovery();
    if (events & EVENT_FAIL) audio.alarm();
    if (events & EVENT_JUMP) audio.jump();
    if (events & EVENT_FLARE) audio.flare();
    if (events & EVENT_BUY) audio.buy();
    if (events & EVENT_RESCUE) audio.rescue();
  }

  function startGame() {
    audio.unlock();
    world.reset();
    shopOpen = false;
    codexOpen = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Chart two systems, fill the manifest, dock home.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = Math.floor(world.state.score);
      saveBest(best);
    }
    announce(world.state.status === 'complete'
      ? `Mission complete. Score ${Math.floor(world.state.score)}. Best ${best}.`
      : `Mission failed. ${world.state.failReason} Score ${Math.floor(world.state.score)}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      return;
    }
    if (actions & ACTION_SCAN && screen === SCREEN_PLAY) scanQueued = true;
    if (actions & ACTION_JUMP && screen === SCREEN_PLAY) jumpQueued = true;
    if (actions & ACTION_CODEX && screen === SCREEN_PLAY) {
      codexOpen = !codexOpen;
      if (codexOpen) shopOpen = false;
      return;
    }
    if (actions & ACTION_SHOP && screen === SCREEN_PLAY) {
      if (!shopOpen && world.state.docked) {
        shopOpen = true;
        codexOpen = false;
        announce('Upgrade shop open. Press 1 to 5 to buy, U to close.');
      } else if (shopOpen) {
        shopOpen = false;
      }
      return;
    }
    if (shopOpen) {
      const buys = [ACTION_BUY_1, ACTION_BUY_2, ACTION_BUY_3, ACTION_BUY_4, ACTION_BUY_5];
      for (let i = 0; i < buys.length; i += 1) {
        if (actions & buys[i]) {
          const bought = world.buyUpgrade(i);
          if (bought) {
            audio.buy();
            announce(`${bought.label} upgraded.`);
          }
          return;
        }
      }
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
    // A click during play sets a waypoint; on title/over screens it is the launch click.
    const click = input.takeClick();
    if (click && screen === SCREEN_PLAY) {
      const field = renderer.screenToField(click.x, click.y);
      world.state.waypoint = field;
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title screen is a still frame: the mission clock must not tick down
      // before the player launches.
      return;
    }
    // Waypoint assist: while thrust is held, steer toward the marked point. Steering by
    // hand overrides the assist and clears the waypoint.
    let turn = input.turn();
    if (input.turn() === 0 && world.state.waypoint && input.thrusting()) {
      const ship = world.state.ship;
      const target = Math.atan2(world.state.waypoint.y - ship.y, world.state.waypoint.x - ship.x);
      const diff = angleDifference(ship.angle, target);
      turn = diff > 0.06 ? 1 : diff < -0.06 ? -1 : 0;
      if (Math.hypot(world.state.waypoint.x - ship.x, world.state.waypoint.y - ship.y) < 30) {
        world.state.waypoint = null;
      }
    } else if (input.turn() !== 0) {
      world.state.waypoint = null;
    }
    const controls = {
      turn,
      thrust: input.thrusting(),
      brake: input.braking(),
      scan: scanQueued,
      jump: jumpQueued,
    };
    scanQueued = false;
    jumpQueued = false;
    const events = world.step(STEP, controls);
    answerEvents(events);
    audio.engineLevel(input.thrusting() && screen === SCREEN_PLAY ? 1 : 0);
    if (world.state.status !== 'playing') endGame();
    else if (events & EVENT_SCAN_DONE) announce(world.state.log[world.state.log.length - 1].text);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    // The shop freezes the clock: spending credits is a decision, not a tax.
    if ((screen === SCREEN_TITLE || screen === SCREEN_PLAY) && !shopOpen) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, now / 1000, world.fuelMax(), world.hullMax(), { shop: shopOpen, codex: codexOpen });
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Astraea Expedition. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

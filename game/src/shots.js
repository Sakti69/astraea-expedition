// The screenshot scenes behind ?shot=start|play|discovery|end. Each one plays the real
// rules forward from a fresh world, steered by an autopilot that flies, scans, harvests,
// jumps between systems and buys upgrades the way a careful player would, so the frame is
// what a short game really looks like and the same seed always gives the same frame.
import { FIELD, MANIFEST, SHIP, STEP, UPGRADES } from './config.js';
import { angleDifference } from './world.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const LIMIT_SECONDS = 900;

/**
 * Fly the ship: turn toward the target, thrust when lined up, brake when closing fast,
 * scan when an uncharted body is in reach, hold the harvest ring once it is charted,
 * jump when the current system has nothing left the manifest needs, and shelter when a
 * flare is coming. `onlyId` pins the target (the discovery scene flies straight for Umbra).
 */
function autopilot(state, onlyId) {
  const ship = state.ship;
  const controls = { turn: 0, thrust: false, brake: false, scan: false, jump: false };
  if (state.status !== 'playing') return controls;

  const sys = state.systems[state.systemIndex];
  const station = sys.bodies[0];
  const gate = sys.gate;
  const stationDist = Math.hypot(station.x - ship.x, station.y - ship.y) - station.radius;
  const gateDist = Math.hypot(gate.x - ship.x, gate.y - ship.y);

  // A flare burns the open sky: shelter behind the nearest world, or stay docked.
  // While a flare warns or burns, sheltering outranks every other goal — and once
  // sheltered, the ship holds still until the sky is quiet again instead of flying
  // back out into the burn halfway through.
  const flareDanger = state.flare.phase === 'warn' || state.flare.phase === 'burn';
  let sheltered = state.docked;
  if (!sheltered) {
    for (const body of sys.bodies) {
      if (Math.hypot(body.x - ship.x, body.y - ship.y) - body.radius < 70) { sheltered = true; break; }
    }
  }
  if (flareDanger && sheltered) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 30) controls.brake = true;
    return controls;
  }

  let target = null;
  let targetKind = '';
  if (onlyId) {
    target = state.systems[1].bodies.find((b) => b.id === onlyId) ?? null;
    if (state.systemIndex !== 1) {
      target = { x: gate.x, y: gate.y, radius: 0 };
      targetKind = 'jump';
    } else if (target) {
      targetKind = target.charted ? 'harvest' : 'scan';
    }
  } else if (state.beacon.active && state.beacon.system === state.systemIndex) {
    target = { x: state.beacon.x, y: state.beacon.y, radius: 0 };
    targetKind = 'rescue';
  } else if (flareDanger && !sheltered) {
    // Head for the nearest body of any kind and hide behind it.
    let best = Infinity;
    for (const body of sys.bodies) {
      const d = Math.hypot(body.x - ship.x, body.y - ship.y);
      if (d < best) { best = d; target = body; }
    }
    targetKind = 'shelter';
  } else if (state.manifestAnnounced || MANIFEST.every((m) => state.cargo[m.key] >= m.need)) {
    if (state.systemIndex !== 0) {
      target = { x: gate.x, y: gate.y, radius: 0 };
      targetKind = 'jump';
    } else {
      target = station;
      targetKind = 'dock';
    }
  } else if (ship.fuel < 35 && stationDist > 90) {
    target = station;
    targetKind = 'dock';
  } else if (ship.hull < 40 && stationDist > 90) {
    // A battered ship repairs before it explores: hull first, manifest second.
    target = station;
    targetKind = 'dock';
  } else {
    let bestScore = Infinity;
    for (const body of sys.bodies) {
      if (body.kind === 'station' || body.remaining <= 0) continue;
      const need = MANIFEST.find((m) => m.key === body.resource);
      if (need && state.cargo[body.resource] >= need.need) continue;
      const dist = Math.hypot(body.x - ship.x, body.y - ship.y);
      const priority = body.charted ? 1 : 0;
      const score = priority * 10000 + dist;
      if (score < bestScore) {
        bestScore = score;
        target = body;
        targetKind = body.charted ? 'harvest' : 'scan';
      }
    }
    if (!target) {
      // Nothing left here that the manifest needs: jump to the other system.
      target = { x: gate.x, y: gate.y, radius: 0 };
      targetKind = 'jump';
    }
  }
  if (!target) return controls;

  const speed = Math.hypot(ship.vx, ship.vy);
  // Docked and damaged or thirsty: sit in the dock until patched up and fuelled.
  if (stationDist < 70 && (ship.hull < 80 || ship.fuel < 100) && targetKind !== 'dock') {
    if (speed > 30) controls.brake = true;
    return controls;
  }
  // Asteroid avoidance: a rock close ahead outranks the route — steer away from it.
  let nearestRock = null;
  let nearestRockDist = Infinity;
  for (const rock of sys.asteroids) {
    const d = Math.hypot(rock.x - ship.x, rock.y - ship.y) - rock.r;
    if (d < nearestRockDist) { nearestRockDist = d; nearestRock = rock; }
  }
  if (nearestRock && nearestRockDist < 90) {
    const away = Math.atan2(ship.y - nearestRock.y, ship.x - nearestRock.x);
    const awayDiff = angleDifference(ship.angle, away);
    controls.turn = awayDiff > 0.06 ? 1 : awayDiff < -0.06 ? -1 : 0;
    if (Math.abs(awayDiff) < 0.6) controls.thrust = true;
    if (nearestRockDist < 50 && speed > 120) controls.brake = true;
    return controls;
  }

  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const edge = dist - (target.radius || 0);
  const desired = Math.atan2(dy, dx);
  const diff = angleDifference(ship.angle, desired);
  controls.turn = diff > 0.06 ? 1 : diff < -0.06 ? -1 : 0;

  if (targetKind === 'jump' && gateDist < 60) {
    controls.jump = true;
    return controls;
  }
  if (targetKind === 'rescue' && dist < 40) return controls;
  const arrive = targetKind === 'dock' ? 60 : targetKind === 'harvest' ? 40 : 60;
  if ((targetKind === 'harvest' || targetKind === 'shelter') && edge < 40) {
    // Hold the ring: brake to a hover, nudge back in when drifting out.
    if (speed > 45) controls.brake = true;
    else if (edge > 34 && Math.abs(diff) < 0.6) controls.thrust = true;
  } else if (targetKind === 'scan' && edge < 60) {
    if (speed > 60) controls.brake = true;
    if (!target.charted && !state.scan) controls.scan = true;
  } else {
    if (speed > 200 && dist < 260) controls.brake = true;
    else if (Math.abs(diff) < 0.6) controls.thrust = true;
  }
  // Never ram a world: shed speed on final approach.
  if (targetKind !== 'dock' && targetKind !== 'jump' && edge < (target.radius || 0) + 26 && speed > 150) controls.brake = true;
  void arrive;
  return controls;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. Unknown names stage the title, like the starter's start scene.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'discovery' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false, jump: false });
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'discovery') {
    for (let index = 0; index < LIMIT_SECONDS / STEP; index += 1) {
      world.step(STEP, autopilot(world.state, 'umbra'));
      const umbra = world.state.systems[1].bodies.find((b) => b.id === 'umbra');
      if (umbra && umbra.remaining <= 0) break;
      if (world.state.status !== 'playing') break;
    }
    return { screen: SCREEN_PLAY, best: Math.floor(world.state.score) };
  }
  const limit = name === 'end' ? LIMIT_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    // Spend credits the moment the ship is docked: tank first, then engine.
    if (world.state.docked && world.state.credits >= 25) {
      const order = [0, 4, 2, 3, 1];
      for (const i of order) {
        const def = UPGRADES[i];
        if (world.state.upgrades[def.key] < 3 && world.state.credits >= def.costs[world.state.upgrades[def.key]]) {
          world.buyUpgrade(i);
          break;
        }
      }
    }
    world.step(STEP, autopilot(world.state, null));
    if (world.state.status !== 'playing') break;
  }
  const over = world.state.status !== 'playing';
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: Math.floor(world.state.score) };
}

export { SCREEN_PAUSED };

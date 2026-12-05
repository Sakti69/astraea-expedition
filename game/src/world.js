// The world: one survey ship, Newtonian drift, and two charted systems joined by a jump
// gate. A step takes the controls for that step and returns the events that happened, as
// bit flags, so the loop can answer each one with sound or a spoken line.
//
// The loop of play: fly to a body, scan it (E) to learn what it holds, hold inside its
// harvest ring to take it, and mind the three budgets — fuel, hull and the mission clock.
// Charting and harvesting earn credits; spend them at a dock (U) on ship upgrades. Jump
// through the gate (G) to the Far Reaches for Starmetal and the Void Signal. Solar flares
// punish a ship caught in the open; comets cross on fixed lanes; a distress beacon offers
// a rescue bonus. Fill the manifest, then dock at Meridian Station. Every schedule in
// here is fixed by the mission clock, so two runs of the same inputs are the same run.
import {
  BEACON, COMET_FIRST, COMET_LANES, COMET_PERIOD, CREDITS_PER_CHART, CREDITS_PER_RESCUE,
  CREDITS_PER_SPECIAL, FIELD, FLARE_DRAIN, FLARE_FIRST, FLARE_PERIOD, FLARE_SECONDS,
  FLARE_WARN_SECONDS, FUEL_MAX, HARVEST_RATE_BY_LEVEL, HARVEST_REACH, HULL_MAX, LOG_KEEP,
  MANIFEST, MISSION_SECONDS, RESOURCE, SCAN_REACH, SCAN_TIME_BY_LEVEL, SCORE_CHAIN,
  SCORE_PER_CHART, SCORE_PER_SECOND_LEFT, SCORE_PER_UNIT, SCORE_RELIC, SCORE_RESCUE,
  SCORE_SIGNAL, SHELTER_REACH, SHIP, STEP, SYSTEMS, UNITS_PER_CREDIT, UPGRADES,
} from './config.js';

export const EVENT_SCAN_TICK = 1;
export const EVENT_SCAN_DONE = 2;
export const EVENT_COLLECT = 4;
export const EVENT_DISCOVERY = 8;
export const EVENT_HIT = 16;
export const EVENT_DOCK = 32;
export const EVENT_COMPLETE = 64;
export const EVENT_FAIL = 128;
export const EVENT_JUMP = 256;
export const EVENT_FLARE = 512;
export const EVENT_BUY = 1024;
export const EVENT_RESCUE = 2048;

const TAU = Math.PI * 2;

function bodyState(def) {
  return {
    ...def,
    charted: false,
    remaining: def.yield,
    scanProgress: 0,
    harvested: 0,
  };
}

function emptyCargo() {
  return { titanium: 0, ice: 0, helium: 0, xenocrystal: 0, starmetal: 0, relic: 0, signal: 0 };
}

export function createWorld() {
  const state = freshState();

  function freshState() {
    return {
      ship: { x: 170, y: 360, vx: 0, vy: 0, angle: 0, fuel: FUEL_MAX, hull: HULL_MAX, invulnerable: 0, thrusting: false },
      systems: SYSTEMS.map((sys) => ({
        ...sys,
        bodies: sys.bodies.map(bodyState),
        asteroids: sys.asteroids.map((a) => ({ ...a })),
        canisters: sys.canisters.map((c) => ({ ...c, taken: false })),
      })),
      systemIndex: 0,
      cargo: emptyCargo(),
      credits: 0,
      upgrades: { tank: 0, hull: 0, scanner: 0, harvester: 0, engine: 0 },
      log: [],
      elapsed: 0,
      timeLeft: MISSION_SECONDS,
      score: 0,
      status: 'playing',
      failReason: '',
      scan: null,
      harvesting: null,
      docked: false,
      jumpCooldown: 0,
      manifestAnnounced: false,
      charted: 0,
      lastChartAt: -1000,
      trail: [],
      flare: { phase: 'calm', until: FLARE_FIRST, announced: false },
      comets: [],
      nextCometAt: COMET_FIRST,
      cometWave: 0,
      beacon: { ...BEACON, active: false, rescued: false },
      waypoint: null,
    };
  }

  function system() {
    return state.systems[state.systemIndex];
  }

  function fuelMax() {
    return FUEL_MAX + state.upgrades.tank * 40;
  }

  function hullMax() {
    return HULL_MAX + state.upgrades.hull * 30;
  }

  function scanSeconds() {
    return SCAN_TIME_BY_LEVEL[state.upgrades.scanner];
  }

  function harvestRate() {
    return HARVEST_RATE_BY_LEVEL[state.upgrades.harvester];
  }

  function thrustAccel() {
    return SHIP.thrust * (1 + state.upgrades.engine * 0.15);
  }

  function stamp() {
    const total = Math.floor(state.elapsed);
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function log(text) {
    state.log.push({ t: stamp(), text });
    if (state.log.length > LOG_KEEP) state.log.shift();
  }

  function manifestComplete() {
    return MANIFEST.every((m) => state.cargo[m.key] >= m.need);
  }

  function distanceTo(body) {
    const dx = body.x - state.ship.x;
    const dy = body.y - state.ship.y;
    return Math.hypot(dx, dy) - body.radius;
  }

  function damage(amount) {
    if (state.ship.invulnerable > 0 || state.status !== 'playing') return 0;
    state.ship.hull = Math.max(0, state.ship.hull - amount);
    state.ship.invulnerable = 1;
    if (state.ship.hull <= 0) {
      state.status = 'failed';
      state.failReason = 'Hull breached — the Astraea broke apart.';
      log('Mayday. Hull breached.');
      return EVENT_HIT | EVENT_FAIL;
    }
    return EVENT_HIT;
  }

  function collideCircle(cx, cy, radius, bounce) {
    const ship = state.ship;
    const dx = ship.x - cx;
    const dy = ship.y - cy;
    const dist = Math.hypot(dx, dy);
    const min = radius + SHIP.radius;
    if (dist >= min || dist === 0) return 0;
    const nx = dx / dist;
    const ny = dy / dist;
    ship.x = cx + nx * min;
    ship.y = cy + ny * min;
    const into = ship.vx * nx + ship.vy * ny;
    if (into < 0) {
      ship.vx -= (1 + bounce) * into * nx;
      ship.vy -= (1 + bounce) * into * ny;
      const impact = -into;
      if (impact > 120) return damage(Math.min(22, Math.max(4, (impact - 120) / 12)));
    }
    return 0;
  }

  /** Start a scan of the nearest unscanned body inside scan reach, if there is one. */
  function startScan() {
    if (state.scan || state.status !== 'playing') return false;
    let best = null;
    let bestDist = Infinity;
    for (const body of system().bodies) {
      if (body.kind === 'station' || body.charted) continue;
      const d = distanceTo(body);
      if (d < SCAN_REACH && d < bestDist) {
        best = body;
        bestDist = d;
      }
    }
    if (!best) return false;
    state.scan = { body: best, progress: best.scanProgress, tick: 0 };
    return true;
  }

  function stepScan(dt) {
    const scan = state.scan;
    if (!scan) return 0;
    const body = scan.body;
    if (distanceTo(body) >= SCAN_REACH) return 0; // drifted out of reach: the scan waits
    scan.progress += dt / scanSeconds();
    body.scanProgress = scan.progress;
    scan.tick += dt;
    let events = 0;
    if (scan.tick >= 0.3) {
      scan.tick = 0;
      events |= EVENT_SCAN_TICK;
    }
    if (scan.progress < 1) return events;
    state.scan = null;
    body.charted = true;
    state.charted += 1;
    state.score += SCORE_PER_CHART;
    state.credits += CREDITS_PER_CHART;
    if (state.elapsed - state.lastChartAt <= 20) {
      state.score += SCORE_CHAIN;
      log(`Charted ${body.name} — chain bonus +${SCORE_CHAIN}.`);
    } else {
      const res = RESOURCE[body.resource];
      log(`Charted ${body.name} — ${res.label} x${body.remaining}`);
    }
    state.lastChartAt = state.elapsed;
    events |= EVENT_SCAN_DONE;
    if (body.kind === 'site' || body.resource === 'relic' || body.resource === 'signal') {
      events |= EVENT_DISCOVERY;
      if (body.id === 'vagabond') log('Derelict SS Vagabond: her holds are intact.');
      else if (body.id === 'anomaly') log('The Anomaly answers the scan. It is listening.');
      else if (body.id === 'nadir') log('Nadir Prime hides something under the dust.');
      else if (body.id === 'halcyon') log('SS Halcyon: a lost colony ship, holds intact.');
      else if (body.id === 'choir') log('The Choir sings back. Chart it anyway.');
      else if (body.id === 'umbra') log('Umbra drinks the scan. The signal is here.');
    }
    return events;
  }

  function stepHarvest(dt) {
    state.harvesting = null;
    if (state.status !== 'playing') return 0;
    let events = 0;
    for (const body of system().bodies) {
      if (body.kind === 'station' || !body.charted || body.remaining <= 0) continue;
      if (distanceTo(body) >= HARVEST_REACH) continue;
      const rate = body.resource === 'relic' || body.resource === 'signal' ? 1 / 3 : harvestRate();
      const take = Math.min(body.remaining, rate * dt);
      body.remaining -= take;
      body.harvested += take;
      state.cargo[body.resource] += take;
      state.score += take * SCORE_PER_UNIT;
      const before = Math.floor((body.harvested - take) / UNITS_PER_CREDIT);
      const after = Math.floor(body.harvested / UNITS_PER_CREDIT);
      state.credits += after - before;
      state.harvesting = body;
      if (body.remaining <= 0) {
        const res = RESOURCE[body.resource];
        const got = body.resource === 'relic' || body.resource === 'signal' ? 1 : Math.round(body.harvested);
        log(`Harvested ${body.name} — ${res.label} +${got}`);
        events |= EVENT_COLLECT;
        if (body.resource === 'relic') {
          state.score += SCORE_RELIC;
          state.credits += CREDITS_PER_SPECIAL;
          log('ALIEN RELIC recovered. It hums in the hold.');
          events |= EVENT_DISCOVERY;
        } else if (body.resource === 'signal') {
          state.score += SCORE_SIGNAL;
          state.credits += CREDITS_PER_SPECIAL;
          log('VOID SIGNAL captured. It answers in your own voice.');
          events |= EVENT_DISCOVERY;
        }
      } else if (Math.floor(state.elapsed * 2) !== Math.floor((state.elapsed - dt) * 2)) {
        events |= EVENT_COLLECT;
      }
      break; // one harvest at a time: the closest ring wins
    }
    return events;
  }

  function sheltered() {
    if (state.docked) return true;
    for (const body of system().bodies) {
      if (distanceTo(body) < SHELTER_REACH) return true;
    }
    return false;
  }

  /** Solar flares run on the mission clock: warn, burn, calm, then schedule the next. */
  function stepFlare(dt) {
    const flare = state.flare;
    let events = 0;
    if (flare.phase === 'calm' && state.elapsed >= flare.until) {
      flare.phase = 'warn';
      flare.until = state.elapsed + FLARE_WARN_SECONDS;
      log('WARNING: solar flare incoming — shelter behind a world or dock.');
      events |= EVENT_FLARE;
    } else if (flare.phase === 'warn' && state.elapsed >= flare.until) {
      flare.phase = 'burn';
      flare.until = state.elapsed + FLARE_SECONDS;
      log('SOLAR FLARE. Hull is burning in the open.');
      events |= EVENT_FLARE;
    } else if (flare.phase === 'burn') {
      if (!sheltered()) {
        state.ship.hull = Math.max(0, state.ship.hull - FLARE_DRAIN * dt);
        if (state.ship.hull <= 0) {
          state.status = 'failed';
          state.failReason = 'The flare stripped the hull bare.';
          log('Mayday. Flare took the hull.');
          return events | EVENT_FAIL;
        }
      }
      if (state.elapsed >= flare.until) {
        flare.phase = 'calm';
        flare.until = state.elapsed + FLARE_PERIOD;
        log('Flare passed. The sky is quiet again.');
      }
    }
    return events;
  }

  /** Comet showers cross on fixed lanes, three at a time, on the mission clock. */
  function stepComets(dt) {
    let events = 0;
    if (state.elapsed >= state.nextCometAt) {
      state.nextCometAt = state.elapsed + COMET_PERIOD;
      const wave = state.cometWave;
      state.cometWave += 1;
      for (let i = 0; i < 3; i += 1) {
        const lane = COMET_LANES[(wave * 3 + i) % COMET_LANES.length];
        state.comets.push({ ...lane, life: 6 });
      }
      log('Comet shower crossing the chart — watch the sky.');
    }
    const ship = state.ship;
    for (let i = state.comets.length - 1; i >= 0; i -= 1) {
      const comet = state.comets[i];
      comet.x += comet.vx * dt;
      comet.y += comet.vy * dt;
      comet.life -= dt;
      const dist = Math.hypot(ship.x - comet.x, ship.y - comet.y);
      if (dist < comet.r + SHIP.radius && dist > 0 && state.status === 'playing') {
        const nx = (ship.x - comet.x) / dist;
        const ny = (ship.y - comet.y) / dist;
        ship.x = comet.x + nx * (comet.r + SHIP.radius);
        ship.y = comet.y + ny * (comet.r + SHIP.radius);
        events |= damage(10);
        state.comets.splice(i, 1);
        continue;
      }
      if (comet.life <= 0 || comet.x < -60 || comet.x > FIELD.width + 60 || comet.y < -60 || comet.y > FIELD.height + 60) {
        state.comets.splice(i, 1);
      }
    }
    return events;
  }

  /** The distress beacon appears once, at a fixed time and place, and waits for rescue. */
  function stepBeacon() {
    const beacon = state.beacon;
    let events = 0;
    if (!beacon.active && !beacon.rescued && state.elapsed >= beacon.atSeconds) {
      beacon.active = true;
      log('DISTRESS BEACON: a probe is stranded. Someone is still alive in it.');
      events |= EVENT_DISCOVERY;
    }
    if (beacon.active && beacon.system === state.systemIndex && state.status === 'playing') {
      const dist = Math.hypot(state.ship.x - beacon.x, state.ship.y - beacon.y);
      if (dist < beacon.rescueRadius) {
        beacon.active = false;
        beacon.rescued = true;
        state.score += SCORE_RESCUE;
        state.credits += CREDITS_PER_RESCUE;
        log(`Probe rescued — crew safe. +${SCORE_RESCUE} score, +${CREDITS_PER_RESCUE} credits.`);
        events |= EVENT_RESCUE;
      }
    }
    return events;
  }

  function stepStation(dt) {
    const sys = system();
    const station = sys.bodies[0];
    const ship = state.ship;
    const d = Math.hypot(station.x - ship.x, station.y - ship.y) - station.radius;
    let events = 0;
    const inDock = d < 70;
    const isHome = state.systemIndex === 0;
    const refuel = isHome ? 25 : 15;
    const repair = isHome ? 10 : 6;
    if (inDock && state.status === 'playing') {
      if (ship.fuel < fuelMax()) ship.fuel = Math.min(fuelMax(), ship.fuel + refuel * dt);
      if (ship.hull < hullMax()) ship.hull = Math.min(hullMax(), ship.hull + repair * dt);
      if (!state.docked) {
        state.docked = true;
        events |= EVENT_DOCK;
        log(isHome ? 'Docked at Meridian Station. Refuelling.' : 'Docked at Relay Outpost. Slow refuel.');
      }
      if (manifestComplete() && isHome) {
        state.status = 'complete';
        state.score += Math.ceil(state.timeLeft) * SCORE_PER_SECOND_LEFT;
        log('Manifest complete. Expedition accomplished.');
        events |= EVENT_COMPLETE;
      } else if (manifestComplete() && !isHome) {
        if (!state.homeHinted) {
          state.homeHinted = true;
          log('Manifest complete — jump home and dock at Meridian Station.');
        }
      }
    } else {
      state.docked = false;
    }
    return events;
  }

  /** Jump through the gate to the other system. Returns true when a jump happened. */
  function tryJump() {
    if (state.status !== 'playing' || state.jumpCooldown > 0) return false;
    const gate = system().gate;
    const dist = Math.hypot(state.ship.x - gate.x, state.ship.y - gate.y);
    if (dist > 70) return false;
    state.systemIndex = 1 - state.systemIndex;
    const other = system().gate;
    state.ship.x = other.x + (other.x < FIELD.width / 2 ? 60 : -60);
    state.ship.y = other.y + 60;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.scan = null;
    state.harvesting = null;
    state.waypoint = null;
    state.jumpCooldown = 2;
    log(`Jumped to ${system().name}. ${system().blurb}`);
    return true;
  }

  /** Buy one upgrade level at a dock. Returns the upgrade bought, or null. */
  function buyUpgrade(index) {
    if (state.status !== 'playing' || !state.docked) return null;
    const def = UPGRADES[index];
    if (!def) return null;
    const level = state.upgrades[def.key];
    if (level >= 3) return null;
    const cost = def.costs[level];
    if (state.credits < cost) return null;
    state.credits -= cost;
    state.upgrades[def.key] = level + 1;
    if (def.key === 'tank') state.ship.fuel = fuelMax();
    if (def.key === 'hull') state.ship.hull = hullMax();
    log(`${def.label} upgraded to level ${level + 1} (-${cost} credits).`);
    return def;
  }

  function step(dt, controls) {
    if (state.status !== 'playing') return 0;
    let events = 0;
    const ship = state.ship;

    ship.angle += controls.turn * SHIP.turn * dt;
    const thrusting = controls.thrust && ship.fuel > 0;
    const reserve = controls.thrust && ship.fuel <= 0;
    ship.thrusting = thrusting || reserve;
    const accel = thrusting ? thrustAccel() : reserve ? SHIP.reserveThrust : 0;
    if (accel > 0) {
      ship.vx += Math.cos(ship.angle) * accel * dt;
      ship.vy += Math.sin(ship.angle) * accel * dt;
      if (thrusting) ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
    }
    if (controls.brake) {
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > 0) {
        const drop = Math.min(speed, SHIP.brake * dt);
        ship.vx -= (ship.vx / speed) * drop;
        ship.vy -= (ship.vy / speed) * drop;
        if (ship.fuel > 0) ship.fuel = Math.max(0, ship.fuel - SHIP.brakeBurn * dt);
      }
    }
    // Drag: a whisper in open space, a wall past top speed.
    const speed = Math.hypot(ship.vx, ship.vy);
    const drag = speed > SHIP.maxSpeed ? 1.5 : 0.12;
    ship.vx *= Math.max(0, 1 - drag * dt);
    ship.vy *= Math.max(0, 1 - drag * dt);
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    // The chart has edges: bounce off them, gently.
    if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.abs(ship.vx) * 0.4; }
    if (ship.x > FIELD.width - SHIP.radius) { ship.x = FIELD.width - SHIP.radius; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y < SHIP.radius) { ship.y = SHIP.radius; ship.vy = Math.abs(ship.vy) * 0.4; }
    if (ship.y > FIELD.height - SHIP.radius) { ship.y = FIELD.height - SHIP.radius; ship.vy = -Math.abs(ship.vy) * 0.4; }
    if (ship.invulnerable > 0) ship.invulnerable -= dt;
    if (state.jumpCooldown > 0) state.jumpCooldown -= dt;

    const sys = system();
    for (const rock of sys.asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      if (rock.x < -30) rock.x = FIELD.width + 30;
      if (rock.x > FIELD.width + 30) rock.x = -30;
      if (rock.y < -30) rock.y = FIELD.height + 30;
      if (rock.y > FIELD.height + 30) rock.y = -30;
      const dx = ship.x - rock.x;
      const dy = ship.y - rock.y;
      const dist = Math.hypot(dx, dy);
      if (dist < rock.r + SHIP.radius && dist > 0) {
        const nx = dx / dist;
        const ny = dy / dist;
        ship.x = rock.x + nx * (rock.r + SHIP.radius);
        ship.y = rock.y + ny * (rock.r + SHIP.radius);
        const rel = (ship.vx - rock.vx) * nx + (ship.vy - rock.vy) * ny;
        if (rel < 0) {
          ship.vx -= 1.6 * rel * nx;
          ship.vy -= 1.6 * rel * ny;
          if (-rel > 90) events |= damage(Math.min(20, Math.max(4, (-rel - 90) / 10)));
        }
      }
    }

    for (const body of sys.bodies) {
      if (body.kind === 'station') {
        // The station is solid but forgiving: pushed around, never a crash.
        const dx = ship.x - body.x;
        const dy = ship.y - body.y;
        const dist = Math.hypot(dx, dy);
        const min = body.radius + SHIP.radius;
        if (dist < min && dist > 0) {
          ship.x = body.x + (dx / dist) * min;
          ship.y = body.y + (dy / dist) * min;
          const into = ship.vx * (dx / dist) + ship.vy * (dy / dist);
          if (into < 0) {
            ship.vx -= 1.4 * into * (dx / dist);
            ship.vy -= 1.4 * into * (dy / dist);
          }
        }
        continue;
      }
      events |= collideCircle(body.x, body.y, body.radius, 0.4);
      if (state.status !== 'playing') break;
    }

    for (const can of sys.canisters) {
      if (can.taken) continue;
      if (Math.hypot(ship.x - can.x, ship.y - can.y) < 28) {
        can.taken = true;
        ship.fuel = Math.min(fuelMax(), ship.fuel + can.amount);
        log(`Fuel canister +${can.amount}. Tanks topped.`);
        events |= EVENT_COLLECT;
      }
    }

    if (controls.scan) startScan();
    events |= stepScan(dt);
    events |= stepHarvest(dt);
    events |= stepStation(dt);
    events |= stepFlare(dt);
    events |= stepComets(dt);
    events |= stepBeacon();
    if (controls.jump && tryJump()) events |= EVENT_JUMP;

    if (!state.manifestAnnounced && manifestComplete()) {
      state.manifestAnnounced = true;
      log('Manifest complete — dock at Meridian Station.');
    }

    state.elapsed += dt;
    state.timeLeft = Math.max(0, MISSION_SECONDS - state.elapsed);
    if (state.timeLeft <= 0 && state.status === 'playing') {
      state.status = 'failed';
      state.failReason = 'Out of time — the window home closed.';
      log('Mission clock expired.');
      events |= EVENT_FAIL;
    }

    state.trail.push({ x: ship.x, y: ship.y });
    if (state.trail.length > 26) state.trail.shift();
    return events;
  }

  function reset() {
    Object.assign(state, freshState());
    state.log.push({ t: '00:00', text: 'Astraea away. Chart two systems, fill the manifest.' });
  }

  reset();
  return {
    state,
    step,
    reset,
    distanceTo,
    manifestComplete,
    fuelMax,
    hullMax,
    scanSeconds,
    harvestRate,
    buyUpgrade,
    tryJump,
    sheltered,
    system,
  };
}

/** Small helpers the autopilot (shots.js) and the renderer share. */
export function angleDifference(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

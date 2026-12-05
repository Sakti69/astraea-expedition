// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Flat canvas shapes, gradients and text: no image files, so the whole look is
// code the dossier shows. Text that holds a number is rebuilt only when it changes.
import { createRandom } from './random.js';
import {
  FIELD, FONT, HARVEST_REACH, MANIFEST, PALETTE, RESOURCE, SCAN_REACH, SHIP,
  SYSTEMS, UPGRADES,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };
const TAU = Math.PI * 2;

/** A stable seed per body id, so its craters and bands never move between frames. */
function seedOf(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fuelLabel = cachedLabel('FUEL ');
  const hullLabel = cachedLabel('HULL ');
  const clockLabel = cachedLabel('');
  const scoreLabel = cachedLabel('SCORE ');
  const creditsLabel = cachedLabel('CREDITS ');
  const bestLabel = cachedLabel('Best ');
  const finalLabel = cachedLabel('Score ');

  // The starfield is fixed for the life of the page: same seed, same sky.
  const starRandom = createRandom(20261205);
  const stars = [];
  for (let i = 0; i < 150; i += 1) {
    stars.push({
      x: starRandom() * FIELD.width,
      y: starRandom() * FIELD.height,
      r: 0.6 + starRandom() * 1.5,
      phase: starRandom() * TAU,
      speed: 0.4 + starRandom() * 1.2,
    });
  }
  const nebulae = [
    { x: 220, y: 120, r: 260, color: 'rgba(90, 60, 160, 0.20)' },
    { x: 980, y: 150, r: 220, color: 'rgba(30, 110, 130, 0.16)' },
    { x: 640, y: 640, r: 280, color: 'rgba(160, 70, 60, 0.12)' },
  ];

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** Convert a screen (client) point to playfield coordinates, for click waypoints. */
  function screenToField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const cssX = (clientX - rect.left) / (rect.width / (canvas.width / (window.devicePixelRatio || 1)));
    const cssY = (clientY - rect.top) / (rect.height / (canvas.height / (window.devicePixelRatio || 1)));
    return { x: (cssX - view.x / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)), y: (cssY - view.y / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)) };
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline = 'top') {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function bar(x, y, width, height, fraction, color, background) {
    context.fillStyle = background;
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, Math.min(1, fraction)) * width, height);
  }

  function drawSpace(time) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.spaceTop);
    gradient.addColorStop(1, PALETTE.spaceBottom);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of nebulae) {
      const glow = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
      glow.addColorStop(0, nebula.color);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      context.fillStyle = glow;
      context.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    for (const star of stars) {
      const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(time * star.speed + star.phase));
      context.globalAlpha = twinkle;
      context.fillStyle = '#dfe8ff';
      context.beginPath();
      context.arc(star.x, star.y, star.r, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
    // A distant sun, top right: the system's light.
    const sun = context.createRadialGradient(1180, 70, 0, 1180, 70, 130);
    sun.addColorStop(0, 'rgba(255, 230, 170, 0.55)');
    sun.addColorStop(0.25, 'rgba(255, 200, 120, 0.18)');
    sun.addColorStop(1, 'rgba(255, 200, 120, 0)');
    context.fillStyle = sun;
    context.fillRect(1050, -60, 260, 260);
  }

  function drawAsteroid(rock) {
    const random = createRandom(rock.seed);
    context.fillStyle = '#6d6f78';
    context.beginPath();
    const points = 8;
    for (let i = 0; i < points; i += 1) {
      const angle = (i / points) * TAU;
      const r = rock.r * (0.72 + random() * 0.5);
      const x = rock.x + Math.cos(angle) * r;
      const y = rock.y + Math.sin(angle) * r;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.fill();
    context.fillStyle = 'rgba(0, 0, 0, 0.25)';
    context.beginPath();
    context.arc(rock.x - rock.r * 0.25, rock.y - rock.r * 0.2, rock.r * 0.35, 0, TAU);
    context.fill();
  }

  function drawComet(comet, time) {
    const tail = 46;
    const gradient = context.createLinearGradient(
      comet.x - (comet.vx / Math.hypot(comet.vx, comet.vy)) * tail,
      comet.y - (comet.vy / Math.hypot(comet.vx, comet.vy)) * tail,
      comet.x, comet.y,
    );
    gradient.addColorStop(0, 'rgba(255, 180, 120, 0)');
    gradient.addColorStop(1, 'rgba(255, 180, 120, 0.8)');
    context.strokeStyle = gradient;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(comet.x - (comet.vx / Math.hypot(comet.vx, comet.vy)) * tail, comet.y - (comet.vy / Math.hypot(comet.vx, comet.vy)) * tail);
    context.lineTo(comet.x, comet.y);
    context.stroke();
    context.fillStyle = '#ffd9a8';
    context.beginPath();
    context.arc(comet.x, comet.y, comet.r * 0.7, 0, TAU);
    context.fill();
    void time;
  }

  function drawGate(gate, time) {
    const pulse = 1 + 0.12 * Math.sin(time * 2);
    const glow = context.createRadialGradient(gate.x, gate.y, 0, gate.x, gate.y, 54 * pulse);
    glow.addColorStop(0, 'rgba(138, 255, 193, 0.4)');
    glow.addColorStop(1, 'rgba(138, 255, 193, 0)');
    context.fillStyle = glow;
    context.fillRect(gate.x - 60, gate.y - 60, 120, 120);
    context.save();
    context.translate(gate.x, gate.y);
    context.rotate(time * 0.8);
    context.strokeStyle = PALETTE.gate;
    context.lineWidth = 3;
    context.setLineDash([10, 7]);
    context.beginPath();
    context.arc(0, 0, 26, 0, TAU);
    context.stroke();
    context.setLineDash([]);
    context.restore();
    context.fillStyle = '#0a2016';
    context.beginPath();
    context.arc(gate.x, gate.y, 16, 0, TAU);
    context.fill();
    text('JUMP GATE', gate.x, gate.y + 34, 13, PALETTE.gate, 'center');
    text('press G', gate.x, gate.y + 52, 12, PALETTE.muted, 'center');
  }

  function drawBeacon(beacon, time) {
    if (!beacon.active) return;
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);
    context.strokeStyle = `rgba(255, 93, 93, ${0.4 + pulse * 0.6})`;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(beacon.x, beacon.y, 18 + pulse * 6, 0, TAU);
    context.stroke();
    context.fillStyle = '#ff5d5d';
    context.beginPath();
    context.arc(beacon.x, beacon.y, 5, 0, TAU);
    context.fill();
    text('DISTRESS', beacon.x, beacon.y - 34, 13, '#ff8d8d', 'center');
  }

  function drawBody(body, time, ship) {
    const { x, y, radius } = body;
    if (body.kind === 'station') {
      // A ring station, turning slowly, lights blinking.
      context.save();
      context.translate(x, y);
      context.rotate(time * 0.15);
      context.strokeStyle = '#e8e4d8';
      context.lineWidth = 5;
      context.beginPath();
      context.arc(0, 0, radius, 0, TAU);
      context.stroke();
      context.lineWidth = 3;
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * TAU;
        context.beginPath();
        context.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
        context.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
        context.stroke();
      }
      context.restore();
      context.fillStyle = '#c9c2ae';
      context.beginPath();
      context.arc(x, y, 9, 0, TAU);
      context.fill();
      const blink = Math.floor(time * 2) % 2 === 0;
      context.fillStyle = blink ? '#ff5d5d' : '#7a2a2a';
      context.beginPath();
      context.arc(x, y - radius - 4, 3, 0, TAU);
      context.fill();
    } else if (body.kind === 'site' && body.id === 'anomaly') {
      const pulse = 1 + 0.18 * Math.sin(time * 2.4);
      const glow = context.createRadialGradient(x, y, 0, x, y, radius * 3 * pulse);
      glow.addColorStop(0, 'rgba(199, 125, 255, 0.5)');
      glow.addColorStop(1, 'rgba(199, 125, 255, 0)');
      context.fillStyle = glow;
      context.fillRect(x - radius * 3, y - radius * 3, radius * 6, radius * 6);
      context.save();
      context.translate(x, y);
      context.rotate(time * 0.6);
      context.strokeStyle = '#c77dff';
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(0, -radius);
      context.lineTo(radius * 0.7, 0);
      context.lineTo(0, radius);
      context.lineTo(-radius * 0.7, 0);
      context.closePath();
      context.stroke();
      context.restore();
    } else if (body.kind === 'site' && body.id === 'choir') {
      const pulse = 1 + 0.15 * Math.sin(time * 3.1);
      const glow = context.createRadialGradient(x, y, 0, x, y, radius * 3 * pulse);
      glow.addColorStop(0, 'rgba(199, 125, 255, 0.45)');
      glow.addColorStop(1, 'rgba(199, 125, 255, 0)');
      context.fillStyle = glow;
      context.fillRect(x - radius * 3, y - radius * 3, radius * 6, radius * 6);
      context.save();
      context.translate(x, y);
      context.strokeStyle = '#c77dff';
      context.lineWidth = 2;
      for (let i = 0; i < 3; i += 1) {
        context.beginPath();
        context.arc(0, 0, radius * (0.4 + i * 0.3), 0, TAU);
        context.stroke();
      }
      context.restore();
    } else if (body.kind === 'site') {
      // A derelict: a small broken hauler, adrift.
      context.save();
      context.translate(x, y);
      context.rotate(-0.5);
      context.fillStyle = body.color;
      context.fillRect(-14, -5, 28, 10);
      context.fillStyle = '#5c636d';
      context.fillRect(4, -9, 10, 18);
      context.fillStyle = '#ff5d5d';
      context.fillRect(-14, -2, 4, 4);
      context.restore();
    } else {
      const gradient = context.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.1, x, y, radius);
      gradient.addColorStop(0, body.color);
      gradient.addColorStop(1, '#0a0a12');
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(x, y, radius, 0, TAU);
      context.fill();
      // Surface marks, seeded per body so they never shift.
      const random = createRandom(seedOf(body.id));
      context.fillStyle = 'rgba(0, 0, 0, 0.22)';
      const marks = 3 + Math.floor(random() * 3);
      for (let i = 0; i < marks; i += 1) {
        const angle = random() * TAU;
        const dist = random() * radius * 0.55;
        const mx = x + Math.cos(angle) * dist;
        const my = y + Math.sin(angle) * dist;
        context.beginPath();
        context.arc(mx, my, radius * (0.12 + random() * 0.16), 0, TAU);
        context.fill();
      }
      // A thin atmosphere on the worlds that have one.
      if (body.id === 'thalassa' || body.id === 'verdant' || body.id === 'aurelia') {
        context.strokeStyle = 'rgba(127, 212, 255, 0.35)';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(x, y, radius + 3, 0, TAU);
        context.stroke();
      }
      if (body.id === 'aurelia') {
        context.save();
        context.translate(x, y);
        context.rotate(-0.35);
        context.strokeStyle = 'rgba(216, 162, 74, 0.75)';
        context.lineWidth = 5;
        context.beginPath();
        context.ellipse(0, 0, radius * 1.6, radius * 0.36, 0, 0, TAU);
        context.stroke();
        context.restore();
      }
      if (body.id === 'umbra') {
        context.strokeStyle = 'rgba(138, 255, 193, 0.5)';
        context.lineWidth = 2;
        context.setLineDash([4, 5]);
        context.beginPath();
        context.arc(x, y, radius + 5, 0, TAU);
        context.stroke();
        context.setLineDash([]);
      }
    }

    // Labels: every body reads as a place. Charted ones show what is left to take.
    text(body.name, x, y + radius + 8, 14, PALETTE.text, 'center');
    if (body.kind !== 'station') {
      if (body.charted) {
        const res = RESOURCE[body.resource];
        const left = body.resource === 'relic' || body.resource === 'signal'
          ? (body.remaining > 0 ? `1 ${res.short.toLowerCase()}` : 'taken')
          : `${res.short} x${Math.ceil(body.remaining)}`;
        text(left, x, y + radius + 26, 13, res.color, 'center');
      } else {
        text('uncharted', x, y + radius + 26, 12, PALETTE.muted, 'center');
      }
    } else {
      text('dock: refuel + repair · U shop', x, y + radius + 26, 12, PALETTE.muted, 'center');
    }

    // Scan reach and harvest progress, drawn only where they matter.
    const dist = Math.hypot(ship.x - x, ship.y - y) - radius;
    if (!body.charted && body.kind !== 'station' && dist < SCAN_REACH) {
      context.setLineDash([6, 6]);
      context.strokeStyle = PALETTE.scan;
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(x, y, radius + SCAN_REACH * 0.45, 0, TAU);
      context.stroke();
      context.setLineDash([]);
      text('press E to scan', x, y - radius - 22, 13, PALETTE.scan, 'center');
    }
    if (body.scanProgress > 0 && body.scanProgress < 1) {
      context.strokeStyle = PALETTE.scan;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(x, y, radius + 10, -Math.PI / 2, -Math.PI / 2 + TAU * body.scanProgress);
      context.stroke();
    }
  }

  function drawShip(state, time) {
    const ship = state.ship;
    // Engine trail: the drift made visible.
    for (let i = 0; i < state.trail.length; i += 1) {
      const p = state.trail[i];
      const alpha = (i / state.trail.length) * 0.35;
      context.globalAlpha = alpha;
      context.fillStyle = PALETTE.thrust;
      context.beginPath();
      context.arc(p.x, p.y, 2.5, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
    // A soft glow so the ship reads against dark space at a glance.
    const glow = context.createRadialGradient(ship.x, ship.y, 0, ship.x, ship.y, 34);
    glow.addColorStop(0, 'rgba(127, 212, 255, 0.22)');
    glow.addColorStop(1, 'rgba(127, 212, 255, 0)');
    context.fillStyle = glow;
    context.fillRect(ship.x - 34, ship.y - 34, 68, 68);
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    const blink = ship.invulnerable === 0 || Math.floor(ship.invulnerable * 10) % 2 === 1;
    if (blink) {
      if (ship.thrusting) {
        // Engine flame, flickering with time.
        const flicker = 20 + Math.sin(time * 31) * 5 + Math.sin(time * 57) * 3;
        context.fillStyle = PALETTE.thrust;
        context.beginPath();
        context.moveTo(-13, -6);
        context.lineTo(-13 - flicker, 0);
        context.lineTo(-13, 6);
        context.closePath();
        context.fill();
      }
      context.fillStyle = PALETTE.ship;
      // A survey ship you know at a glance: long nose, swept wings, twin pods.
      context.beginPath();
      context.moveTo(24, 0);
      context.lineTo(-13, -16);
      context.lineTo(-8, -5);
      context.lineTo(-16, -5);
      context.lineTo(-16, 5);
      context.lineTo(-8, 5);
      context.lineTo(-13, 16);
      context.closePath();
      context.fill();
      context.fillStyle = '#7fd4ff';
      context.beginPath();
      context.arc(8, 0, 4.5, 0, TAU);
      context.fill();
    }
    context.restore();
    // Waypoint marker: a cross where the player clicked, and a faint line to it.
    if (state.waypoint) {
      const w = state.waypoint;
      context.strokeStyle = 'rgba(127, 212, 255, 0.7)';
      context.lineWidth = 1.5;
      context.setLineDash([5, 5]);
      context.beginPath();
      context.moveTo(ship.x, ship.y);
      context.lineTo(w.x, w.y);
      context.stroke();
      context.setLineDash([]);
      context.beginPath();
      context.arc(w.x, w.y, 9, 0, TAU);
      context.stroke();
      context.beginPath();
      context.moveTo(w.x - 13, w.y);
      context.lineTo(w.x + 13, w.y);
      context.moveTo(w.x, w.y - 13);
      context.lineTo(w.x, w.y + 13);
      context.stroke();
    }
  }

  function drawCanister(can, time) {
    if (can.taken) return;
    const bob = Math.sin(time * 1.5 + can.x) * 3;
    const glow = context.createRadialGradient(can.x, can.y + bob, 0, can.x, can.y + bob, 26);
    glow.addColorStop(0, 'rgba(255, 180, 84, 0.5)');
    glow.addColorStop(1, 'rgba(255, 180, 84, 0)');
    context.fillStyle = glow;
    context.fillRect(can.x - 26, can.y + bob - 26, 52, 52);
    context.fillStyle = '#ffb454';
    context.fillRect(can.x - 6, can.y + bob - 9, 12, 18);
    context.fillStyle = '#7a4d12';
    context.fillRect(can.x - 6, can.y + bob - 3, 12, 3);
  }

  function clockText(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }

  function drawHud(state, fuelMax, hullMax) {
    const ship = state.ship;
    const sys = SYSTEMS[state.systemIndex];
    // Top-left: fuel and hull.
    text('FUEL', 24, 18, 15, PALETTE.muted, 'left');
    bar(24, 38, 190, 12, ship.fuel / fuelMax, ship.fuel < 25 ? PALETTE.danger : PALETTE.fuel, '#1c2436');
    text(fuelLabel(Math.floor(ship.fuel)), 222, 34, 16, PALETTE.text, 'left');
    text('HULL', 24, 58, 15, PALETTE.muted, 'left');
    bar(24, 78, 190, 12, ship.hull / hullMax, ship.hull < 30 ? PALETTE.danger : PALETTE.hull, '#1c2436');
    text(hullLabel(Math.floor(ship.hull)), 222, 74, 16, PALETTE.text, 'left');
    // Top-centre: the mission clock and the system name.
    text(clockLabel(clockText(state.timeLeft)), FIELD.width / 2, 16, 30, state.timeLeft < 30 ? PALETTE.danger : PALETTE.text, 'center');
    text(`MISSION CLOCK · ${sys.name.toUpperCase()}`, FIELD.width / 2, 50, 12, PALETTE.muted, 'center');
    // Top-right: score and credits.
    text(scoreLabel(Math.floor(state.score)), FIELD.width - 24, 18, 22, PALETTE.gold, 'right');
    text(creditsLabel(state.credits), FIELD.width - 24, 46, 16, PALETTE.gold, 'right');

    // Left panel: the manifest — the resource figures the mission is judged by.
    const panelX = 24;
    const panelY = 116;
    const panelW = 218;
    const panelH = 44 + MANIFEST.length * 26;
    context.fillStyle = PALETTE.panel;
    context.fillRect(panelX, panelY, panelW, panelH);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(panelX, panelY, panelW, panelH);
    text('MANIFEST', panelX + 12, panelY + 10, 14, PALETTE.text, 'left');
    for (let i = 0; i < MANIFEST.length; i += 1) {
      const m = MANIFEST[i];
      const res = RESOURCE[m.key];
      const have = Math.floor(state.cargo[m.key]);
      const done = have >= m.need;
      const y = panelY + 36 + i * 26;
      text(done ? '✓' : '·', panelX + 12, y, 15, done ? PALETTE.hull : PALETTE.muted, 'left');
      text(res.label, panelX + 32, y, 15, done ? PALETTE.hull : PALETTE.text, 'left');
      text(`${have}/${m.need}`, panelX + panelW - 12, y, 15, done ? PALETTE.hull : PALETTE.text, 'right');
    }

    // Bottom-left: the discovery log — what was found, and when.
    const logY = FIELD.height - 24 - state.log.length * 20 - 22;
    context.fillStyle = PALETTE.panel;
    context.fillRect(24, logY, 430, state.log.length * 20 + 30);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(24, logY, 430, state.log.length * 20 + 30);
    text('DISCOVERY LOG', 36, logY + 8, 13, PALETTE.text, 'left');
    for (let i = 0; i < state.log.length; i += 1) {
      const entry = state.log[i];
      text(`${entry.t}  ${entry.text}`, 36, logY + 28 + i * 20, 14, PALETTE.muted, 'left');
    }

    // Bottom-right: the controls, small and out of the way.
    text('↑ thrust · ← → steer · S brake · E scan · G jump · U shop · C codex', FIELD.width - 24, FIELD.height - 28, 13, PALETTE.muted, 'right');
    if (state.harvesting) {
      const body = state.harvesting;
      text(`Harvesting ${body.name}…`, FIELD.width / 2, FIELD.height - 30, 16, PALETTE.harvest, 'center');
    } else if (state.scan) {
      text(`Scanning ${state.scan.body.name}…`, FIELD.width / 2, FIELD.height - 30, 16, PALETTE.scan, 'center');
    }
    // Flare banner, loud and impossible to miss.
    if (state.flare.phase === 'warn') {
      text('⚠ SOLAR FLARE INCOMING — SHELTER BEHIND A WORLD OR DOCK', FIELD.width / 2, 84, 18, PALETTE.flare, 'center');
    } else if (state.flare.phase === 'burn') {
      text('☀ SOLAR FLARE — GET BEHIND A WORLD OR DOCK', FIELD.width / 2, 84, 18, PALETTE.flare, 'center');
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PANEL.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 74, 44, accent || PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 22, PALETTE.gold, 'center');
  }

  /** The upgrade shop, open at a dock: one line per upgrade, level pips, price or MAX. */
  function drawShop(state) {
    const width = 680;
    const height = 120 + UPGRADES.length * 44;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, width, height);
    text('SHIP UPGRADES', FIELD.width / 2, y + 30, 30, PALETTE.text, 'center');
    text(`Credits: ${state.credits}  ·  press 1–5 to buy, U to close`, FIELD.width / 2, y + 62, 16, PALETTE.gold, 'center');
    for (let i = 0; i < UPGRADES.length; i += 1) {
      const def = UPGRADES[i];
      const level = state.upgrades[def.key];
      const maxed = level >= 3;
      const cost = maxed ? null : def.costs[level];
      const afford = cost !== null && state.credits >= cost;
      const rowY = y + 104 + i * 44;
      text(`${i + 1}`, x + 24, rowY, 18, PALETTE.muted, 'left');
      text(def.label, x + 52, rowY, 18, PALETTE.text, 'left');
      text(def.blurb, x + 240, rowY, 15, PALETTE.muted, 'left');
      text('●'.repeat(level) + '○'.repeat(3 - level), x + width - 190, rowY, 16, PALETTE.gold, 'left');
      text(maxed ? 'MAX' : `${cost} cr`, x + width - 24, rowY, 18, maxed ? PALETTE.muted : afford ? PALETTE.hull : PALETTE.danger, 'right');
    }
  }

  /** The codex: every charted body across both systems, with its lore. */
  function drawCodex(state) {
    const width = 700;
    const charted = [];
    for (const sys of state.systems) {
      for (const body of sys.bodies) {
        if (body.charted) charted.push(body);
      }
    }
    const height = 120 + Math.max(1, charted.length) * 30;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, width, height);
    text('CODEX — WORLDS CHARTED', FIELD.width / 2, y + 30, 28, PALETTE.text, 'center');
    text(`${charted.length} of ${state.systems.reduce((n, s) => n + s.bodies.length - 1, 0)} worlds charted · press C to close`, FIELD.width / 2, y + 62, 15, PALETTE.muted, 'center');
    if (charted.length === 0) {
      text('Nothing charted yet. Scan a world with E.', FIELD.width / 2, y + 110, 18, PALETTE.muted, 'center');
    }
    for (let i = 0; i < charted.length; i += 1) {
      const body = charted[i];
      const res = RESOURCE[body.resource];
      text(`${body.name} — ${res.label}`, x + 24, y + 100 + i * 30, 17, res.color, 'left');
      text(body.blurb, x + width - 24, y + 100 + i * 30, 15, PALETTE.muted, 'right');
    }
  }

  /** Paint one frame: space, bodies, ship, then the HUD or a panel for the screen. */
  function draw(state, screen, best, time, fuelMax, hullMax, overlays) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSpace(time);
    const sys = state.systems[state.systemIndex];
    for (const can of sys.canisters) drawCanister(can, time);
    for (const rock of sys.asteroids) drawAsteroid(rock);
    for (const comet of state.comets) drawComet(comet, time);
    drawGate(sys.gate, time);
    if (state.beacon.active && state.beacon.system === state.systemIndex) drawBeacon(state.beacon, time);
    for (const body of sys.bodies) drawBody(body, time, state.ship);
    drawShip(state, time);
    // A flare burning paints the whole sky orange.
    if (state.flare.phase === 'burn') {
      context.fillStyle = 'rgba(255, 140, 66, 0.10)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (screen === SCREEN_TITLE) {
      const titleLines = [
        'Survey ship Astraea, two systems, one clock: 7:00.',
        'Scan every world, fill the manifest, buy upgrades, dock home.',
        'The Far Reaches hold Starmetal and the Void Signal.',
        'Flares burn the open sky. Shelter, or pay in hull.',
        best > 0 ? bestLabel(best) : 'No expedition logged yet.',
      ];
      drawPanel('ASTRAEA EXPEDITION', titleLines, 'Press Space or click to launch');
      return;
    }
    drawHud(state, fuelMax, hullMax);
    if (overlays && overlays.shop) drawShop(state);
    else if (overlays && overlays.codex) drawCodex(state);
    else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The clock is waiting. The rocks are not.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      if (state.status === 'complete') {
        drawPanel('MISSION COMPLETE', [
          finalLabel(Math.floor(state.score)),
          bestLabel(best),
          `${state.charted} worlds charted · ${state.credits} credits banked · home safe`,
        ], 'Press Space or click to fly again', PALETTE.hull);
      } else {
        drawPanel('MISSION FAILED', [
          state.failReason || 'The expedition ended.',
          finalLabel(Math.floor(state.score)),
          bestLabel(best),
        ], 'Press Space or click to try again', PALETTE.danger);
      }
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, screenToField };
}

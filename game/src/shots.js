// Screenshot staging: each scene plays the real rules forward from a fresh
// world with a fixed seed — never posed by hand. An autopilot steers the
// ship; the scene function runs the world forward in fixed 1/60 s steps,
// then the page paints twice and sets window.__shotReady.
import { CFG } from './config.js';
import { posOf, velOf, surveyables } from './world.js';

const STEP = 1 / 60;
const MAX_STEPS = 60 * 240; // 4 minutes of simulated flight per scene, hard cap

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function distTo(game, body) {
  const p = posOf(body);
  return Math.hypot(game.ship.x - p.x, game.ship.y - p.y);
}

// Tangential avoidance: when the ship is inside a keep-out zone, the desired
// velocity slides around the zone instead of pushing straight away (a radial
// push wedges the ship where two zones overlap). The target planet itself is
// never a keep-out zone.
function avoidance(game, target, cruise) {
  const ship = game.ship;
  const tp = posOf(target);
  const toTarget = { x: tp.x - ship.x, y: tp.y - ship.y };
  const toTargetLen = Math.hypot(toTarget.x, toTarget.y) || 1;
  const dirToTarget = { x: toTarget.x / toTargetLen, y: toTarget.y / toTargetLen };
  let sx = 0, sy = 0;
  let active = false;
  // Star keep-out is deliberately wider than the heat radius: the ship can
  // enter it at up to ~400 u/s on boost, and cancelling that inward velocity
  // at 260 u/s^2 takes ~300 units of travel. Sliding must start early
  // enough that the ship never dips inside the 680 heat radius.
  const zones = [];
  zones.push({ x: 0, y: 0, r: 1100 });
  for (const p of game.world.planets) {
    if (p === target) continue;
    const pp = posOf(p);
    zones.push({ x: pp.x, y: pp.y, r: p.radius + 140 });
  }
  for (const r of game.world.rocks) {
    const pp = posOf(r);
    zones.push({ x: pp.x, y: pp.y, r: r.radius + 110 });
  }
  for (const z of zones) {
    const dx = ship.x - z.x, dy = ship.y - z.y;
    const d = Math.hypot(dx, dy);
    if (d >= z.r || d < 1) continue;
    active = true;
    const rx = dx / d, ry = dy / d; // radial, outward
    // Tangent candidates; pick the side whose dot with the direction to the
    // target is positive, then add a small outward nudge.
    const t1 = { x: -ry, y: rx };
    const t2 = { x: ry, y: -rx };
    const pick = (t1.x * dirToTarget.x + t1.y * dirToTarget.y) >= 0 ? t1 : t2;
    sx += pick.x + 0.5 * rx;
    sy += pick.y + 0.5 * ry;
  }
  if (!active) return null;
  const len = Math.hypot(sx, sy) || 1;
  return { x: (sx / len) * cruise, y: (sy / len) * cruise };
}

// One autopilot step: set the virtual input for this frame.
// mode 'fly' steers to the target; mode 'mine' matches the target's drift
// and holds E once in reach.
function autopilotStep(game, target, mode) {
  const ship = game.ship;
  const input = game.input;
  const pos = posOf(target);
  const d = Math.hypot(pos.x - ship.x, pos.y - ship.y);
  const cruise = clamp((d - 150) * 1.2, 60, 300);
  let desired;
  let mining = false;
  let sliding = false;

  if (mode === 'mine') {
    const reach = target.radius + (target.kind === 'planet' ? CFG.mine.planetReach : CFG.mine.rockReach);
    if (d <= reach) {
      desired = velOf(target);
      mining = true;
      // Mining safety: too close to the planet, add a gentle outward push.
      if (target.kind === 'planet' && d < target.radius + 30) {
        const nx = (ship.x - pos.x) / (d || 1), ny = (ship.y - pos.y) / (d || 1);
        desired = { x: desired.x + nx * 120, y: desired.y + ny * 120 };
      }
    }
  }
  if (!desired) {
    const avoid = avoidance(game, target, cruise);
    if (avoid) {
      desired = avoid;
      sliding = true;
    } else {
      const dirx = (pos.x - ship.x) / (d || 1);
      const diry = (pos.y - ship.y) / (d || 1);
      desired = { x: dirx * cruise, y: diry * cruise };
    }
  }

  // Thrust full-on in the direction of (desired velocity - current velocity)
  // whenever that error is over 40; otherwise coast.
  const ex = desired.x - ship.vx;
  const ey = desired.y - ship.vy;
  const codes = [];
  if (Math.hypot(ex, ey) > 40) {
    if (ex > 25) codes.push('KeyD');
    else if (ex < -25) codes.push('KeyA');
    if (ey > 25) codes.push('KeyS');
    else if (ey < -25) codes.push('KeyW');
  }
  // Boost only when the target is far and fuel is plentiful; never while
  // sliding around an obstacle or while mining.
  if (!sliding && !mining && d > 2500 && ship.fuel > 60 && codes.length > 0) {
    codes.push('ShiftLeft');
  }
  if (mining) codes.push('KeyE');
  input.setHeld(codes);

  // Scan the target only when it is within 320 units. fireScan's own 900
  // range may survey other bodies nearby at that moment (that is how a
  // second log line appears on the way to the Derelict); never scan at 900
  // opportunistically, or the target is surveyed while still off-frame.
  if (game.scanCooldown <= 0 && !target.surveyed && distTo(game, target) <= 320) {
    input.press('scan');
  }
}

// Step the world forward until `cond` is true, running the autopilot toward
// `target` in `mode` each step. Returns the number of steps run.
function runUntil(game, target, mode, cond, maxSteps) {
  let steps = 0;
  while (!cond(game) && steps < (maxSteps || MAX_STEPS)) {
    autopilotStep(game, target, mode);
    game.step(STEP);
    steps++;
  }
  return steps;
}

function runSteps(game, n) {
  for (let i = 0; i < n; i++) game.step(STEP);
}

function bodyByName(game, name) {
  for (const b of [...game.world.planets, ...game.world.anomalies]) {
    if (b.name === name) return b;
  }
  return null;
}

export const SHOT_SCENES = {
  // Fly to Tide, scan it, mine 2 ice. Frame: Tide large, ship beside it,
  // credits 15, cargo 2/12, chart 1/8, fuel ~90, hull 100, one log line.
  cover(game) {
    const tide = bodyByName(game, 'Tide');
    runUntil(game, tide, 'fly', (g) => tide.surveyed);
    runUntil(game, tide, 'mine', (g) => (g.cargo.ice || 0) >= 2);
  },
  // Fly to Verdant, scan when within 320, wait 0.35 s. Frame: Verdant in
  // frame with the expanding scan ring, the ship with its flame, the log line.
  scan(game) {
    const verdant = bodyByName(game, 'Verdant');
    runUntil(game, verdant, 'fly', (g) => verdant.surveyed);
    runSteps(game, 21);
  },
  // Fly to the Derelict SS Meridian, scan when within 320, wait 0.3 s.
  // Frame: the derelict wreck with its label, the scan ring, the ship.
  discover(game) {
    const derelict = bodyByName(game, 'Derelict SS Meridian');
    runUntil(game, derelict, 'fly', (g) => derelict.surveyed);
    runSteps(game, 18);
  },
  // Scan Tide, then scan Verdant, set the nav target to Relic, open the
  // star chart. Frame: the chart with orbits, surveyed/unsurveyed bodies,
  // the nav line to Relic.
  chart(game) {
    const tide = bodyByName(game, 'Tide');
    const verdant = bodyByName(game, 'Verdant');
    const relic = bodyByName(game, 'Relic');
    runUntil(game, tide, 'fly', (g) => tide.surveyed);
    runUntil(game, verdant, 'fly', (g) => verdant.surveyed);
    game.navTarget = relic;
    game.input.press('chart');
    game.step(STEP);
  },
};

export function stageShot(game, name) {
  const scene = SHOT_SCENES[name];
  if (!scene) throw new Error(`unknown shot scene: ${name}`);
  scene(game);
}

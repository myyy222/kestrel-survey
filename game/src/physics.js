// Ship motion, collisions, scan, mining, cargo value — pure rules, no rendering.
import { CFG } from './config.js';
import { posOf, velOf, surveyables, mineables, addLog } from './world.js';

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function cargoCount(cargo) {
  let n = 0;
  for (const k of Object.keys(cargo)) n += cargo[k];
  return n;
}

export function cargoValue(cargo) {
  let v = 0;
  for (const k of Object.keys(cargo)) v += cargo[k] * (CFG.values[k] || 0);
  return v;
}

export function scanRange(game) {
  return CFG.scan.range * (1 + 0.6 * game.upgrades.scanner);
}

export function thrustPower(game) {
  return CFG.ship.thrust * (1 + 0.25 * game.upgrades.engine);
}

export function maxFuel(game) {
  return CFG.ship.fuelMax + 50 * game.upgrades.tank;
}

export function maxHull(game) {
  return CFG.ship.hullMax + 50 * game.upgrades.plating;
}

export function maxCargo(game) {
  return CFG.ship.cargoMax + 8 * game.upgrades.cargo;
}

// One fixed step of ship motion. `thrust` is {x, y} unit-ish direction (0 when idle),
// `boost` true when boosting. Burns fuel only while thrusting.
export function stepShip(game, dt, thrust, boost) {
  const ship = game.ship;
  const power = thrustPower(game);
  let burning = false;
  if ((thrust.x !== 0 || thrust.y !== 0) && ship.fuel > 0) {
    const mag = Math.hypot(thrust.x, thrust.y) || 1;
    const a = power * (boost ? CFG.ship.boostMult : 1);
    ship.vx += (thrust.x / mag) * a * dt;
    ship.vy += (thrust.y / mag) * a * dt;
    ship.fuel = Math.max(0, ship.fuel - (boost ? CFG.ship.fuelBurnBoost : CFG.ship.fuelBurnThrust) * dt);
    burning = true;
    ship.heading = Math.atan2(thrust.y, thrust.x);
    ship.thrusting = true;
    ship.boosting = boost;
  } else {
    ship.thrusting = false;
    ship.boosting = false;
  }
  // Exponential drag, then a soft cap at max speed.
  const drag = Math.exp(-CFG.ship.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > CFG.ship.maxSpeed) {
    ship.vx *= CFG.ship.maxSpeed / speed;
    ship.vy *= CFG.ship.maxSpeed / speed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  return burning;
}

// Collisions + star heat. Returns true if the ship was wrecked by this step.
export function stepHazards(game, dt) {
  const ship = game.ship;
  const world = game.world;
  if (ship.invuln > 0) ship.invuln -= dt;
  let hit = false;

  // Star heat inside the heat radius.
  const dStar = Math.hypot(ship.x, ship.y);
  if (dStar < CFG.star.heatRadius) {
    ship.hull -= CFG.star.heatDps * dt;
    if (dStar < CFG.star.radius + ship.radius) {
      // Push out of the star's disc.
      const nx = ship.x / (dStar || 1), ny = ship.y / (dStar || 1);
      ship.x = nx * (CFG.star.radius + ship.radius + 1);
      ship.y = ny * (CFG.star.radius + ship.radius + 1);
      const dot = ship.vx * nx + ship.vy * ny;
      if (dot < 0) { ship.vx -= 2 * dot * nx; ship.vy -= 2 * dot * ny; }
    }
  }

  // Planets: hard bodies, 20 damage on impact.
  for (const p of world.planets) {
    const pos = posOf(p);
    const d = dist(ship.x, ship.y, pos.x, pos.y);
    const min = p.radius + ship.radius;
    if (d < min) {
      const nx = (ship.x - pos.x) / (d || 1), ny = (ship.y - pos.y) / (d || 1);
      ship.x = pos.x + nx * (min + 1);
      ship.y = pos.y + ny * (min + 1);
      const dot = ship.vx * nx + ship.vy * ny;
      if (dot < 0) { ship.vx -= 1.6 * dot * nx; ship.vy -= 1.6 * dot * ny; }
      if (ship.invuln <= 0) { ship.hull -= CFG.damage.planet; ship.invuln = CFG.ship.invulnSeconds; hit = true; }
    }
  }
  // Rocks: 12 damage on impact.
  for (const r of world.rocks) {
    const pos = posOf(r);
    const d = dist(ship.x, ship.y, pos.x, pos.y);
    const min = r.radius + ship.radius;
    if (d < min) {
      const nx = (ship.x - pos.x) / (d || 1), ny = (ship.y - pos.y) / (d || 1);
      ship.x = pos.x + nx * (min + 1);
      ship.y = pos.y + ny * (min + 1);
      const dot = ship.vx * nx + ship.vy * ny;
      if (dot < 0) { ship.vx -= 1.6 * dot * nx; ship.vy -= 1.6 * dot * ny; }
      if (ship.invuln <= 0) { ship.hull -= CFG.damage.rock; ship.invuln = CFG.ship.invulnSeconds; hit = true; }
    }
  }
  return hit;
}

// Fire a scan: surveys every unsurveyed body in range, closest first.
export function fireScan(game) {
  if (game.scanCooldown > 0) return [];
  const range = scanRange(game);
  const found = [];
  for (const b of surveyables(game.world)) {
    if (b.surveyed) continue;
    const pos = posOf(b);
    const d = dist(game.ship.x, game.ship.y, pos.x, pos.y);
    if (d <= range) found.push({ body: b, d });
  }
  found.sort((a, b) => a.d - b.d);
  const paid = [];
  for (const { body } of found) {
    body.surveyed = true;
    const pay = body.kind === 'planet' ? CFG.scan.planetPay : body.pay;
    game.credits += pay;
    game.earned += pay;
    addLog(game.world, `Surveyed ${body.name} — ${body.flavour} (+${pay} cr)`);
    paid.push({ body, pay });
    game.rings.push({ x: game.ship.x, y: game.ship.y, age: 0, max: range });
  }
  game.scanCooldown = CFG.scan.cooldown;
  return paid;
}

// Nearest mineable body in reach with resources left, or null.
export function mineTarget(game) {
  let best = null;
  let bestD = Infinity;
  for (const b of mineables(game.world)) {
    const remaining = Object.values(b.resources).reduce((a, c) => a + c, 0);
    if (remaining <= 0) continue;
    const pos = posOf(b);
    const reach = b.radius + (b.kind === 'planet' ? CFG.mine.planetReach : CFG.mine.rockReach);
    const d = dist(game.ship.x, game.ship.y, pos.x, pos.y);
    if (d <= reach && d < bestD) { best = b; bestD = d; }
  }
  return best;
}

// One fixed step of mining. `holding` true while E is held. Returns the resource
// just mined, or null. Includes the drill lock: while actively mining, the ship's
// velocity blends toward the mined body's orbital velocity (rate 4/s).
export function stepMining(game, dt, holding) {
  const target = mineTarget(game);
  game.mining = null;
  if (!holding || !target) { game.mineProgress = 0; return null; }
  if (cargoCount(game.cargo) >= maxCargo(game)) { game.mineProgress = 0; return null; }
  // Drill lock.
  const bv = velOf(target);
  const k = Math.min(1, 4 * dt);
  game.ship.vx += (bv.x - game.ship.vx) * k;
  game.ship.vy += (bv.y - game.ship.vy) * k;
  // First remaining resource in the canonical order.
  let resource = null;
  for (const r of CFG.resourceOrder) {
    if ((target.resources[r] || 0) > 0) { resource = r; break; }
  }
  if (!resource) { game.mineProgress = 0; return null; }
  game.mining = { body: target, resource, progress: game.mineProgress };
  game.mineProgress += dt / CFG.mine.secondsPerUnit;
  if (game.mineProgress >= 1) {
    game.mineProgress = 0;
    target.resources[resource] -= 1;
    game.cargo[resource] = (game.cargo[resource] || 0) + 1;
    return resource;
  }
  return null;
}

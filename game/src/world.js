// Builds the Vireo System from a seed and advances it in time.
import { CFG } from './config.js';
import { mulberry32 } from './random.js';

export function posOf(body) {
  return { x: body.orbit * Math.cos(body.angle), y: body.orbit * Math.sin(body.angle) };
}

// Tangential orbital velocity of a body (counter-clockwise).
export function velOf(body) {
  if (!body.orbitSpeed) return { x: 0, y: 0 };
  const s = body.orbitSpeed * body.orbit;
  return { x: -Math.sin(body.angle) * s, y: Math.cos(body.angle) * s };
}

export function buildWorld(seed) {
  const rng = mulberry32(seed);
  const stationAngle = rng.range(0, Math.PI * 2);
  const station = {
    kind: 'station', name: CFG.station.name, orbit: CFG.station.orbit,
    angle: stationAngle, radius: CFG.station.radius, orbitSpeed: CFG.station.orbitSpeed,
  };
  const planets = CFG.planets.map((p) => ({
    kind: 'planet', planetKind: p.kind, name: p.name, orbit: p.orbit, angle: p.angle,
    radius: p.radius, orbitSpeed: p.orbitSpeed, ringed: !!p.ringed,
    resources: { ...p.resources }, flavour: p.flavour,
    surveyed: false, surfaceSeed: rng.int(1, 1e9),
  }));
  const anomalies = CFG.anomalies.map((a) => ({
    kind: 'anomaly', anomalyKind: a.kind, name: a.name, orbit: a.orbit, angle: a.angle,
    radius: 0, orbitSpeed: 0, pay: a.pay, flavour: a.flavour, surveyed: false,
  }));
  const rocks = [];
  for (let i = 0; i < CFG.belt.rocks; i++) {
    rocks.push({
      kind: 'rock', name: 'Asteroid', orbit: rng.range(CFG.belt.inner, CFG.belt.outer),
      angle: rng.range(0, Math.PI * 2), radius: rng.range(CFG.belt.rMin, CFG.belt.rMax),
      orbitSpeed: rng.range(0.0008, 0.002), resources: { ore: 3 }, surfaceSeed: rng.int(1, 1e9),
    });
  }
  // Three parallax star layers + nebula blobs, fixed per seed.
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    const count = [260, 170, 90][layer];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rng.range(-4500, 4500), y: rng.range(-4500, 4500),
        r: rng.range(0.5, 1.1 + layer * 0.5), layer,
        a: rng.range(0.35, 0.95), tint: rng.pick(['#ffffff', '#cfe4ff', '#ffe9c4']),
      });
    }
  }
  const nebulae = [];
  for (let i = 0; i < 7; i++) {
    nebulae.push({
      x: rng.range(-3800, 3800), y: rng.range(-3800, 3800),
      r: rng.range(500, 1100),
      color: rng.pick(['rgba(64,80,160,0.14)', 'rgba(120,60,140,0.13)', 'rgba(40,110,130,0.14)']),
    });
  }
  const world = { seed, rng, station, planets, anomalies, rocks, stars, nebulae, log: [] };
  return world;
}

export function updateWorld(world, dt) {
  for (const b of [...world.planets, world.station, ...world.rocks]) {
    b.angle += b.orbitSpeed * dt;
  }
}

export function surveyables(world) {
  return [...world.planets, ...world.anomalies];
}

export function mineables(world) {
  return [...world.planets, ...world.rocks];
}

export function surveyedCount(world) {
  let n = 0;
  for (const b of surveyables(world)) if (b.surveyed) n++;
  return n;
}

export function addLog(world, text) {
  world.log.push(text);
  if (world.log.length > 40) world.log.shift();
}

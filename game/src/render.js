// Canvas painting: starfield parallax + nebula, star, belt, planets with
// per-kind surface detail, station, anomalies, ship with flame + exhaust,
// scan rings, mining ring, particles.
import { CFG } from './config.js';
import { posOf } from './world.js';
import { mulberry32 } from './random.js';

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function ring(ctx, x, y, r, stroke, width) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
}

// Deterministic surface detail for one planet, from its surface seed.
function drawPlanetSurface(ctx, planet, px, py, screenR) {
  const rng = mulberry32(planet.surfaceSeed);
  const kind = planet.planetKind;
  const pal = CFG.planetColors[kind];
  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, screenR, 0, Math.PI * 2);
  ctx.clip();
  // Base + shading (light falls from the star).
  const g = ctx.createRadialGradient(
    px - screenR * 0.45, py - screenR * 0.45, screenR * 0.1,
    px, py, screenR * 1.15,
  );
  g.addColorStop(0, pal.light);
  g.addColorStop(0.45, pal.base);
  g.addColorStop(1, pal.dark);
  ctx.fillStyle = g;
  ctx.fillRect(px - screenR, py - screenR, screenR * 2, screenR * 2);
  // Per-kind detail.
  ctx.fillStyle = pal.detail;
  ctx.globalAlpha = 0.55;
  if (kind === 'lava') {
    ctx.strokeStyle = '#ffd27a';
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = Math.max(1, screenR * 0.04);
    for (let i = 0; i < 6; i++) {
      let x = px + rng.range(-0.7, 0.7) * screenR;
      let y = py + rng.range(-0.7, 0.7) * screenR;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 0; j < 3; j++) {
        x += rng.range(-0.35, 0.35) * screenR;
        y += rng.range(-0.35, 0.35) * screenR;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (kind === 'ocean') {
    ctx.strokeStyle = pal.detail;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = Math.max(1.5, screenR * 0.05);
    for (let i = 0; i < 4; i++) {
      const y = py + rng.range(-0.6, 0.6) * screenR;
      ctx.beginPath();
      ctx.moveTo(px - screenR * 0.8, y);
      ctx.bezierCurveTo(px - screenR * 0.3, y - screenR * 0.18, px + screenR * 0.3, y + screenR * 0.18, px + screenR * 0.8, y);
      ctx.stroke();
    }
  } else if (kind === 'jungle') {
    for (let i = 0; i < 14; i++) {
      circle(ctx, px + rng.range(-0.75, 0.75) * screenR, py + rng.range(-0.75, 0.75) * screenR, rng.range(0.08, 0.22) * screenR, pal.detail);
    }
    ctx.fillStyle = pal.light;
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 8; i++) {
      circle(ctx, px + rng.range(-0.7, 0.7) * screenR, py + rng.range(-0.7, 0.7) * screenR, rng.range(0.06, 0.16) * screenR, pal.light);
    }
  } else if (kind === 'ice') {
    ctx.strokeStyle = pal.detail;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = Math.max(1, screenR * 0.03);
    for (let i = 0; i < 5; i++) {
      const y = py + rng.range(-0.7, 0.7) * screenR;
      ctx.beginPath();
      ctx.moveTo(px - screenR * 0.9, y);
      ctx.quadraticCurveTo(px, y + rng.range(-0.25, 0.25) * screenR, px + screenR * 0.9, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.8;
    for (let i = 0; i < 10; i++) {
      circle(ctx, px + rng.range(-0.8, 0.8) * screenR, py + rng.range(-0.8, 0.8) * screenR, rng.range(1, 2.5), '#ffffff');
    }
  } else if (kind === 'dead') {
    ctx.strokeStyle = pal.detail;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = Math.max(1.5, screenR * 0.05);
    for (let i = 0; i < 4; i++) {
      const x = px + rng.range(-0.6, 0.6) * screenR;
      const y = py + rng.range(-0.6, 0.6) * screenR;
      const w = rng.range(0.15, 0.35) * screenR;
      const h = rng.range(0.1, 0.25) * screenR;
      ctx.strokeRect(x - w / 2, y - h / 2, w, h);
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  // Soft outer glow so the disc reads against the dark field.
  ctx.save();
  ctx.globalAlpha = 0.10;
  const glow = ctx.createRadialGradient(px, py, screenR * 0.9, px, py, screenR * 1.7);
  glow.addColorStop(0, pal.light);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(px, py, screenR * 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawWorld(ctx, game) {
  const { w, h } = CFG.view;
  const cam = game.camera;
  const world = game.world;
  ctx.fillStyle = CFG.colors.space;
  ctx.fillRect(0, 0, w, h);

  // Nebula (parallax 0.15) and stars (parallax by layer).
  ctx.save();
  for (const n of world.nebulae) {
    const sx = n.x * 0.15 - cam.x * 0.15 + w / 2;
    const sy = n.y * 0.15 - cam.y * 0.15 + h / 2;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - n.r, sy - n.r, n.r * 2, n.r * 2);
  }
  for (const s of world.stars) {
    const f = 0.25 + s.layer * 0.2;
    const sx = ((s.x - cam.x * f) % 9000 + 9000) % 9000 - 4500 + w / 2;
    const sy = ((s.y - cam.y * f) % 9000 + 9000) % 9000 - 4500 + h / 2;
    if (sx < -5 || sx > w + 5 || sy < -5 || sy > h + 5) continue;
    ctx.globalAlpha = Math.min(1, s.a * 1.25);
    ctx.fillStyle = s.tint;
    ctx.fillRect(sx, sy, s.r, s.r);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // World space.
  ctx.save();
  ctx.translate(w / 2 - cam.x, h / 2 - cam.y);

  // Star glow + core.
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, CFG.star.radius * 2.6);
  glow.addColorStop(0, 'rgba(255,214,130,0.55)');
  glow.addColorStop(0.35, 'rgba(255,170,60,0.16)');
  glow.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-CFG.star.radius * 2.6, -CFG.star.radius * 2.6, CFG.star.radius * 5.2, CFG.star.radius * 5.2);
  const core = ctx.createRadialGradient(-60, -60, 10, 0, 0, CFG.star.radius);
  core.addColorStop(0, '#fff6d8');
  core.addColorStop(0.5, '#ffd166');
  core.addColorStop(1, '#ff9a3c');
  circle(ctx, 0, 0, CFG.star.radius, core);
  ctx.fillStyle = CFG.colors.text;
  ctx.font = '13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('Vireo', 0, CFG.star.radius + 18);

  // Belt: faint thick ring + rocks.
  ctx.strokeStyle = 'rgba(160,170,190,0.14)';
  ctx.lineWidth = CFG.belt.outer - CFG.belt.inner;
  ctx.beginPath();
  ctx.arc(0, 0, (CFG.belt.inner + CFG.belt.outer) / 2, 0, Math.PI * 2);
  ctx.stroke();
  for (const r of world.rocks) {
    const p = posOf(r);
    ctx.fillStyle = '#7d838d';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,225,235,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Orbit rings.
  ctx.strokeStyle = 'rgba(110,231,255,0.10)';
  ctx.lineWidth = 1;
  for (const p of world.planets) {
    ctx.beginPath();
    ctx.arc(0, 0, p.orbit, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, world.station.orbit, 0, Math.PI * 2);
  ctx.stroke();

  // Planets.
  for (const p of world.planets) {
    const pos = posOf(p);
    if (p.ringed) {
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(-0.35);
      ctx.strokeStyle = 'rgba(200,220,235,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.radius * 1.7, p.radius * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    drawPlanetSurface(ctx, p, pos.x, pos.y, p.radius);
    ring(ctx, pos.x, pos.y, p.radius, 'rgba(219,233,245,0.35)', 1);
    ctx.fillStyle = p.surveyed ? CFG.colors.text : CFG.colors.dim;
    ctx.font = '13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(p.surveyed ? p.name : `${p.name} ?`, pos.x, pos.y + p.radius + 18);
  }

  // Anomalies.
  for (const a of world.anomalies) {
    const pos = posOf(a);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    if (a.anomalyKind === 'derelict') {
      ctx.rotate(0.6);
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-22, -6); ctx.lineTo(8, -10); ctx.lineTo(24, 0); ctx.lineTo(8, 8); ctx.lineTo(-18, 10); ctx.closePath();
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(-2, 10); ctx.stroke();
    } else if (a.anomalyKind === 'signal') {
      const pulse = 1 + 0.25 * Math.sin(game.time * 3);
      ctx.strokeStyle = CFG.colors.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -10 * pulse); ctx.lineTo(8, 0); ctx.lineTo(0, 10 * pulse); ctx.lineTo(-8, 0); ctx.closePath();
      ctx.stroke();
      ring(ctx, 0, 0, 16 * pulse, 'rgba(110,231,255,0.4)', 1);
    } else {
      ctx.fillStyle = '#0a0a12';
      ctx.strokeStyle = 'rgba(219,233,245,0.6)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-7, -18, 14, 36);
      ctx.strokeRect(-7, -18, 14, 36);
    }
    ctx.restore();
    ctx.fillStyle = a.surveyed ? CFG.colors.text : CFG.colors.dim;
    ctx.font = '13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(a.surveyed ? a.name : `${a.name} ?`, pos.x, pos.y + 30);
  }

  // Station: ringed wheel.
  {
    const s = posOf(world.station);
    ring(ctx, s.x, s.y, world.station.radius, '#9fb6cc', 4);
    ring(ctx, s.x, s.y, world.station.radius * 0.55, '#9fb6cc', 2);
    ctx.strokeStyle = '#9fb6cc';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + game.time * 0.1;
      ctx.beginPath();
      ctx.moveTo(s.x + Math.cos(a) * world.station.radius * 0.55, s.y + Math.sin(a) * world.station.radius * 0.55);
      ctx.lineTo(s.x + Math.cos(a) * world.station.radius, s.y + Math.sin(a) * world.station.radius);
      ctx.stroke();
    }
    ctx.fillStyle = CFG.colors.text;
    ctx.font = '13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Wayfarer Station', s.x, s.y + world.station.radius + 18);
  }

  // Nav line (dashed amber) from ship to nav target.
  if (game.navTarget) {
    const pos = posOf(game.navTarget);
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(255,179,71,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(game.ship.x, game.ship.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    ctx.restore();
  }

  // Scan rings (expanding, fading).
  for (const r of game.rings) {
    const t = r.age / 1.1;
    if (t >= 1) continue;
    ctx.strokeStyle = `rgba(110,231,255,${0.75 * (1 - t)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 40 + t * r.max, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Particles (exhaust).
  for (const p of game.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;

  // Ship.
  drawShip(ctx, game);

  // Mining progress ring around the ship.
  if (game.mining) {
    const s = game.ship;
    ctx.strokeStyle = CFG.colors.green;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * game.mineProgress);
    ctx.stroke();
  }

  ctx.restore();
}

function drawShip(ctx, game) {
  const s = game.ship;
  ctx.save();
  ctx.translate(s.x, s.y);
  // Flicker while invulnerable after a hit.
  if (s.invuln > 0 && Math.floor(game.time * 12) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.rotate(s.heading);
  // Engine flame.
  if (s.thrusting) {
    const len = (s.boosting ? 26 : 16) + Math.random() * 6;
    const fg = ctx.createLinearGradient(-12, 0, -12 - len, 0);
    fg.addColorStop(0, '#ffd166');
    fg.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-12, -4);
    ctx.lineTo(-12 - len, 0);
    ctx.lineTo(-12, 4);
    ctx.closePath();
    ctx.fill();
  }
  // Dart with swept wings, white with a cyan cockpit dot.
  ctx.fillStyle = '#f2f6fa';
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-10, -9);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-10, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = CFG.colors.cyan;
  ctx.beginPath();
  ctx.arc(6, 0, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

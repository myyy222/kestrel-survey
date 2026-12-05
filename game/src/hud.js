// HUD gauges, discovery log, minimap, hints, and all overlays (title, pause,
// docked, star chart, victory, wrecked). Interactive buttons are recorded
// into game.buttons as {id, x, y, w, h} for the game to hit-test clicks.
import { CFG } from './config.js';
import { posOf, surveyedCount } from './world.js';
import { cargoCount, cargoValue, maxCargo, maxFuel, maxHull, mineTarget, scanRange, thrustPower } from './physics.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = CFG.colors.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = CFG.colors.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  ctx.fillStyle = '#0a1420';
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 4, y + h - 3);
}

function button(ctx, game, id, x, y, w, h, label, enabled) {
  const hover = game.input.mouse.x >= x && game.input.mouse.x <= x + w &&
    game.input.mouse.y >= y && game.input.mouse.y <= y + h;
  ctx.fillStyle = enabled ? (hover ? 'rgba(110,231,255,0.25)' : 'rgba(110,231,255,0.12)') : 'rgba(120,130,140,0.08)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = enabled ? CFG.colors.cyan : CFG.colors.dim;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = enabled ? CFG.colors.text : CFG.colors.dim;
  ctx.font = '13px monospace';
  // The label is centred, but the caller's alignment must survive: the
  // docked panel draws left-aligned rows after its buttons, and a leaked
  // 'center' used to centre every row after the first on px+24.
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 5);
  ctx.textAlign = prevAlign;
  if (enabled) game.buttons.push({ id, x, y, w, h });
  return { id, x, y, w, h };
}

export function drawHUD(ctx, game) {
  const { w, h } = CFG.view;
  const ship = game.ship;
  game.buttons = [];
  ctx.textAlign = 'left';

  // Top-left: credits, cargo, chart progress.
  panel(ctx, 12, 12, 250, 64);
  ctx.fillStyle = CFG.colors.amber;
  ctx.font = 'bold 15px monospace';
  ctx.fillText(`CREDITS  ${game.credits} cr`, 22, 32);
  ctx.fillStyle = CFG.colors.text;
  ctx.font = '13px monospace';
  ctx.fillText(`CARGO  ${cargoCount(game.cargo)}/${maxCargo(game)}  ·  value ${cargoValue(game.cargo)} cr`, 22, 52);
  ctx.fillText(`CHART  ${surveyedCount(game.world)}/8 surveyed`, 22, 68);

  // Top-right: cycle clock, fuel, hull.
  panel(ctx, w - 262, 12, 250, 64);
  ctx.fillStyle = CFG.colors.text;
  ctx.font = '13px monospace';
  ctx.fillText(`CYCLE ${(game.cycleTime / CFG.cycleSeconds).toFixed(1)}`, w - 252, 32);
  const fuelFrac = ship.fuel / maxFuel(game);
  bar(ctx, w - 252, 38, 230, 12, fuelFrac, fuelFrac < 0.2 ? CFG.colors.red : CFG.colors.amber, `FUEL ${Math.ceil(ship.fuel)}`);
  const hullFrac = ship.hull / maxHull(game);
  bar(ctx, w - 252, 54, 230, 12, hullFrac, hullFrac < 0.25 ? CFG.colors.red : CFG.colors.green, `HULL ${Math.ceil(ship.hull)}`);

  // Top-centre hint / nav readout / warnings. An immediate action wins:
  // dock when at the station, mine when a body is in reach — E does both,
  // so the prompt says which one it will do right here, right now.
  let hint = CFG.hint;
  let hintHot = false;
  const stationPos = posOf(game.world.station);
  const nearStation = Math.hypot(ship.x - stationPos.x, ship.y - stationPos.y) <= CFG.dockRange;
  const mineable = mineTarget(game);
  if (nearStation) {
    hint = 'E — Dock at Wayfarer Station';
    hintHot = true;
  } else if (cargoCount(game.cargo) >= maxCargo(game)) {
    hint = 'CARGO FULL — dock to sell';
    hintHot = true;
  } else if (mineable) {
    let resource = null;
    for (const r of CFG.resourceOrder) {
      if ((mineable.resources[r] || 0) > 0) { resource = r; break; }
    }
    hint = resource ? `HOLD E — Mine ${CFG.resourceNames[resource]} (${CFG.values[resource]} cr)` : 'HOLD E — Mine';
    hintHot = true;
  } else if (game.navTarget) {
    const pos = posOf(game.navTarget);
    const d = Math.hypot(ship.x - pos.x, ship.y - pos.y);
    hint = `NAV → ${game.navTarget.name} · ${Math.round(d)}u · ~${Math.max(1, Math.round(d / 300))}s`;
    hintHot = true;
  }
  ctx.font = '13px monospace';
  const hw = ctx.measureText(hint).width + 24;
  panel(ctx, (w - hw) / 2, 84, hw, 26);
  ctx.fillStyle = hintHot ? CFG.colors.amber : CFG.colors.dim;
  ctx.textAlign = 'center';
  ctx.fillText(hint, w / 2, 102);
  ctx.textAlign = 'left';
  if (ship.fuel <= 0) {
    ctx.fillStyle = CFG.colors.red;
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('OUT OF FUEL — drifting', w / 2, 132);
    ctx.textAlign = 'left';
  } else if (ship.fuel < 20) {
    ctx.fillStyle = CFG.colors.red;
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('FUEL LOW — return to Wayfarer Station', w / 2, 132);
    ctx.textAlign = 'left';
  } else if (ship.hull < 25) {
    ctx.fillStyle = CFG.colors.red;
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('HULL CRITICAL — dock for repairs', w / 2, 132);
    ctx.textAlign = 'left';
  }
  if (game.mining) {
    const pct = Math.round(game.mineProgress * 100);
    ctx.fillStyle = CFG.colors.green;
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`MINING ${CFG.resourceNames[game.mining.resource].toUpperCase()}… ${pct}%`, w / 2, 152);
    ctx.textAlign = 'left';
  }

  // Bottom-left: discovery log (last 6, cut with ellipsis to fit the panel).
  panel(ctx, 12, h - 108, 470, 96);
  ctx.fillStyle = CFG.colors.cyan;
  ctx.font = 'bold 13px monospace';
  ctx.fillText('DISCOVERY LOG', 22, h - 88);
  ctx.fillStyle = CFG.colors.text;
  ctx.font = '12px monospace';
  const lines = game.world.log.slice(-6);
  lines.forEach((line, i) => {
    let shown = line;
    while (ctx.measureText(shown).width > 450 && shown.length > 4) {
      shown = shown.slice(0, -4) + '…';
    }
    ctx.fillText(shown, 22, h - 68 + i * 14);
  });
  if (lines.length === 0) {
    ctx.fillStyle = CFG.colors.dim;
    ctx.fillText('Nothing surveyed yet — fly close and press SPACE.', 22, h - 68);
  }

  // Bottom-right: minimap.
  drawMinimap(ctx, game);

  if (game.audio.muted) {
    ctx.fillStyle = CFG.colors.dim;
    ctx.font = '12px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('MUTED (U)', w - 14, h - 14);
    ctx.textAlign = 'left';
  }
}

function drawMinimap(ctx, game) {
  const { w, h } = CFG.view;
  const mw = 190, mh = 140;
  const x0 = w - mw - 12, y0 = h - mh - 12;
  panel(ctx, x0, y0, mw, mh);
  ctx.fillStyle = CFG.colors.dim;
  ctx.font = '11px monospace';
  ctx.fillText('VIREO SYSTEM', x0 + 8, y0 + 14);
  const scale = Math.min(mw, mh) / 8200;
  const cx = x0 + mw / 2, cy = y0 + mh / 2 + 4;
  const dot = (wx, wy, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx + wx * scale, cy + wy * scale, Math.max(1.5, r), 0, Math.PI * 2);
    ctx.fill();
  };
  dot(0, 0, 4, '#ffd166');
  for (const p of game.world.planets) {
    const pos = posOf(p);
    dot(pos.x, pos.y, 2.5, p.surveyed ? '#7be495' : '#8ba3b8');
  }
  for (const a of game.world.anomalies) {
    const pos = posOf(a);
    dot(pos.x, pos.y, 2, a.surveyed ? '#7be495' : '#ffb347');
  }
  const st = posOf(game.world.station);
  dot(st.x, st.y, 2.5, '#6ee7ff');
  if (game.navTarget) {
    const pos = posOf(game.navTarget);
    ctx.strokeStyle = 'rgba(255,179,71,0.6)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cx + game.ship.x * scale, cy + game.ship.y * scale);
    ctx.lineTo(cx + pos.x * scale, cy + pos.y * scale);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Ship triangle.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  const sx = cx + game.ship.x * scale, sy = cy + game.ship.y * scale;
  ctx.moveTo(sx + 4 * Math.cos(game.ship.heading), sy + 4 * Math.sin(game.ship.heading));
  ctx.lineTo(sx + 3 * Math.cos(game.ship.heading + 2.5), sy + 3 * Math.sin(game.ship.heading + 2.5));
  ctx.lineTo(sx + 3 * Math.cos(game.ship.heading - 2.5), sy + 3 * Math.sin(game.ship.heading - 2.5));
  ctx.closePath();
  ctx.fill();
}

// ---- Overlays ----

function dim(ctx) {
  ctx.fillStyle = 'rgba(3,6,14,0.72)';
  ctx.fillRect(0, 0, CFG.view.w, CFG.view.h);
}

export function drawTitle(ctx, game) {
  dim(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = CFG.colors.cyan;
  ctx.font = 'bold 44px monospace';
  ctx.fillText('KESTREL SURVEY', CFG.view.w / 2, 220);
  ctx.fillStyle = CFG.colors.text;
  ctx.font = '16px monospace';
  ctx.fillText('Chart the Vireo System. Survey all 8 targets before your fuel — or your hull — gives out.', CFG.view.w / 2, 256);
  ctx.fillStyle = CFG.colors.dim;
  ctx.font = '13px monospace';
  ctx.fillText(CFG.hint, CFG.view.w / 2, 292);
  ctx.fillText('E dock / mine · P pause · U mute · R restart', CFG.view.w / 2, 314);
  if (game.best > 0) {
    ctx.fillStyle = CFG.colors.amber;
    ctx.fillText(`BEST SCORE  ${game.best}`, CFG.view.w / 2, 348);
  }
  button(ctx, game, 'launch', CFG.view.w / 2 - 90, 380, 180, 44, 'LAUNCH  (Enter)', true);
  ctx.textAlign = 'left';
}

export function drawPause(ctx, game) {
  dim(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = CFG.colors.text;
  ctx.font = 'bold 36px monospace';
  ctx.fillText('PAUSED', CFG.view.w / 2, 300);
  button(ctx, game, 'resume', CFG.view.w / 2 - 90, 340, 180, 44, 'RESUME  (P)', true);
  ctx.textAlign = 'left';
}

// Post-upgrade stat for level `lvl` of upgrade `id`: temporarily applies the
// level, reads the real stat function, then restores it — so the preview
// always matches the numbers the game actually uses.
function upgradeValue(game, id, lvl) {
  const prev = game.upgrades[id];
  game.upgrades[id] = lvl;
  let v;
  if (id === 'tank') v = `${maxFuel(game)} max fuel`;
  else if (id === 'engine') v = `${Math.round(thrustPower(game))} thrust`;
  else if (id === 'scanner') v = `${Math.round(scanRange(game))} scan range`;
  else if (id === 'plating') v = `${maxHull(game)} max hull`;
  else v = `${maxCargo(game)} max cargo`;
  game.upgrades[id] = prev;
  return v;
}

export function drawDocked(ctx, game) {
  dim(ctx);
  const { w } = CFG.view;
  const px = w / 2 - 260, py = 90, pw = 520;
  panel(ctx, px, py, pw, 500);
  ctx.textAlign = 'center';
  ctx.fillStyle = CFG.colors.cyan;
  ctx.font = 'bold 22px monospace';
  ctx.fillText('WAYFARER STATION', w / 2, py + 34);
  ctx.fillStyle = CFG.colors.text;
  ctx.font = '13px monospace';
  ctx.fillText(`Fuel ${Math.ceil(game.ship.fuel)}/${maxFuel(game)}   Hull ${Math.ceil(game.ship.hull)}/${maxHull(game)}   Cargo ${cargoCount(game.cargo)}/${maxCargo(game)} (${cargoValue(game.cargo)} cr)   Credits ${game.credits} cr`, w / 2, py + 60);
  ctx.textAlign = 'left';
  let y = py + 92;
  const row = (id, label, desc, enabled, descSize = 12) => {
    ctx.fillStyle = CFG.colors.text;
    ctx.font = 'bold 14px monospace';
    ctx.fillText(label, px + 24, y + 15);
    ctx.fillStyle = CFG.colors.dim;
    ctx.font = `${descSize}px monospace`;
    ctx.fillText(desc, px + 24, y + 33);
    button(ctx, game, id, px + pw - 130, y, 106, 34, id === 'sell' ? `SELL ${cargoValue(game.cargo)} cr` : 'USE', enabled);
    y += 52;
  };
  row('refuel', 'Refuel', 'Fill the tank, on the house.', game.ship.fuel < maxFuel(game));
  // Unit prices live on the sell row (11px, tight separators, so the full
  // list fits the row left-aligned without reaching the SELL button).
  const unitPrices = CFG.resourceOrder.map((r) => `${CFG.resourceNames[r]} ${CFG.values[r]}`).join('·');
  row('sell', 'Sell cargo', unitPrices, cargoCount(game.cargo) > 0, 11);
  row('refine', 'Refine ice → fuel', '1 ice becomes 15 fuel. Needs ice in the hold.', (game.cargo.ice || 0) > 0 && game.ship.fuel < maxFuel(game));
  ctx.fillStyle = CFG.colors.cyan;
  ctx.font = 'bold 14px monospace';
  ctx.fillText('UPGRADES', px + 24, y + 8);
  y += 26;
  for (const u of CFG.upgrades) {
    const lvl = game.upgrades[u.id];
    const cost = Math.round(u.base * Math.pow(CFG.upgradeMult, lvl));
    const maxed = lvl >= CFG.upgradeMax;
    ctx.fillStyle = CFG.colors.text;
    ctx.font = 'bold 13px monospace';
    ctx.fillText(maxed ? `${u.name}  MAX · ${upgradeValue(game, u.id, lvl)}` : `${u.name}  Lv${lvl + 1} → ${upgradeValue(game, u.id, lvl + 1)}`, px + 24, y + 15);
    ctx.fillStyle = CFG.colors.dim;
    ctx.font = '12px monospace';
    ctx.fillText('●'.repeat(lvl) + '○'.repeat(CFG.upgradeMax - lvl), px + 24, y + 32);
    button(ctx, game, `buy:${u.id}`, px + pw - 130, y, 106, 34, maxed ? 'MAXED' : `BUY ${cost} cr`, !maxed && game.credits >= cost);
    y += 48;
  }
  ctx.fillStyle = CFG.colors.dim;
  ctx.font = '13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('E / Esc — undock and fly', w / 2, py + 486);
  ctx.textAlign = 'left';
}

export function drawChart(ctx, game) {
  dim(ctx);
  const { w, h } = CFG.view;
  const px = w / 2 - 300, py = 70, pw = 600, ph = 560;
  panel(ctx, px, py, pw, ph);
  ctx.textAlign = 'center';
  ctx.fillStyle = CFG.colors.cyan;
  ctx.font = 'bold 20px monospace';
  ctx.fillText('STAR CHART — VIREO SYSTEM', w / 2, py + 32);
  if (game.navTarget) {
    const pos = posOf(game.navTarget);
    const d = Math.hypot(game.ship.x - pos.x, game.ship.y - pos.y);
    ctx.fillStyle = CFG.colors.amber;
    ctx.font = '13px monospace';
    ctx.fillText(`NAV → ${game.navTarget.name} · ${Math.round(d)}u · ~${Math.max(1, Math.round(d / 300))}s`, w / 2, py + 56);
  }
  button(ctx, game, 'close-chart', px + pw - 118, py + 12, 104, 30, 'CLOSE (M)', true);
  // Chart area: whole system scaled into the panel.
  const cx = w / 2, cy = py + 300;
  const scale = 230 / 3900;
  ctx.strokeStyle = 'rgba(110,231,255,0.12)';
  ctx.lineWidth = 1;
  for (const p of game.world.planets) {
    ctx.beginPath(); ctx.arc(cx, cy, p.orbit * scale, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(cx, cy, game.world.station.orbit * scale, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(160,170,190,0.25)';
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(cx, cy, ((CFG.belt.inner + CFG.belt.outer) / 2) * scale, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1;
  game.chartDots = [];
  const plot = (body, color) => {
    const pos = posOf(body);
    const sx = cx + pos.x * scale, sy = cy + pos.y * scale;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill();
    ctx.font = '12px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = body.surveyed ? CFG.colors.text : CFG.colors.dim;
    const label = body.kind === 'station' ? body.name : (body.surveyed ? body.name : `${body.name} ?`);
    ctx.fillText(label, sx + 9, sy + 4);
    game.chartDots.push({ body, x: sx, y: sy, r: 12 });
  };
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = CFG.colors.text;
  ctx.font = '12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('Vireo', cx + 12, cy + 4);
  for (const p of game.world.planets) plot(p, p.surveyed ? '#7be495' : '#8ba3b8');
  for (const a of game.world.anomalies) plot(a, a.surveyed ? '#7be495' : '#ffb347');
  plot(game.world.station, '#6ee7ff');
  // Ship triangle + nav line.
  const sx = cx + game.ship.x * scale, sy = cy + game.ship.y * scale;
  if (game.navTarget) {
    const pos = posOf(game.navTarget);
    ctx.strokeStyle = 'rgba(255,179,71,0.8)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(cx + pos.x * scale, cy + pos.y * scale);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(sx + 7 * Math.cos(game.ship.heading), sy + 7 * Math.sin(game.ship.heading));
  ctx.lineTo(sx + 5 * Math.cos(game.ship.heading + 2.5), sy + 5 * Math.sin(game.ship.heading + 2.5));
  ctx.lineTo(sx + 5 * Math.cos(game.ship.heading - 2.5), sy + 5 * Math.sin(game.ship.heading - 2.5));
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = CFG.colors.dim;
  ctx.font = '13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`Charted ${surveyedCount(game.world)}/8 — click a body to set a course · M — close`, w / 2, py + ph - 16);
  ctx.textAlign = 'left';
}

export function drawVictory(ctx, game) {
  dim(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = CFG.colors.green;
  ctx.font = 'bold 34px monospace';
  ctx.fillText('SYSTEM FULLY CHARTED', CFG.view.w / 2, 240);
  ctx.fillStyle = CFG.colors.text;
  ctx.font = '16px monospace';
  const cycles = Math.floor(game.cycleTime / CFG.cycleSeconds);
  ctx.fillText(`Cycles flown  ${cycles}    Credits earned  ${game.earned}    Discoveries  8/8`, CFG.view.w / 2, 286);
  ctx.fillStyle = CFG.colors.amber;
  ctx.font = 'bold 26px monospace';
  ctx.fillText(`SCORE  ${game.score}`, CFG.view.w / 2, 332);
  ctx.fillStyle = CFG.colors.dim;
  ctx.font = '14px monospace';
  ctx.fillText(game.score >= game.best ? 'NEW BEST!' : `BEST  ${game.best}`, CFG.view.w / 2, 364);
  button(ctx, game, 'again', CFG.view.w / 2 - 90, 400, 180, 44, 'FLY AGAIN  (R)', true);
  ctx.textAlign = 'left';
}

export function drawWrecked(ctx, game) {
  dim(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = CFG.colors.red;
  ctx.font = 'bold 34px monospace';
  ctx.fillText('SHIP LOST', CFG.view.w / 2, 280);
  ctx.fillStyle = CFG.colors.text;
  ctx.font = '16px monospace';
  ctx.fillText(`The rescue tug drags the Kestrel home: −${Math.min(CFG.rescueCost, game.creditsBeforeWreck)} cr, +1 cycle.`, CFG.view.w / 2, 322);
  ctx.textAlign = 'left';
}

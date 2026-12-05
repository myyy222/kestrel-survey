// Kestrel Survey — screens, fixed-step loop, station economy, win/lose,
// camera, score, best-score persistence.
import { CFG } from './config.js';
import { buildWorld, updateWorld, surveyedCount, addLog, posOf } from './world.js';
import { Input } from './input.js';
import { AudioSys } from './audio.js';
import {
  stepShip, stepHazards, fireScan, stepMining, mineTarget,
  cargoCount, cargoValue, maxFuel, maxHull, maxCargo, dist,
} from './physics.js';
import { drawWorld } from './render.js';
import {
  drawHUD, drawTitle, drawPause, drawDocked, drawChart, drawVictory, drawWrecked,
} from './hud.js';

const BEST_KEY = 'kestrel-survey-best';
const STEP = 1 / 60;

export class Game {
  constructor(seed, canvas) {
    this.seed = seed;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = new Input();
    this.input.attach(canvas);
    this.audio = new AudioSys();
    this.reset(seed);
  }

  reset(seed) {
    this.world = buildWorld(seed);
    const st = posOf(this.world.station);
    this.ship = {
      x: st.x + CFG.spawnOffset, y: st.y,
      vx: 0, vy: 0, heading: 0,
      fuel: CFG.ship.fuelMax, hull: CFG.ship.hullMax,
      radius: CFG.ship.radius, invuln: 0, thrusting: false, boosting: false,
    };
    this.screen = 'title';
    this.credits = 0;
    this.earned = 0;
    this.cargo = {};
    this.upgrades = { tank: 0, engine: 0, scanner: 0, plating: 0, cargo: 0 };
    this.scanCooldown = 0;
    this.cycleTime = 0;
    this.time = 0;
    this.score = 0;
    this.rings = [];
    this.particles = [];
    this.mining = null;
    this.mineProgress = 0;
    this.navTarget = null;
    // Camera reveal focus: after a scan, the camera glides toward the
    // midpoint of ship and the newly surveyed body for a short while, so a
    // discovery lands visually instead of happening off-frame.
    this.revealBody = null;
    this.revealT = 0;
    this.pendingVictory = 0;
    this.camera = { x: this.ship.x, y: this.ship.y };
    this.buttons = [];
    this.chartDots = [];
    this.wreckTimer = 0;
    this.creditsBeforeWreck = 0;
    this.alarmAt = 0;
    try {
      this.best = Number(localStorage.getItem(BEST_KEY) || 0) || 0;
    } catch { this.best = 0; }
  }

  get cyclesFlown() {
    return Math.floor(this.cycleTime / CFG.cycleSeconds);
  }

  computeScore() {
    return this.earned + 150 + Math.max(0, 150 - 15 * this.cyclesFlown);
  }

  saveBest() {
    if (this.score > this.best) {
      this.best = this.score;
      try { localStorage.setItem(BEST_KEY, String(this.best)); } catch { /* storage may be off */ }
    }
  }

  launch() {
    this.screen = 'playing';
    this.audio.unlock();
  }

  restart() {
    const seed = this.seed;
    this.reset(seed);
    this.screen = 'playing';
  }

  // ---- economy ----
  sellCargo() {
    const v = cargoValue(this.cargo);
    if (v <= 0) return;
    this.cargo = {};
    this.credits += v;
    this.earned += v;
    addLog(this.world, `Sold cargo for ${v} cr at Wayfarer Station.`);
    this.audio.buy();
  }

  refineIce() {
    if ((this.cargo.ice || 0) <= 0) return;
    if (this.ship.fuel >= maxFuel(this)) return;
    this.cargo.ice -= 1;
    if (this.cargo.ice === 0) delete this.cargo.ice;
    this.ship.fuel = Math.min(maxFuel(this), this.ship.fuel + CFG.refineFuel);
    this.audio.buy();
  }

  upgradeCost(u) {
    return Math.round(u.base * Math.pow(CFG.upgradeMult, this.upgrades[u.id]));
  }

  buyUpgrade(id) {
    const u = CFG.upgrades.find((x) => x.id === id);
    if (!u || this.upgrades[id] >= CFG.upgradeMax) return;
    const cost = this.upgradeCost(u);
    if (this.credits < cost) return;
    this.credits -= cost;
    this.upgrades[id] += 1;
    if (id === 'tank') this.ship.fuel = maxFuel(this);
    if (id === 'plating') this.ship.hull = maxHull(this);
    this.audio.buy();
  }

  dock() {
    this.screen = 'docked';
    this.audio.dock();
  }

  undock() {
    this.screen = 'playing';
  }

  // ---- one fixed step ----
  step(dt) {
    this.time += dt;
    const input = this.input;

    // Global one-press actions.
    if (input.take('mute')) {
      this.audio.muted = !this.audio.muted;
      if (this.audio.muted) this.audio.thrust(false);
    }
    if (this.screen === 'title') {
      // Slow orbital camera behind the title.
      const a = this.time * 0.02;
      this.camera.x = Math.cos(a) * 1400;
      this.camera.y = Math.sin(a) * 1400;
      updateWorld(this.world, dt);
      if (input.take('confirm')) this.launch();
      this.handleClicks();
      input.clearPressed();
      return;
    }
    if (this.screen === 'victory') {
      updateWorld(this.world, dt);
      if (input.take('restart') || input.take('confirm')) this.restart();
      this.handleClicks();
      input.clearPressed();
      return;
    }
    if (this.screen === 'wrecked') {
      updateWorld(this.world, dt);
      this.wreckTimer -= dt;
      if (this.wreckTimer <= 0) this.respawn();
      input.clearPressed();
      return;
    }
    if (this.screen === 'paused') {
      if (input.take('pause') || input.take('confirm')) this.screen = 'playing';
      this.handleClicks();
      input.clearPressed();
      return;
    }
    if (this.screen === 'docked') {
      if (input.take('interact') || input.take('pause')) this.undock();
      this.handleClicks();
      input.clearPressed();
      return;
    }
    if (this.screen === 'chart') {
      if (input.take('chart') || input.take('pause')) this.screen = 'playing';
      this.handleClicks();
      input.clearPressed();
      return;
    }

    // ---- playing ----
    this.cycleTime += dt;
    updateWorld(this.world, dt);
    if (this.scanCooldown > 0) this.scanCooldown -= dt;

    // Pending victory: the 8th survey starts a 2.5 s camera reveal; switch
    // to the victory screen only once it has played out.
    if (this.pendingVictory > 0) {
      this.pendingVictory -= dt;
      if (this.pendingVictory <= 0) {
        this.pendingVictory = 0;
        this.screen = 'victory';
        this.audio.victory();
        this.audio.thrust(false);
        return;
      }
    }

    if (input.take('pause')) { this.screen = 'paused'; return; }
    if (input.take('chart')) { this.screen = 'chart'; return; }

    // Thrust.
    const dir = input.thrustDir();
    const burning = stepShip(this, dt, dir, input.boost && this.ship.fuel > 0);
    this.audio.thrust(burning && this.screen === 'playing');

    // Dock / mine on E.
    const stationPos = posOf(this.world.station);
    const nearStation = dist(this.ship.x, this.ship.y, stationPos.x, stationPos.y) <= CFG.dockRange;
    if (input.take('interact') && nearStation) { this.dock(); return; }
    const mined = stepMining(this, dt, input.held.has('KeyE'));
    if (mined) this.audio.tick();

    // Scan on Space.
    if (input.take('scan')) {
      const paid = fireScan(this);
      if (paid.length > 0) {
        // Reveal focus: glide the camera toward the midpoint of the ship
        // and the closest newly surveyed body, so the discovery reads.
        this.revealBody = paid[0].body;
        this.revealT = 0;
        this.audio.chime();
        if (surveyedCount(this.world) >= 8) {
          // Score is fixed now; the screen switch waits out the reveal.
          this.score = this.computeScore();
          this.saveBest();
          this.pendingVictory = 2.5;
        }
      } else {
        this.audio.ping();
      }
    }

    // Hazards.
    const hit = stepHazards(this, dt);
    if (hit) this.audio.hurt();
    if (this.ship.hull <= 0) {
      this.creditsBeforeWreck = this.credits;
      this.screen = 'wrecked';
      this.wreckTimer = 2.5;
      this.audio.thrust(false);
      return;
    }
    if (this.ship.fuel < 20 && this.time - this.alarmAt > 4) {
      this.alarmAt = this.time;
      this.audio.alarm();
    }

    // Exhaust particles.
    if (this.ship.thrusting) {
      const back = this.ship.heading + Math.PI;
      this.particles.push({
        x: this.ship.x + Math.cos(back) * 14, y: this.ship.y + Math.sin(back) * 14,
        vx: Math.cos(back) * 40 + (Math.random() - 0.5) * 20,
        vy: Math.sin(back) * 40 + (Math.random() - 0.5) * 20,
        life: 0.5, maxLife: 0.5, color: this.ship.boosting ? '#ffd166' : '#ff8c42',
      });
    }
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const r of this.rings) r.age += dt;
    this.rings = this.rings.filter((r) => r.age < 1.1);

    // Camera follows the ship smoothly — or, briefly after a scan, glides
    // toward the midpoint of the ship and the new discovery.
    let camTx = this.ship.x, camTy = this.ship.y, camRate = 4;
    if (this.revealBody && this.revealT < 2.5) {
      const rp = posOf(this.revealBody);
      camTx = (this.ship.x + rp.x) / 2;
      camTy = (this.ship.y + rp.y) / 2;
      camRate = 6;
      this.revealT += dt;
    } else {
      this.revealBody = null;
    }
    const k = Math.min(1, camRate * dt);
    this.camera.x += (camTx - this.camera.x) * k;
    this.camera.y += (camTy - this.camera.y) * k;

    this.handleClicks();
  }

  respawn() {
    const cost = Math.min(CFG.rescueCost, this.credits);
    this.credits -= cost;
    this.cycleTime += CFG.cycleSeconds;
    const st = posOf(this.world.station);
    this.ship.x = st.x + CFG.spawnOffset;
    this.ship.y = st.y;
    this.ship.vx = 0;
    this.ship.vy = 0;
    this.ship.hull = maxHull(this);
    this.ship.fuel = maxFuel(this);
    this.ship.invuln = 1;
    this.pendingVictory = 0;
    this.screen = 'playing';
  }

  handleClicks() {
    const click = this.input.takeClick();
    if (!click) return;
    this.audio.unlock();
    // Chart body clicks (only while the chart is open).
    if (this.screen === 'chart') {
      for (const d of this.chartDots) {
        if (Math.hypot(click.x - d.x, click.y - d.y) <= d.r + 6) {
          this.navTarget = d.body;
          return;
        }
      }
    }
    // HUD / overlay buttons.
    for (const b of this.buttons) {
      if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
        this.clickButton(b.id);
        return;
      }
    }
    // Clicking a body on the minimap area does nothing; chart clicks handled above.
  }

  clickButton(id) {
    if (id === 'launch') this.launch();
    else if (id === 'resume') this.screen = 'playing';
    else if (id === 'again') this.restart();
    else if (id === 'close-chart') this.screen = 'playing';
    else if (id === 'refuel') { this.ship.fuel = maxFuel(this); this.audio.dock(); }
    else if (id === 'sell') this.sellCargo();
    else if (id === 'refine') this.refineIce();
    else if (id.startsWith('buy:')) this.buyUpgrade(id.slice(4));
  }

  render() {
    const ctx = this.ctx;
    drawWorld(ctx, this);
    if (this.screen !== 'title') drawHUD(ctx, this);
    if (this.screen === 'title') drawTitle(ctx, this);
    else if (this.screen === 'paused') drawPause(ctx, this);
    else if (this.screen === 'docked') drawDocked(ctx, this);
    else if (this.screen === 'chart') drawChart(ctx, this);
    else if (this.screen === 'victory') drawVictory(ctx, this);
    else if (this.screen === 'wrecked') drawWrecked(ctx, this);
  }

  // Real-time loop with a fixed 1/60 s step.
  run() {
    let last = performance.now();
    let acc = 0;
    const frame = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 5) {
        this.step(STEP);
        acc -= STEP;
        n++;
      }
      if (n === 5) acc = 0;
      this.render();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}

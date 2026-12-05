// Kestrel Survey — every number and every word of the game in one place.
// Tuning was validated by playtest; do not retune without re-testing.
export const CFG = {
  view: { w: 1280, h: 720 },
  cycleSeconds: 30,
  defaultSeed: 7,

  star: { name: 'Vireo', radius: 260, heatRadius: 680, heatDps: 5 },

  ship: {
    thrust: 260, boostMult: 2.1, drag: 0.12, maxSpeed: 430, radius: 13,
    fuelMax: 100, hullMax: 100, cargoMax: 12,
    fuelBurnThrust: 2.2, fuelBurnBoost: 6.5, invulnSeconds: 1,
  },

  scan: { range: 900, cooldown: 4, planetPay: 15, anomalyPay: 30, monolithPay: 40 },
  mine: { secondsPerUnit: 1.2, planetReach: 90, rockReach: 70 },
  values: { ore: 6, ice: 4, xenolife: 12, crystal: 18, artifact: 80 },
  resourceOrder: ['ore', 'ice', 'xenolife', 'crystal', 'artifact'],
  resourceNames: { ore: 'Ore', ice: 'Ice', xenolife: 'Xenolife', crystal: 'Crystal', artifact: 'Artifact' },

  damage: { rock: 12, planet: 20 },
  rescueCost: 30,
  refineFuel: 15,
  dockRange: 130,
  spawnOffset: 140,

  upgrades: [
    { id: 'tank', name: 'Fuel Tank', desc: '+50 max fuel', base: 40 },
    { id: 'engine', name: 'Ion Engine', desc: '+25% thrust', base: 60 },
    { id: 'scanner', name: 'Deep Scanner', desc: '+60% scan range', base: 50 },
    { id: 'plating', name: 'Hull Plating', desc: '+50 max hull', base: 45 },
    { id: 'cargo', name: 'Cargo Hold', desc: '+8 cargo', base: 35 },
  ],
  upgradeMult: 1.6,
  upgradeMax: 3,

  station: { name: 'Wayfarer Station', orbit: 1050, radius: 60, orbitSpeed: 0.01 },

  planets: [
    { name: 'Ember', kind: 'lava', orbit: 700, angle: 0.6, radius: 46, orbitSpeed: 0.012,
      resources: { ore: 3 }, flavour: 'Magma seas under a cracked crust. The ground itself glows.' },
    { name: 'Tide', kind: 'ocean', orbit: 1350, angle: 2.4, radius: 58, orbitSpeed: 0.008,
      resources: { ice: 3, xenolife: 1 }, flavour: 'An endless sea. Sonar says something large moves beneath it.' },
    { name: 'Verdant', kind: 'jungle', orbit: 2050, angle: 4.1, radius: 64, orbitSpeed: 0.0055,
      resources: { xenolife: 3, ore: 1 }, flavour: 'Canopy signals repeat in patterns. Possibly sentient.' },
    { name: 'Frost', kind: 'ice', orbit: 2900, angle: 5.3, radius: 52, orbitSpeed: 0.0038, ringed: true,
      resources: { ice: 3, crystal: 2 }, flavour: 'Frozen methane dunes glitter like broken glass.' },
    { name: 'Relic', kind: 'dead', orbit: 3800, angle: 1.2, radius: 56, orbitSpeed: 0.0028,
      resources: { artifact: 1, ore: 2 }, flavour: 'A silent world. Something was built here, long ago.' },
  ],

  anomalies: [
    { name: 'Derelict SS Meridian', kind: 'derelict', orbit: 1650, angle: 0.7, pay: 30,
      flavour: 'The SS Meridian, dark for forty years. Her log ends mid-sentence.' },
    { name: 'Signal Source', kind: 'signal', orbit: 2500, angle: 3.5, pay: 30,
      flavour: 'A repeating prime-number beacon. Nobody admits sending it.' },
    { name: 'Monolith', kind: 'monolith', orbit: 3400, angle: 5.2, pay: 40,
      flavour: 'A black slab, warm to the scan. It hums at 7 hertz.' },
  ],

  belt: { inner: 3300, outer: 3600, rocks: 46, rMin: 13, rMax: 26 },

  colors: {
    space: '#050914',
    panel: 'rgba(8,16,32,0.82)',
    edge: '#2a4a6b',
    text: '#dbe9f5',
    dim: '#8ba3b8',
    amber: '#ffb347',
    cyan: '#6ee7ff',
    green: '#7be495',
    red: '#ff6b5e',
  },

  planetColors: {
    lava: { base: '#c1440e', dark: '#5e1f08', light: '#ff8c42', detail: '#3d1404' },
    ocean: { base: '#1d6fd1', dark: '#0a2f5e', light: '#7ec3ff', detail: '#bfe6ff' },
    jungle: { base: '#2e8b47', dark: '#123f1e', light: '#7be495', detail: '#0f2f16' },
    ice: { base: '#bcd9e8', dark: '#5f8296', light: '#ffffff', detail: '#8fb4c7' },
    dead: { base: '#8a8378', dark: '#3f3a33', light: '#cfc8b8', detail: '#4a443c' },
  },

  hint: 'WASD thrust · SHIFT boost · SPACE scan · E dock / mine · M star chart',
};

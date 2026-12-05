// Boot: ?seed=N fixes the system, ?shot=<name>&seed=N stages a screenshot
// scene. In shot mode the scene plays forward in fixed steps, the page
// paints twice, and window.__shotReady is set. window.__kestrel exposes the
// game as a test hook (harmless in play, used by the playtest).
import { CFG } from './config.js';
import { Game } from './game.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || CFG.defaultSeed) || CFG.defaultSeed;
const shot = params.get('shot');

const game = new Game(seed, canvas);
window.__kestrel = game;

if (shot) {
  game.launch();
  try {
    stageShot(game, shot);
  } catch (err) {
    console.error('shot staging failed:', err);
    window.__shotError = String(err);
  }
  game.render();
  game.render();
  window.__shotReady = true;
} else {
  game.run();
}

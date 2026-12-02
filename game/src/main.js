// Boot and the frame loop. The page keeps a fixed 1/60 s simulation: input is sampled every frame,
// zero or more fixed steps run, and the renderer paints the result. Screens are title, play,
// paused and game over; the same run object serves all of them.
//
// URL switches used by the maker (all additive, none needed to play):
//   ?seed=N      fix the wave pattern
//   ?demo=1      start immediately with the attract-mode pilot at the controls
//   ?stop=N      (with demo) hand control back after N seconds, so the run can end on its own
//   ?shot=1      paint a representative frame and set window.__shotReady for a screenshot

import { BEST_KEY, PLAYER, STEP, VIEW_H, VIEW_W } from './config.js';
import { createAudio } from './audio.js';
import { createAutopilot } from './autopilot.js';
import { createWorld } from './game.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const demo = params.get('demo') === '1';
const stopAfter = Number.parseFloat(params.get('stop') ?? '');
const shotMode = params.get('shot') ?? '';

window.__errors = [];
window.addEventListener('error', (event) => {
  const where = event.filename ? ` @ ${event.filename}:${event.lineno}:${event.colno}` : '';
  const stack = event.error && event.error.stack ? ` | ${String(event.error.stack).split('\n').slice(0, 4).join(' / ')}` : '';
  window.__errors.push(`${String(event.message || event.error)}${where}${stack}`);
});
window.addEventListener('unhandledrejection', (event) => window.__errors.push(String(event.reason)));

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const world = createWorld({ seed, audio });
const renderer = createRenderer(canvas);
const autopilot = createAutopilot();
const input = createInput(canvas);
const state = world.state;

let screen = demo ? 'play' : 'title';
let best = 0;
let newBest = false;
let accumulator = 0;
let last = performance.now();
let time = 0;
let demoTime = 0;
let autopilotOn = demo;
let muted = false;
let hint = 0;
let frozen = false;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // storage can be off (private windows); the best then lasts this visit
  }
}

function announce(message) {
  status.textContent = message;
}

function start() {
  world.reset();
  newBest = false;
  screen = 'play';
  accumulator = 0;
  hint = 10;
  autopilotOn = demo;
  demoTime = 0;
  announce(`Playing. ${PLAYER.lives} lives. Wave 1.`);
}

function endRun() {
  screen = 'over';
  if (state.score.score > best) {
    best = state.score.score;
    newBest = true;
    saveBest(best);
  }
  announce(`Game over. Final score ${state.score.score}. Wave ${state.wave}.`);
}

function restartIfAsked() {
  const snap = input.read();
  if (snap.restart || snap.confirm || snap.dashHeld) {
    input.consumeAll();
    start();
    return true;
  }
  return false;
}

best = readBest();
renderer.resize();
window.addEventListener('resize', () => renderer.resize());

if (shotMode) {
  // A staged but real frame for the maker's screenshots: the same world, spawns and renderer.
  screen = 'play';
  world.stage(shotMode === 'swarm' ? 'swarm' : 'boss');
  frozen = true;
}

function draw() {
  renderer.begin(screen === 'play' ? state.shake : 0);
  renderer.drawBackground(time, screen === 'play' ? state.shake : 0);
  renderer.drawArena(time);
  if (screen !== 'title') {
    renderer.drawWorld(state, { time });
    renderer.drawHUD(state, { best, hintTimer: hint });
    renderer.drawBanner(state);
    if (state.flash > 0) {
      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = `rgba(255,255,255,${state.flash * 0.35})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
  }
  if (screen === 'title') renderer.drawTitle(state, { time, best });
  else if (screen === 'paused') renderer.drawPaused(state, { time });
  else if (screen === 'over') renderer.drawGameOver(state, { time, best, newBest });
  renderer.end();
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  time += raw;
  input.tick(raw);

  if (frozen) {
    draw();
    window.__lumen = {
      screen,
      wave: state.wave,
      score: state.score.score,
      hp: state.player.hp,
      enemies: state.enemies.length,
      bullets: state.hostiles.length,
      boss: state.enemies.some((enemy) => enemy.type === 'boss'),
      errors: window.__errors,
    };
    return;
  }

  const snap = input.read();
  if (snap.mute) {
    input.consume('mute');
    muted = audio.toggleMute();
    announce(muted ? 'Sound off.' : 'Sound on.');
  }
  if (snap.pause) {
    input.consume('pause');
    if (screen === 'play') screen = 'paused';
    else if (screen === 'paused') screen = 'play';
  }
  if (snap.restart && (screen === 'play' || screen === 'paused' || screen === 'over')) {
    input.consume('restart');
    start();
  }

  if (screen === 'title') {
    if (snap.confirm || snap.dashHeld) {
      input.consumeAll();
      audio.unlock();
      start();
    }
  } else if (screen === 'paused') {
    if (snap.confirm) {
      input.consumeAll();
      screen = 'play';
    }
  } else if (screen === 'over') {
    if (restartIfAsked()) audio.unlock();
  } else if (screen === 'play') {
    if (snap.confirm || snap.dashHeld) audio.unlock();
    accumulator += raw;
    let steps = 0;
    while (accumulator >= STEP && screen === 'play' && steps < 8) {
      if (autopilotOn) {
        demoTime += STEP;
        if (Number.isFinite(stopAfter) && stopAfter > 0 && demoTime >= stopAfter) autopilotOn = false;
        const intent = autopilot.plan(state);
        world.step(STEP, {
          ax: intent.ax,
          ay: intent.ay,
          dashHeld: intent.dash,
          novaHeld: intent.nova,
          pointer: null,
          consume() {},
        });
        if (intent.dash || intent.nova) demoTime += 0;
      } else {
        world.step(STEP, snap);
      }
      accumulator -= STEP;
      steps += 1;
      hint = state.hintTimer;
      if (state.phase === 'over') {
        endRun();
        break;
      }
    }
    if (state.phase === 'play') audio.music(Math.min(4, 1 + Math.floor(state.wave / 2)));
  }

  draw();
  window.__lumen = {
    screen,
    wave: state.wave,
    score: state.score.score,
    hp: state.player.hp,
    enemies: state.enemies.length,
    bullets: state.hostiles.length,
    combo: state.score.combo,
    multiplier: state.score.multiplier(),
    nova: Math.round(state.player.nova),
    demo: autopilotOn,
    runTime: Math.round(state.runTime * 10) / 10,
    errors: window.__errors,
  };
  if (shotMode) window.__shotReady = true;
}

if (demo) {
  audio.unlock();
  start();
  autopilotOn = true;
}
announce('LUMENFALL. Press Space or click to start.');
requestAnimationFrame(frame);

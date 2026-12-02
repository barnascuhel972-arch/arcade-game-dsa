// The run itself: one fixed-step simulation holding the player, the swarm, projectiles, pickups
// and the wave flow. Rendering and input live in their own modules; this one only decides what is
// true, so a demo and a person drive exactly the same game.

import { ARENA, COLORS, PLAYER, SCORE, STEP, VIEW_H, VIEW_W } from './config.js';
import { aimAt, makePickup, spawnBullet, spawnEnemy, updateBullets, updateEnemy, updatePickups } from './entities.js';
import { composeWave, waveTitle } from './director.js';
import { createParticles } from './particles.js';
import { createRandom } from './rng.js';
import { createScoreboard } from './scoring.js';

function freshPlayer() {
  return {
    x: VIEW_W / 2,
    y: VIEW_H * 0.66,
    vx: 0,
    vy: 0,
    hp: PLAYER.lives,
    iframes: 0,
    dashing: 0,
    dashId: 0,
    dashCooldown: 0,
    dashDir: { x: 1, y: 0 },
    nova: 0,
    facing: { x: 0, y: -1 },
    fireTimer: 0,
    trail: [],
  };
}

export function createWorld({ seed = 7, audio = null } = {}) {
  const rng = createRandom(seed);
  const particles = createParticles();
  const score = createScoreboard();

  const state = {
    time: 0,
    phase: 'idle',
    wave: 0,
    waveState: 'idle',
    breakTimer: 0,
    spawnQueue: [],
    spawnTimer: 0,
    player: freshPlayer(),
    enemies: [],
    shots: [],
    hostiles: [],
    pickups: [],
    shockwaves: [],
    texts: [],
    particles,
    score,
    banner: null,
    shake: 0,
    flash: 0,
    hintTimer: 0,
    runTime: 0,
  };

  const sfx = (name) => audio?.sfx(name);

  function shake(amount) {
    state.shake = Math.max(state.shake, amount);
  }

  function ring(x, y, radius, color, life = 0.45, width = 4) {
    state.shockwaves.push({ x, y, radius, color, life, maxLife: life, width });
  }

  function popup(x, y, value, color, size = 17) {
    state.texts.push({ x, y, value, color, size, life: 0.95, maxLife: 0.95 });
  }

  function reset() {
    score.reset();
    particles.clear();
    state.time = 0;
    state.phase = 'play';
    state.wave = 0;
    state.waveState = 'idle';
    state.breakTimer = 0;
    state.spawnQueue = [];
    state.spawnTimer = 0;
    state.player = freshPlayer();
    state.enemies = [];
    state.shots = [];
    state.hostiles = [];
    state.pickups = [];
    state.shockwaves = [];
    state.texts = [];
    state.banner = null;
    state.shake = 0;
    state.flash = 0;
    state.hintTimer = 12;
    state.runTime = 0;
    beginWave(1);
  }

  function beginWave(number) {
    state.wave = number;
    state.waveState = 'combat';
    state.spawnQueue = composeWave(number, rng);
    state.spawnTimer = 0.6;
    const info = waveTitle(number);
    state.banner = { ...info, timer: 2.4, max: 2.4, color: info.boss ? COLORS.cyan : COLORS.ink };
    if (info.boss) sfx('boss');
    else sfx('wave');
  }

  function spawnWaveStep(dt) {
    if (state.spawnQueue.length === 0) return;
    state.spawnTimer -= dt;
    let guard = 0;
    while (state.spawnTimer <= 0 && state.spawnQueue.length > 0 && guard < 6) {
      guard += 1;
      const next = state.spawnQueue.shift();
      const burst = next.burst || 1;
      for (let i = 0; i < burst; i += 1) {
        const at = next.type === 'boss' ? { x: VIEW_W / 2, y: ARENA.y + 150 } : undefined;
        spawnEnemy(state.enemies, next.type, state.wave, rng, at);
      }
      state.spawnTimer += next.delay;
    }
  }

  function clearWave() {
    const bonus = SCORE.waveClear * state.wave * score.multiplier();
    score.score += bonus;
    state.waveState = 'break';
    state.breakTimer = 1.6;
    state.banner = { title: `WAVE ${state.wave} CLEAR`, sub: `+${bonus} BONUS`, timer: 2, max: 2, color: COLORS.mint };
    ring(state.player.x, state.player.y, 220, 'rgba(140,255,220,0.5)', 0.6, 3);
    sfx('wave');
  }

  function dropPickup(kind, x, y) {
    state.pickups.push(makePickup(kind, x, y));
  }

  function killEnemy(enemy, dashKill) {
    if (enemy.dead) return;
    enemy.dead = true;
    const points = score.addKill(enemy.score, dashKill);
    const heavy = enemy.type === 'boss';
    const color = enemy.color;
    particles.burst(enemy.x, enemy.y, color, heavy ? 90 : 16, heavy ? 520 : 300, heavy ? 0.9 : 0.65, heavy ? 5 : 3);
    particles.burst(enemy.x, enemy.y, '#ffffff', heavy ? 24 : 4, heavy ? 380 : 240, 0.4, 2);
    ring(enemy.x, enemy.y, heavy ? 420 : 58, color, heavy ? 0.9 : 0.4, heavy ? 8 : 2.4);
    popup(enemy.x, enemy.y - enemy.r - 6, `+${points}`, score.multiplier() >= 4 ? COLORS.amber : COLORS.mint, heavy ? 30 : 17);
    shake(heavy ? 26 : 4.5);
    sfx(heavy ? 'nova' : 'kill');

    state.player.nova = Math.min(PLAYER.novaMax, state.player.nova + PLAYER.novaGain + (dashKill ? 3 : 0));

    if (heavy) {
      dropPickup('charge', enemy.x - 26, enemy.y);
      dropPickup('spark', enemy.x + 26, enemy.y);
      dropPickup('heart', enemy.x, enemy.y + 26);
      state.banner = { title: 'PRISM HEART DOWN', sub: 'THE SWARM SCATTERS', timer: 2.2, max: 2.2, color: COLORS.cyan };
    } else if (enemy.type === 'spinner') {
      dropPickup(rng.next() < 0.5 ? 'charge' : 'spark', enemy.x, enemy.y);
    } else if (rng.next() < 0.16) {
      dropPickup('spark', enemy.x, enemy.y);
    }

    if (enemy.type === 'shard' && state.wave >= 4) {
      for (let i = 0; i < 2; i += 1) {
        const spark = spawnEnemy(state.enemies, 'spark', state.wave, rng, { x: enemy.x + (i === 0 ? -12 : 12), y: enemy.y });
        spark.t = 0.2;
      }
    }
  }

  function damageEnemy(enemy, amount, dashKill) {
    if (enemy.dead) return;
    enemy.hp -= amount;
    enemy.flash = 1;
    if (enemy.hp <= 0) {
      killEnemy(enemy, dashKill);
    } else {
      particles.burst(enemy.x, enemy.y, '#ffffff', 4, 160, 0.3, 2);
      sfx('hit');
    }
  }

  function hurt() {
    const player = state.player;
    if (player.iframes > 0 || player.hp <= 0) return;
    player.hp -= 1;
    player.iframes = PLAYER.iframes;
    player.dashing = 0;
    score.breakCombo();
    state.flash = 0.35;
    shake(20);
    sfx('hurt');
    ring(player.x, player.y, 190, 'rgba(255,77,109,0.75)', 0.55, 5);
    particles.burst(player.x, player.y, COLORS.red, 26, 340, 0.7, 3.4);

    // A hit clears the space right around the ship so a bad frame is survivable.
    state.hostiles = state.hostiles.filter((bullet) => {
      if (Math.hypot(bullet.x - player.x, bullet.y - player.y) < 170) {
        particles.burst(bullet.x, bullet.y, bullet.color, 2, 120, 0.3, 2);
        return false;
      }
      return true;
    });
    for (const enemy of state.enemies) {
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 230) {
        enemy.vx += (dx / d) * 260;
        enemy.vy += (dy / d) * 260;
      }
    }
    if (player.hp <= 0) {
      state.phase = 'over';
      state.phaseAt = state.time;
      sfx('over');
      particles.burst(player.x, player.y, COLORS.mint, 60, 380, 1, 4);
      ring(player.x, player.y, 320, 'rgba(140,255,220,0.8)', 1, 6);
      shake(30);
    }
  }

  function detonateNova() {
    const player = state.player;
    if (player.nova < PLAYER.novaMax) return;
    player.nova = 0;
    state.flash = 0.5;
    shake(24);
    sfx('nova');
    ring(player.x, player.y, PLAYER.novaRadius, 'rgba(255,209,102,0.9)', 0.6, 9);
    ring(player.x, player.y, PLAYER.novaRadius * 0.7, 'rgba(255,255,255,0.7)', 0.4, 4);
    particles.burst(player.x, player.y, COLORS.amber, 40, 560, 0.8, 3.6);

    for (const enemy of [...state.enemies]) {
      if (Math.hypot(enemy.x - player.x, enemy.y - player.y) <= PLAYER.novaRadius + enemy.r) {
        damageEnemy(enemy, PLAYER.novaDamage, false);
      }
    }
    let cleared = 0;
    state.hostiles = state.hostiles.filter((bullet) => {
      if (Math.hypot(bullet.x - player.x, bullet.y - player.y) <= PLAYER.novaRadius) {
        cleared += 1;
        particles.burst(bullet.x, bullet.y, bullet.color, 2, 180, 0.3, 2);
        return false;
      }
      return true;
    });
    if (cleared > 0) {
      score.score += cleared * SCORE.novaPerBullet;
      popup(player.x, player.y - 40, `+${cleared * SCORE.novaPerBullet}`, COLORS.amber, 18);
    }
  }

  function fire() {
    const player = state.player;
    const aim = aimAt(state.enemies, player.x, player.y, PLAYER.bulletSpeed, PLAYER.aimRange);
    if (!aim) return false;
    state.shots.push({
      x: player.x + aim.x * (PLAYER.radius + 6),
      y: player.y + aim.y * (PLAYER.radius + 6),
      vx: aim.x * PLAYER.bulletSpeed,
      vy: aim.y * PLAYER.bulletSpeed,
      life: PLAYER.bulletLife,
      r: 6,
    });
    player.facing = { x: aim.x, y: aim.y };
    state.aimTarget = aim.target;
    return true;
  }

  function stepPlayer(dt, input) {
    const player = state.player;
    player.iframes = Math.max(0, player.iframes - dt);
    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    player.dashing = Math.max(0, player.dashing - dt);

    let ax = input.ax || 0;
    let ay = input.ay || 0;
    if (input.pointer) {
      const dx = input.pointer.x - player.x;
      const dy = input.pointer.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d > 8) {
        ax = dx / d;
        ay = dy / d;
      }
    }
    const length = Math.hypot(ax, ay);
    if (length > 1) {
      ax /= length;
      ay /= length;
    }

    if (input.dashHeld && player.dashCooldown <= 0 && player.dashing <= 0) {
      const dirLength = Math.hypot(ax, ay);
      const dir = dirLength > 0.15 ? { x: ax / dirLength, y: ay / dirLength } : { ...player.facing };
      player.dashing = PLAYER.dashTime;
      player.dashCooldown = PLAYER.dashCooldown;
      player.dashId += 1;
      player.dashDir = dir;
      player.iframes = Math.max(player.iframes, PLAYER.dashTime + 0.06);
      sfx('dash');
      shake(4);
      input.consume?.('dash');
    }

    if (player.dashing > 0) {
      player.x += player.dashDir.x * PLAYER.dashSpeed * dt;
      player.y += player.dashDir.y * PLAYER.dashSpeed * dt;
      player.trail.push({ x: player.x, y: player.y, life: 0.3 });
      if (player.trail.length > 10) player.trail.shift();
      particles.line(player.x, player.y, -player.dashDir.x * 300, -player.dashDir.y * 300, COLORS.cyan, 0.25);
    } else {
      const desiredX = ax * PLAYER.speed;
      const desiredY = ay * PLAYER.speed;
      const accel = Math.min(1, 14 * dt);
      player.vx += (desiredX - player.vx) * accel;
      player.vy += (desiredY - player.vy) * accel;
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      if (length > 0.2) player.facing = { x: ax, y: ay };
    }

    const pad = PLAYER.radius + 4;
    player.x = Math.max(ARENA.x + pad, Math.min(ARENA.x + ARENA.w - pad, player.x));
    player.y = Math.max(ARENA.y + pad, Math.min(ARENA.y + ARENA.h - pad, player.y));

    for (let i = player.trail.length - 1; i >= 0; i -= 1) {
      player.trail[i].life -= dt;
      if (player.trail[i].life <= 0) player.trail.splice(i, 1);
    }

    player.fireTimer -= dt;
    if (player.fireTimer <= 0) {
      if (fire()) {
        player.fireTimer = PLAYER.fireRate;
        sfx('shoot');
      } else {
        player.fireTimer = 0.06;
      }
    }

    if (input.novaHeld) {
      if (player.nova >= PLAYER.novaMax) {
        detonateNova();
        input.consume?.('nova');
      }
    }
  }

  function collideShots(dt) {
    for (let i = state.shots.length - 1; i >= 0; i -= 1) {
      const shot = state.shots[i];
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      shot.life -= dt;
      let spent = shot.life <= 0;
      if (!spent) {
        for (const enemy of state.enemies) {
          if (enemy.dead) continue;
          if (Math.hypot(enemy.x - shot.x, enemy.y - shot.y) < enemy.r + shot.r) {
            damageEnemy(enemy, PLAYER.bulletDamage, false);
            spent = true;
            break;
          }
        }
      }
      if (spent) state.shots.splice(i, 1);
    }
  }

  function collidePlayer(dt) {
    const player = state.player;
    for (const enemy of [...state.enemies]) {
      if (enemy.dead) continue;
      const d = Math.hypot(enemy.x - player.x, enemy.y - player.y);
      if (d < enemy.r + PLAYER.radius - 2) {
        if (player.dashing > 0) {
          if (enemy.dashMark !== player.dashId) {
            enemy.dashMark = player.dashId;
            damageEnemy(enemy, PLAYER.dashDamage, true);
            particles.burst(enemy.x, enemy.y, COLORS.cyan, 8, 260, 0.4, 2.6);
          }
        } else if (player.iframes <= 0) {
          hurt();
        }
      }
    }

    // Snapshot the list: hurt() replaces state.hostiles with a filtered array, so indexing
    // the live array afterwards can hand back undefined (and crash on bullet.x).
    for (const bullet of [...state.hostiles]) {
      if (bullet.dead) continue;
      const d = Math.hypot(bullet.x - player.x, bullet.y - player.y);
      if (d < bullet.r + PLAYER.radius - 3) {
        if (player.iframes <= 0 && player.dashing <= 0) {
          hurt();
          bullet.dead = true;
        }
      } else if (!bullet.grazed && d < PLAYER.radius + SCORE.grazeRadius && d > PLAYER.radius + bullet.r + 2) {
        bullet.grazed = true;
        const points = score.graze();
        popup(player.x + (bullet.x - player.x) * 0.6, player.y + (bullet.y - player.y) * 0.6, `+${points}`, COLORS.cyan, 12);
        particles.spawn(bullet.x, bullet.y, 0, 0, 0.25, 2, COLORS.cyan);
      }
    }
    state.hostiles = state.hostiles.filter((bullet) => !bullet.dead);

    for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
      const pickup = state.pickups[i];
      if (Math.hypot(pickup.x - player.x, pickup.y - player.y) < PLAYER.radius + pickup.r + 4) {
        if (pickup.kind === 'spark') {
          const gained = score.addPoints(50);
          player.nova = Math.min(PLAYER.novaMax, player.nova + 8);
          popup(pickup.x, pickup.y - 10, `+${gained}`, COLORS.cyan, 14);
        } else if (pickup.kind === 'charge') {
          player.nova = Math.min(PLAYER.novaMax, player.nova + 34);
          popup(pickup.x, pickup.y - 10, 'NOVA +', COLORS.amber, 14);
        } else if (pickup.kind === 'heart') {
          player.hp = Math.min(PLAYER.lives, player.hp + 1);
          popup(pickup.x, pickup.y - 10, 'LIFE +1', COLORS.red, 15);
        }
        sfx('pickup');
        particles.burst(pickup.x, pickup.y, COLORS.white, 6, 160, 0.35, 2);
        state.pickups.splice(i, 1);
      }
    }
  }

  function stepAmbient(dt) {
    state.time += dt;
    particles.update(dt);
    for (let i = state.shockwaves.length - 1; i >= 0; i -= 1) {
      state.shockwaves[i].life -= dt;
      if (state.shockwaves[i].life <= 0) state.shockwaves.splice(i, 1);
    }
    for (let i = state.texts.length - 1; i >= 0; i -= 1) {
      state.texts[i].life -= dt;
      state.texts[i].y -= 26 * dt;
      if (state.texts[i].life <= 0) state.texts.splice(i, 1);
    }
    state.shake = Math.max(0, state.shake - dt * 42);
    state.flash = Math.max(0, state.flash - dt * 3.2);
  }

  function step(dt, input) {
    if (state.phase !== 'play') {
      stepAmbient(dt);
      return;
    }
    state.runTime += dt;
    state.hintTimer = Math.max(0, state.hintTimer - dt);
    score.tick(dt);
    if (state.banner) state.banner.timer = Math.max(0, state.banner.timer - dt);

    stepPlayer(dt, input);
    if (state.phase !== 'play') {
      stepAmbient(dt);
      return;
    }

    spawnWaveStep(dt);

    for (const enemy of [...state.enemies]) {
      if (enemy.dead) continue;
      updateEnemy(enemy, dt, state.player, state.wave, (x, y, vx, vy, opts) => {
        spawnBullet(state.hostiles, x, y, vx, vy, opts);
      }, (type, x, y) => {
        spawnEnemy(state.enemies, type, state.wave, rng, { x, y });
      });
    }

    collideShots(dt);
    updateBullets(state.hostiles, dt, { x: ARENA.x, y: ARENA.y, w: ARENA.w, h: ARENA.h });
    collidePlayer(dt);
    updatePickups(state.pickups, dt, state.player);

    state.enemies = state.enemies.filter((enemy) => !enemy.dead);
    state.pickups = state.pickups.filter((pickup) => pickup.life > 0);
    stepAmbient(dt);

    if (state.phase !== 'play') return;

    if (state.waveState === 'combat' && state.spawnQueue.length === 0 && state.enemies.length === 0) {
      clearWave();
    } else if (state.waveState === 'break') {
      state.breakTimer -= dt;
      if (state.breakTimer <= 0) beginWave(state.wave + 1);
    }
  }

  /** Photo mode: builds a real arena state for the maker's screenshots. It uses the same spawn
   * functions, the same step and the same renderer as play; only the starting layout and the
   * scoreboard are set up, so the frame is a true render of the game. */
  function stage(scene) {
    reset();
    state.enemies = [];
    state.spawnQueue = [];
    state.spawnTimer = 0;
    state.banner = null;
    state.wave = scene === 'swarm' ? 8 : 5;
    state.waveState = 'combat';
    const put = (type, x, y) => spawnEnemy(state.enemies, type, state.wave, rng, { x, y });
    if (scene === 'swarm') {
      put('wisp', 250, 260);
      put('wisp', 940, 240);
      put('spinner', 380, 200);
      put('spinner', 830, 330);
      put('shard', 300, 480);
      put('shard', 900, 500);
      put('drifter', 520, 220);
      put('drifter', 690, 260);
      put('drifter', 420, 600);
      put('wisp', 760, 590);
    } else {
      put('boss', 600, 290);
      put('wisp', 260, 300);
      put('wisp', 950, 300);
      put('spinner', 340, 520);
      put('spinner', 870, 520);
      put('shard', 470, 210);
      put('shard', 740, 210);
    }
    state.player.x = 600;
    state.player.y = 585;
    state.player.hp = 3;
    state.player.nova = 88;

    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2 + 0.2;
      const speed = 150 + (i % 3) * 30;
      spawnBullet(state.hostiles, 600 + Math.cos(a) * 250, 300 + Math.sin(a) * 250, Math.cos(a) * speed, Math.sin(a) * speed, {
        color: i % 3 === 0 ? COLORS.magenta : COLORS.cyan,
        r: 7,
      });
    }
    for (let i = 0; i < 40; i += 1) {
      const ax = 0.55 * Math.sin(i * 0.09);
      const ay = -0.25;
      step(STEP, { ax, ay, dashHeld: i === 18, novaHeld: false, pointer: null, consume() {} });
      state.banner = null;
    }
    state.score.score = scene === 'swarm' ? 138400 : 48250;
    state.score.combo = scene === 'swarm' ? 47 : 23;
    state.score.comboTimer = 2.2;
    state.score.bestCombo = 47;
    state.score.kills = scene === 'swarm' ? 96 : 41;
    state.score.grazes = 19;
    state.player.hp = 3;
    state.player.nova = scene === 'swarm' ? 100 : 74;
    state.player.iframes = 0;
    state.player.dashing = 0;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.trail = [];
    state.hintTimer = 0;
    state.banner = null;
    const boss = state.enemies.find((enemy) => enemy.type === 'boss');
    state.aimTarget = boss || state.enemies[0] || null;
    if (boss) {
      const dx = boss.x - state.player.x;
      const dy = boss.y - state.player.y;
      const n = Math.hypot(dx, dy) || 1;
      state.player.facing = { x: dx / n, y: dy / n };
    }
  }

  return {
    state,
    rng,
    reset,
    stage,
    step,
    hurt,
    detonateNova,
    beginWave,
  };
}

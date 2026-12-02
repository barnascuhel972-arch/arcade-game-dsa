// Enemies, their projectiles and pickups. Each enemy is one plain object with a small behaviour
// function: drifters close in, wisps keep range and snipe, shards telegraph a charge line and
// burst, spinners fire radial fans, and the Prism Heart boss mixes fans with summons.

import { ARENA, COLORS, ENEMY, PLAYER, VIEW_W, VIEW_H } from './config.js';

let nextId = 1;

export function makeEnemy(type, x, y, wave, rng) {
  const spec = ENEMY[type];
  const scale = 1 + Math.min(0.9, (wave - 1) * 0.045);
  const hp = type === 'boss' ? 26 + wave * 8 : spec.hp + Math.floor(Math.max(0, wave - 4) / 3);
  return {
    id: nextId++,
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    r: spec.r,
    hp,
    maxHp: hp,
    baseSpeed: spec.speed * scale,
    color: spec.color,
    score: spec.score,
    t: 0,
    fireTimer: rng.range(0.6, 2.4),
    phase: rng.range(0, Math.PI * 2),
    spin: rng.range(-1, 1) > 0 ? 1 : -1,
    flash: 0,
    angle: 0,
    chargeDir: { x: 0, y: 0 },
    charging: 0,
    state: 'approach',
    summonTimer: 3.5,
    dead: false,
  };
}

function edgePoint(rng) {
  const side = rng.int(0, 3);
  const margin = 34;
  if (side === 0) return { x: rng.range(ARENA.x, ARENA.x + ARENA.w), y: ARENA.y - margin };
  if (side === 1) return { x: ARENA.x + ARENA.w + margin, y: rng.range(ARENA.y, ARENA.y + ARENA.h) };
  if (side === 2) return { x: rng.range(ARENA.x, ARENA.x + ARENA.w), y: ARENA.y + ARENA.h + margin };
  return { x: ARENA.x - margin, y: rng.range(ARENA.y, ARENA.y + ARENA.h) };
}

export function spawnEnemy(list, type, wave, rng, at) {
  const p = at || edgePoint(rng);
  const enemy = makeEnemy(type, p.x, p.y, wave, rng);
  list.push(enemy);
  return enemy;
}

export function spawnBullet(list, x, y, vx, vy, opts = {}) {
  if (list.length > 500) list.shift();
  list.push({
    x,
    y,
    vx,
    vy,
    r: opts.r ?? 6,
    color: opts.color ?? COLORS.red,
    harm: opts.harm ?? true,
    life: opts.life ?? 7,
    grazed: false,
    dead: false,
    trail: opts.trail ?? 0.9,
  });
}

export function updateBullets(bullets, dt, bounds) {
  for (let i = bullets.length - 1; i >= 0; i -= 1) {
    const b = bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < bounds.x - 80 || b.x > bounds.x + bounds.w + 80 || b.y < bounds.y - 80 || b.y > bounds.y + bounds.h + 80) {
      bullets.splice(i, 1);
    }
  }
}

export function makePickup(kind, x, y) {
  return { kind, x, y, vx: 0, vy: 0, r: 11, t: 0, life: 14, dead: false };
}

export function updatePickups(pickups, dt, player) {
  for (let i = pickups.length - 1; i >= 0; i -= 1) {
    const p = pickups[i];
    p.t += dt;
    p.life -= dt;
    const dx = player.x - p.x;
    const dy = player.y - p.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < 180) {
      const pull = 620 * (1 - dist / 180) + 90;
      p.vx += (dx / dist) * pull * dt;
      p.vy += (dy / dist) * pull * dt;
    }
    p.vx *= Math.pow(0.4, dt);
    p.vy *= Math.pow(0.4, dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) pickups.splice(i, 1);
  }
}

/** Enemy behaviour for one step. `emit` fires one enemy bullet. */
export function updateEnemy(e, dt, player, wave, emit, spawnAdd) {
  e.t += dt;
  e.flash = Math.max(0, e.flash - dt * 4);
  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;
  const accel = 6;

  if (e.type === 'drifter') {
    const wobble = Math.sin(e.t * 2.6 + e.phase) * 34;
    const tx = nx * e.baseSpeed - ny * wobble;
    const ty = ny * e.baseSpeed + nx * wobble;
    e.vx += (tx - e.vx) * Math.min(1, accel * dt);
    e.vy += (ty - e.vy) * Math.min(1, accel * dt);
  } else if (e.type === 'wisp') {
    const want = 250;
    const radial = (dist - want) * 1.6;
    const tang = 92 * e.spin;
    const tx = nx * radial - ny * tang;
    const ty = ny * radial + nx * tang;
    e.vx += (tx - e.vx) * Math.min(1, 3.4 * dt);
    e.vy += (ty - e.vy) * Math.min(1, 3.4 * dt);
    e.fireTimer -= dt;
    if (e.fireTimer <= 0 && dist < 700) {
      e.fireTimer = Math.max(0.9, 2.5 - wave * 0.06);
      const speed = 230 + wave * 8;
      emit(e.x + nx * e.r, e.y + ny * e.r, nx * speed, ny * speed, { color: COLORS.amber, r: 6 });
    }
  } else if (e.type === 'shard') {
    if (e.state === 'approach') {
      e.vx += (nx * e.baseSpeed - e.vx) * Math.min(1, 2.5 * dt);
      e.vy += (ny * e.baseSpeed - e.vy) * Math.min(1, 2.5 * dt);
      if (e.t > 1.15) {
        e.state = 'tell';
        e.chargeDir = { x: nx, y: ny };
        e.t = 0;
      }
    } else if (e.state === 'tell') {
      e.vx *= 0.9;
      e.vy *= 0.9;
      if (e.t > 0.5) {
        e.state = 'charge';
        e.t = 0;
        const speed = 700 + wave * 10;
        e.vx = e.chargeDir.x * speed;
        e.vy = e.chargeDir.y * speed;
      }
    } else if (e.state === 'charge') {
      if (e.t > 0.45) {
        e.state = 'rest';
        e.t = 0;
        e.vx *= 0.15;
        e.vy *= 0.15;
      }
    } else {
      e.vx *= Math.pow(0.1, dt);
      e.vy *= Math.pow(0.1, dt);
      if (e.t > 0.55) {
        e.state = 'approach';
        e.t = 0;
      }
    }
  } else if (e.type === 'spark') {
    const tx = nx * e.baseSpeed + Math.sin(e.t * 8 + e.phase) * 40;
    const ty = ny * e.baseSpeed + Math.cos(e.t * 8 + e.phase) * 40;
    e.vx += (tx - e.vx) * Math.min(1, 3 * dt);
    e.vy += (ty - e.vy) * Math.min(1, 3 * dt);
  } else if (e.type === 'spinner') {
    const orbit = 210;
    const cx = (ARENA.x + ARENA.w / 2 + Math.cos(e.t * 0.5 + e.phase) * 240) - e.x;
    const cy = (ARENA.y + ARENA.h / 2 + Math.sin(e.t * 0.7 + e.phase) * 150) - e.y;
    const norm = Math.hypot(cx, cy) || 1;
    const tx = (cx / norm) * e.baseSpeed + nx * 20;
    const ty = (cy / norm) * e.baseSpeed + ny * 20;
    e.vx += (tx - e.vx) * Math.min(1, 2.2 * dt);
    e.vy += (ty - e.vy) * Math.min(1, 2.2 * dt);
    e.angle += dt * 1.8 * e.spin;
    e.fireTimer -= dt;
    if (e.fireTimer <= 0 && dist < orbit + 320) {
      e.fireTimer = Math.max(1.6, 3.1 - wave * 0.07);
      const count = 8;
      const speed = 170 + wave * 6;
      for (let i = 0; i < count; i += 1) {
        const a = e.angle + (i / count) * Math.PI * 2;
        emit(e.x, e.y, Math.cos(a) * speed, Math.sin(a) * speed, { color: COLORS.violet, r: 6 });
      }
    }
  } else if (e.type === 'boss') {
    // The Prism Heart holds the middle of the arena and drifts toward the player from there,
    // so the fight always reads as a duel for the centre.
    const cx = ARENA.x + ARENA.w / 2;
    const cy = ARENA.y + ARENA.h * 0.34;
    const tx = (cx - e.x) * 0.55 + nx * 34;
    const ty = (cy - e.y) * 0.55 + ny * 34;
    e.vx += (tx - e.vx) * Math.min(1, 1.3 * dt);
    e.vy += (ty - e.vy) * Math.min(1, 1.3 * dt);
    e.angle += dt * 0.7;
    e.fireTimer -= dt;
    if (e.fireTimer <= 0) {
      e.fireTimer = 2.15;
      const count = 12;
      const speed = 160 + wave * 5;
      for (let i = 0; i < count; i += 1) {
        const a = e.angle + (i / count) * Math.PI * 2;
        emit(e.x + Math.cos(a) * e.r * 0.7, e.y + Math.sin(a) * e.r * 0.7, Math.cos(a) * speed, Math.sin(a) * speed, { color: COLORS.cyan, r: 7 });
      }
    }
    e.summonTimer -= dt;
    if (e.summonTimer <= 0) {
      e.summonTimer = 6.5;
      for (let i = 0; i < 2; i += 1) {
        const a = Math.random() * Math.PI * 2;
        spawnAdd('drifter', e.x + Math.cos(a) * 90, e.y + Math.sin(a) * 90);
      }
    }
  }

  e.x += e.vx * dt;
  e.y += e.vy * dt;

  // Keep every enemy inside the arena; a charging shard bounces off a wall instead of leaving.
  const pad = e.r;
  if (e.x < ARENA.x + pad) {
    e.x = ARENA.x + pad;
    e.vx = Math.abs(e.vx) * (e.state === 'charge' ? 0.8 : 0);
  } else if (e.x > ARENA.x + ARENA.w - pad) {
    e.x = ARENA.x + ARENA.w - pad;
    e.vx = -Math.abs(e.vx) * (e.state === 'charge' ? 0.8 : 0);
  }
  if (e.y < ARENA.y + pad) {
    e.y = ARENA.y + pad;
    e.vy = Math.abs(e.vy) * (e.state === 'charge' ? 0.8 : 0);
  } else if (e.y > ARENA.y + ARENA.h - pad) {
    e.y = ARENA.y + ARENA.h - pad;
    e.vy = -Math.abs(e.vy) * (e.state === 'charge' ? 0.8 : 0);
  }
  e.angle += dt * (e.type === 'spinner' ? 1.6 : 0.5) * (e.type === 'boss' ? 0 : 1);
}

/** A pool of bullets aimed by the player: nearest target, with a little lead. */
export function aimAt(enemies, x, y, speed, range) {
  let best = null;
  let bestDist = range * range;
  for (const e of enemies) {
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  if (!best) return null;
  const dist = Math.sqrt(bestDist);
  const lead = dist / speed;
  const tx = best.x + best.vx * lead;
  const ty = best.y + best.vy * lead;
  const dx = tx - x;
  const dy = ty - y;
  const n = Math.hypot(dx, dy) || 1;
  return { x: dx / n, y: dy / n, target: best };
}

export function bounds() {
  return { x: ARENA.x, y: ARENA.y, w: ARENA.w, h: ARENA.h };
}

export { VIEW_W, VIEW_H };

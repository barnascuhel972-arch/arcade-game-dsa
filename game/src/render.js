// The painter. It draws the arena, every entity, the HUD and the title / pause / game-over screens
// in a fixed 1200x750 play space, letterboxed into whatever window the page gets. All art is
// canvas paths and text: no images, no fonts, no external files.

import { ARENA, COLORS, FONT, FONT_DISPLAY, PLAYER, SCORE, VIEW_H, VIEW_W } from './config.js';

const TAU = Math.PI * 2;

function pad(value, width) {
  return String(Math.max(0, Math.floor(value))).padStart(width, '0');
}

function poly(ctx, x, y, r, sides, rotation = 0) {
  ctx.beginPath();
  for (let i = 0; i < sides; i += 1) {
    const a = rotation + (i / sides) * TAU;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function glow(ctx, color, blur) {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
}

function noGlow(ctx) {
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
}

function text(ctx, value, x, y, opts = {}) {
  const size = opts.size ?? 16;
  const weight = opts.weight ?? 600;
  const family = opts.family ?? FONT;
  ctx.save();
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textAlign = opts.align ?? 'left';
  ctx.textBaseline = opts.baseline ?? 'alphabetic';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${opts.tracking ?? 0}px`;
  if (opts.glow) glow(ctx, opts.glow, opts.glowBlur ?? 12);
  ctx.fillStyle = opts.color ?? COLORS.ink;
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  ctx.fillText(value, x, y);
  ctx.restore();
}

function bar(ctx, x, y, w, h, ratio, color, track = 'rgba(120,200,220,0.16)') {
  ctx.save();
  ctx.fillStyle = track;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, ratio)), h);
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const stars = [];
  for (let i = 0; i < 110; i += 1) {
    stars.push({
      x: Math.random() * VIEW_W,
      y: Math.random() * VIEW_H,
      r: Math.random() * 1.6 + 0.4,
      tw: Math.random() * TAU,
      depth: 0.3 + Math.random() * 0.7,
    });
  }
  let scale = 1;
  let ox = 0;
  let oy = 0;
  let dpr = 1;
  let bgCanvas = null;
  const glowCache = new Map();

  /** One soft radial sprite per colour, reused for every entity's halo. Drawing a small image is
   * far cheaper than a shadow blur per shape, which keeps the frame steady on weak GPUs. */
  function glowSprite(color) {
    let sprite = glowCache.get(color);
    if (sprite) return sprite;
    sprite = document.createElement('canvas');
    sprite.width = 128;
    sprite.height = 128;
    const g = sprite.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, color);
    grad.addColorStop(0.35, `${color}66`);
    grad.addColorStop(1, `${color}00`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    glowCache.set(color, sprite);
    return sprite;
  }

  function halo(x, y, radius, color, alpha = 0.55) {
    const sprite = glowSprite(color);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  function buildBackground() {
    const layer = document.createElement('canvas');
    layer.width = VIEW_W;
    layer.height = VIEW_H;
    const g = layer.getContext('2d');
    g.fillStyle = COLORS.bg;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    const g1 = g.createRadialGradient(VIEW_W * 0.7, 180, 10, VIEW_W * 0.7, 180, 620);
    g1.addColorStop(0, 'rgba(46,110,140,0.2)');
    g1.addColorStop(0.55, 'rgba(24,60,90,0.09)');
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = g1;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    const g2 = g.createRadialGradient(180, VIEW_H * 0.9, 10, 180, VIEW_H * 0.9, 520);
    g2.addColorStop(0, 'rgba(120,40,110,0.16)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = g2;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.strokeStyle = 'rgba(90,190,210,0.10)';
    g.lineWidth = 1;
    for (let x = ARENA.x; x <= ARENA.x + ARENA.w; x += 64) {
      g.beginPath();
      g.moveTo(x, ARENA.y);
      g.lineTo(x, ARENA.y + ARENA.h);
      g.stroke();
    }
    for (let y = ARENA.y; y <= ARENA.y + ARENA.h; y += 64) {
      g.beginPath();
      g.moveTo(ARENA.x, y);
      g.lineTo(ARENA.x + ARENA.w, y);
      g.stroke();
    }
    const vignette = g.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.34, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.72);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.34)');
    g.fillStyle = vignette;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    bgCanvas = layer;
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = canvas.clientWidth || window.innerWidth;
    const cssH = canvas.clientHeight || window.innerHeight;
    const pw = Math.max(320, Math.round(cssW * dpr));
    const ph = Math.max(240, Math.round(cssH * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    scale = Math.min(cssW / VIEW_W, cssH / VIEW_H);
    ox = (cssW - VIEW_W * scale) / 2;
    oy = (cssH - VIEW_H * scale) / 2;
    buildBackground();
  }

  function begin(shake = 0) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COLORS.bgDeep;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
    if (shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }
    ctx.save();
  }

  function drawBackground(t, shake = 0) {
    ctx.fillStyle = COLORS.bgDeep;
    ctx.fillRect(-60, -60, VIEW_W + 120, VIEW_H + 120);
    if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const star of stars) {
      const drift = (t * 6 * star.depth) % (VIEW_H + 20);
      const y = (star.y + drift) % (VIEW_H + 20);
      const a = 0.3 + 0.36 * (0.5 + 0.5 * Math.sin(t * 1.3 + star.tw));
      ctx.globalAlpha = a * star.depth;
      ctx.fillStyle = '#9fd8e8';
      ctx.fillRect(star.x, y, star.r, star.r);
    }
    ctx.restore();

    if (shake > 0.1) {
      ctx.fillStyle = `rgba(255,60,90,${Math.min(0.06, shake * 0.004)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  function drawArena(t) {
    ctx.save();
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(90,220,255,0.07)';
    ctx.strokeRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
    ctx.strokeStyle = 'rgba(110,230,220,0.42)';
    ctx.lineWidth = 2;
    ctx.strokeRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
    ctx.strokeStyle = 'rgba(150,255,235,0.55)';
    ctx.lineWidth = 3;
    const corner = 26;
    for (const [cx, cy, sx, sy] of [
      [ARENA.x, ARENA.y, 1, 1],
      [ARENA.x + ARENA.w, ARENA.y, -1, 1],
      [ARENA.x, ARENA.y + ARENA.h, 1, -1],
      [ARENA.x + ARENA.w, ARENA.y + ARENA.h, -1, -1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * corner, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * corner);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlayer(state, t) {
    const p = state.player;
    ctx.save();
    // dash afterimages
    for (const trail of p.trail) {
      const a = Math.max(0, trail.life / 0.3);
      ctx.globalAlpha = a * 0.35;
      ctx.strokeStyle = COLORS.cyan;
      ctx.lineWidth = 2;
      poly(ctx, trail.x, trail.y, 10 + 8 * (1 - a), 4, Math.PI / 4);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const blink = p.iframes > 0 && Math.floor(t * 22) % 2 === 0;
    if (!blink) {
      const angle = Math.atan2(p.facing.y, p.facing.x);
      halo(p.x, p.y, 58, COLORS.mint, 0.7);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(angle + Math.PI / 2);
      ctx.fillStyle = 'rgba(120,255,210,0.20)';
      poly(ctx, 0, 0, PLAYER.radius + 4, 4, Math.PI / 4);
      ctx.fill();
      ctx.strokeStyle = p.dashing > 0 ? COLORS.white : COLORS.mint;
      ctx.lineWidth = 3.4;
      poly(ctx, 0, 0, PLAYER.radius + 4, 4, Math.PI / 4);
      ctx.stroke();
      noGlow(ctx);
      // nose
      ctx.fillStyle = COLORS.white;
      ctx.beginPath();
      ctx.moveTo(0, -PLAYER.radius - 9);
      ctx.lineTo(6, -2);
      ctx.lineTo(-6, -2);
      ctx.closePath();
      ctx.fill();
      // engine spark
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = COLORS.cyan;
      ctx.fillRect(-2.5, 6, 5, 6 + Math.random() * 4);
      ctx.restore();
    }

    // dash cooldown ring
    const ready = 1 - Math.max(0, p.dashCooldown) / PLAYER.dashCooldown;
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = ready >= 1 ? 'rgba(140,255,220,0.55)' : 'rgba(90,140,160,0.35)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius + 13, -Math.PI / 2, -Math.PI / 2 + TAU * ready);
    ctx.stroke();

    if (p.nova >= PLAYER.novaMax) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 6);
      ctx.strokeStyle = `rgba(255,209,102,${0.35 + pulse * 0.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 19 + pulse * 3, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEnemy(e, state, t) {
    const alpha = e.type === 'spark' ? 0.95 : 1;
    halo(e.x, e.y, e.r * (e.type === 'boss' ? 2.2 : 1.9), e.color, e.type === 'boss' ? 0.4 : 0.45);
    const speed = Math.hypot(e.vx, e.vy);
    if (speed > 40) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = e.color;
      ctx.lineWidth = Math.max(1.5, e.r * 0.16);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x - (e.vx / speed) * Math.min(46, speed * 0.16), e.y - (e.vy / speed) * Math.min(46, speed * 0.16));
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle);
    if (e.type === 'drifter') {
      ctx.fillStyle = `${e.color}26`;
      poly(ctx, 0, 0, e.r, 3, 0);
      ctx.fill();
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 3;
      poly(ctx, 0, 0, e.r, 3, 0);
      ctx.stroke();
      ctx.fillStyle = e.color;
      ctx.fillRect(-2, -2, 4, 4);
    } else if (e.type === 'wisp') {
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(-e.r * 0.72, -e.r * 0.72, e.r * 1.44, e.r * 1.44);
      ctx.fillStyle = `${e.color}26`;
      ctx.fillRect(-e.r * 0.72, -e.r * 0.72, e.r * 1.44, e.r * 1.44);
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(0, 0, e.r * 0.3, 0, TAU);
      ctx.fill();
    } else if (e.type === 'shard') {
      ctx.fillStyle = `${e.color}26`;
      poly(ctx, 0, 0, e.r, 4, 0);
      ctx.fill();
      ctx.strokeStyle = e.state === 'tell' ? '#ffffff' : e.color;
      ctx.lineWidth = 2.4;
      poly(ctx, 0, 0, e.r, 4, 0);
      ctx.stroke();
      if (e.state === 'tell') {
        ctx.strokeStyle = 'rgba(255,94,210,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(e.chargeDir.x * 460, e.chargeDir.y * 460);
        ctx.stroke();
      }
    } else if (e.type === 'spark') {
      ctx.fillStyle = e.color;
      poly(ctx, 0, 0, e.r, 3, 0);
      ctx.fill();
    } else if (e.type === 'spinner') {
      ctx.fillStyle = `${e.color}26`;
      poly(ctx, 0, 0, e.r, 6, 0);
      ctx.fill();
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 2.2;
      poly(ctx, 0, 0, e.r, 6, 0);
      ctx.stroke();
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
        ctx.lineTo(Math.cos(a) * (e.r - 2), Math.sin(a) * (e.r - 2));
        ctx.stroke();
      }
    } else if (e.type === 'boss') {
      ctx.fillStyle = `${e.color}22`;
      poly(ctx, 0, 0, e.r, 6, 0);
      ctx.fill();
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 3;
      poly(ctx, 0, 0, e.r, 6, 0);
      ctx.stroke();
      ctx.lineWidth = 1.6;
      poly(ctx, 0, 0, e.r * 0.66, 6, e.angle);
      ctx.stroke();
      poly(ctx, 0, 0, e.r * 0.34, 3, -e.angle * 1.7);
      ctx.stroke();
      const pulse = 0.55 + 0.45 * Math.sin(t * 4);
      ctx.fillStyle = `rgba(92,230,255,${0.25 + pulse * 0.4})`;
      ctx.beginPath();
      ctx.arc(0, 0, e.r * 0.24 + pulse * 3, 0, TAU);
      ctx.fill();
    }

    if (e.flash > 0) {
      ctx.globalAlpha = Math.min(0.8, e.flash);
      ctx.fillStyle = '#ffffff';
      poly(ctx, 0, 0, e.r + 1, 6, 0);
      ctx.fill();
    }
    ctx.restore();

    if (e.type === 'boss') {
      ctx.save();
      ctx.strokeStyle = 'rgba(92,230,255,0.35)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 12 + Math.sin(t * 3) * 3, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBullets(state) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of state.shots) {
      const n = Math.hypot(b.vx, b.vy) || 1;
      ctx.strokeStyle = COLORS.cyan;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - (b.vx / n) * 15, b.y - (b.vy / n) * 15);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(b.x - 1.5, b.y - 1.5, 3, 3);
    }
    for (const b of state.hostiles) {
      halo(b.x, b.y, b.r * 3.4, b.color, 0.35);
      ctx.globalAlpha = 1;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.36, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPickups(state, t) {
    for (const p of state.pickups) {
      halo(p.x, p.y, 22, p.kind === 'heart' ? COLORS.red : p.kind === 'charge' ? COLORS.amber : COLORS.cyan, 0.5);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * 2);
      const color = p.kind === 'heart' ? COLORS.red : p.kind === 'charge' ? COLORS.amber : COLORS.cyan;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      poly(ctx, 0, 0, 9 + Math.sin(t * 6 + p.t) * 1.5, 4, 0);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.8;
      ctx.fillRect(-2.5, -2.5, 5, 5);
      ctx.restore();
    }
  }

  function drawShockwaves(state) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of state.shockwaves) {
      const k = 1 - s.life / s.maxLife;
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife) * 0.7;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = Math.max(1, s.width * (1 - k));
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius * k, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTexts(state) {
    for (const item of state.texts) {
      const a = Math.max(0, item.life / item.maxLife);
      text(ctx, item.value, item.x, item.y, {
        size: item.size,
        weight: 700,
        align: 'center',
        color: item.color,
        alpha: a,
        glow: item.color,
        glowBlur: 8,
      });
    }
  }

  function drawHUD(state, opts) {
    const s = state.score;
    ctx.save();
    // top scrim
    const scrim = ctx.createLinearGradient(0, 0, 0, 118);
    scrim.addColorStop(0, 'rgba(1,4,10,0.94)');
    scrim.addColorStop(1, 'rgba(1,4,10,0)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, VIEW_W, 118);

    text(ctx, 'SCORE', 52, 32, { size: 13, weight: 700, color: COLORS.dim, tracking: 4 });
    text(ctx, pad(s.score, 7), 50, 80, { size: 46, weight: 700, color: COLORS.ink, glow: 'rgba(120,255,220,0.55)', glowBlur: 16 });

    text(ctx, 'WAVE', VIEW_W / 2, 32, { size: 13, weight: 700, color: COLORS.dim, align: 'center', tracking: 5 });
    text(ctx, pad(state.wave, 2), VIEW_W / 2, 82, { size: 48, weight: 700, color: COLORS.cyan, align: 'center', glow: 'rgba(92,230,255,0.6)', glowBlur: 18 });

    const right = VIEW_W - 52;
    text(ctx, 'LIVES', right, 32, { size: 13, weight: 700, color: COLORS.dim, align: 'right', tracking: 4 });
    for (let i = 0; i < PLAYER.lives; i += 1) {
      const x = right - i * 34 - 14;
      const alive = i < state.player.hp;
      ctx.save();
      ctx.translate(x, 62);
      if (alive) glow(ctx, COLORS.mint, 12);
      ctx.strokeStyle = alive ? COLORS.mint : 'rgba(110,140,150,0.3)';
      ctx.lineWidth = 2.2;
      poly(ctx, 0, 0, 14, 4, Math.PI / 4);
      if (alive) {
        ctx.fillStyle = 'rgba(120,255,210,0.22)';
        ctx.fill();
      }
      ctx.stroke();
      ctx.restore();
    }
    text(ctx, `BEST ${pad(opts.best ?? 0, 7)}`, right, 96, { size: 13, weight: 600, color: COLORS.dim, align: 'right', tracking: 2 });

    // boss bar
    const boss = state.enemies.find((e) => e.type === 'boss');
    if (boss) {
      const w = 420;
      const x = (VIEW_W - w) / 2;
      text(ctx, 'PRISM HEART', VIEW_W / 2, 118, { size: 12, weight: 700, color: COLORS.cyan, align: 'center', tracking: 4 });
      bar(ctx, x, 126, w, 8, boss.hp / boss.maxHp, COLORS.cyan, 'rgba(60,140,170,0.25)');
      ctx.strokeStyle = 'rgba(92,230,255,0.4)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, 126, w, 8);
    }

    // combo, bottom left
    if (s.combo > 0) {
      const mult = s.multiplier();
      const color = mult >= 6 ? COLORS.magenta : mult >= 4 ? COLORS.amber : COLORS.lime;
      text(ctx, `x${mult}`, 56, VIEW_H - 54, { size: 40, weight: 700, color, glow: color, glowBlur: 14 });
      text(ctx, `${s.combo} HIT COMBO`, 118, VIEW_H - 58, { size: 14, weight: 700, color: COLORS.dim, tracking: 2 });
      bar(ctx, 56, VIEW_H - 44, 180, 4, s.comboTimer / SCORE.comboWindow, color, 'rgba(140,160,170,0.15)');
    }

    // nova meter, bottom centre
    const nx = VIEW_W / 2 - 130;
    const ny = VIEW_H - 46;
    const ratio = Math.min(1, state.player.nova / PLAYER.novaMax);
    text(ctx, 'NOVA', nx, ny - 8, { size: 12, weight: 700, color: ratio >= 1 ? COLORS.amber : COLORS.dim, tracking: 4 });
    bar(ctx, nx + 54, ny - 14, 206, 8, ratio, ratio >= 1 ? COLORS.amber : COLORS.blue, 'rgba(80,110,140,0.22)');
    if (ratio >= 1) text(ctx, 'E / RIGHT-CLICK', nx + 266, ny - 8, { size: 11, weight: 700, color: COLORS.amber, tracking: 1 });

    // control hint fades out after the first half minute of a run
    const hint = Math.max(0, Math.min(1, (opts.hintTimer ?? 0) / 1.5));
    if (hint > 0) {
      text(ctx, 'WASD / ARROWS / MOUSE  ·  AUTO-FIRE  ·  SPACE DASH  ·  E NOVA', VIEW_W - 52, VIEW_H - 22, {
        size: 12,
        weight: 600,
        color: COLORS.dim,
        align: 'right',
        tracking: 1.5,
        alpha: hint * 0.9,
      });
    }
    ctx.restore();
  }

  function drawBanner(state) {
    const banner = state.banner;
    if (!banner || banner.timer <= 0) return;
    const a = Math.min(1, banner.timer * 2.4) * Math.min(1, (banner.max - banner.timer) * 4 + 0.2);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    text(ctx, banner.title, VIEW_W / 2, VIEW_H * 0.44, {
      size: 64,
      weight: 700,
      color: banner.color ?? COLORS.ink,
      align: 'center',
      family: FONT_DISPLAY,
      glow: banner.color ?? COLORS.mint,
      glowBlur: 26,
    });
    text(ctx, banner.sub, VIEW_W / 2, VIEW_H * 0.44 + 40, {
      size: 18,
      weight: 700,
      color: COLORS.dim,
      align: 'center',
      tracking: 6,
    });
    ctx.restore();
  }

  function drawTitle(state, opts) {
    const t = opts.time;
    ctx.save();
    ctx.fillStyle = 'rgba(2,5,10,0.68)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // decorative orbit rings behind the logo
    ctx.save();
    ctx.translate(VIEW_W / 2, 292);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i += 1) {
      const r = 190 + i * 62;
      ctx.strokeStyle = `rgba(92,230,255,${0.1 - i * 0.02})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r, t * (0.1 + i * 0.03), t * (0.1 + i * 0.03) + Math.PI * 1.3);
      ctx.stroke();
    }
    for (let i = 0; i < 7; i += 1) {
      const a = t * 0.4 + (i / 7) * TAU;
      const r = 190 + (i % 3) * 62;
      ctx.fillStyle = 'rgba(140,255,220,0.5)';
      ctx.fillRect(Math.cos(a) * r, Math.sin(a) * r, 3, 3);
    }
    ctx.restore();

    const grad = ctx.createLinearGradient(VIEW_W / 2 - 300, 0, VIEW_W / 2 + 300, 0);
    grad.addColorStop(0, COLORS.cyan);
    grad.addColorStop(0.5, COLORS.mint);
    grad.addColorStop(1, COLORS.magenta);
    ctx.save();
    glow(ctx, 'rgba(120,255,220,0.5)', 30);
    ctx.font = `700 112px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '6px';
    ctx.fillStyle = grad;
    ctx.fillText('LUMENFALL', VIEW_W / 2, 300);
    ctx.restore();

    text(ctx, 'A NEON ARENA SURVIVAL', VIEW_W / 2, 344, { size: 17, weight: 700, color: COLORS.dim, align: 'center', tracking: 8 });

    const blink = Math.floor(t * 2) % 2 === 0 ? 1 : 0.35;
    text(ctx, 'PRESS SPACE OR CLICK TO START', VIEW_W / 2, 432, {
      size: 26,
      weight: 700,
      color: COLORS.ink,
      align: 'center',
      tracking: 3,
      alpha: blink,
      glow: 'rgba(140,255,220,0.7)',
      glowBlur: 16,
    });

    const rows = [
      ['MOVE', 'WASD / ARROWS / MOUSE'],
      ['FIRE', 'AUTOMATIC — AIM IS ALWAYS THE NEAREST THREAT'],
      ['DASH', 'SPACE / LEFT-CLICK — CUTS ENEMIES, 1.5x SCORE'],
      ['NOVA', 'E / RIGHT-CLICK — SPEND A FULL METER TO CLEAR THE ROOM'],
    ];
    rows.forEach((row, i) => {
      const y = 512 + i * 30;
      text(ctx, row[0], VIEW_W / 2 - 300, y, { size: 14, weight: 700, color: COLORS.cyan, tracking: 4 });
      text(ctx, row[1], VIEW_W / 2 - 218, y, { size: 14, weight: 600, color: 'rgba(216,255,240,0.78)' });
    });

    text(ctx, `BEST ${pad(opts.best ?? 0, 7)}`, VIEW_W / 2, 664, { size: 16, weight: 700, color: COLORS.amber, align: 'center', tracking: 3 });
    text(ctx, 'BUILT BY AN AI AGENT FOR MAKE.FUN', VIEW_W / 2, 710, { size: 11, weight: 600, color: 'rgba(110,144,162,0.8)', align: 'center', tracking: 3 });
    ctx.restore();
  }

  function drawPaused(state, opts) {
    ctx.save();
    ctx.fillStyle = 'rgba(2,5,10,0.66)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, 'PAUSED', VIEW_W / 2, VIEW_H / 2 - 10, { size: 72, weight: 700, family: FONT_DISPLAY, color: COLORS.ink, align: 'center', glow: COLORS.cyan, glowBlur: 22 });
    text(ctx, 'P / ESC TO RESUME', VIEW_W / 2, VIEW_H / 2 + 44, { size: 16, weight: 700, color: COLORS.dim, align: 'center', tracking: 4 });
    ctx.restore();
  }

  function drawGameOver(state, opts) {
    const t = opts.time;
    ctx.save();
    ctx.fillStyle = 'rgba(3,4,10,0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const grad = ctx.createLinearGradient(0, 120, 0, 260);
    grad.addColorStop(0, COLORS.magenta);
    grad.addColorStop(1, COLORS.red);
    ctx.save();
    glow(ctx, 'rgba(255,80,150,0.55)', 30);
    ctx.font = `700 92px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = grad;
    ctx.fillText('GAME OVER', VIEW_W / 2, 232);
    ctx.restore();

    text(ctx, 'FINAL SCORE', VIEW_W / 2, 306, { size: 15, weight: 700, color: COLORS.dim, align: 'center', tracking: 7 });
    text(ctx, pad(state.score.score, 7), VIEW_W / 2, 392, { size: 86, weight: 700, color: COLORS.ink, align: 'center', glow: 'rgba(140,255,220,0.55)', glowBlur: 24 });

    const stats = [
      ['WAVE', String(state.wave)],
      ['KILLS', String(state.score.kills)],
      ['BEST COMBO', String(state.score.bestCombo)],
      ['GRAZES', String(state.score.grazes)],
    ];
    const startX = VIEW_W / 2 - 360;
    stats.forEach((stat, i) => {
      const x = startX + i * 180;
      text(ctx, stat[0], x, 462, { size: 12, weight: 700, color: COLORS.dim, align: 'center', tracking: 4 });
      text(ctx, stat[1], x, 496, { size: 30, weight: 700, color: COLORS.ink, align: 'center' });
    });

    if (opts.newBest) {
      text(ctx, 'NEW BEST', VIEW_W / 2, 548, { size: 18, weight: 700, color: COLORS.amber, align: 'center', tracking: 6, glow: COLORS.amber, glowBlur: 14 });
    } else {
      text(ctx, `BEST ${pad(opts.best ?? 0, 7)}`, VIEW_W / 2, 548, { size: 15, weight: 700, color: COLORS.dim, align: 'center', tracking: 3 });
    }

    const blink = Math.floor(t * 2) % 2 === 0 ? 1 : 0.4;
    text(ctx, 'PRESS SPACE OR CLICK TO PLAY AGAIN', VIEW_W / 2, 612, { size: 24, weight: 700, color: COLORS.ink, align: 'center', tracking: 2, alpha: blink, glow: 'rgba(140,255,220,0.6)', glowBlur: 14 });
    text(ctx, 'R ALSO RESTARTS INSTANTLY', VIEW_W / 2, 646, { size: 12, weight: 600, color: COLORS.dim, align: 'center', tracking: 3 });
    ctx.restore();
  }

  return {
    resize,
    begin,
    end() {
      ctx.restore();
    },
    drawBackground,
    drawArena,
    drawWorld(state, opts) {
      const target = state.aimTarget;
      if (target && !target.dead && state.player.hp > 0) {
        ctx.save();
        ctx.globalAlpha = 0.16;
        ctx.strokeStyle = COLORS.cyan;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([10, 12]);
        ctx.beginPath();
        ctx.moveTo(state.player.x, state.player.y);
        ctx.lineTo(target.x, target.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i += 1) {
          const a = opts.time * 1.8 + (i / 4) * TAU;
          const r = target.r + 12;
          ctx.beginPath();
          ctx.moveTo(target.x + Math.cos(a) * r, target.y + Math.sin(a) * r);
          ctx.lineTo(target.x + Math.cos(a) * (r + 9), target.y + Math.sin(a) * (r + 9));
          ctx.stroke();
        }
        ctx.restore();
      }
      for (const e of state.enemies) drawEnemy(e, state, opts.time);
      drawPickups(state, opts.time);
      drawBullets(state);
      drawShockwaves(state);
      if (state.player.hp > 0) drawPlayer(state, opts.time);
      state.particles.draw(ctx);
      drawTexts(state);
    },
    drawHUD,
    drawBanner,
    drawTitle,
    drawPaused,
    drawGameOver,
    clear() {
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    },
  };
}

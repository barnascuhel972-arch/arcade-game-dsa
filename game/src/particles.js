// A small particle pool for sparks, trails, debris and shock rings. Every particle is a point with
// a velocity, drag and fade; drawing is additive so the neon layers build up into glow.

const MAX_PARTICLES = 700;

export function createParticles() {
  const items = [];
  return {
    get count() {
      return items.length;
    },
    spawn(x, y, vx, vy, life, size, color, kind = 'dot') {
      if (items.length >= MAX_PARTICLES) items.shift();
      items.push({ x, y, vx, vy, life, maxLife: life, size, color, kind });
    },
    burst(x, y, color, count, speed = 260, life = 0.6, size = 3.2) {
      const n = Math.min(count, MAX_PARTICLES - items.length);
      for (let i = 0; i < n; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const v = speed * (0.25 + Math.random() * 0.95);
        this.spawn(x, y, Math.cos(angle) * v, Math.sin(angle) * v, life * (0.5 + Math.random()), size * (0.5 + Math.random()), color);
      }
    },
    line(x, y, vx, vy, color, life = 0.35) {
      this.spawn(x, y, vx, vy, life, 2.4, color, 'line');
    },
    update(dt) {
      for (let i = items.length - 1; i >= 0; i -= 1) {
        const p = items[i];
        p.life -= dt;
        if (p.life <= 0) {
          items.splice(i, 1);
          continue;
        }
        const drag = Math.pow(0.02, dt);
        p.vx *= drag;
        p.vy *= drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    },
    draw(ctx) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of items) {
        const t = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = t * 0.9;
        ctx.fillStyle = p.color;
        if (p.kind === 'line') {
          const len = Math.min(16, Math.hypot(p.vx, p.vy) * 0.03);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * t;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - (p.vx / (Math.hypot(p.vx, p.vy) || 1)) * len, p.y - (p.vy / (Math.hypot(p.vx, p.vy) || 1)) * len);
          ctx.stroke();
        } else {
          const size = p.size * (0.4 + t * 0.6);
          ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
        }
      }
      ctx.restore();
    },
    clear() {
      items.length = 0;
    },
  };
}

// Attract-mode pilot. It plays through the same input snapshot a person does (movement axes plus
// dash and nova buttons), so a demo run is a real run: real bullets, real collisions, real score.
// It keeps its distance, slides around threats and spends dashes and novas when the arena is busy.

import { ARENA, PLAYER } from './config.js';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function createAutopilot() {
  return {
    plan(state) {
      const player = state.player;
      const enemies = state.enemies;
      const threats = state.hostiles;
      let dx = 0;
      let dy = 0;

      // The nearest enemy is the thing to orbit; the rest are obstacles.
      let nearest = null;
      let nearestDist = Infinity;
      for (const enemy of enemies) {
        const d = Math.hypot(enemy.x - player.x, enemy.y - player.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = enemy;
        }
      }

      if (nearest) {
        const ax = (nearest.x - player.x) / (nearestDist || 1);
        const ay = (nearest.y - player.y) / (nearestDist || 1);
        if (nearestDist > 330) {
          dx += ax * 0.8;
          dy += ay * 0.8;
        } else if (nearestDist < 185) {
          dx -= ax * 1.2;
          dy -= ay * 1.2;
        } else {
          // Strafe around it, which also spreads enemy fire.
          dx += -ay * 0.9;
          dy += ax * 0.9;
        }
      }

      for (const enemy of enemies) {
        const ex = player.x - enemy.x;
        const ey = player.y - enemy.y;
        const d = Math.hypot(ex, ey) || 1;
        const reach = enemy.type === 'boss' ? 200 : 150;
        if (d < reach) {
          const w = (1 - d / reach) * (enemy.type === 'boss' ? 2.4 : 1.6);
          dx += (ex / d) * w;
          dy += (ey / d) * w;
        }
      }

      let bulletDanger = 0;
      for (const bullet of threats) {
        const bx = player.x - bullet.x;
        const by = player.y - bullet.y;
        const d = Math.hypot(bx, by) || 1;
        if (d < 135) {
          // Step away from the bullet's path plus a little sideways slide.
          const w = Math.pow(1 - d / 135, 2) * 3.4;
          dx += (bx / d) * w - (bullet.vy / 300) * 0.25;
          dy += (by / d) * w + (bullet.vx / 300) * 0.25;
          bulletDanger = Math.max(bulletDanger, 1 - d / 135);
        }
      }

      // Stay off the walls: the corners are where a charge pattern traps you.
      const margin = 110;
      if (player.x < ARENA.x + margin) dx += (ARENA.x + margin - player.x) / margin;
      if (player.x > ARENA.x + ARENA.w - margin) dx -= (player.x - (ARENA.x + ARENA.w - margin)) / margin;
      if (player.y < ARENA.y + margin) dy += (ARENA.y + margin - player.y) / margin;
      if (player.y > ARENA.y + ARENA.h - margin) dy -= (player.y - (ARENA.y + ARENA.h - margin)) / margin;

      const length = Math.hypot(dx, dy);
      if (length > 0.001) {
        dx = clamp(dx / length, -1, 1);
        dy = clamp(dy / length, -1, 1);
      }

      const closeEnemy = nearest && nearestDist < 105;
      const crowded = enemies.filter((enemy) => Math.hypot(enemy.x - player.x, enemy.y - player.y) < PLAYER.novaRadius).length;
      const dash = (closeEnemy || bulletDanger > 0.62) && player.dashCooldown <= 0.02;
      const nova = player.nova >= PLAYER.novaMax && (crowded >= 2 || player.hp <= 1 || bulletDanger > 0.8);

      return { ax: dx, ay: dy, dash, nova };
    },
  };
}

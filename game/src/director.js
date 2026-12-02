// The wave composer: what spawns, in which order and how fast. Wave 1 is only drifters; each new
// wave introduces one enemy idea before mixing them, and every fifth wave is the Prism Heart boss.

export function composeWave(wave, rng) {
  const queue = [];
  const add = (type, delay = 0.6) => queue.push({ type, delay });

  if (wave % 5 === 0) {
    add('boss', 0.8);
    for (let i = 0; i < 6; i += 1) add(i % 2 === 0 ? 'drifter' : 'wisp', 0.85);
    return queue;
  }

  const total = Math.min(34, 8 + Math.round(wave * 2.4));
  const pool = [['drifter', 5]];
  if (wave >= 2) pool.push(['wisp', 3]);
  if (wave >= 3) pool.push(['shard', 3]);
  if (wave >= 4) pool.push(['spinner', 2]);
  if (wave >= 6) pool.push(['spark', 2]);

  const weight = pool.reduce((sum, [, w]) => sum + w, 0);
  for (let i = 0; i < total; i += 3) {
    // Wave 1..2 keep the very first spawns simple so the rule reads in the first ten seconds.
    let type = 'drifter';
    if (wave >= 3 || i > 2) {
      let roll = rng.range(0, weight);
      for (const [name, w] of pool) {
        roll -= w;
        if (roll <= 0) {
          type = name;
          break;
        }
      }
    }
    const gap = Math.max(0.5, 1.0 - wave * 0.02) + rng.range(0, 0.25);
    queue.push({ type, delay: i === 0 ? 0.35 : gap, burst: Math.min(3, total - i) });
  }
  return queue;
}

/** A readable name for the wave banner: the boss has its own, the rest count up. */
export function waveTitle(wave) {
  if (wave % 5 === 0) return { title: `WAVE ${wave}`, sub: 'PRISM HEART', boss: true };
  if (wave === 1) return { title: 'WAVE 1', sub: 'DRIFTERS INBOUND', boss: false };
  if (wave === 2) return { title: 'WAVE 2', sub: 'WISPS ONLINE', boss: false };
  if (wave === 3) return { title: 'WAVE 3', sub: 'SHARDS DETECTED', boss: false };
  if (wave === 4) return { title: 'WAVE 4', sub: 'SPINNERS UNSEALED', boss: false };
  return { title: `WAVE ${wave}`, sub: 'MIXED SWARM', boss: false };
}

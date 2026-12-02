// Score, combo and the risk multiplier. Kills build a combo that fades if you stop killing;
// dash kills and bullet grazes feed it faster, so playing close is worth more points.

import { SCORE } from './config.js';

export function createScoreboard() {
  return {
    score: 0,
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    kills: 0,
    grazes: 0,
    reset() {
      this.score = 0;
      this.combo = 0;
      this.comboTimer = 0;
      this.bestCombo = 0;
      this.kills = 0;
      this.grazes = 0;
    },
    multiplier() {
      return Math.min(SCORE.maxMultiplier, 1 + Math.floor(this.combo / SCORE.comboStep));
    },
    /** Returns the points awarded. */
    addKill(base, dashKill) {
      this.kills += 1;
      this.combo += dashKill ? 3 : 1;
      this.comboTimer = SCORE.comboWindow;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      const mult = this.multiplier();
      const bonus = dashKill ? SCORE.dashKillBonus : 1;
      const points = Math.round(base * mult * bonus);
      this.score += points;
      return points;
    },
    addPoints(points) {
      const gained = Math.round(points * this.multiplier());
      this.score += gained;
      return gained;
    },
    graze() {
      this.grazes += 1;
      this.combo += 1;
      this.comboTimer = SCORE.comboWindow;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      const points = this.addPoints(SCORE.grazePoints);
      return points;
    },
    tick(dt) {
      if (this.comboTimer > 0) {
        this.comboTimer = Math.max(0, this.comboTimer - dt);
        if (this.comboTimer === 0) this.combo = 0;
      }
    },
    breakCombo() {
      this.combo = 0;
      this.comboTimer = 0;
    },
  };
}

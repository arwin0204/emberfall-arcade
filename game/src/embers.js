// Ember spawning: what falls, how fast, and in what pattern. Waves escalate by
// shrinking the spawn gap, raising fall speed, and adding cinder bombs.
import { makeRandom } from './random.js';

export const EMBER_KINDS = {
  gold: { radius: 13, score: 10, color: '#ffb52e', glow: '#ff7a1a', label: 'ember' },
  frost: { radius: 10, score: 25, color: '#7fe7ff', glow: '#2fb7ff', label: 'frost ember' },
  bomb: { radius: 14, score: 0, color: '#ff4d4d', glow: '#8a0f0f', label: 'cinder bomb' },
};

export function waveConfig(wave) {
  return {
    interval: Math.max(0.34, 0.95 - wave * 0.07),
    speed: 165 + wave * 22,
    bombChance: Math.min(0.3, 0.06 + wave * 0.02),
    frostChance: Math.min(0.3, 0.1 + wave * 0.015),
    // Embers to catch before the wave is cleared.
    quota: 18 + wave * 4,
    // From wave 3, storms drop a burst of embers at once.
    stormEvery: wave >= 3 ? 7 : 999,
  };
}

export class Spawner {
  constructor(seed) {
    this.rng = makeRandom(seed);
    this.timer = 0.6;
    this.spawned = 0;
    this.sinceStorm = 0;
  }

  reset(seed) {
    this.rng = makeRandom(seed);
    this.timer = 0.6;
    this.spawned = 0;
    this.sinceStorm = 0;
  }

  // Returns new embers (possibly several) for this frame, or [].
  update(dt, wave, width) {
    const cfg = waveConfig(wave);
    this.timer -= dt;
    const out = [];
    if (this.timer > 0 || this.spawned >= cfg.quota) return out;
    this.sinceStorm += 1;
    if (this.sinceStorm >= cfg.stormEvery && this.spawned + 5 <= cfg.quota) {
      this.sinceStorm = 0;
      const cx = this.rng.range(140, width - 140);
      for (let i = 0; i < 5; i++) {
        out.push(this.makeEmber(cx + (i - 2) * 52, -20 - i * 26, wave, this.rollKind(cfg)));
      }
      this.spawned += 5;
      this.timer = cfg.interval * 2.2;
      return out;
    }
    const kind = this.rollKind(cfg);
    const x = this.rng.range(50, width - 50);
    out.push(this.makeEmber(x, -24, wave, kind));
    this.spawned += 1;
    // Sometimes a pair falls together from wave 2 on.
    if (wave >= 2 && this.rng.chance(0.22) && this.spawned < cfg.quota) {
      const x2 = Math.min(width - 50, Math.max(50, x + this.rng.pick([-90, 90])));
      out.push(this.makeEmber(x2, -60, wave, this.rollKind(cfg)));
      this.spawned += 1;
    }
    this.timer = cfg.interval * this.rng.range(0.75, 1.3);
    return out;
  }

  rollKind(cfg) {
    const r = this.rng.next();
    if (r < cfg.bombChance) return 'bomb';
    if (r < cfg.bombChance + cfg.frostChance) return 'frost';
    return 'gold';
  }

  makeEmber(x, y, wave, kind) {
    const cfg = waveConfig(wave);
    const def = EMBER_KINDS[kind];
    return {
      kind,
      x,
      y,
      radius: def.radius,
      vy: cfg.speed * this.rng.range(0.85, 1.2),
      sway: kind === 'frost' ? this.rng.range(30, 70) : this.rng.range(0, 18),
      phase: this.rng.range(0, Math.PI * 2),
      spin: this.rng.range(-2.4, 2.4),
      angle: 0,
      scored: false,
    };
  }
}

// Moves one ember; returns 'ground' when it has hit the floor.
export function stepEmber(e, dt, groundY) {
  e.y += e.vy * dt;
  e.phase += dt * 3;
  e.x += Math.sin(e.phase) * e.sway * dt;
  e.angle += e.spin * dt;
  if (e.y >= groundY) return 'ground';
  return 'falling';
}

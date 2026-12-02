// Sparks, bursts and floating score popups. Pure canvas, no assets.
export class Particles {
  constructor() {
    this.sparks = [];
    this.texts = [];
  }

  burst(x, y, color, count, speed = 180) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.85);
      this.sparks.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 60,
        life: 0.45 + Math.random() * 0.4,
        age: 0,
        size: 2 + Math.random() * 3.5,
        color,
      });
    }
  }

  trail(x, y, color) {
    this.sparks.push({
      x, y,
      vx: (Math.random() - 0.5) * 20,
      vy: 30 + Math.random() * 30,
      life: 0.3,
      age: 0,
      size: 1.5 + Math.random() * 2,
      color,
    });
  }

  popup(x, y, text, color) {
    this.texts.push({ x, y, text, color, age: 0, life: 0.9 });
  }

  update(dt) {
    for (const s of this.sparks) {
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 420 * dt;
      s.vx *= 1 - 1.6 * dt;
    }
    this.sparks = this.sparks.filter((s) => s.age < s.life);
    for (const t of this.texts) {
      t.age += dt;
      t.y -= 46 * dt;
    }
    this.texts = this.texts.filter((t) => t.age < t.life);
  }

  draw(ctx) {
    for (const s of this.sparks) {
      const k = 1 - s.age / s.life;
      ctx.globalAlpha = k;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * k + 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      const k = 1 - t.age / t.life;
      ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.font = 'bold 20px "Trebuchet MS", sans-serif';
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}

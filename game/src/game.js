// EMBERFALL — catch the falling fire.
// One rule: move the bucket, catch embers, never let one hit the ground.
// Gold embers are 10, frost embers are 25 and fast, cinder bombs cost a life
// if you catch one. Catches in a row build a combo multiplier up to x5, and
// an ember that lands a hair beside the bucket still pays a near-miss bonus.
import { SoundBank } from './audio.js';
import { EMBER_KINDS, Spawner, stepEmber, waveConfig } from './embers.js';
import { Particles } from './particles.js';

const W = 960;
const H = 600;
const GROUND_Y = 556;
const BUCKET_Y = 512;
const BUCKET_W = 118;

const params = new URLSearchParams(location.search);
const SEED = Number(params.get('seed') || 20261202);
const SHOT = params.get('shot') || '';
let autopilot = params.get('auto') === '1' || SHOT === 'play' || SHOT === 'storm';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const sounds = new SoundBank();
const particles = new Particles();
const spawner = new Spawner(SEED);

const state = {
  screen: 'title', // title | playing | waveclear | paused | over
  score: 0,
  best: 0,
  lives: 3,
  wave: 1,
  combo: 0,
  bestCombo: 0,
  caught: 0,
  missed: 0,
  banner: '',
  bannerT: 0,
  clearT: 0,
  overT: 0,
  shake: 0,
  time: 0,
};

const bucket = {
  x: W / 2,
  targetX: W / 2,
  keyDir: 0,
  tilt: 0,
};

let embers = [];
let stars = [];
for (let i = 0; i < 70; i++) {
  stars.push({ x: Math.random() * W, y: Math.random() * 300, r: Math.random() * 1.6 + 0.4, tw: Math.random() * Math.PI * 2 });
}

function multiplier() {
  return Math.min(5, 1 + Math.floor(state.combo / 4));
}

function startGame() {
  state.screen = 'playing';
  state.score = 0;
  state.lives = 3;
  state.wave = 1;
  state.combo = 0;
  state.bestCombo = 0;
  state.caught = 0;
  state.missed = 0;
  state.banner = 'WAVE 1';
  state.bannerT = 1.6;
  embers = [];
  spawner.reset(SEED);
  bucket.x = W / 2;
  bucket.targetX = W / 2;
  sounds.unlock();
  sounds.click();
}

function loseLife(reason, x, y) {
  state.lives -= 1;
  state.combo = 0;
  state.shake = 9;
  particles.burst(x, y, '#ff5a3c', 26, 260);
  if (state.lives <= 0) {
    gameOver();
  } else {
    state.banner = reason;
    state.bannerT = 1.1;
  }
}

function gameOver() {
  state.screen = 'over';
  state.overT = 0;
  if (state.score > state.best) state.best = state.score;
  sounds.gameOver();
}

function catchEmber(e) {
  const def = EMBER_KINDS[e.kind];
  state.caught += 1;
  if (e.kind === 'bomb') {
    state.missed += 1;
    sounds.bomb();
    particles.burst(e.x, e.y, '#ff4d4d', 34, 320);
    loseLife('BOOM! BOMB CAUGHT', e.x, e.y);
    return;
  }
  state.combo += 1;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  const gained = def.score * multiplier();
  state.score += gained;
  particles.burst(e.x, e.y, def.color, e.kind === 'frost' ? 20 : 14, 200);
  particles.popup(e.x, e.y - 18, `+${gained}`, def.color);
  if (e.kind === 'frost') sounds.catchFrost();
  else sounds.catchEmber(state.combo);
}

function emberHitsGround(e) {
  const def = EMBER_KINDS[e.kind];
  if (e.kind === 'bomb') {
    // A bomb that hits the ground fizzles out harmlessly: only catching one hurts.
    particles.burst(e.x, GROUND_Y - 6, '#5a3a3a', 12, 120);
    return;
  }
  state.missed += 1;
  sounds.miss();
  particles.burst(e.x, GROUND_Y - 6, def.color, 16, 160);
  // Near miss: it landed a hair beside the bucket, so it still pays a little.
  const edge = Math.abs(e.x - bucket.x) - BUCKET_W / 2;
  if (edge > 0 && edge < 40) {
    state.score += 5;
    particles.popup(e.x, GROUND_Y - 44, 'NEAR MISS +5', '#ffd76a');
    sounds.nearMiss();
  } else {
    loseLife('EMBER HIT THE GROUND', e.x, GROUND_Y - 10);
  }
}

function waveCleared() {
  const bonus = 100;
  state.score += bonus;
  state.banner = `WAVE ${state.wave} CLEAR  +${bonus}`;
  state.bannerT = 2.2;
  state.clearT = 2.2;
  state.screen = 'waveclear';
  sounds.waveClear();
}

function update(dt) {
  state.time += dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
  if (state.bannerT > 0) state.bannerT -= dt;
  particles.update(dt);
  for (const s of stars) s.tw += dt * 2;

  if (state.screen === 'playing' || state.screen === 'waveclear') {
    moveBucket(dt);
    if (state.screen === 'playing') {
      const fresh = spawner.update(dt, state.wave, W);
      embers.push(...fresh);
    }
    const keep = [];
    for (const e of embers) {
      const res = stepEmber(e, dt, GROUND_Y);
      if (res === 'ground') {
        emberHitsGround(e);
        if (state.screen === 'over') break;
        continue;
      }
      // Caught? The ember must cross the bucket mouth.
      if (e.y > BUCKET_Y - 14 && e.y < BUCKET_Y + 22 && Math.abs(e.x - bucket.x) < BUCKET_W / 2) {
        catchEmber(e);
        if (state.screen === 'over') break;
        continue;
      }
      if (e.kind !== 'bomb' && Math.random() < 0.06) particles.trail(e.x, e.y + 8, EMBER_KINDS[e.kind].glow);
      keep.push(e);
    }
    embers = keep;
    if (state.screen === 'playing' && spawner.spawned >= waveConfig(state.wave).quota && embers.length === 0) {
      waveCleared();
    }
  }
  if (state.screen === 'waveclear') {
    state.clearT -= dt;
    if (state.clearT <= 0) {
      state.wave += 1;
      spawner.reset(SEED + state.wave * 7919);
      state.banner = `WAVE ${state.wave}`;
      state.bannerT = 1.6;
      state.screen = 'playing';
    }
  }
  if (state.screen === 'over') state.overT += dt;
}

function moveBucket(dt) {
  if (autopilot && state.screen === 'playing') {
    // Autopilot for screenshots: chase the lowest catchable ember.
    let target = null;
    let lowest = -1;
    for (const e of embers) {
      if (e.kind === 'bomb') continue;
      if (e.y > lowest) {
        lowest = e.y;
        target = e;
      }
    }
    if (target) bucket.targetX = target.x;
    else bucket.targetX = W / 2;
  }
  const speed = 620;
  if (bucket.keyDir !== 0) {
    bucket.targetX = bucket.x + bucket.keyDir * speed * dt * 3;
  }
  bucket.targetX = Math.max(BUCKET_W / 2, Math.min(W - BUCKET_W / 2, bucket.targetX));
  const prev = bucket.x;
  bucket.x += (bucket.targetX - bucket.x) * Math.min(1, dt * 14);
  bucket.tilt = Math.max(-0.16, Math.min(0.16, (bucket.x - prev) * 0.02));
}

// ---------- drawing ----------

function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#160b2e');
  g.addColorStop(0.55, '#2b1040');
  g.addColorStop(1, '#4a1a12');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (const s of stars) {
    ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(s.tw));
    ctx.fillStyle = '#ffe9b0';
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  ctx.globalAlpha = 1;
  // Rooftop silhouettes.
  ctx.fillStyle = '#12081f';
  const roofs = [[0, 470, 150, 86], [140, 500, 190, 56], [330, 462, 170, 94], [500, 496, 150, 60], [650, 468, 170, 88], [820, 498, 140, 58]];
  for (const [x, y, w, h] of roofs) ctx.fillRect(x, y, w, h);
  // Moon.
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath();
  ctx.arc(846, 84, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8c98a';
  ctx.beginPath();
  ctx.arc(834, 76, 7, 0, Math.PI * 2);
  ctx.arc(856, 94, 5, 0, Math.PI * 2);
  ctx.fill();
  // Ground: scorched earth line.
  ctx.fillStyle = '#1c0f08';
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = '#ff7a1a';
  ctx.globalAlpha = 0.55;
  ctx.fillRect(0, GROUND_Y, W, 3);
  ctx.globalAlpha = 1;
}

function drawHud() {
  // Top bar.
  ctx.fillStyle = 'rgba(8, 4, 18, 0.55)';
  ctx.fillRect(0, 0, W, 62);
  ctx.textBaseline = 'middle';
  // Wave, top left.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 26px "Trebuchet MS", sans-serif';
  ctx.fillText(`WAVE ${state.wave}`, 20, 32);
  ctx.font = '15px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#b9a586';
  ctx.fillText(`caught ${state.caught} · missed ${state.missed}`, 20, 52);
  // Score, top centre.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Trebuchet MS", sans-serif';
  ctx.fillText(`${state.score}`, W / 2, 26);
  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffd76a';
  ctx.fillText('S C O R E', W / 2, 50);
  if (state.combo >= 2) {
    ctx.fillStyle = state.combo >= 8 ? '#ff9a3c' : '#7fe7ff';
    ctx.font = 'bold 18px "Trebuchet MS", sans-serif';
    ctx.fillText(`COMBO x${multiplier()}  (${state.combo})`, W / 2, 74);
  }
  // Lives, top right corner.
  ctx.textAlign = 'right';
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#b9a586';
  ctx.fillText('LIVES', W - 20, 18);
  for (let i = 0; i < 3; i++) {
    drawHeart(W - 30 - i * 34, 38, 12, i < state.lives ? '#ff4d6d' : '#3a2333');
  }
  if (state.best > 0) {
    ctx.font = '13px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#8d7a5f';
    ctx.fillText(`BEST ${state.best}`, W - 20, 58);
  }
}

function drawHeart(x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.3, y, x - s * 0.6, y - s, x, y - s * 0.25);
  ctx.bezierCurveTo(x + s * 0.6, y - s, x + s * 1.3, y, x, y + s * 0.9);
  ctx.fill();
}

function drawEmber(e) {
  const def = EMBER_KINDS[e.kind];
  const flicker = 1 + Math.sin(e.phase * 2.2) * 0.12;
  ctx.save();
  ctx.translate(e.x, e.y);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, e.radius * 2.4 * flicker);
  glow.addColorStop(0, def.glow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, e.radius * 2.4 * flicker, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.rotate(e.angle);
  if (e.kind === 'bomb') {
    ctx.fillStyle = '#1c0d0d';
    ctx.beginPath();
    ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff4d4d';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Fuse.
    ctx.strokeStyle = '#c9a86a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -e.radius);
    ctx.quadraticCurveTo(8, -e.radius - 10, 2, -e.radius - 16);
    ctx.stroke();
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath();
    ctx.arc(2 + Math.sin(e.phase * 6) * 2, -e.radius - 16, 3.2, 0, Math.PI * 2);
    ctx.fill();
    // Skull-ish eyes.
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath();
    ctx.arc(-5, -3, 2.4, 0, Math.PI * 2);
    ctx.arc(5, -3, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.kind === 'frost') {
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(0, -e.radius);
    ctx.lineTo(e.radius * 0.8, 0);
    ctx.lineTo(0, e.radius);
    ctx.lineTo(-e.radius * 0.8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, e.radius * 0.32, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.arc(0, 0, e.radius * flicker, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(-3, -4, e.radius * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBucket() {
  ctx.save();
  ctx.translate(bucket.x, BUCKET_Y);
  ctx.rotate(bucket.tilt);
  // Glow under the bucket.
  ctx.fillStyle = 'rgba(255, 150, 40, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 26, BUCKET_W / 2 + 12, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: brass bucket, wider at the mouth.
  const grad = ctx.createLinearGradient(-BUCKET_W / 2, 0, BUCKET_W / 2, 0);
  grad.addColorStop(0, '#8a5a1d');
  grad.addColorStop(0.5, '#e8a83c');
  grad.addColorStop(1, '#8a5a1d');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-BUCKET_W / 2, -16);
  ctx.lineTo(BUCKET_W / 2, -16);
  ctx.lineTo(BUCKET_W / 2 - 14, 26);
  ctx.lineTo(-BUCKET_W / 2 + 14, 26);
  ctx.closePath();
  ctx.fill();
  // Rim.
  ctx.fillStyle = '#ffd76a';
  ctx.fillRect(-BUCKET_W / 2 - 3, -20, BUCKET_W + 6, 8);
  // Bands.
  ctx.fillStyle = 'rgba(60, 30, 5, 0.5)';
  ctx.fillRect(-BUCKET_W / 2 + 6, 2, BUCKET_W - 12, 4);
  ctx.fillRect(-BUCKET_W / 2 + 10, 14, BUCKET_W - 20, 4);
  // Handle.
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -16, BUCKET_W / 2 - 8, Math.PI, 0);
  ctx.stroke();
  ctx.restore();
}

function drawBanner() {
  if (state.bannerT <= 0 || !state.banner) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, state.bannerT * 2);
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffd76a';
  ctx.shadowColor = '#ff7a1a';
  ctx.shadowBlur = 24;
  ctx.fillText(state.banner, W / 2, 210);
  ctx.restore();
}

function drawTitle() {
  ctx.fillStyle = 'rgba(8, 4, 18, 0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb52e';
  ctx.font = 'bold 84px "Trebuchet MS", sans-serif';
  ctx.shadowColor = '#ff7a1a';
  ctx.shadowBlur = 34;
  ctx.fillText('EMBERFALL', W / 2, 190);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px "Trebuchet MS", sans-serif';
  ctx.fillText('Catch the falling fire. Dodge the bombs.', W / 2, 240);
  ctx.fillStyle = '#ffd76a';
  ctx.font = '20px "Trebuchet MS", sans-serif';
  ctx.fillText('Gold ember  +10    Frost ember  +25    Cinder bomb  costs a life', W / 2, 300);
  ctx.fillText('An ember that hits the ground costs a life too —', W / 2, 330);
  ctx.fillText('unless it lands a hair beside the bucket: NEAR MISS +5', W / 2, 356);
  ctx.fillStyle = '#7fe7ff';
  ctx.font = 'bold 22px "Trebuchet MS", sans-serif';
  ctx.fillText('Catches in a row build a combo up to x5', W / 2, 400);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px "Trebuchet MS", sans-serif';
  const blink = 0.6 + 0.4 * Math.sin(state.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillText('CLICK OR PRESS SPACE TO PLAY', W / 2, 470);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#b9a586';
  ctx.font = '16px "Trebuchet MS", sans-serif';
  ctx.fillText('Mouse or arrow keys to move  ·  P pause  ·  M mute', W / 2, 510);
}

function drawGameOver() {
  ctx.fillStyle = 'rgba(8, 4, 18, 0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5a3c';
  ctx.font = 'bold 64px "Trebuchet MS", sans-serif';
  ctx.shadowColor = '#ff2a1a';
  ctx.shadowBlur = 26;
  ctx.fillText('GAME OVER', W / 2, 180);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px "Trebuchet MS", sans-serif';
  ctx.fillText('FINAL SCORE', W / 2, 240);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 72px "Trebuchet MS", sans-serif';
  ctx.fillText(`${state.score}`, W / 2, 316);
  ctx.fillStyle = '#b9a586';
  ctx.font = '20px "Trebuchet MS", sans-serif';
  ctx.fillText(`Wave reached: ${state.wave}    ·    Embers caught: ${state.caught}    ·    Best combo: x${Math.min(5, 1 + Math.floor(state.bestCombo / 4))} (${state.bestCombo})`, W / 2, 368);
  ctx.fillText(`Best score: ${state.best}`, W / 2, 398);
  const blink = 0.6 + 0.4 * Math.sin(state.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px "Trebuchet MS", sans-serif';
  ctx.fillText('PRESS R OR CLICK TO PLAY AGAIN', W / 2, 462);
  ctx.globalAlpha = 1;
}

function drawPaused() {
  ctx.fillStyle = 'rgba(8, 4, 18, 0.6)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px "Trebuchet MS", sans-serif';
  ctx.fillText('PAUSED', W / 2, 280);
  ctx.font = '20px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#b9a586';
  ctx.fillText('Press P to resume', W / 2, 320);
}

function render() {
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawBackground();
  for (const e of embers) drawEmber(e);
  particles.draw(ctx);
  drawBucket();
  drawHud();
  drawBanner();
  if (state.screen === 'title') drawTitle();
  if (state.screen === 'over') drawGameOver();
  if (state.screen === 'paused') drawPaused();
  ctx.restore();
}

// ---------- input ----------

function canvasX(clientX) {
  const r = canvas.getBoundingClientRect();
  return ((clientX - r.left) / r.width) * W;
}

canvas.addEventListener('mousemove', (ev) => {
  bucket.targetX = canvasX(ev.clientX);
});

canvas.addEventListener('mousedown', () => {
  sounds.unlock();
  if (state.screen === 'title') startGame();
  else if (state.screen === 'over' && state.overT > 0.6) startGame();
});

window.addEventListener('keydown', (ev) => {
  if (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A') bucket.keyDir = -1;
  if (ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D') bucket.keyDir = 1;
  if (ev.key === ' ') {
    ev.preventDefault();
    sounds.unlock();
    if (state.screen === 'title') startGame();
    else if (state.screen === 'over' && state.overT > 0.6) startGame();
  }
  if (ev.key === 'r' || ev.key === 'R') {
    if (state.screen === 'over' || state.screen === 'paused') startGame();
  }
  if (ev.key === 'p' || ev.key === 'P') {
    if (state.screen === 'playing') state.screen = 'paused';
    else if (state.screen === 'paused') state.screen = 'playing';
  }
  if (ev.key === 'm' || ev.key === 'M') sounds.toggleMute();
});

window.addEventListener('keyup', (ev) => {
  if ((ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A') && bucket.keyDir < 0) bucket.keyDir = 0;
  if ((ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D') && bucket.keyDir > 0) bucket.keyDir = 0;
});

// ---------- screenshot hooks ----------
// ?shot=title|play|storm|over&seed=N — the same code path the player uses,
// with the autopilot driving the bucket and the simulation fast-forwarded.

function fastForward(seconds) {
  const step = 1 / 60;
  const n = Math.round(seconds / step);
  for (let i = 0; i < n; i++) {
    update(step);
    if (state.screen === 'over') break;
  }
  render();
}

function applyShot() {
  if (!SHOT) return;
  if (SHOT === 'title') return;
  startGame();
  if (SHOT === 'play') {
    fastForward(9);
  } else if (SHOT === 'storm') {
    // Jump to wave 4 with a score already earned, then play on.
    state.wave = 4;
    state.score = 1240;
    state.combo = 9;
    spawner.reset(SEED + 4 * 7919);
    fastForward(14);
  } else if (SHOT === 'over') {
    // First play well for a while to earn a real final score, then park the
    // bucket and let the embers fall: a real game over, earned by misses.
    autopilot = true;
    fastForward(10);
    autopilot = false;
    bucket.x = 90;
    bucket.targetX = 90;
    let guard = 0;
    while (state.screen !== 'over' && guard < 240) {
      fastForward(1);
      guard += 1;
    }
    // Let the game-over panel settle, then render once more.
    state.overT = 1;
    render();
  }
}

// ---------- main loop ----------

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}

// Handle for the screenshot driver and for debugging in the console.
window.__emberfall = { state, bucket, startGame, fastForward, applyShot, getEmbers: () => embers };

applyShot();
if (!SHOT) requestAnimationFrame(frame);
else if (SHOT === 'title') requestAnimationFrame(frame);

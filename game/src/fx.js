// Pure-function effects, written in the PXFX discipline (see
// pixel-vfx-codex, docs/AUTHORING.md): every figure in this module is a
// function of an effect clock and a seed — no Math.random, no state kept
// between frames — so any frame of an effect can be scrubbed to, replayed
// and screenshot-tested, and particles keyed by index never reshuffle
// when a count changes. The pooled, simulated sparks in particles.js
// remain for the ambient layer; the set pieces live here.

import { CANVAS_WIDTH, CANVAS_HEIGHT } from './config.js';
import { easeOutExpo, easeOutBack, easeInOutCubic } from './tween.js';

// Deterministic per-index random in [0, 1): the same (k, salt) always
// yields the same value, in any frame, on any machine.
export function hashRand(k, salt = 0) {
  let h = (Math.imul(k | 0, 374761393) + Math.imul(salt | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Distance travelled under exponential drag: fast out of the gate, then
// settling — the codex drag law, p.drag(v0, k, t) = v0/k · (1 − e^(−kt)).
export function dragDist(v0, k, t) {
  if (t <= 0) return 0;
  return (v0 / k) * (1 - Math.exp(-k * t));
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Seeded spark streaks: `count` sparks leave (cx, cy) at fixed seeded
// angles, travel by the drag law, fall under gravity, and are drawn as
// short streaks (position now vs 35 ms ago) in hard colour tiers — white
// core, main colour, dark edge. A pure function of `age`: call it every
// frame with the burst's age and the burst draws itself.
export function drawSeededSparks(ctx, cx, cy, age, { count = 16, salt = 0, ramp = ['#fff6dd', '#ffc857', '#b06a1e'], speed = 170, life = 0.55, gravity = 300 } = {}) {
  if (age < 0 || age >= life) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let k = 0; k < count; k++) {
    const sparkLife = life * (0.6 + 0.55 * hashRand(k, salt + 11));
    if (age >= sparkLife) continue;
    const ang = hashRand(k, salt + 1) * Math.PI * 2;
    const v0 = speed * (0.35 + 0.85 * hashRand(k, salt + 2));
    const tierRoll = hashRand(k, salt + 3);
    const tier = tierRoll < 0.3 ? 0 : tierRoll < 0.8 ? 1 : 2;
    const at = (tt) => {
      const d = dragDist(v0, 5.5, tt);
      return {
        x: cx + Math.cos(ang) * d,
        y: cy + Math.sin(ang) * d + 0.5 * gravity * tt * tt,
      };
    };
    const now = at(age);
    const prev = at(Math.max(0, age - 0.035));
    const u = age / sparkLife;
    ctx.strokeStyle = ramp[tier];
    ctx.globalAlpha = (1 - u) * (tier === 0 ? 1 : 0.85);
    ctx.lineWidth = tier === 0 ? 1.6 : 2.4;
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(now.x, now.y);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- The flare telegraph: a spell-indicator over every shelter ---------
//
// While the flare countdown runs, each world's shadow — the exact circle
// the flare rule checks, planet radius + 130 — is drawn as a warning
// indicator in the codex shape: the rim pops in with an overshoot, a
// hatched underlay flows faster and faster, a solid fill grows from the
// centre with an accelerating curve and a bright leading ring, and the
// rim blinks harder as the hit approaches. The shape you see is the shape
// that saves you: honest areas, drawn before the wave lands.
// (cx, cy, r) are screen-space; u is countdown progress 0 → 1.
export function drawFlareTelegraph(ctx, cx, cy, r, u, animT) {
  const pop = 0.7 + 0.3 * easeOutBack(clamp01(u / 0.06), 2.2);
  const rimR = r * pop;
  const fillU = u * (0.35 + 0.65 * u); // accelerating fill, codex style 0
  const fillR = rimR * fillU;
  const blink = 0.5 + 0.5 * Math.cos(Math.PI * 2 * (u * 3 + u * u * u * 6));
  ctx.save();
  // Hatched danger underlay, clipped to the disc, flowing faster as the
  // countdown runs down.
  ctx.beginPath();
  ctx.arc(cx, cy, rimR, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(216, 36, 58, 0.07)';
  ctx.fillRect(cx - rimR, cy - rimR, rimR * 2, rimR * 2);
  const spacing = 15;
  const flow = (animT * (10 + 90 * u * u)) % spacing;
  ctx.strokeStyle = 'rgba(255, 70, 60, 0.16)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let d = -rimR * 2; d < rimR * 2; d += spacing) {
    ctx.moveTo(cx + d + flow, cy - rimR);
    ctx.lineTo(cx + d + flow + rimR, cy + rimR);
  }
  ctx.stroke();
  // The progress fill and its bright leading edge.
  if (fillR > 1) {
    ctx.fillStyle = 'rgba(255, 48, 62, 0.15)';
    ctx.beginPath();
    ctx.arc(cx, cy, fillR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 150, 120, ${0.5 + 0.3 * blink})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, fillR, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  // The rim itself: bright, blinking faster and faster, with a thin dark
  // inner ring — the codex outline pair.
  ctx.save();
  ctx.strokeStyle = `rgba(255, 84, 62, ${0.55 + 0.45 * blink})`;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, rimR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(168, 24, 44, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, cy, rimR - 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// ---- Impact frame: the comic beat when the flare lands ------------------
//
// Two beats, gated on the age of the hit exactly as the codex gates its
// comic frames: [0, 0.07) the whole frame inverts (white on black,
// silhouettes swapped) while hit-stop holds the world; [0.07, 0.18)
// colour returns under eight seeded rays bursting from the hit point —
// fast out, slowing — and a four-point star that pops with an overshoot.
// A pure function of age; returns false once the beat is over.
export function drawImpactFrame(ctx, cx, cy, age) {
  if (age < 0) return false;
  if (age < 0.07) {
    ctx.save();
    ctx.globalCompositeOperation = 'difference';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.restore();
    return true;
  }
  if (age >= 0.18) return false;
  const u = (age - 0.07) / 0.11;
  const reach = easeOutExpo(u);
  ctx.save();
  ctx.globalAlpha = 0.9 * (1 - u);
  ctx.fillStyle = '#fff3c8';
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.22;
    const len = (150 + 300 * hashRand(i, 7)) * reach;
    const wdt = 0.055 + 0.05 * hashRand(i, 8);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang - wdt) * len, cy + Math.sin(ang - wdt) * len);
    ctx.lineTo(cx + Math.cos(ang + wdt) * len, cy + Math.sin(ang + wdt) * len);
    ctx.closePath();
    ctx.fill();
  }
  // The contact star: a concave four-point star, popped in with overshoot.
  const pop = 0.6 + 0.4 * easeOutBack(clamp01(u / 0.4), 2.4);
  const R = 30 * pop * (1 - 0.4 * u);
  const r = R * 0.22;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? R : r;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  return true;
}

// ---- Domain grade: an encounter recolours the world ----------------------
//
// When a hail opens, the Reach itself changes colour — the codex domain
// move, graded in over half a second: deep violet falls from the top of
// the frame, ember rises from the bottom, and a hairline of gold marks
// the boundary of the other world. u is the eased entrance 0 → 1.
export function drawDomainGrade(ctx, u) {
  if (u <= 0.004) return;
  const g = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
  g.addColorStop(0, `rgba(44, 18, 84, ${(0.36 * u).toFixed(3)})`);
  g.addColorStop(0.55, `rgba(14, 10, 40, ${(0.20 * u).toFixed(3)})`);
  g.addColorStop(1, `rgba(66, 20, 44, ${(0.32 * u).toFixed(3)})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.fillStyle = `rgba(255, 200, 87, ${(0.5 * u).toFixed(3)})`;
  ctx.fillRect(0, 0, CANVAS_WIDTH, 2);
  ctx.fillRect(0, CANVAS_HEIGHT - 2, CANVAS_WIDTH, 2);
}

// ---- Letterbox: cinema bars for encounters and the debrief ---------------
//
// The bars ease in and out on an easeInOutCubic — never a snap. `level`
// is the caller's eased 0 → 1; the bars are drawn over everything, the
// way a film frames a conversation.
export function drawLetterbox(ctx, level) {
  const h = 58 * easeInOutCubic(clamp01(level));
  if (h < 0.5) return;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, CANVAS_WIDTH, h);
  ctx.fillRect(0, CANVAS_HEIGHT - h, CANVAS_WIDTH, h);
}

// The flare's aftermath in screen space: seeded sparks off the hull,
// drawn by the pure spark law above with the flare's own ramp.
export function drawFlareSparks(ctx, cx, cy, age) {
  drawSeededSparks(ctx, cx, cy, age, {
    count: 18,
    salt: 41,
    ramp: ['#fff6dd', '#ffb35e', '#a03d12'],
    speed: 200,
    life: 0.6,
    gravity: 340,
  });
}

// Pooled particles and floating text: every spark, puff and "+40 cr" pop
// lives in a preallocated slot array. Spawning writes into a dead slot,
// updating swaps dead slots out — the play loop allocates nothing, so the
// garbage collector never gets a vote on frame pacing.

const MAX_PARTICLES = 384;
const MAX_FLOATERS = 24;

export function createParticles() {
  const slots = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    slots.push({ alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff', drag: 0, shape: 0 });
  }
  return { slots, aliveCount: 0 };
}

export function spawnParticle(pool, { x, y, vx = 0, vy = 0, life = 0.6, size = 2.5, color = '#ffffff', drag = 0, shape = 0 }) {
  for (let i = 0; i < pool.slots.length; i++) {
    const p = pool.slots[i];
    if (p.alive) continue;
    p.alive = true;
    p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.life = life; p.maxLife = life;
    p.size = size; p.color = color; p.drag = drag; p.shape = shape;
    pool.aliveCount++;
    return p;
  }
  return null; // pool full: the oldest sparks keep the stage
}

export function updateParticles(pool, dt) {
  const slots = pool.slots;
  for (let i = 0; i < slots.length; i++) {
    const p = slots[i];
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.alive = false;
      pool.aliveCount--;
      continue;
    }
    if (p.drag) {
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

// A radial burst in hard colour tiers — white-hot core, main colour, dark
// ember edge — never one flat colour. Speeds and lifetimes jitter so no two
// bursts read alike. Pass `ramp: [core, main, edge]` for a material's own
// tiers; a lone `color` is treated as the main tier.
export function burst(pool, x, y, { count = 12, color = '#ffc857', ramp = null, speed = 130, life = 0.6, size = 2.6, drag = 2.2, density = 1 } = {}) {
  const tiers = ramp || ['#fff6dd', color, color];
  const total = Math.max(1, Math.round(count * density));
  for (let i = 0; i < total; i++) {
    const angle = Math.random() * Math.PI * 2;
    const tierRoll = Math.random();
    const tier = tierRoll < 0.3 ? 0 : tierRoll < 0.8 ? 1 : 2;
    const v = speed * (0.35 + Math.random() * 0.85) * (tier === 0 ? 1.25 : tier === 2 ? 0.7 : 1);
    spawnParticle(pool, {
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v,
      life: life * (0.6 + Math.random() * 0.7),
      size: size * (0.7 + Math.random() * 0.7) * (tier === 0 ? 0.7 : tier === 2 ? 1.3 : 1),
      color: tiers[tier],
      drag,
      shape: 1,
    });
  }
}

// Engine exhaust: a short-lived ember dropped behind the skiff each few
// milliseconds of burn. Called from the loop with an accumulator so the
// spawn rate is steady at any frame rate.
export function exhaustPuff(pool, ship) {
  const backX = ship.x - Math.cos(ship.heading) * 16;
  const backY = ship.y - Math.sin(ship.heading) * 16;
  spawnParticle(pool, {
    x: backX + (Math.random() - 0.5) * 6,
    y: backY + (Math.random() - 0.5) * 6,
    vx: -Math.cos(ship.heading) * 60 + (Math.random() - 0.5) * 30,
    vy: -Math.sin(ship.heading) * 60 + (Math.random() - 0.5) * 30,
    life: 0.45,
    size: 2.4,
    color: Math.random() > 0.5 ? '#ff9a3d' : '#ffd27a',
    drag: 1.2,
    shape: 1,
  });
}

// Floating text: numbers that pop at the place they happened and drift up
// as they fade — the diegetic receipt for every credit and point.
export function createFloaters() {
  const slots = [];
  for (let i = 0; i < MAX_FLOATERS; i++) {
    slots.push({ alive: false, x: 0, y: 0, life: 0, maxLife: 1.2, text: '', color: '#ffffff', size: 15 });
  }
  return { slots };
}

export function spawnFloater(floaters, x, y, text, color = '#ffc857', size = 15) {
  for (const f of floaters.slots) {
    if (f.alive) continue;
    f.alive = true;
    f.x = x; f.y = y;
    f.life = 1.25; f.maxLife = 1.25;
    f.text = text; f.color = color; f.size = size;
    return f;
  }
  return null;
}

export function updateFloaters(floaters, dt) {
  for (const f of floaters.slots) {
    if (!f.alive) continue;
    f.life -= dt;
    if (f.life <= 0) f.alive = false;
  }
}

// Rise curve for a floater: fast at first, settling as it fades.
export function floaterRise(f) {
  const k = 1 - f.life / f.maxLife;
  return 44 * (1 - Math.pow(1 - k, 3));
}

export function floaterAlpha(f) {
  const k = 1 - f.life / f.maxLife;
  return k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
}

// A thin stream of motes from a harvest site toward the hold: two or three
// sparks per call, tinted with the resource colour, so gathering reads as
// matter moving, not a progress bar filling in silence.
export function harvestStream(pool, fromX, fromY, toX, toY, color, density = 1) {
  const motes = Math.max(1, Math.round(2 * density));
  for (let i = 0; i < motes; i++) {
    const t = Math.random();
    spawnParticle(pool, {
      x: fromX + (toX - fromX) * t + (Math.random() - 0.5) * 10,
      y: fromY + (toY - fromY) * t + (Math.random() - 0.5) * 10,
      vx: (toX - fromX) * 1.6 + (Math.random() - 0.5) * 24,
      vy: (toY - fromY) * 1.6 + (Math.random() - 0.5) * 24,
      life: 0.35 + Math.random() * 0.2,
      size: 2.2,
      color,
      drag: 0,
      shape: 1,
    });
  }
}

// Shockwave rings: the impact made visible. A ring is born at full
// brightness, expands on an easeOutExpo curve (fast out of the gate,
// settling at the rim), thins as it grows, and ends by breaking into
// segments — effects shatter, they do not fade. Pooled like the particles.
const MAX_RINGS = 12;

export function createRings() {
  const slots = [];
  for (let i = 0; i < MAX_RINGS; i++) {
    slots.push({ alive: false, x: 0, y: 0, t: 0, duration: 0.55, maxRadius: 70, color: '#ffc857' });
  }
  return { slots };
}

export function spawnRing(rings, x, y, { maxRadius = 70, color = '#ffc857', duration = 0.55 } = {}) {
  for (const ring of rings.slots) {
    if (ring.alive) continue;
    ring.alive = true;
    ring.x = x; ring.y = y;
    ring.t = 0;
    ring.duration = duration;
    ring.maxRadius = maxRadius;
    ring.color = color;
    return ring;
  }
  return null;
}

export function updateRings(rings, dt) {
  for (const ring of rings.slots) {
    if (!ring.alive) continue;
    ring.t += dt;
    if (ring.t >= ring.duration) ring.alive = false;
  }
}

// Motion with character: easing curves, a tiny tween runner, trauma-based
// screen shake and hit-stop. Nothing here changes gameplay outcomes — this
// module is the feel layer that sits on top of the simulation.

export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t) => t * t * t;
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutBack = (t) => {
  const c = 1.70158;
  const u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
};
export const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
export const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const easeInBack = (t) => { const c = 1.70158; return (c + 1) * t * t * t - c * t * t; };

// A tween animates one numeric field toward a target with an easing curve.
// Tweens live in a plain array on the state and advance on real time, so UI
// keeps moving even while hit-stop freezes the simulation.
export function addTween(state, { from = 0, to = 1, duration = 0.3, ease = easeOutCubic, onUpdate, onDone }) {
  const tween = { t: 0, from, to, duration: Math.max(0.01, duration), ease, onUpdate, onDone, dead: false };
  state.tweens.push(tween);
  if (onUpdate) onUpdate(from);
  return tween;
}

export function updateTweens(state, dt) {
  const list = state.tweens;
  for (let i = list.length - 1; i >= 0; i--) {
    const tween = list[i];
    tween.t += dt;
    const k = Math.min(1, tween.t / tween.duration);
    const value = tween.from + (tween.to - tween.from) * tween.ease(k);
    if (tween.onUpdate) tween.onUpdate(value);
    if (k >= 1) {
      list.splice(i, 1);
      if (tween.onDone) tween.onDone();
    }
  }
}

// Trauma shake: events add trauma in [0, 1]; the visible offset is trauma
// squared through smooth noise, so small bumps barely register and big ones
// land. Decays in real time. Offsets are applied by the renderer to the
// world transform only — HUD stays rock steady.
export function createShake() {
  return { trauma: 0, time: 0 };
}

export function addTrauma(state, amount) {
  const shake = state.fx.shake;
  shake.trauma = Math.min(1, shake.trauma + amount);
}

export function updateShake(state, dt) {
  const shake = state.fx.shake;
  shake.time += dt * 28;
  shake.trauma = Math.max(0, shake.trauma - dt * 1.6);
}

// Smooth pseudo-noise from summed sines: cheap and periodic, no allocation.
function noise1d(t, seed) {
  return Math.sin(t * 1.1 + seed) * 0.55 + Math.sin(t * 2.3 + seed * 1.7) * 0.3 + Math.sin(t * 4.1 + seed * 2.3) * 0.15;
}

export function shakeOffset(state) {
  const shake = state.fx.shake;
  const power = shake.trauma * shake.trauma;
  if (power <= 0.0001) return { x: 0, y: 0, rot: 0 };
  const maxPx = 14;
  return {
    x: maxPx * power * noise1d(shake.time, 0),
    y: maxPx * power * noise1d(shake.time, 31.7),
    rot: 0.012 * power * noise1d(shake.time, 57.3),
  };
}

// Hit-stop: a breath held at the moment something lands. The simulation
// skips its steps while the timer runs down on real time; rendering and UI
// tweens continue, so the frozen pose reads as force, not lag.
export function hitStop(state, seconds) {
  state.fx.hitStop = Math.max(state.fx.hitStop, seconds);
}

export function updateHitStop(state, dt) {
  state.fx.hitStop = Math.max(0, state.fx.hitStop - dt);
  return state.fx.hitStop > 0;
}

// Count-up helper for debrief numbers: returns the eased display value for
// a total that should roll from 0 over `duration` seconds.
export function countUpValue(elapsed, duration, total) {
  if (elapsed >= duration) return total;
  return Math.round(total * easeOutCubic(Math.max(0, elapsed / duration)));
}

// The flash beat: a wash of light at the moment something lands. It is the
// third layer of the beats timing system (hit-stop freezes time, trauma
// shakes the camera, flash lights the frame) and it collapses with a cubic
// power curve — sharp attack, fast settle, never a linear fade.
export function createFlash() {
  return { color: '255, 255, 255', strength: 0, t: 1, duration: 0.3 };
}

export function triggerFlash(state, color, strength = 0.35, duration = 0.3) {
  const flash = state.fx.flash;
  flash.color = color;
  flash.strength = Math.max(flash.strength * (1 - flashAlpha(state)), strength);
  flash.t = 0;
  flash.duration = duration;
}

export function updateFlash(state, dt) {
  const flash = state.fx.flash;
  if (flash.t < flash.duration) flash.t = Math.min(flash.duration, flash.t + dt);
}

export function flashAlpha(state) {
  const flash = state.fx.flash;
  if (flash.t >= flash.duration) return 0;
  const phase = flash.t / flash.duration;
  return flash.strength * Math.pow(1 - phase, 3);
}

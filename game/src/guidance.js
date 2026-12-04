// First-flight guidance: a chain of objectives that teaches the whole loop
// by asking for it, one verb at a time — burn, scan, harvest, dock, buy.
// Each completion lands with a chime, a small score bonus and a tick in the
// tracker; the chain then retires and the Reach belongs to the player.
// Pressing T dismisses guidance at any point (it is a tutor, not a leash).

import { GUIDANCE_BONUS_SCORE } from './config.js';
import { spawnFloater } from './particles.js';

export const GUIDANCE_STEPS = [
  {
    id: 'burn',
    label: 'Hold W / ↑ — burn toward a grey “?” world',
    hint: 'Thrust is the only thing that spends fuel. Drift is free.',
    done: (s) => s.guidance.flags.burned,
  },
  {
    id: 'scan',
    label: 'Press SPACE near the “?” — scan to chart it',
    hint: 'A scan costs 4 fuel and names everything the pulse touches.',
    done: (s) => s.discoveries >= 1,
  },
  {
    id: 'harvest',
    label: 'Hold H beside the world — fill the hold',
    hint: 'Charted worlds list their resource and price under their name.',
    done: (s) => s.guidance.flags.harvested,
  },
  {
    id: 'dock',
    label: 'Fly to Lantern Station — press F in range to dock',
    hint: 'The station is the cyan ring, west. Docking sells the hold.',
    done: (s) => s.guidance.flags.docked,
  },
  {
    id: 'buy',
    label: 'While docked, press 1–6 — buy an upgrade',
    hint: 'A bigger tank and a longer scanner buy you the far dark.',
    done: (s) => s.guidance.flags.bought,
  },
  {
    id: 'survey',
    label: 'Chart every site before the clock dies',
    hint: 'Wrecks and anomalies hide between the worlds. Good hunting.',
    done: (s) => s.guidance.elapsed > 7,
  },
];

export function createGuidance() {
  return {
    step: 0,
    done: false,
    elapsed: 0, // time spent on the current step (drives the survey step)
    popT: 0, // completion pop animation timer for the tracker
    flags: { burned: false, harvested: false, docked: false, bought: false },
  };
}

export function currentStep(state) {
  if (state.guidance.done) return null;
  return GUIDANCE_STEPS[state.guidance.step] || null;
}

// Advance the chain: checks the live step's condition, celebrates, moves on.
export function updateGuidance(state, dt) {
  const guidance = state.guidance;
  if (guidance.done) return;
  guidance.elapsed += dt;
  guidance.popT = Math.max(0, guidance.popT - dt);
  const step = GUIDANCE_STEPS[guidance.step];
  if (!step) {
    guidance.done = true;
    return;
  }
  if (!step.done(state)) return;
  guidance.step += 1;
  guidance.elapsed = 0;
  guidance.popT = 0.45;
  state.score += GUIDANCE_BONUS_SCORE;
  state.audio.chime();
  spawnFloater(state.floaters, state.ship.x, state.ship.y - 34, `TRAINING +${GUIDANCE_BONUS_SCORE}`, '#7ddc8a', 14);
  if (guidance.step >= GUIDANCE_STEPS.length) {
    guidance.done = true;
    state.log.add('info', 'Survey training complete. The Reach is yours now, cartographer.');
    state.banner.show('TRAINING COMPLETE', 'Chart every site before the clock dies');
  }
}

// The player waves the tutor off.
export function dismissGuidance(state) {
  if (state.guidance.done) return;
  state.guidance.done = true;
  state.log.add('info', 'Guidance dismissed — press on, cartographer.');
}

// Tracker progress for the HUD: how far through the chain the pilot is.
export function guidanceProgress(state) {
  return { step: Math.min(state.guidance.step, GUIDANCE_STEPS.length), total: GUIDANCE_STEPS.length };
}

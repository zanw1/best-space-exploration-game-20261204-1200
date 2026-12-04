// Encounters: the Reach talks back. On a seeded-feeling cadence the run is
// interrupted by a transmission or a hazard — a choice with a price, or a
// warning with a rule. Every outcome is written to the log, so the story of
// the expedition is partly the player's own decisions.

import {
  EVENT_FIRST_AT,
  EVENT_MIN_GAP,
  EVENT_MAX_GAP,
  EVENT_MAX_PER_RUN,
  FLARE_WARNING_SECONDS,
  FLARE_FUEL_LOSS,
} from './config.js';
import { distanceBetween } from './random.js';
import { burst, spawnFloater, spawnRing } from './particles.js';
import { hitStop, addTrauma, triggerFlash } from './tween.js';

export function createEvents() {
  return {
    nextAt: EVENT_FIRST_AT,
    fired: 0,
    active: null, // { kind: 'pod' | 'trader', title, body, options: [...] }
    flare: null, // { hitsAt } while a flare warning is counting down
    flareCooldownUntil: 0,
  };
}

function scheduleNext(state) {
  const gap = EVENT_MIN_GAP + Math.random() * (EVENT_MAX_GAP - EVENT_MIN_GAP);
  state.events.nextAt = state.elapsed + gap;
}

// Called every simulation step. Fires the next encounter when its time
// comes and resolves a pending flare when the countdown ends.
export function updateEvents(state, dt) {
  const events = state.events;
  if (events.flare) {
    if (state.elapsed >= events.flare.hitsAt) resolveFlare(state);
    return;
  }
  if (events.active || events.fired >= EVENT_MAX_PER_RUN) return;
  if (state.docked || state.phase !== 'playing') return;
  if (state.elapsed < events.nextAt) return;
  // The first encounter waits until the new pilot has flown a little.
  if (events.fired === 0 && !state.guidance.done && state.guidance.step < 2) return;
  fireNextEvent(state);
}

function fireNextEvent(state) {
  const events = state.events;
  const roll = Math.random();
  if (roll < 0.38 && state.elapsed > events.flareCooldownUntil) {
    events.flare = { hitsAt: state.elapsed + FLARE_WARNING_SECONDS };
    events.fired += 1;
    state.banner.show('SOLAR FLARE INBOUND', `${FLARE_WARNING_SECONDS} seconds — dock, or shelter in a world’s shadow`);
    state.log.add('warning', `Solar flare inbound in ${FLARE_WARNING_SECONDS}s. Dock at the station or hold within a world’s shadow (close orbit) to ride it out.`);
    state.audio.flareWarn();
    scheduleNext(state);
    return;
  }
  if (roll < 0.72 && state.cargo.units >= 2) {
    const units = state.cargo.load.slice(0, 2);
    const base = units.reduce((sum, item) => sum + item.price, 0);
    const offer = Math.ceil(base * 1.5);
    events.active = {
      kind: 'trader',
      at: state.animT,
      title: 'A WANDERING TRADER HAILS YOU',
      body: `The hauler “Second Ledger” offers ${offer} cr for your first two cargo units, paid in space, no docking. The station would pay ${base} cr.`,
      options: [
        {
          label: `Sell 2 units now for ${offer} cr`,
          enabled: true,
          apply(s) {
            s.cargo.load.splice(0, 2);
            s.cargo.units -= 2;
            s.credits += offer;
            s.score += offer;
            s.log.add('sale', `Sold 2 units to the Second Ledger in open space for ${offer} cr.`);
            spawnFloater(s.floaters, s.ship.x, s.ship.y - 30, `+${offer} cr`, '#ffc857', 16);
            s.audio.discovery();
          },
        },
        {
          label: 'Decline — the station keeps your business',
          enabled: true,
          apply(s) {
            s.log.add('info', 'You wave the Second Ledger on. Lantern Station prices are honest enough.');
          },
        },
      ],
    };
  } else {
    events.active = {
      kind: 'pod',
      at: state.animT,
      title: 'DISTRESS BEACON — A DRIFTING POD',
      body: 'A survey pod from a lost expedition tumbles nearby, beacon lit, one survivor’s light blinking. Towing it clear costs fuel; its parts are worth coin either way.',
      options: [
        {
          label: 'Tow the pod clear — 10 fuel, survivor’s gratitude 90 cr',
          enabled: state.fuel >= 10,
          disabledNote: ' (needs 10 fuel)',
          apply(s) {
            s.fuel -= 10;
            s.credits += 90;
            s.score += 60;
            s.log.add('discovery', 'You towed the lost pod clear. Its pilot pays 90 cr and names a star after your skiff.');
            s.banner.show('POD RESCUED', 'The Reach remembers a kindness · +90 cr');
            burst(s.particles, s.ship.x, s.ship.y, { count: 16, color: '#7ddc8a', speed: 110, density: s.fx.density });
            s.audio.discovery();
          },
        },
        {
          label: 'Strip the pod for parts — 35 cr, no questions',
          enabled: true,
          apply(s) {
            s.credits += 35;
            s.score += 20;
            s.log.add('info', 'You strip the pod’s avionics for 35 cr. The beacon light goes dark behind you.');
            s.audio.harvest();
          },
        },
      ],
    };
  }
  events.fired += 1;
  state.audio.eventSting();
  scheduleNext(state);
}

function resolveFlare(state) {
  const events = state.events;
  events.flare = null;
  events.flareCooldownUntil = state.elapsed + 150;
  const shelteredByWorld = state.map.planets.some(
    (planet) => distanceBetween(state.ship.x, state.ship.y, planet.x, planet.y) <= planet.radius + 130,
  );
  if (state.docked || shelteredByWorld) {
    state.log.add('info', state.docked
      ? 'The flare breaks over the station’s shielding. You ride it out docked, coffee in hand.'
      : 'The flare breaks over the world’s shadow. Your instruments hiss, then settle.');
    state.banner.show('FLARE SURVIVED', 'Shelter held — no damage');
    state.audio.chime();
    return;
  }
  const loss = Math.min(FLARE_FUEL_LOSS, Math.max(0, state.fuel - 1));
  state.fuel -= loss;
  state.log.add('warning', `The flare scorches your tanks: −${loss} fuel boiled away.`);
  state.banner.show('FLARE HIT', `−${loss} fuel — the tanks vent glittering vapour`);
  // The full beat stack lands at once: time freezes, the hull shakes, the
  // frame flashes ember, a shockwave tears off the ship and breaks up.
  hitStop(state, 0.09);
  addTrauma(state, 0.45);
  triggerFlash(state, '255, 122, 61', 0.38, 0.4);
  // The impact frame's clock starts here: the renderer replays the hit
  // as a pure function of the seconds since this moment (fx.js).
  state.fx.impactAt = state.animT;
  state.fx.impactX = state.ship.x;
  state.fx.impactY = state.ship.y;
  spawnRing(state.rings, state.ship.x, state.ship.y, { maxRadius: 130, color: '#ff9a3d', duration: 0.6 });
  burst(state.particles, state.ship.x, state.ship.y, {
    count: 22,
    ramp: ['#fff6dd', '#ffb35e', '#a03d12'],
    speed: 170,
    life: 0.8,
    density: state.fx.density,
  });
  state.audio.flareHit();
}

// A choice was made (keyboard 1/2 or a click on the modal). Applies the
// outcome and closes the encounter.
export function chooseEventOption(state, index) {
  const active = state.events.active;
  if (!active) return false;
  const option = active.options[index];
  if (!option || !option.enabled) {
    state.audio.denied();
    return false;
  }
  option.apply(state);
  state.events.active = null;
  return true;
}

// Seconds left on the flare clock, for the HUD countdown; -1 when calm.
export function flareSecondsLeft(state) {
  if (!state.events.flare) return -1;
  return Math.max(0, state.events.flare.hitsAt - state.elapsed);
}

// Is any encounter demanding the player's attention right now? The main
// loop freezes the world while a choice modal is open.
export function eventModalOpen(state) {
  return state.events.active !== null;
}

// The discovery log and the discovery banner: the written record of what
// the expedition found, and the moment a find lands.

import { formatLogTime } from './random.js';

// The discovery log: the written record of what the expedition found.
export function createDiscoveryLog() {
  return {
    entries: [],
    elapsed: 0,
    version: 0, // bumped on every add: the renderer re-wraps text only then
    add(type, text) {
      this.entries.push({ type, text, at: formatLogTime(this.elapsed) });
      if (this.entries.length > 40) this.entries.shift();
      this.version++;
    },
    latest(count) {
      return this.entries.slice(-count);
    },
  };
}

export function createBanner() {
  return {
    title: '',
    subtitle: '',
    until: 0,
    age: 99, // seconds since show(): the renderer eases the entrance from it
    show(title, subtitle) {
      this.title = title;
      this.subtitle = subtitle;
      this.until = 4.2;
      this.age = 0;
    },
    tick(dt) {
      this.until = Math.max(0, this.until - dt);
      this.age += dt;
    },
    get visible() {
      return this.until > 0;
    },
  };
}

// Log entry colours by kind, shared with the renderer.
export const LOG_COLORS = {
  discovery: '#ffc857',
  harvest: '#7ddc8a',
  sale: '#7ddc8a',
  info: '#8fa3c8',
  warning: '#ff7a6e',
};

// The banner's entrance is animated by the renderer from `age`: show()
// restarts the clock so each new banner slides in afresh.
export function bannerAge(banner) {
  return banner.age;
}

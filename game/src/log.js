// The discovery log and the discovery banner: the written record of what
// the expedition found, and the moment a find lands.

import { formatLogTime } from './random.js';

// The discovery log: the written record of what the expedition found.
export function createDiscoveryLog() {
  return {
    entries: [],
    elapsed: 0,
    add(type, text) {
      this.entries.push({ type, text, at: formatLogTime(this.elapsed) });
      if (this.entries.length > 40) this.entries.shift();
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
    show(title, subtitle) {
      this.title = title;
      this.subtitle = subtitle;
      this.until = 4.2;
    },
    tick(dt) {
      this.until = Math.max(0, this.until - dt);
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

// Keyboard and mouse input: held keys for flying, pressed keys for actions.

export function createInput() {
  return {
    left: false,
    right: false,
    thrust: false,
    brake: false,
    harvest: false,
    pressed: new Set(),
    mouse: { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 },
    navTarget: null, // { x, y } world point the player clicked to mark
    // Gamepad: padHeld mirrors the keyboard's held flags for the pad,
    // refreshed by pollGamepad every frame; `held()` reads either source.
    padHeld: { left: false, right: false, thrust: false, brake: false, harvest: false },
    gamepad: { connected: false, id: '', polls: 0, prevButtons: [] },
  };
}

// Clear every held key and pending press, e.g. between expeditions, without
// replacing the object the listeners write into.
export function resetInput(input) {
  input.left = false;
  input.right = false;
  input.thrust = false;
  input.brake = false;
  input.harvest = false;
  input.padHeld.left = false;
  input.padHeld.right = false;
  input.padHeld.thrust = false;
  input.padHeld.brake = false;
  input.padHeld.harvest = false;
  input.pressed.clear();
  input.mouse.clicked = false;
  input.navTarget = null;
}

export function bindInput(input, canvas) {
  const keyMap = {
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    ArrowUp: 'thrust',
    KeyW: 'thrust',
    ArrowDown: 'brake',
    KeyS: 'brake',
    KeyH: 'harvest',
  };
  window.addEventListener('keydown', (event) => {
    const mapped = keyMap[event.code];
    if (mapped) {
      input[mapped] = true;
      event.preventDefault();
    }
    if (!event.repeat) input.pressed.add(event.code);
    if (event.code === 'Space') event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    const mapped = keyMap[event.code];
    if (mapped) input[mapped] = false;
  });
  window.addEventListener('blur', () => {
    input.left = input.right = input.thrust = input.brake = input.harvest = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    // Convert CSS pixels to canvas pixels: the canvas is CSS-scaled to fit
    // the window, so raw offsets would drift from the drawn world.
    input.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.clickX = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.clickY = (event.clientY - rect.top) * (canvas.height / rect.height);
    input.mouse.clicked = true;
  });
}

// Consume one pressed key; returns true once per physical press.
export function wasPressed(input, code) {
  if (input.pressed.has(code)) {
    input.pressed.delete(code);
    return true;
  }
  return false;
}

export function endFrameInput(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
}

// Click-to-mark: a click on the map drops a navigation marker the ship can
// steer toward with a gentle auto-heading nudge (never full autopilot).
// Clicks that land on a registered UI row are claimed by the menus first
// (the main loop checks state.uiRows before calling this).
export function updateNavMarker(input, camera, scale) {
  if (!input.mouse.clicked) return;
  const worldX = camera.x + input.mouse.clickX / scale;
  const worldY = camera.y + input.mouse.clickY / scale;
  input.navTarget = { x: worldX, y: worldY };
}

// Is the pointer currently inside a rectangle (canvas coordinates)?
export function mouseIn(input, x, y, w, h) {
  return input.mouse.x >= x && input.mouse.x <= x + w && input.mouse.y >= y && input.mouse.y <= y + h;
}

// ---- Gamepad -----------------------------------------------------------------
//
// A standard-mapping pad flies the skiff beside the keyboard: left stick
// (or D-pad) turns and burns, X holds the scoop, Y docks, Start pauses,
// and A confirms — it drops both an Enter press (menus, debrief) and a
// Space press (scan) into the same pressed set the keyboard fills, and
// each phase's handler consumes the one it understands. Polled once per
// frame from the main loop; with no pad connected it is a cheap no-op,
// and every read is guarded so headless browsers degrade silently.

export function held(input, name) {
  return !!(input[name] || (input.padHeld && input.padHeld[name]));
}

const PAD_PRESS = {
  0: ['Enter', 'Space'], // A: confirm in menus, scan in flight
  1: ['Escape'], // B: back / close
  3: ['KeyF'], // Y: dock / undock
  9: ['KeyP'], // Start: pause
  12: ['ArrowUp'], // D-pad doubles as menu navigation
  13: ['ArrowDown'],
};

export function pollGamepad(input) {
  const pad = input.gamepad;
  pad.polls += 1;
  let gp = null;
  if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
    const pads = navigator.getGamepads();
    if (pads) {
      for (const candidate of pads) {
        if (candidate && candidate.connected) { gp = candidate; break; }
      }
    }
  }
  pad.connected = !!gp;
  pad.id = gp ? gp.id : '';
  input.padHeld.left = false;
  input.padHeld.right = false;
  input.padHeld.thrust = false;
  input.padHeld.brake = false;
  input.padHeld.harvest = false;
  if (!gp) {
    pad.prevButtons = [];
    return;
  }
  const axisX = gp.axes && Math.abs(gp.axes[0] || 0) > 0.35 ? gp.axes[0] : 0;
  const axisY = gp.axes && Math.abs(gp.axes[1] || 0) > 0.35 ? gp.axes[1] : 0;
  if (axisX < 0) input.padHeld.left = true;
  if (axisX > 0) input.padHeld.right = true;
  if (axisY < 0) input.padHeld.thrust = true;
  if (axisY > 0) input.padHeld.brake = true;
  const down = (i) => !!(gp.buttons && gp.buttons[i] && gp.buttons[i].pressed);
  if (down(14)) input.padHeld.left = true;
  if (down(15)) input.padHeld.right = true;
  if (down(12)) input.padHeld.thrust = true;
  if (down(13)) input.padHeld.brake = true;
  if (down(2)) input.padHeld.harvest = true; // X: hold to harvest
  const prev = pad.prevButtons;
  for (const key of Object.keys(PAD_PRESS)) {
    const i = Number(key);
    if (down(i) && !prev[i]) {
      for (const code of PAD_PRESS[key]) input.pressed.add(code);
    }
  }
  pad.prevButtons = gp.buttons ? Array.from(gp.buttons, (b) => !!(b && b.pressed)) : [];
}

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

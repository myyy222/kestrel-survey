// Keyboard + mouse. One-press actions are consumed on read: reading an action
// deletes it from the set, so one press fires exactly once even when a slow
// frame runs the fixed step twice before the frame ends.
export class Input {
  constructor() {
    this.held = new Set(); // key codes currently down
    this.pressed = new Set(); // one-press actions, consumed on read
    this.mouse = { x: 0, y: 0, clicked: false, cx: 0, cy: 0 };
  }

  attach(canvas) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.held.add(e.code);
      const map = {
        Space: 'scan', KeyE: 'interact', KeyM: 'chart', KeyP: 'pause',
        Escape: 'pause', KeyU: 'mute', KeyR: 'restart', Enter: 'confirm',
      };
      if (map[e.code]) this.pressed.add(map[e.code]);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => { this.held.clear(); });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.cx = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.cy = (e.clientY - r.top) * (canvas.height / r.height);
      this.mouse.clicked = true;
    });
  }

  // True once per press; the action is gone after this call.
  take(action) {
    if (!this.pressed.has(action)) return false;
    this.pressed.delete(action);
    return true;
  }

  // True once per click; the click is gone after this call.
  takeClick() {
    if (!this.mouse.clicked) return null;
    this.mouse.clicked = false;
    return { x: this.mouse.cx, y: this.mouse.cy };
  }

  thrustDir() {
    let x = 0, y = 0;
    if (this.held.has('KeyA') || this.held.has('ArrowLeft')) x -= 1;
    if (this.held.has('KeyD') || this.held.has('ArrowRight')) x += 1;
    if (this.held.has('KeyW') || this.held.has('ArrowUp')) y -= 1;
    if (this.held.has('KeyS') || this.held.has('ArrowDown')) y += 1;
    return { x, y };
  }

  get boost() {
    return this.held.has('ShiftLeft') || this.held.has('ShiftRight');
  }

  // Drop every queued one-press action without touching held keys.
  // The game calls this when leaving a non-playing screen, so a Space or
  // E pressed while docked, paused, or on the title does not fire stale
  // the moment play resumes (undock, launch, unpause).
  clearPressed() {
    this.pressed.clear();
  }

  // Virtual input for the screenshot autopilot: set held keys directly.
  setHeld(codes) {
    this.held = new Set(codes);
  }
  press(action) {
    this.pressed.add(action);
  }
  clear() {
    this.held.clear();
    this.pressed.clear();
    this.mouse.clicked = false;
  }
}

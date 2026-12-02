// Keyboard, mouse and touch, reduced to one snapshot per fixed step. Button presses are queued
// so a dash or nova pressed between two steps is never lost, and a held key is buffered for a
// few frames so a dash fires the moment its cooldown ends.

import { VIEW_W, VIEW_H } from './config.js';

const DIRECTION_KEYS = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
};

const ACTION_KEYS = {
  Space: 'dash',
  ShiftLeft: 'dash',
  ShiftRight: 'nova',
  KeyE: 'nova',
  KeyJ: 'dash',
  KeyK: 'nova',
  KeyP: 'pause',
  Escape: 'pause',
  Enter: 'confirm',
  KeyM: 'mute',
  KeyR: 'restart',
};

/** The canvas is letterboxed; pointer events arrive in CSS pixels and are mapped to game units. */
 function screenToView(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
  const ox = rect.left + (rect.width - VIEW_W * scale) / 2;
  const oy = rect.top + (rect.height - VIEW_H * scale) / 2;
  return { x: (clientX - ox) / scale, y: (clientY - oy) / scale };
}

export function createInput(canvas) {
  const held = new Set();
  const queued = { dash: 0, nova: 0, pause: 0, confirm: 0, mute: 0, restart: 0 };
  const buffered = { dash: 0, nova: 0 };
  const pointer = { x: VIEW_W / 2, y: VIEW_H / 2, inside: false, down: false, touched: false, movedAt: -10 };
  let clock = 0;

  function press(action) {
    if (action === 'dash' || action === 'nova') buffered[action] = Math.max(buffered[action], 8);
    else if (action in queued) queued[action] = 1;
  }

  function onKeyDown(event) {
    const dir = DIRECTION_KEYS[event.code];
    if (dir) {
      held.add(dir);
      event.preventDefault();
      return;
    }
    const action = ACTION_KEYS[event.code];
    if (!action) return;
    if (!event.repeat) press(action);
    event.preventDefault();
  }

  function onKeyUp(event) {
    const dir = DIRECTION_KEYS[event.code];
    if (dir) held.delete(dir);
  }

  function movePointer(event) {
    const p = screenToView(canvas, event.clientX, event.clientY);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.inside = p.x > 0 && p.x < VIEW_W && p.y > 0 && p.y < VIEW_H;
    pointer.movedAt = clock;
  }

  canvas.addEventListener('pointermove', (event) => {
    movePointer(event);
  });

  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture?.(event.pointerId);
    movePointer(event);
    pointer.down = true;
    if (event.pointerType === 'touch') pointer.touched = true;
    if (event.button === 2) press('nova');
    else {
      press('confirm');
      press('dash');
    }
    event.preventDefault();
  });

  canvas.addEventListener('pointerup', (event) => {
    pointer.down = false;
    event.preventDefault();
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('blur', () => held.clear());
  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);

  return {
    /** Called once per real frame to age the buffers. */
    tick(dt) {
      clock += dt;
      for (const key of Object.keys(buffered)) if (buffered[key] > 0) buffered[key] -= 1;
    },
    /** The per-step snapshot. `take()` clears the edges so each press is used once. */
    read() {
      const ax = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
      const ay = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
      const usePointer = pointer.inside && clock - pointer.movedAt < 3.5;
      return {
        ax,
        ay,
        pointer: usePointer ? { x: pointer.x, y: pointer.y } : null,
        down: pointer.down,
        dashHeld: buffered.dash > 0,
        novaHeld: buffered.nova > 0,
        pause: queued.pause > 0,
        confirm: queued.confirm > 0,
        mute: queued.mute > 0,
        restart: queued.restart > 0,
      };
    },
    consume(kind) {
      if (kind === 'dash' || kind === 'nova') buffered[kind] = 0;
      else if (kind in queued) queued[kind] = 0;
    },
    consumeAll() {
      buffered.dash = 0;
      buffered.nova = 0;
      for (const key of Object.keys(queued)) queued[key] = 0;
    },
    pointerState: pointer,
  };
}

/** A synthetic input used by the attract-mode autopilot: same shape, filled by a planner. */
export function createVirtualInput() {
  const state = { ax: 0, ay: 0, pointer: null, down: false, dashHeld: false, novaHeld: false, pause: false, confirm: false, mute: false, restart: false };
  return {
    tick() {},
    read() {
      return state;
    },
    consume(kind) {
      if (kind === 'dash') state.dashHeld = false;
      if (kind === 'nova') state.novaHeld = false;
    },
    consumeAll() {},
    pointerState: { x: 0, y: 0, inside: false, down: false, touched: false, movedAt: -10 },
    set(intent) {
      state.ax = intent.ax || 0;
      state.ay = intent.ay || 0;
      state.dashHeld = Boolean(intent.dash);
      state.novaHeld = Boolean(intent.nova);
      state.pointer = null;
    },
  };
}

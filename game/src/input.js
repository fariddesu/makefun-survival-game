// Unified keyboard & mouse input manager mapping canvas pointer coordinates to world space.
import { VIEW } from './config.js';

export function createInput(canvas, handlers) {
  const state = {
    keys: new Set(),
    mouseX: VIEW.width * 0.5,
    mouseY: VIEW.height * 0.5,
    worldMouseX: 0,
    worldMouseY: 0,
    mouseDown: false,
    mouseMoved: false,
  };

  const toCanvasCoords = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    state.mouseX = ((clientX - rect.left) / rect.width) * VIEW.width;
    state.mouseY = ((clientY - rect.top) / rect.height) * VIEW.height;
    state.mouseMoved = true;
  };

  const onKeyDown = (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(event.code)) {
      event.preventDefault();
    }
    const fresh = !state.keys.has(event.code);
    state.keys.add(event.code);
    if (fresh && handlers.onKeyPress) {
      handlers.onKeyPress(event.code);
    }
  };

  const onKeyUp = (event) => {
    state.keys.delete(event.code);
  };

  const onPointerMove = (event) => {
    toCanvasCoords(event.clientX, event.clientY);
  };

  const onPointerDown = (event) => {
    toCanvasCoords(event.clientX, event.clientY);
    if (event.button === 2) {
      handlers.onSecondaryClick?.();
      return;
    }
    if (event.button === 0) {
      state.mouseDown = true;
      handlers.onPrimaryClick?.();
    }
  };

  const onPointerUp = (event) => {
    if (event.button === 0) state.mouseDown = false;
  };

  const onContextMenu = (event) => {
    event.preventDefault();
  };

  const onBlur = () => {
    state.keys.clear();
    state.mouseDown = false;
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    state,
    updateWorldMouse(camera) {
      state.worldMouseX = camera.x - VIEW.width * 0.5 + state.mouseX;
      state.worldMouseY = camera.y - VIEW.height * 0.5 + state.mouseY;
    },
  };
}

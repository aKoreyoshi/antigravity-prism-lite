/**
 * antigravity-prism-lite v2 — Mascot Extension Slot (Reserved Empty Channel).
 * Intentionally mounts 0 DOM nodes and consumes 0 CPU/GPU until a custom mascot
 * renderer/state machine is plugged into this channel in a future iteration.
 */
(() => {
  'use strict';
  if (typeof window === 'undefined') return;

  try {
    window.__prismMascotController?.teardown?.();
  } catch {
    // Ignore
  }

  let active = true;

  window.__prismMascotController = Object.freeze({
    version: 1,
    placeholder: true,
    isActive: () => active,
    sync() {
      // Extension point: subscribe to prism-lite:state here in future versions
    },
    teardown() {
      active = false;
    },
  });
})();

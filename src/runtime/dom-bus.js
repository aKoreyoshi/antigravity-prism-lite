/**
 * antigravity-prism-lite v2 — Unified DOM Observation Bus & 3-Tier Performance Scheduler.
 * - Shares a single MutationObserver across all injected channels.
 * - Coalesces bursts during scrolling or streaming replies.
 * - Exposes visibility/blur freeze listeners so animations and video wallpapers drop to 0 CPU/GPU.
 * - Cleanly disposes prior instance on hot reload.
 */
(() => {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  try {
    window.__prismDomBus?.dispose?.();
  } catch {
    // Ignore prior cleanup errors
  }

  const PERF_CAPS = Object.freeze({
    performance: Object.freeze({ mode: 'performance', maxFps: 30, maxDpr: 1, disableBlur: true, throttleMs: 240 }),
    balanced: Object.freeze({ mode: 'balanced', maxFps: 60, maxDpr: 1.5, disableBlur: false, throttleMs: 140 }),
    quality: Object.freeze({ mode: 'quality', maxFps: 120, maxDpr: 2, disableBlur: false, throttleMs: 90 }),
  });

  function detectLowEndHardware() {
    try {
      const mem = Number(navigator.deviceMemory || 0);
      const cores = Number(navigator.hardwareConcurrency || 0);
      if (mem > 0 && mem <= 4) return true;
      if (cores > 0 && cores <= 4 && !(mem >= 8)) return true;
    } catch {
      // Ignore navigator errors
    }
    return false;
  }

  const subs = new Map();
  const visSubs = new Set();
  let observer = null;
  let scrollBusyUntil = 0;
  let perfModeSetting = 'auto';
  let disposed = false;

  function resolvePerfCaps() {
    let resolved = perfModeSetting;
    if (!resolved || resolved === 'auto') {
      resolved = detectLowEndHardware() ? 'performance' : 'balanced';
    }
    if (!PERF_CAPS[resolved]) resolved = 'balanced';
    return PERF_CAPS[resolved];
  }

  function prefersReducedMotion() {
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      return false;
    }
  }

  function isHidden() {
    return Boolean(document.hidden);
  }

  function isScrolling() {
    return Date.now() < scrollBusyUntil;
  }

  function flushSubscriber(entry) {
    entry.timer = 0;
    if (disposed) return;
    if (entry.deferWhileScrolling && isScrolling()) {
      entry.timer = window.setTimeout(() => flushSubscriber(entry), 120);
      return;
    }
    const records = entry.queue.splice(0, entry.queue.length);
    try {
      entry.cb(records);
    } catch {
      // Isolate channel callback errors
    }
  }

  function dispatchMutations(mutations) {
    if (disposed || subs.size === 0) return;
    const caps = resolvePerfCaps();
    for (const entry of subs.values()) {
      if (entry.filter) {
        let matched = false;
        for (let i = 0; i < mutations.length; i += 1) {
          if (entry.filter(mutations[i])) {
            entry.queue.push(mutations[i]);
            matched = true;
          }
        }
        if (!matched) continue;
      } else {
        for (let i = 0; i < mutations.length; i += 1) {
          entry.queue.push(mutations[i]);
        }
      }
      if (!entry.timer) {
        const delay = entry.throttleMs != null ? entry.throttleMs : caps.throttleMs;
        entry.timer = window.setTimeout(() => flushSubscriber(entry), Math.max(16, delay));
      }
    }
  }

  function ensureObserver() {
    if (observer || disposed || !document.body) return;
    observer = new MutationObserver(dispatchMutations);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        'class',
        'style',
        'data-testid',
        'data-active',
        'data-selected',
        'aria-selected',
        'data-cascade-id',
        'data-agy-theme',
        'data-prism-theme',
        'aria-expanded',
      ],
    });
  }

  function onScroll() {
    scrollBusyUntil = Date.now() + 180;
  }

  function onVisibility() {
    const hidden = isHidden();
    for (const fn of visSubs) {
      try {
        fn(hidden);
      } catch {
        // Ignore
      }
    }
  }

  let lastComposerHoverEl = null;

  function clearComposerHover() {
    if (lastComposerHoverEl) {
      lastComposerHoverEl.removeAttribute('data-prism-composer-hover');
      lastComposerHoverEl = null;
    }
  }

  function isPrismaticBorderEligible() {
    const root = document.documentElement;
    if (!root) return false;
    return Boolean(root.getAttribute('data-prism-theme') || root.getAttribute('data-prism-wallpaper') === 'on');
  }

  function syncComposerGenerating() {
    const box = document.querySelector('[data-testid="agent-input-box"]');
    if (!box) return;
    if (!isPrismaticBorderEligible()) {
      box.removeAttribute('data-prism-generating');
      return;
    }
    const cancelBtn = box.querySelector('[data-testid="input-cancel-button"]');
    let active = false;
    if (cancelBtn) {
      const r = cancelBtn.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) active = true;
    }
    if (active) box.setAttribute('data-prism-generating', '1');
    else box.removeAttribute('data-prism-generating');
  }

  function onGlobalPointerMove(ev) {
    if (!isPrismaticBorderEligible()) {
      clearComposerHover();
      return;
    }
    const box = document.querySelector('[data-testid="agent-input-box"]');
    if (!box) {
      clearComposerHover();
      return;
    }
    const r = box.getBoundingClientRect();
    const pad = 12;
    const over =
      r.width > 40 &&
      ev.clientX >= r.left - pad &&
      ev.clientX <= r.right + pad &&
      ev.clientY >= r.top - pad &&
      ev.clientY <= r.bottom + pad;
    if (over) {
      if (lastComposerHoverEl && lastComposerHoverEl !== box) {
        lastComposerHoverEl.removeAttribute('data-prism-composer-hover');
      }
      const lx = Math.max(0, Math.min(Math.round(r.width), Math.round(ev.clientX - r.left)));
      const ly = Math.max(0, Math.min(Math.round(r.height), Math.round(ev.clientY - r.top)));
      box.style.setProperty('--prism-cx', `${lx}px`);
      box.style.setProperty('--prism-cy', `${ly}px`);
      box.setAttribute('data-prism-composer-hover', '1');
      lastComposerHoverEl = box;
    } else {
      clearComposerHover();
    }
  }

  window.addEventListener('scroll', onScroll, { capture: true, passive: true });
  window.addEventListener('wheel', onScroll, { capture: true, passive: true });
  window.addEventListener('pointermove', onGlobalPointerMove, { passive: true });
  document.addEventListener('pointerleave', clearComposerHover, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  const genInterval = window.setInterval(syncComposerGenerating, 400);

  const api = Object.freeze({
    subscribe(id, cb, opts = {}) {
      if (disposed || typeof cb !== 'function') return () => {};
      const key = String(id || `sub_${Math.random().toString(36).slice(2)}`);
      const prev = subs.get(key);
      if (prev && prev.timer) clearTimeout(prev.timer);
      subs.set(key, {
        id: key,
        cb,
        filter: typeof opts.filter === 'function' ? opts.filter : null,
        throttleMs: typeof opts.throttleMs === 'number' ? opts.throttleMs : null,
        deferWhileScrolling: opts.deferWhileScrolling !== false,
        queue: [],
        timer: 0,
      });
      ensureObserver();
      return () => {
        const cur = subs.get(key);
        if (cur && cur.timer) clearTimeout(cur.timer);
        subs.delete(key);
      };
    },
    onVisibility(cb) {
      if (disposed || typeof cb !== 'function') return () => {};
      visSubs.add(cb);
      return () => visSubs.delete(cb);
    },
    setPerfMode(mode) {
      perfModeSetting = typeof mode === 'string' ? mode : 'auto';
      if (document.documentElement) {
        document.documentElement.setAttribute('data-prism-perf', resolvePerfCaps().mode);
      }
    },
    getPerfCaps: resolvePerfCaps,
    prefersReducedMotion,
    isHidden,
    isScrolling,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const entry of subs.values()) {
        if (entry.timer) clearTimeout(entry.timer);
      }
      subs.clear();
      visSubs.clear();
      try {
        observer?.disconnect();
      } catch {
        // Ignore
      }
      observer = null;
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('wheel', onScroll, { capture: true });
      window.removeEventListener('pointermove', onGlobalPointerMove);
      document.removeEventListener('pointerleave', clearComposerHover);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(genInterval);
      clearComposerHover();
    },
  });

  window.__prismDomBus = api;
})();

/*
 * antigravity-prism-lite — Empty-Only Tight 0/1 Binary Matrix & Prismatic Composer Border (v2.3)
 * - Background 0/1 ripple matrix renders STRICTLY on empty new conversations only
 *   (immediately clears on any conversation with messages so reading stays distraction-free).
 * - Pure tightly-packed 0/1 digits (9.5 x 11.5px woven density, zero radial color glow halos,
 *   delicate low-contrast opacity, zero idle GPU once ripples settle, exact evenodd cutout
 *   around composer & welcome card).
 * - Drives the two-state prismatic composer border:
 *   1. Idle hover: sets --prism-cx & data-prism-composer-hover="1" so top/bottom border prism
 *      highlights glide smoothly with the cursor.
 *   2. Generating: detects live [data-testid="input-cancel-button"] to light the full 360deg
 *      flowing prismatic border until the response finishes.
 */
(function initPrismLiteAmbient() {
  const RUNTIME_VERSION = '2.3.0';
  if (window.__prismLiteAmbientInitialized && window.__prismLiteAmbientVersion === RUNTIME_VERSION) return;
  if (typeof window.__prismLiteDisposeAmbient === 'function') {
    window.__prismLiteDisposeAmbient();
  }
  window.__prismLiteAmbientInitialized = true;
  window.__prismLiteAmbientVersion = RUNTIME_VERSION;

  const CANVAS_ID = 'ag-prism-lite-ambient-canvas';
  // Tight, nearly flush binary matrix grid
  const CELL_W = 9.5;
  const CELL_H = 11.5;
  const MAX_RIPPLES = 16;
  const DARK_CLS = ['dark', 'dark-theme', 'theme-dark'];
  const LIGHT_CLS = ['light', 'light-theme', 'theme-light'];
  const ALL_MODE_CLS = [...DARK_CLS, ...LIGHT_CLS];

  let latestState = window.__prismLiteState || null;
  let enabled = true;
  let rafId = 0;
  let resizeObserver = null;
  let stateObserver = null;
  let attrObserver = null;
  let observedHost = null;
  let resizeDebounce = null;
  let genDebounce = null;
  let lastHoveredBox = null;

  let paneRect = { left: 0, top: 44, width: 800, height: 600 };
  let cols = 0;
  let rows = 0;
  let bits = new Uint8Array(0);
  let phases = new Float32Array(0);

  let pointerX = -9999;
  let pointerY = -9999;
  let targetX = -9999;
  let targetY = -9999;
  let lastDropX = -9999;
  let lastDropY = -9999;
  let lastDropTs = 0;
  let lastMoveTs = 0;
  let cursorEnergy = 0;
  let pointerInside = false;

  const ripples = [];

  const prefersReducedMotion = () =>
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function hexToRgb(hex, fallback) {
    if (typeof hex !== 'string') return fallback;
    const m = hex.trim().match(/^#([0-9a-f]{6})$/i);
    if (!m) return fallback;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function getActiveTheme(state) {
    const themes = Array.isArray(state?.themes) ? state.themes : [];
    const id = state?.settings?.activeThemeId || 'obsidian-night';
    return themes.find((t) => t.id === id) || null;
  }

  function isEmptyNewChatActive() {
    return document.documentElement.getAttribute('data-prism-empty-chat') === '1';
  }

  function ensureCanvas() {
    let canvas = document.getElementById(CANVAS_ID);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = CANVAS_ID;
      canvas.setAttribute('data-prism-lite', '1');
      canvas.style.position = 'fixed';
      canvas.style.pointerEvents = 'none';
      canvas.style.zIndex = '2';
      canvas.style.mixBlendMode = 'normal';
      canvas.style.display = 'block';
      (document.body || document.documentElement).appendChild(canvas);
    }
    return canvas;
  }

  const canvas = ensureCanvas();
  const ctx = canvas.getContext('2d');

  function computePaneRect() {
    const overview = document.querySelector('[data-testid="overview-panel-host"]');
    if (overview) {
      const r = overview.getBoundingClientRect();
      if (r.width > 200 && r.height > 200) {
        return {
          left: Math.round(r.left),
          top: Math.round(r.top),
          width: Math.round(r.width),
          height: Math.round(r.height),
        };
      }
    }
    const sidebar = document.querySelector('[data-testid="conversation-list-sidebar"]');
    const left = sidebar ? Math.max(0, Math.round(sidebar.getBoundingClientRect().right)) : 0;
    return {
      left,
      top: 44,
      width: Math.max(200, Math.round(window.innerWidth - left)),
      height: Math.max(200, Math.round(window.innerHeight - 44)),
    };
  }

  function rebuildGrid(w, h) {
    const nextCols = Math.ceil(w / CELL_W) + 1;
    const nextRows = Math.ceil(h / CELL_H) + 1;
    if (nextCols === cols && nextRows === rows && bits.length === nextCols * nextRows) return;
    cols = nextCols;
    rows = nextRows;
    const total = cols * rows;
    bits = new Uint8Array(total);
    phases = new Float32Array(total);
    let seed = 24681357;
    for (let i = 0; i < total; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      bits[i] = (seed >>> 24) & 1;
      phases[i] = ((seed >>> 8) & 0xffff) / 65536;
    }
  }

  function traceRoundedRect(c, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y);
    c.arcTo(x + w, y, x + w, y + rad, rad);
    c.lineTo(x + w, y + h - rad);
    c.arcTo(x + w, y + h, x + w - rad, y + h, rad);
    c.lineTo(x + rad, y + h);
    c.arcTo(x, y + h, x, y + h - rad, rad);
    c.lineTo(x, y + rad);
    c.arcTo(x, y, x + rad, y, rad);
    c.closePath();
  }

  function applySurfaceCutoutClip() {
    ctx.beginPath();
    ctx.rect(0, 0, paneRect.width, paneRect.height);

    const composer = document.querySelector('[data-testid="agent-input-box"]');
    if (composer) {
      const r = composer.getBoundingClientRect();
      if (r.width > 40 && r.height > 20) {
        traceRoundedRect(
          ctx,
          r.left - paneRect.left - 3,
          r.top - paneRect.top - 3,
          r.width + 6,
          r.height + 6,
          22,
        );
      }
    }

    const welcome = document.getElementById('ag-prism-lite-welcome');
    if (welcome && welcome.style.display !== 'none') {
      const r = welcome.getBoundingClientRect();
      if (r.width > 40 && r.height > 20) {
        traceRoundedRect(
          ctx,
          r.left - paneRect.left - 2,
          r.top - paneRect.top - 2,
          r.width + 4,
          r.height + 4,
          17,
        );
      }
    }

    ctx.clip('evenodd');
  }

  function spawnRipple(x, y, isClick) {
    const now = performance.now();
    if (ripples.length >= MAX_RIPPLES) {
      ripples.shift();
    }
    ripples.push({
      x,
      y,
      born: now,
      speed: isClick ? 0.28 : 0.21,
      maxR: isClick ? 320 : 195,
      band: isClick ? 42 : 34,
      duration: isClick ? 1180 : 920,
      strength: isClick ? 1.15 : 0.85,
    });
  }

  function resizeCanvas() {
    paneRect = computePaneRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.style.left = `${paneRect.left}px`;
    canvas.style.top = `${paneRect.top}px`;
    canvas.style.width = `${paneRect.width}px`;
    canvas.style.height = `${paneRect.height}px`;
    const bw = Math.max(1, Math.round(paneRect.width * dpr));
    const bh = Math.max(1, Math.round(paneRect.height * dpr));
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    rebuildGrid(paneRect.width, paneRect.height);
  }

  function clearCanvas() {
    if (!ctx) return;
    ctx.clearRect(0, 0, paneRect.width, paneRect.height);
  }

  function stopAndClearMatrix() {
    ripples.length = 0;
    cursorEnergy = 0;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    clearCanvas();
  }

  function drawFrame(nowTs) {
    rafId = 0;
    // Strictly render ONLY on empty new conversations; never clutter active chats with messages
    if (!enabled || !ctx || prefersReducedMotion() || !isEmptyNewChatActive()) {
      stopAndClearMatrix();
      return;
    }

    const sinceMove = nowTs - lastMoveTs;
    pointerX += (targetX - pointerX) * 0.30;
    pointerY += (targetY - pointerY) * 0.30;

    if (pointerInside && sinceMove < 200) {
      cursorEnergy += (1 - cursorEnergy) * 0.24;
    } else {
      cursorEnergy *= 0.88;
      if (cursorEnergy < 0.015) cursorEnergy = 0;
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      if (nowTs - ripples[i].born >= ripples[i].duration) {
        ripples.splice(i, 1);
      }
    }

    clearCanvas();

    if (ripples.length === 0 && cursorEnergy <= 0.015) {
      return; // Halt rAF completely -> 0% idle CPU/GPU
    }

    const theme = getActiveTheme(latestState);
    const isLight = theme?.mode === 'light';
    // Soft, restrained neutral-tinted digits (no gaudy colored glow clouds)
    const baseRgb = hexToRgb(theme?.tokens?.muted, isLight ? [110, 126, 154] : [132, 152, 186]);
    const accentRgb = hexToRgb(theme?.tokens?.accent, isLight ? [59, 110, 245] : [96, 165, 250]);
    const crestRgb = [
      Math.round(baseRgb[0] * 0.52 + accentRgb[0] * 0.48),
      Math.round(baseRgb[1] * 0.52 + accentRgb[1] * 0.48),
      Math.round(baseRgb[2] * 0.52 + accentRgb[2] * 0.48),
    ];

    let minX = paneRect.width;
    let maxX = 0;
    let minY = paneRect.height;
    let maxY = 0;

    const activeWaves = [];
    for (let i = 0; i < ripples.length; i++) {
      const rp = ripples[i];
      const age = nowTs - rp.born;
      const life = age / rp.duration;
      const waveR = Math.min(rp.maxR, age * rp.speed);
      const fade = Math.pow(1 - life, 1.4) * rp.strength;
      const outer = waveR + rp.band * 1.85;
      activeWaves.push({ x: rp.x, y: rp.y, waveR, band: rp.band, fade, outer });

      if (rp.x - outer < minX) minX = rp.x - outer;
      if (rp.x + outer > maxX) maxX = rp.x + outer;
      if (rp.y - outer < minY) minY = rp.y - outer;
      if (rp.y + outer > maxY) maxY = rp.y + outer;
    }

    const cursorR = 130;
    if (cursorEnergy > 0.015) {
      if (pointerX - cursorR < minX) minX = pointerX - cursorR;
      if (pointerX + cursorR > maxX) maxX = pointerX + cursorR;
      if (pointerY - cursorR < minY) minY = pointerY - cursorR;
      if (pointerY + cursorR > maxY) maxY = pointerY + cursorR;
    }

    ctx.save();
    applySurfaceCutoutClip();

    const minCol = Math.max(0, Math.floor(minX / CELL_W));
    const maxCol = Math.min(cols - 1, Math.ceil(maxX / CELL_W));
    const minRow = Math.max(0, Math.floor(minY / CELL_H));
    const maxRow = Math.min(rows - 1, Math.ceil(maxY / CELL_H));

    ctx.font = '500 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const flipBucket = Math.floor(nowTs / 115);
    const cursorInvSq = 1 / (cursorR * cursorR * 0.48);
    // Deliberately soft, airy opacity for refined readability
    const peakAlpha = isLight ? 0.25 : 0.30;

    for (let r = minRow; r <= maxRow; r++) {
      const cy = r * CELL_H + CELL_H * 0.5;
      for (let c = minCol; c <= maxCol; c++) {
        const cx = c * CELL_W + CELL_W * 0.5;

        let waveSum = 0;
        for (let w = 0; w < activeWaves.length; w++) {
          const aw = activeWaves[w];
          const dx = cx - aw.x;
          const dy = cy - aw.y;
          if (Math.abs(dx) > aw.outer || Math.abs(dy) > aw.outer) continue;
          const dist = Math.hypot(dx, dy);
          const diff = (dist - aw.waveR) / aw.band;
          if (diff > 1.9 || diff < -1.9) continue;
          waveSum += Math.exp(-(diff * diff)) * aw.fade;
        }

        let focus = 0;
        if (cursorEnergy > 0.015) {
          const cdx = cx - pointerX;
          const cdy = cy - pointerY;
          const d2 = cdx * cdx + cdy * cdy;
          if (d2 < cursorR * cursorR) {
            focus = Math.exp(-d2 * cursorInvSq) * cursorEnergy * 0.56;
          }
        }

        const intensity = Math.min(1, waveSum + focus);
        if (intensity < 0.06) continue;

        const idx = r * cols + c;
        const ph = phases[idx];
        const flipNow = waveSum > 0.24 && (((flipBucket + Math.floor(ph * 13)) % 5) === 0);
        const digit = (bits[idx] ^ (flipNow ? 1 : 0)) ? '1' : '0';

        const cr = Math.round(baseRgb[0] + (crestRgb[0] - baseRgb[0]) * intensity);
        const cg = Math.round(baseRgb[1] + (crestRgb[1] - baseRgb[1]) * intensity);
        const cb = Math.round(baseRgb[2] + (crestRgb[2] - baseRgb[2]) * intensity);
        const alpha = intensity * peakAlpha;

        ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha.toFixed(3)})`;
        ctx.fillText(digit, cx, cy);
      }
    }

    ctx.restore();

    if (ripples.length > 0 || cursorEnergy > 0.015) {
      rafId = window.requestAnimationFrame(drawFrame);
    }
  }

  function scheduleDraw() {
    if (!enabled || !isEmptyNewChatActive() || rafId) return;
    rafId = window.requestAnimationFrame(drawFrame);
  }

  function clearComposerHover() {
    if (lastHoveredBox) {
      lastHoveredBox.removeAttribute('data-prism-composer-hover');
      lastHoveredBox = null;
    }
  }

  function updateComposerHover(clientX, clientY) {
    const activeThemeId = latestState?.settings?.activeThemeId || 'obsidian-night';
    if (activeThemeId === 'official-default') {
      clearComposerHover();
      return false;
    }
    const box = document.querySelector('[data-testid="agent-input-box"]');
    if (!box) {
      clearComposerHover();
      return false;
    }
    const r = box.getBoundingClientRect();
    const pad = 8;
    const over =
      r.width > 40 &&
      clientX >= r.left - pad &&
      clientX <= r.right + pad &&
      clientY >= r.top - pad &&
      clientY <= r.bottom + pad;

    if (over) {
      if (lastHoveredBox && lastHoveredBox !== box) {
        lastHoveredBox.removeAttribute('data-prism-composer-hover');
      }
      const localX = Math.max(0, Math.min(Math.round(r.width), Math.round(clientX - r.left)));
      const localY = Math.max(0, Math.min(Math.round(r.height), Math.round(clientY - r.top)));
      box.style.setProperty('--prism-cx', `${localX}px`);
      box.style.setProperty('--prism-cy', `${localY}px`);
      box.setAttribute('data-prism-composer-hover', '1');
      lastHoveredBox = box;
      return true;
    }
    clearComposerHover();
    return false;
  }

  function syncGeneratingState() {
    const box = document.querySelector('[data-testid="agent-input-box"]');
    if (!box) return;
    const activeThemeId = latestState?.settings?.activeThemeId || 'obsidian-night';
    if (activeThemeId === 'official-default') {
      box.removeAttribute('data-prism-generating');
      return;
    }
    const cancelBtn = box.querySelector('[data-testid="input-cancel-button"]');
    let isGenerating = false;
    if (cancelBtn) {
      const r = cancelBtn.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) isGenerating = true;
    }
    if (isGenerating) {
      box.setAttribute('data-prism-generating', '1');
    } else {
      box.removeAttribute('data-prism-generating');
    }
  }

  function isOverWelcomeCard(clientX, clientY) {
    const welcome = document.getElementById('ag-prism-lite-welcome');
    if (welcome && welcome.style.display !== 'none') {
      const r = welcome.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) return true;
    }
    return false;
  }

  function onPointerMove(evt) {
    const overComposer = updateComposerHover(evt.clientX, evt.clientY);

    if (!enabled || prefersReducedMotion() || !isEmptyNewChatActive()) return;
    const lx = evt.clientX - paneRect.left;
    const ly = evt.clientY - paneRect.top;
    const inside = lx >= 0 && ly >= 0 && lx <= paneRect.width && ly <= paneRect.height;
    pointerInside = inside;
    if (!inside) {
      scheduleDraw();
      return;
    }
    if (pointerX < -1000) {
      pointerX = lx;
      pointerY = ly;
    }
    targetX = lx;
    targetY = ly;
    const now = performance.now();
    lastMoveTs = now;

    if (!overComposer && !isOverWelcomeCard(evt.clientX, evt.clientY)) {
      const moveDist = Math.hypot(lx - lastDropX, ly - lastDropY);
      if (moveDist >= 26 || (now - lastDropTs >= 80 && moveDist >= 7)) {
        spawnRipple(lx, ly, false);
        lastDropX = lx;
        lastDropY = ly;
        lastDropTs = now;
      }
    }
    scheduleDraw();
  }

  function onPointerDown(evt) {
    if (!enabled || prefersReducedMotion() || !isEmptyNewChatActive()) return;
    if (evt.button !== 0) return;
    const lx = evt.clientX - paneRect.left;
    const ly = evt.clientY - paneRect.top;
    if (lx < 0 || ly < 0 || lx > paneRect.width || ly > paneRect.height) return;
    const box = document.querySelector('[data-testid="agent-input-box"]');
    if (box) {
      const r = box.getBoundingClientRect();
      if (evt.clientX >= r.left && evt.clientX <= r.right && evt.clientY >= r.top && evt.clientY <= r.bottom) return;
    }
    if (isOverWelcomeCard(evt.clientX, evt.clientY)) return;
    spawnRipple(lx, ly, true);
    scheduleDraw();
  }

  function onPointerLeave() {
    pointerInside = false;
    clearComposerHover();
    scheduleDraw();
  }

  function onResize() {
    if (resizeDebounce) clearTimeout(resizeDebounce);
    resizeDebounce = setTimeout(() => {
      resizeCanvas();
      syncGeneratingState();
    }, 80);
  }

  function enforceBodyPolarity(theme) {
    if (!document.body || !theme || theme.id === 'official-default') return;
    const mode = theme.mode;
    if (mode !== 'light' && mode !== 'dark') return;
    if (!Array.isArray(window.__prismLiteOrigBodyModeClasses)) {
      window.__prismLiteOrigBodyModeClasses = ALL_MODE_CLS.filter((c) => document.body.classList.contains(c));
    }
    const want = mode === 'light' ? LIGHT_CLS : DARK_CLS;
    const drop = mode === 'light' ? DARK_CLS : LIGHT_CLS;
    drop.forEach((c) => document.body.classList.remove(c));
    want.forEach((c) => document.body.classList.add(c));
  }

  function syncAmbientState(state) {
    latestState = state;
    const activeTheme = getActiveTheme(state);
    const activeThemeId = state?.settings?.activeThemeId || 'obsidian-night';
    const userOn = state?.settings?.cursorAmbient !== false;
    enabled = userOn && activeThemeId !== 'official-default';

    enforceBodyPolarity(activeTheme);
    syncGeneratingState();

    if (enabled) {
      document.documentElement.setAttribute('data-prism-ambient', '1');
      canvas.style.display = 'block';
      resizeCanvas();
      const host = document.querySelector('[data-testid="overview-panel-host"]');
      if (typeof ResizeObserver === 'function' && host && host !== observedHost) {
        if (!resizeObserver) resizeObserver = new ResizeObserver(onResize);
        if (observedHost) resizeObserver.unobserve(observedHost);
        resizeObserver.observe(host);
        observedHost = host;
      }
      if (!isEmptyNewChatActive()) {
        stopAndClearMatrix();
      }
    } else {
      document.documentElement.removeAttribute('data-prism-ambient');
      canvas.style.display = 'none';
      stopAndClearMatrix();
    }
  }

  // Immediately clear 0/1 matrix when leaving empty new chat
  attrObserver = new MutationObserver(() => {
    if (!isEmptyNewChatActive()) {
      stopAndClearMatrix();
    }
  });
  attrObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-prism-empty-chat'],
  });

  // Watch composer button swaps (Send <-> Cancel) for instant State 2 generating border
  stateObserver = new MutationObserver(() => {
    if (genDebounce) clearTimeout(genDebounce);
    genDebounce = setTimeout(syncGeneratingState, 40);
  });
  stateObserver.observe(document.body || document.documentElement, { childList: true, subtree: true });

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  document.addEventListener('pointerleave', onPointerLeave, { passive: true });
  window.addEventListener('resize', onResize);

  window.__prismLiteRefreshAmbientLayers = function refreshAmbientLayers() {
    if (!isEmptyNewChatActive()) {
      stopAndClearMatrix();
    }
  };

  window.__prismLiteApplyAmbientState = function applyAmbientState(nextState) {
    syncAmbientState(nextState);
  };

  function onPrismState(ev) {
    const next = ev?.detail || window.__prismLiteState;
    if (next) syncAmbientState(next);
  }
  window.addEventListener('prism-lite:state', onPrismState);

  window.__prismLiteDisposeAmbient = function disposeAmbient() {
    enabled = false;
    stopAndClearMatrix();
    clearComposerHover();
    document.querySelectorAll('[data-prism-generating], [data-prism-composer-hover]').forEach((el) => {
      el.removeAttribute('data-prism-generating');
      el.removeAttribute('data-prism-composer-hover');
      el.style.removeProperty('--prism-cx');
    });
    if (resizeDebounce) clearTimeout(resizeDebounce);
    if (genDebounce) clearTimeout(genDebounce);
    if (resizeObserver) resizeObserver.disconnect();
    if (stateObserver) stateObserver.disconnect();
    if (attrObserver) attrObserver.disconnect();
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerdown', onPointerDown);
    document.removeEventListener('pointerleave', onPointerLeave);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('prism-lite:state', onPrismState);
    document.documentElement.removeAttribute('data-prism-ambient');
    canvas.remove();
    window.__prismLiteAmbientInitialized = false;
    window.__prismLiteAmbientVersion = null;
  };

  window.__prismAmbientController = Object.freeze({
    teardown: window.__prismLiteDisposeAmbient,
  });

  if (latestState) {
    syncAmbientState(latestState);
  } else {
    resizeCanvas();
    syncGeneratingState();
  }
})();

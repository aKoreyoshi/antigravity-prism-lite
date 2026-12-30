/**
 * antigravity-prism-lite v2.2 — Standalone Full-Window Custom Wallpaper Stage
 * - Mutually exclusive with curated plugin themes: runs cleanly atop Antigravity's native
 *   Light/Dark/System theme without any plugin theme palette conflict.
 * - Owns its own reversible <style id="ag-prism-lite-wallpaper-style"> so it works even
 *   when #ag-prism-lite-style is removed.
 * - Spans the entire client window (including left sidebar & top titlebar) in 'full' and
 *   'home' scopes via reversible [data-prism-wp-shell="1"] ancestor tagging, with optional
 *   'main' scope for main-pane-only coverage.
 * - Nonlinear top-to-bottom Alpha fade mask (100% -> 60% -> 25% -> 7% -> 0%) seamlessly
 *   dissolves into Antigravity's exact native var(--background) in both Light & Dark modes.
 * - Automatically pauses video playback when hidden, blurred, or outside active scope.
 */
(() => {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  try {
    window.__prismWallpaperController?.teardown?.();
  } catch {
    // Ignore
  }

  const LAYER_ID = 'ag-prism-lite-wallpaper-layer';
  const STYLE_ID = 'ag-prism-lite-wallpaper-style';
  const SHELL_ATTR = 'data-prism-wp-shell';
  const TOPBTN_ATTR = 'data-prism-wp-topbtn';
  const POSITION_MAP = Object.freeze({
    top: '50% 0%',
    center: '50% 50%',
    bottom: '50% 100%',
  });

  const WALLPAPER_CSS = `
    /* Standalone full-window & scoped wallpaper stylesheet (auto-removed on teardown)
       IMPORTANT: keep z-index: auto on #root / .agy-shell so we NEVER trap Settings dialogs
       or native popovers inside a low z-index stacking context below #ag-prism-lite-welcome! */
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] #root,
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] .agy-shell {
      position: relative !important;
      z-index: auto !important;
    }

    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [${SHELL_ATTR}="1"] {
      background-color: transparent !important;
      background-image: none !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
    }

    /* Main workspace transparency across all visible scopes (NEVER match generic utility classes inside dialogs/modals) */
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] #root,
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] .agy-shell,
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] .agy-inset-shell,
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] .agy-sheet,
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] .agy-home,
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] .browser-hole-opaque,
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="main-content-body"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="conversation-view"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="overview-panel-host"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="aux-pane-split"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="autoscroll-viewport"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="pane-titlebar"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="pane-titlebar"] > div,
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="window-controls-reserve"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="custom-window-controls"] {
      background-color: transparent !important;
      background-image: none !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
    }

    /* Pure CSS 0ms instant transparency for ALL right-side route views (Home, Chat, Aux Pane,
       Automation, Plugins & their sticky headers). Strictly scoped inside sidebar-split's right
       column so Settings modals, popovers, dropdown menus & dialogs are NEVER affected, and route
       transitions have ZERO solid-color flash. */
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="sidebar-split"] > :nth-child(3) :where(div, main, section, header, aside, nav):not([data-testid="agent-input-box"]):not([data-testid="user-message-bubble"]):not([role="dialog"]):not([role="menu"]):not([role="listbox"]):is(.bg-background, .bg-content, .bg-shell, .bg-shell-canvas, .bg-sidebar, .bg-onyx-frame, .browser-hole-opaque, [class*="bg-background"], [class*="bg-content"], [class*="bg-shell"], [class*="bg-sidebar"], [class*="bg-onyx-frame"], [class*="sticky"]) {
      background-color: transparent !important;
      background-image: none !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
    }

    /* Full-window scopes ('full' & 'home'): make left sidebar, sticky project headers, top titlebar & window-controls strip 100% seamless */
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) [data-testid="sidebar-split"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) [data-testid="conversation-list-sidebar"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) [data-testid="conversation-list-sidebar"] .bg-sidebar,
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) [data-testid="conversation-list-sidebar"] .bg-background,
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) [data-testid="conversation-list-sidebar"] .bg-shell,
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) [data-testid="conversation-list-sidebar"] [class*="sticky"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) [data-testid="titlebar"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) [data-testid="pane-titlebar"] > div,
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) [data-testid="titlebar"] > div {
      background-color: transparent !important;
      background-image: none !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
    }

    /* Top-right titlebar icon buttons (e.g. show/hide sidebar toggle): strip solid square fill/border
       so every titlebar icon blends seamlessly with subtle translucent hover feedback */
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="pane-titlebar"] button[aria-pressed="true"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="pane-titlebar"] button[data-state="on"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="pane-titlebar"] button[class*="bg-"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="titlebar"] button[aria-pressed="true"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="titlebar"] button[data-state="on"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [${TOPBTN_ATTR}="1"] {
      background-color: transparent !important;
      background-image: none !important;
      border-color: transparent !important;
      box-shadow: none !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
    }

    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [${TOPBTN_ATTR}="1"]:hover {
      background-color: color-mix(in srgb, var(--foreground, #ffffff) 12%, transparent) !important;
    }

    /* Settings modals, popovers & menus are never touched (no generic .bg-* overrides). */

    /* Remove inset box frame shadow/border so full-window wallpaper flows edge-to-edge */
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) .agy-inset-shell,
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) .agy-sheet {
      box-shadow: none !important;
      border-color: transparent !important;
    }

    /* Left sidebar uses smooth horizontal nonlinear fade vibrancy (no hard vertical border line) */
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) [data-testid="conversation-list-sidebar"] {
      border-right: none !important;
    }

    /* Soft structural hairline separating chat & right auxiliary pane when open */
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="aux-pane-split"] > :nth-child(2) {
      border-left: 1px solid color-mix(in srgb, var(--border, currentColor) 22%, transparent) !important;
    }

    /* Keep left sidebar solid native surface when user explicitly picks 'main' scope */
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"][data-prism-wallpaper-scope="main"] [data-testid="conversation-list-sidebar"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"][data-prism-wallpaper-scope="main"] .bg-sidebar {
      background-color: var(--sidebar, var(--shell, var(--background))) !important;
    }

    /* Seamless transcript-to-composer boundary (alpha feather instead of opaque 48px solid strip) */
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="conversation-view"] div[style*="linear-gradient(to top, var(--background)"] {
      display: none !important;
      opacity: 0 !important;
      background: transparent !important;
    }

    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="autoscroll-viewport"] {
      -webkit-mask-image: linear-gradient(
        to bottom,
        transparent 0px,
        #000 26px,
        #000 calc(100% - 34px),
        transparent 100%
      ) !important;
      mask-image: linear-gradient(
        to bottom,
        transparent 0px,
        #000 26px,
        #000 calc(100% - 34px),
        transparent 100%
      ) !important;
    }

    /* Translucent frosted glass controls adapted automatically to native Light/Dark tokens */
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) [data-testid="conversation-row-sidebar"][data-active="true"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) [data-testid="conversation-row-sidebar"][data-selected="true"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) [data-testid="conversation-row-sidebar"][aria-selected="true"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) .agy-sidebar-row[data-active="true"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) .agy-sidebar-row[data-selected="true"] {
      background-color: color-mix(in srgb, var(--card, var(--background, #151d30)) 58%, transparent) !important;
      backdrop-filter: blur(10px) saturate(125%) !important;
      -webkit-backdrop-filter: blur(10px) saturate(125%) !important;
    }

    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"]:not([data-prism-wallpaper-scope="main"]) [data-testid="new-conversation-button"] {
      background-color: color-mix(in srgb, var(--card, var(--background, #151d30)) 58%, transparent) !important;
      backdrop-filter: blur(10px) saturate(125%) !important;
      -webkit-backdrop-filter: blur(10px) saturate(125%) !important;
    }

    /* Two-state prismatic composer border in Wallpaper Mode:
       State 1 (idle hover): 2D 3-lobe spectrum ring tracking cursor (--prism-cx, --prism-cy)
       State 2 (generating): full 360deg rotating conic prism beam while AI responds */
    @property --prism-beam-angle {
      syntax: "<angle>";
      initial-value: 0deg;
      inherits: false;
    }

    @keyframes prism-beam-spin {
      to { --prism-beam-angle: 360deg; }
    }

    html[data-prism-wallpaper="on"] [data-testid="agent-input-box"] {
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      border-radius: 22px !important;
    }

    html[data-prism-wallpaper="on"] [data-testid="agent-input-box"] .surface-composer {
      position: relative !important;
      overflow: visible !important;
      padding: 2px !important;
      border-radius: 22px !important;
      background: color-mix(in srgb, var(--card, var(--background, #151d30)) 36%, transparent) !important;
      border: 1px solid color-mix(in srgb, var(--border, currentColor) 45%, transparent) !important;
      box-shadow: 0 10px 34px rgba(0, 0, 0, 0.24) !important;
      transition: box-shadow 220ms ease, border-color 200ms ease !important;
    }

    html[data-prism-wallpaper="on"] [data-testid="agent-input-box"] .surface-composer::after {
      content: "" !important;
      position: absolute !important;
      inset: -1px !important;
      padding: 2.25px !important;
      border-radius: inherit !important;
      z-index: 6 !important;
      pointer-events: none !important;
      opacity: 0;
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      -webkit-mask-composite: xor;
      mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      mask-composite: exclude;
      transition: opacity 200ms ease;
    }

    html[data-prism-wallpaper="on"] [data-testid="agent-input-box"][data-prism-composer-hover="1"]:not([data-prism-generating="1"]) .surface-composer::after {
      opacity: 1 !important;
      background:
        radial-gradient(155px 145px at calc(var(--prism-cx, 50%) - 46px) calc(var(--prism-cy, 50%) - 24px), #38BDF8 0%, rgba(99, 102, 241, 0.78) 46%, transparent 82%),
        radial-gradient(150px 145px at var(--prism-cx, 50%) var(--prism-cy, 50%), #EC4899 0%, rgba(168, 85, 247, 0.84) 45%, transparent 80%),
        radial-gradient(155px 145px at calc(var(--prism-cx, 50%) + 46px) calc(var(--prism-cy, 50%) + 24px), #F59E0B 0%, rgba(16, 185, 129, 0.78) 46%, transparent 82%) !important;
    }

    html[data-prism-wallpaper="on"] [data-testid="agent-input-box"][data-prism-generating="1"] .surface-composer::after {
      opacity: 1 !important;
      background: conic-gradient(
        from var(--prism-beam-angle),
        #38BDF8 0deg,
        #6366F1 62deg,
        #A855F7 120deg,
        #EC4899 180deg,
        #F59E0B 240deg,
        #10B981 300deg,
        #38BDF8 360deg
      ) !important;
      animation: prism-beam-spin 2.4s linear infinite !important;
    }

    html[data-prism-wallpaper="on"] [data-testid="agent-input-box"][data-prism-generating="1"] .surface-composer {
      border-color: transparent !important;
      box-shadow:
        0 0 22px -6px rgba(99, 102, 241, 0.42),
        0 0 14px -5px rgba(236, 72, 153, 0.30),
        0 10px 34px rgba(0, 0, 0, 0.24) !important;
    }

    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="agent-input-box"] .surface-composer-card {
      position: relative !important;
      z-index: 1 !important;
      border-radius: 19px !important;
      background: color-mix(in srgb, var(--card, var(--background, #151d30)) 86%, transparent) !important;
      backdrop-filter: blur(var(--prism-glass-blur, 14px)) saturate(120%) !important;
      -webkit-backdrop-filter: blur(var(--prism-glass-blur, 14px)) saturate(120%) !important;
      box-shadow: none !important;
    }

    /* Protect inner segmented pills & inputs inside Plugins/Automation headers from transparentizing */
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="sidebar-split"] > :nth-child(3) [data-slot="toggle-group"],
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"] [data-testid="sidebar-split"] > :nth-child(3) [data-testid="user-message-bubble"] {
      background-color: color-mix(in srgb, var(--card, var(--background, #151d30)) 76%, transparent) !important;
    }

    /* Preserve Electron native WebContentsView punch-through holes when built-in browser pane is open */
    html[data-prism-wallpaper="on"] [data-browser-hole]:not([data-browser-hole="false"]),
    html[data-prism-wallpaper="on"] body[data-has-browser-hole="true"] [data-pane-id][data-has-browser-hole="true"],
    html[data-prism-wallpaper="on"] body[data-has-drawer-browser-hole="true"] [data-browser-hole]:not([data-browser-hole="false"]) {
      background-color: transparent !important;
      background-image: none !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
    }

    /* Home greeting: pure text only (no background pill or border) */
    html[data-prism-wallpaper="on"][data-prism-wallpaper-visible="1"][data-prism-empty-chat="1"] [data-prism-greeting="1"] {
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      padding: 0 !important;
    }
  `;

  let styleEl = null;
  let layerEl = null;
  let mediaEl = null;
  let leftVeilEl = null;
  let topVeilEl = null;
  let scrimEl = null;
  let currentUrl = '';
  let currentType = '';
  let currentScope = 'full';
  let currentVisible = false;
  let windowBlurred = false;
  let visUnsub = null;
  let domBusUnsub = null;
  let polarityObserver = null;
  let resizeObserver = null;
  let observedTargets = [];
  let resizeRaf = 0;

  function ensureStyle() {
    if (styleEl && document.contains(styleEl)) return styleEl;
    const existing = document.getElementById(STYLE_ID);
    if (existing) existing.remove();
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.setAttribute('data-prism-managed', 'true');
    st.textContent = WALLPAPER_CSS;
    (document.head || document.documentElement).appendChild(st);
    styleEl = st;
    return st;
  }

  function resolveFallbackCanvasColor() {
    const body = document.body;
    const root = document.documentElement;
    const bodyAgy = body ? body.getAttribute('data-agy-theme') : null;
    if (bodyAgy === 'light') return '#F8FAFC';
    if (bodyAgy === 'dark') return '#111318';
    const rootAgy = root ? root.getAttribute('data-agy-theme') : null;
    if (rootAgy === 'light') return '#F8FAFC';
    if (rootAgy === 'dark') return '#111318';
    if (body && body.classList.contains('dark')) return '#111318';
    if (body && body.classList.contains('light')) return '#F8FAFC';
    try {
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
        return '#F8FAFC';
      }
    } catch {}
    return '#111318';
  }

  function resolveNativeCanvasCss() {
    return `var(--background, ${resolveFallbackCanvasColor()})`;
  }

  function syncBackdropPalette() {
    if (!layerEl) return;
    const canvasCss = resolveNativeCanvasCss();
    layerEl.style.backgroundColor = canvasCss;
    layerEl.style.backgroundImage = 'none';
    if (leftVeilEl) {
      leftVeilEl.style.backgroundColor = `color-mix(in srgb, ${canvasCss} 80%, transparent)`;
    }
    if (topVeilEl) {
      topVeilEl.style.backgroundColor = `color-mix(in srgb, ${canvasCss} 82%, transparent)`;
    }
    const wp = window.__prismLiteState?.settings?.wallpaper || {};
    if (scrimEl && wp.maskMode === 'uniform') {
      const opacity = Math.max(0, Math.min(0.95, Number(wp.scrimOpacity ?? 0)));
      if (opacity > 0.001) {
        scrimEl.style.backgroundColor = canvasCss;
      }
    }
  }

  /**
   * Plan B: Left sidebar horizontal nonlinear fade + frosted vibrancy veil.
   * Keeps sidebar text crisp against ANY bright/busy wallpaper while preserving ~20% live
   * wallpaper tint/glow and feathering smoothly into the clear right canvas with zero hard edge.
   */
  function syncLeftSidebarVeil() {
    if (!leftVeilEl) return;
    if (currentScope === 'main' || !currentVisible) {
      leftVeilEl.style.opacity = '0';
      return;
    }
    const sidebar = document.querySelector('[data-testid="conversation-list-sidebar"]');
    const sr = sidebar ? sidebar.getBoundingClientRect() : null;
    const sidebarW = sr && sr.width >= 60 && sr.right < window.innerWidth - 120
      ? Math.round(sr.right)
      : 0;
    if (sidebarW <= 0) {
      leftVeilEl.style.opacity = '0';
      return;
    }

    const featherPx = 88;
    const totalW = Math.min(window.innerWidth, sidebarW + featherPx);
    const pSolid = ((sidebarW * 0.72) / totalW * 100).toFixed(1);
    const pEdge = ((sidebarW) / totalW * 100).toFixed(1);
    const pMid1 = (((sidebarW + featherPx * 0.30) / totalW) * 100).toFixed(1);
    const pMid2 = (((sidebarW + featherPx * 0.65) / totalW) * 100).toFixed(1);
    const hMask = `linear-gradient(to right, #000 0%, #000 ${pSolid}%, rgba(0,0,0,0.84) ${pEdge}%, rgba(0,0,0,0.38) ${pMid1}%, rgba(0,0,0,0.10) ${pMid2}%, rgba(0,0,0,0) 100%)`;

    leftVeilEl.style.width = `${totalW}px`;
    leftVeilEl.style.webkitMaskImage = hMask;
    leftVeilEl.style.maskImage = hMask;
    leftVeilEl.style.opacity = '1';
  }

  /**
   * Arched top titlebar nonlinear fade + frosted vibrancy veil (active ONLY in 'fade' mode).
   * Rises high in top-center to preserve hero artwork, while curving smoothly down around
   * the top-left project/chat title and top-right toolbar/window buttons for crisp contrast.
   * Guaranteed 0% alpha along its entire bottom edge (zero clipping seam).
   */
  function syncTopArchVeil() {
    if (!topVeilEl) return;
    const wp = window.__prismLiteState?.settings?.wallpaper || {};
    const isFadeMode = wp.maskMode !== 'uniform';
    if (!currentVisible || !isFadeMode) {
      topVeilEl.style.opacity = '0';
      return;
    }

    let leftPx = 0;
    if (currentScope !== 'main') {
      const sidebar = document.querySelector('[data-testid="conversation-list-sidebar"]');
      const sr = sidebar ? sidebar.getBoundingClientRect() : null;
      if (sr && sr.width >= 60 && sr.right < window.innerWidth - 160) {
        leftPx = Math.max(0, Math.round(sr.right));
      }
    }

    const archMask = 'radial-gradient(ellipse 82% 160% at 50% 155%, rgba(0,0,0,0) 0%, rgba(0,0,0,0) 76%, rgba(0,0,0,0.14) 83%, rgba(0,0,0,0.44) 90%, rgba(0,0,0,0.80) 97%, rgba(0,0,0,1) 104%)';
    topVeilEl.style.left = `${leftPx}px`;
    topVeilEl.style.right = '0px';
    topVeilEl.style.webkitMaskImage = archMask;
    topVeilEl.style.maskImage = archMask;
    topVeilEl.style.opacity = '1';
  }

  /**
   * Smooth nonlinear top-to-bottom Alpha fade mask.
   * At fadeReach = 85: 0%..12%: 100%, 35%: 60%, 55%: 25%, 72%: 7%, 85%..100%: 0%.
   */
  function buildFadeMaskGradient(fadeReachPct) {
    const reach = Math.max(45, Math.min(100, Number(fadeReachPct) || 85));
    const s1 = (reach * 0.1412).toFixed(1);
    const s2 = (reach * 0.4118).toFixed(1);
    const s3 = (reach * 0.6471).toFixed(1);
    const s4 = (reach * 0.8471).toFixed(1);
    const s5 = reach.toFixed(1);
    return `linear-gradient(to bottom, #000 0%, #000 ${s1}%, rgba(0,0,0,0.60) ${s2}%, rgba(0,0,0,0.25) ${s3}%, rgba(0,0,0,0.07) ${s4}%, rgba(0,0,0,0) ${s5}%, rgba(0,0,0,0) 100%)`;
  }

  function isEmptyHomeView() {
    if (document.documentElement.getAttribute('data-prism-empty-chat') === '1') return true;
    const pathname = String(window.location?.pathname || '');
    if (/\/c\/[0-9a-f-]{6,}/i.test(pathname)) return false;

    const composer = document.querySelector('[data-testid="agent-input-box"], textarea, [contenteditable="true"]');
    if (!composer) return false;
    const rect = composer.getBoundingClientRect();
    if (rect.width < 100 || rect.height < 20) return false;

    const nonEmptyMarkers = document.querySelectorAll(
      '[data-testid="agent-response"], [data-testid="user-message"], [data-testid="user-message-bubble"], [data-testid="conversation-turn"], [data-testid="planner-response-text"], [data-testid="conversation-navigator-turn"], [data-testid="load-older-messages-button"], [data-testid="input-cancel-button"], [data-message-id]',
    );
    for (const node of nonEmptyMarkers) {
      if (!node.closest('[data-prism-lite="1"]') && !node.closest('[data-prism-managed="true"]')) {
        const r = node.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return false;
      }
    }

    const convView = document.querySelector('[data-testid="conversation-view"][data-cascade-id]');
    if (convView) {
      const cid = String(convView.getAttribute('data-cascade-id') || '').trim();
      if (cid && cid !== 'conversation' && cid !== 'new') return false;
    }

    return true;
  }

  function isInsideProtectedOverlay(el) {
    if (!el || typeof el.closest !== 'function') return false;
    return Boolean(el.closest(
      '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="tooltip"], '
      + '[data-slot="dialog-content"], [data-slot="dialog-overlay"], [data-slot="popover-content"], '
      + '[data-slot="dropdown-menu-content"], [data-slot="select-content"], [data-slot="sheet-content"], '
      + '[data-radix-popper-content-wrapper], [data-prism-managed], [data-prism-lite]',
    ));
  }

  function isProtectedInteractiveNode(el) {
    if (!el || el === document.body || el === document.documentElement) return true;
    if (isInsideProtectedOverlay(el)) return true;
    const tag = el.tagName;
    if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'A' || tag === 'SVG' || tag === 'CANVAS') {
      return true;
    }
    if (el.hasAttribute('data-prism-managed') || el.hasAttribute('data-prism-lite')) return true;
    const role = el.getAttribute('role');
    if (role === 'dialog' || role === 'alertdialog' || role === 'menu' || role === 'listbox' || role === 'tooltip' || role === 'button' || role === 'switch') {
      return true;
    }
    const tid = el.getAttribute('data-testid');
    if (
      tid === 'agent-input-box'
      || tid === 'new-conversation-button'
      || tid === 'conversation-row-sidebar'
      || tid === 'user-message-bubble'
      || tid === 'modal-backdrop'
    ) {
      return true;
    }
    if (el.hasAttribute('data-browser-hole') && el.getAttribute('data-browser-hole') !== 'false') {
      return true;
    }
    if (el.classList && (el.classList.contains('surface-composer') || el.classList.contains('surface-composer-card'))) {
      return true;
    }
    return false;
  }

  function clearShellTags() {
    document.querySelectorAll(`[${SHELL_ATTR}]`).forEach((node) => {
      node.removeAttribute(SHELL_ATTR);
    });
    document.querySelectorAll(`[${TOPBTN_ATTR}]`).forEach((node) => {
      node.removeAttribute(TOPBTN_ATTR);
    });
  }

  /**
   * Tags structural shell wrappers (top titlebar, left sidebar container, main layout ancestors)
   * with [data-prism-wp-shell="1"] so arbitrary host utility classes become cleanly transparent
   * without touching modals, popovers, buttons, or composer surfaces.
   */
  function syncShellTags(scope, visible) {
    if (!visible) {
      clearShellTags();
      return;
    }

    const wanted = new Set();
    const wantedTopBtns = new Set();
    const markAncestors = (startEl, includeSelf = true) => {
      if (!startEl) return;
      let cur = includeSelf ? startEl : startEl.parentElement;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        if (!isProtectedInteractiveNode(cur)) {
          wanted.add(cur);
        }
        cur = cur.parentElement;
      }
    };

    if (scope === 'main') {
      const mainAnchors = [
        document.querySelector('[data-testid="overview-panel-host"]'),
        document.querySelector('[data-testid="conversation-view"]'),
        document.querySelector('[data-testid="main-content-body"]'),
        document.querySelector('[data-testid="pane-titlebar"]'),
        document.querySelector('[data-testid="autoscroll-viewport"]'),
        document.querySelector('[data-testid="aux-pane-split"]'),
      ];
      for (const node of mainAnchors) {
        if (node && !isProtectedInteractiveNode(node)) wanted.add(node);
      }
      const minPaneH = Math.max(240, Math.round(window.innerHeight * 0.55));
      const sidebarEl = document.querySelector('[data-testid="conversation-list-sidebar"]');
      const rightStart = sidebarEl ? Math.round(sidebarEl.getBoundingClientRect().right) : 0;
      const rootEl = document.getElementById('root') || document.body;
      const rightCol = document.querySelector('[data-testid="sidebar-split"] > :nth-child(3)');
      const rightColW = rightCol ? rightCol.getBoundingClientRect().width : 0;
      if (rootEl) {
        for (const el of rootEl.querySelectorAll('div, main, section, aside, header')) {
          if (isProtectedInteractiveNode(el)) continue;
          if (sidebarEl && (el === sidebarEl || el.contains(sidebarEl))) continue;
          const r = el.getBoundingClientRect();
          const isFullPane = r.width >= 200 && r.height >= minPaneH;
          const isTopRouteHeader = rightCol && rightCol.contains(el)
            && rightColW >= 320 && r.width >= rightColW * 0.72
            && r.top >= -4 && r.top <= 110 && r.height >= 44 && r.height <= 260;
          if ((isFullPane || isTopRouteHeader) && r.left >= Math.max(0, rightStart - 16)) {
            let cs = null;
            try { cs = getComputedStyle(el); } catch {}
            if (cs && cs.position !== 'fixed') {
              wanted.add(el);
            }
          }
        }
        const winControls = rootEl.querySelectorAll('button');
        for (const btn of winControls) {
          if (isInsideProtectedOverlay(btn)) continue;
          const r = btn.getBoundingClientRect();
          if (r.top >= -4 && r.top <= 12 && r.bottom <= 54 && r.right >= window.innerWidth - 260) {
            // Transparentize the right-side window-controls wrapper containers without touching left sidebar
            let cur = btn.parentElement;
            while (cur && cur !== document.body && cur !== document.documentElement) {
              if (sidebarEl && (cur === sidebarEl || cur.contains(sidebarEl))) break;
              const cr = cur.getBoundingClientRect();
              if (!isProtectedInteractiveNode(cur) && cr.left >= Math.max(0, rightStart - 16)) {
                wanted.add(cur);
              }
              cur = cur.parentElement;
            }
            if (r.width <= 46 && r.height <= 42) {
              wantedTopBtns.add(btn);
              for (const child of Array.from(btn.children || [])) {
                if (child.tagName !== 'SVG' && child.tagName !== 'svg') wantedTopBtns.add(child);
              }
            }
          }
        }
      }
    } else {
      // Full-window scopes ('full' & 'home'): cover top titlebar, left sidebar, and main workspace
      const anchors = [
        [document.querySelector('[data-testid="conversation-view"]'), true],
        [document.querySelector('[data-testid="overview-panel-host"]'), true],
        [document.querySelector('[data-testid="main-content-body"]'), true],
        [document.querySelector('[data-testid="conversation-list-sidebar"]'), true],
        [document.querySelector('[data-testid="sidebar-split"]'), true],
        [document.querySelector('[data-testid="pane-titlebar"]'), true],
        [document.querySelector('[data-testid="titlebar"]'), true],
        [document.querySelector('[data-testid="agent-input-box"]'), false],
        [document.querySelector('[data-testid="new-conversation-button"]'), false],
      ];
      for (const [node, includeSelf] of anchors) {
        markAncestors(node, includeSelf);
      }

      // Also catch any top window header / drag-bar / window-controls wrapper at top edge (0..64px)
      const rootEl = document.getElementById('root') || document.body;
      if (rootEl) {
        const candidates = rootEl.querySelectorAll('header, nav, [data-testid*="titlebar"], [data-testid*="header"], [data-testid*="toolbar"], [data-testid*="window-control"]');
        for (const el of candidates) {
          if (isProtectedInteractiveNode(el)) continue;
          const r = el.getBoundingClientRect();
          if (r.top >= -4 && r.top <= 8 && r.height >= 16 && r.height <= 76 && r.width >= 40) {
            markAncestors(el, true);
            for (const child of Array.from(el.children || [])) {
              if (!isProtectedInteractiveNode(child)) wanted.add(child);
            }
          }
        }
        // Check shallow layout children of #root and .agy-shell sitting at top edge (including right window-control strip)
        const shells = [rootEl, rootEl.firstElementChild, document.querySelector('.agy-shell')].filter(Boolean);
        for (const sh of shells) {
          for (const child of Array.from(sh.children || [])) {
            if (isProtectedInteractiveNode(child)) continue;
            const r = child.getBoundingClientRect();
            if (r.top >= -4 && r.top <= 8 && r.height >= 16 && r.height <= 76 && r.width >= 40) {
              wanted.add(child);
              for (const grand of Array.from(child.children || [])) {
                if (!isProtectedInteractiveNode(grand)) {
                  wanted.add(grand);
                  for (const leaf of Array.from(grand.children || [])) {
                    if (!isProtectedInteractiveNode(leaf)) wanted.add(leaf);
                  }
                }
              }
            }
          }
        }
        // Specifically catch top-right window controls & pane-toggle buttons (minimize / maximize / close / sidebar toggle)
        const winControls = rootEl.querySelectorAll('button');
        for (const btn of winControls) {
          if (isInsideProtectedOverlay(btn)) continue;
          const r = btn.getBoundingClientRect();
          if (r.top >= -4 && r.top <= 12 && r.bottom <= 54 && r.right >= window.innerWidth - 260) {
            markAncestors(btn, false);
            if (r.width <= 46 && r.height <= 42) {
              wantedTopBtns.add(btn);
              for (const child of Array.from(btn.children || [])) {
                if (child.tagName !== 'SVG' && child.tagName !== 'svg') {
                  wantedTopBtns.add(child);
                }
              }
            }
          }
        }
        // Catch full-height workspace/route/auxiliary panes AND full-width top route headers (e.g. Plugins header)
        // at ANY nesting depth inside #root, strictly excluding position:fixed backdrops/modals and inner small cards.
        const minPaneH = Math.max(240, Math.round(window.innerHeight * 0.55));
        const rightCol = document.querySelector('[data-testid="sidebar-split"] > :nth-child(3)');
        const rightColW = rightCol ? rightCol.getBoundingClientRect().width : 0;
        for (const el of rootEl.querySelectorAll('div, main, section, aside, header')) {
          if (isProtectedInteractiveNode(el)) continue;
          const r = el.getBoundingClientRect();
          const isFullPane = r.width >= 200 && r.height >= minPaneH;
          const isTopRouteHeader = rightCol && rightCol.contains(el)
            && rightColW >= 320 && r.width >= rightColW * 0.72
            && r.top >= -4 && r.top <= 110 && r.height >= 44 && r.height <= 260;
          if (isFullPane || isTopRouteHeader) {
            let cs = null;
            try { cs = getComputedStyle(el); } catch {}
            if (cs && cs.position !== 'fixed') {
              wanted.add(el);
            }
          }
        }
        // Catch sticky project/section header strips strictly inside the left sidebar (never inside modals)
        const sidebarEl = document.querySelector('[data-testid="conversation-list-sidebar"]');
        if (sidebarEl) {
          const sidebarNodes = sidebarEl.querySelectorAll('div, section, header');
          for (const node of sidebarNodes) {
            if (isProtectedInteractiveNode(node)) continue;
            if (node.closest('[data-testid="new-conversation-button"], [data-testid="conversation-row-sidebar"], .agy-sidebar-row')) {
              continue;
            }
            let cs = null;
            try { cs = getComputedStyle(node); } catch {}
            if (!cs) continue;
            if (
              cs.position === 'sticky'
              || (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent')
            ) {
              // Preserve subtle hover/active chips; only clear wide container/header bars
              const r = node.getBoundingClientRect();
              if (r.width >= 120) {
                wanted.add(node);
              }
            }
          }
        }
      }
    }

    // Apply diff cleanly to avoid redundant attribute mutations
    document.querySelectorAll(`[${SHELL_ATTR}]`).forEach((node) => {
      if (!wanted.has(node)) node.removeAttribute(SHELL_ATTR);
    });
    for (const node of wanted) {
      if (node.getAttribute(SHELL_ATTR) !== '1') {
        node.setAttribute(SHELL_ATTR, '1');
      }
    }
    document.querySelectorAll(`[${TOPBTN_ATTR}]`).forEach((node) => {
      if (!wantedTopBtns.has(node)) node.removeAttribute(TOPBTN_ATTR);
    });
    for (const btn of wantedTopBtns) {
      if (btn.getAttribute(TOPBTN_ATTR) !== '1') {
        btn.setAttribute(TOPBTN_ATTR, '1');
      }
    }
  }

  function computeLayerBounds(scope) {
    if (scope !== 'main') {
      return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight, radius: '0px' };
    }
    const sidebar = document.querySelector('[data-testid="conversation-list-sidebar"]');
    if (sidebar) {
      const sr = sidebar.getBoundingClientRect();
      if (sr.width > 40 && sr.right < window.innerWidth - 120) {
        const left = Math.max(0, Math.round(sr.right));
        return {
          left,
          top: 0,
          width: Math.max(160, Math.round(window.innerWidth - left)),
          height: window.innerHeight,
          radius: '0px',
        };
      }
    }
    const overview = document.querySelector('[data-testid="overview-panel-host"]');
    if (overview) {
      const r = overview.getBoundingClientRect();
      if (r.width > 160 && r.height > 160) {
        return {
          left: Math.max(0, Math.round(r.left)),
          top: 0,
          width: Math.max(160, Math.round(r.width)),
          height: window.innerHeight,
          radius: '0px',
        };
      }
    }
    return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight, radius: '0px' };
  }

  function syncMediaFraming() {
    if (!mediaEl) return;
    mediaEl.style.top = '0px';
    mediaEl.style.bottom = '0px';
    mediaEl.style.left = '0px';
    mediaEl.style.right = 'auto';
    mediaEl.style.maxWidth = 'none';
    mediaEl.style.maxHeight = 'none';
    if (currentScope === 'main') {
      mediaEl.style.width = '100%';
      return;
    }
    // Center artwork horizontally on the right-side main workspace [sidebarW .. window.innerWidth]
    // while extending continuously behind the left sidebar [0 .. sidebarW] for Plan B horizontal fade:
    // center of [0, W + S] = (W + S) / 2 = S + (W - S) / 2 (exact center of right main area!).
    // NOTE: maxWidth='none' is essential to override Tailwind Preflight `img { max-width: 100% }`.
    const sidebar = document.querySelector('[data-testid="conversation-list-sidebar"]');
    const sr = sidebar ? sidebar.getBoundingClientRect() : null;
    const sidebarW = sr && sr.width >= 60 && sr.right < window.innerWidth - 160
      ? Math.round(sr.right)
      : 0;
    mediaEl.style.width = sidebarW > 0 ? `calc(100% + ${sidebarW}px)` : '100%';
  }

  function collectBrowserHoleRects() {
    const body = document.body;
    const hasHoleFlag = Boolean(
      body
      && (body.getAttribute('data-has-browser-hole') === 'true'
        || body.getAttribute('data-has-drawer-browser-hole') === 'true'),
    );

    const nodes = Array.from(document.querySelectorAll('[data-browser-hole]:not([data-browser-hole="false"])'));
    const rects = [];
    for (const node of nodes) {
      const r = node.getBoundingClientRect();
      if (r.width >= 8 && r.height >= 8) {
        rects.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
      }
    }

    if (rects.length === 0 && hasHoleFlag) {
      const fallbackNodes = Array.from(
        document.querySelectorAll(
          '[data-side-panel-body][data-has-browser-hole="true"], [data-pane-id][data-has-browser-hole="true"]',
        ),
      );
      for (const node of fallbackNodes) {
        const r = node.getBoundingClientRect();
        if (r.width >= 40 && r.height >= 40) {
          rects.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
        }
      }
    }

    return { hasHoleFlag, rects };
  }

  /**
   * Builds a CSS `polygon(evenodd, ...)` clip-path that punches transparent rectangular
   * cutout holes out of #ag-prism-lite-wallpaper-layer for every active Electron
   * WebContentsView browser hole so embedded webpages are NEVER occluded by the wallpaper.
   */
  function syncBrowserHoleCutout(layerLeft, layerTop, layerWidth, layerHeight) {
    if (!layerEl) return;
    const { hasHoleFlag, rects } = collectBrowserHoleRects();
    if (!hasHoleFlag && rects.length === 0) {
      layerEl.style.clipPath = 'none';
      layerEl.style.webkitClipPath = 'none';
      layerEl.style.visibility = 'visible';
      return;
    }

    if (rects.length === 0 && hasHoleFlag) {
      // Browser hole flag is active but hole geometry hasn't laid out yet: avoid occluding it.
      layerEl.style.visibility = 'hidden';
      return;
    }

    const W = Math.max(1, Math.round(layerWidth));
    const H = Math.max(1, Math.round(layerHeight));
    const localHoles = [];
    for (const hr of rects) {
      const x0 = Math.max(0, Math.floor(hr.left - layerLeft));
      const y0 = Math.max(0, Math.floor(hr.top - layerTop));
      const x1 = Math.min(W, Math.ceil(hr.right - layerLeft));
      const y1 = Math.min(H, Math.ceil(hr.bottom - layerTop));
      if (x1 - x0 >= 2 && y1 - y0 >= 2) {
        localHoles.push({ x0, y0, x1, y1 });
      }
    }

    layerEl.style.visibility = 'visible';
    if (localHoles.length === 0) {
      layerEl.style.clipPath = 'none';
      layerEl.style.webkitClipPath = 'none';
      return;
    }

    const pts = [`0px 0px`, `${W}px 0px`, `${W}px ${H}px`, `0px ${H}px`, `0px 0px`];
    for (const h of localHoles) {
      pts.push(
        `${h.x0}px ${h.y0}px`,
        `${h.x0}px ${h.y1}px`,
        `${h.x1}px ${h.y1}px`,
        `${h.x1}px ${h.y0}px`,
        `${h.x0}px ${h.y0}px`,
        `0px 0px`,
      );
    }
    const clipVal = `polygon(evenodd, ${pts.join(', ')})`;
    layerEl.style.clipPath = clipVal;
    layerEl.style.webkitClipPath = clipVal;
  }

  function syncLayerGeometry() {
    if (!layerEl) return;
    if (currentScope !== 'main') {
      layerEl.style.left = '0px';
      layerEl.style.top = '0px';
      layerEl.style.width = '100%';
      layerEl.style.height = '100%';
      layerEl.style.borderRadius = '0px';
      syncMediaFraming();
      syncLeftSidebarVeil();
      syncTopArchVeil();
      syncBrowserHoleCutout(0, 0, window.innerWidth, window.innerHeight);
      return;
    }
    const b = computeLayerBounds(currentScope);
    layerEl.style.left = `${b.left}px`;
    layerEl.style.top = `${b.top}px`;
    layerEl.style.width = `${b.width}px`;
    layerEl.style.height = `${b.height}px`;
    layerEl.style.borderRadius = b.radius || '0px';
    syncMediaFraming();
    syncLeftSidebarVeil();
    syncTopArchVeil();
    syncBrowserHoleCutout(b.left, b.top, b.width, b.height);
  }

  function refreshResizeTargets() {
    if (typeof ResizeObserver !== 'function') return;
    const holeNodes = Array.from(document.querySelectorAll('[data-browser-hole]:not([data-browser-hole="false"])'));
    const targets = [
      document.querySelector('[data-testid="overview-panel-host"]'),
      document.querySelector('[data-testid="conversation-list-sidebar"]'),
      document.querySelector('[data-testid="aux-pane-split"]'),
      ...holeNodes,
    ].filter(Boolean);

    const same = targets.length === observedTargets.length
      && targets.every((t, i) => t === observedTargets[i]);
    if (same) return;

    if (resizeObserver) resizeObserver.disconnect();
    observedTargets = targets;
    if (targets.length === 0) return;

    resizeObserver = new ResizeObserver(() => {
      if (resizeRaf) return;
      resizeRaf = window.requestAnimationFrame(() => {
        resizeRaf = 0;
        syncLayerGeometry();
      });
    });
    for (const t of targets) resizeObserver.observe(t);
  }

  function ensureLayer() {
    if (layerEl && document.contains(layerEl)) return layerEl;
    const existing = document.getElementById(LAYER_ID);
    if (existing) existing.remove();

    const wrap = document.createElement('div');
    wrap.id = LAYER_ID;
    wrap.setAttribute('data-prism-managed', 'true');
    Object.assign(wrap.style, {
      position: 'fixed',
      left: '0px',
      top: '0px',
      width: '100%',
      height: '100%',
      zIndex: '0',
      pointerEvents: 'none',
      overflow: 'hidden',
      transition: 'opacity 240ms ease',
    });

    const leftVeil = document.createElement('div');
    Object.assign(leftVeil.style, {
      position: 'absolute',
      left: '0px',
      top: '0px',
      bottom: '0px',
      width: '0px',
      pointerEvents: 'none',
      backdropFilter: 'blur(12px) saturate(118%)',
      WebkitBackdropFilter: 'blur(12px) saturate(118%)',
      opacity: '0',
      transition: 'opacity 220ms ease, background-color 180ms ease',
    });

    const topVeil = document.createElement('div');
    Object.assign(topVeil.style, {
      position: 'absolute',
      left: '0px',
      right: '0px',
      top: '0px',
      height: '148px',
      pointerEvents: 'none',
      backdropFilter: 'blur(10px) saturate(118%)',
      WebkitBackdropFilter: 'blur(10px) saturate(118%)',
      opacity: '0',
      transition: 'opacity 220ms ease, background-color 180ms ease',
    });

    const scrim = document.createElement('div');
    Object.assign(scrim.style, {
      position: 'absolute',
      inset: '0',
      pointerEvents: 'none',
      transition: 'opacity 180ms ease, background-color 180ms ease',
    });
    wrap.appendChild(leftVeil);
    wrap.appendChild(topVeil);
    wrap.appendChild(scrim);
    document.body.insertBefore(wrap, document.body.firstChild);
    layerEl = wrap;
    leftVeilEl = leftVeil;
    topVeilEl = topVeil;
    scrimEl = scrim;
    return wrap;
  }

  function ensurePolarityObserver() {
    if (polarityObserver || typeof MutationObserver !== 'function') return;
    polarityObserver = new MutationObserver(() => {
      syncBackdropPalette();
      syncLayerGeometry();
      refreshResizeTargets();
    });
    const opts = {
      attributes: true,
      attributeFilter: ['class', 'data-agy-theme', 'style', 'data-has-browser-hole', 'data-has-drawer-browser-hole'],
    };
    if (document.documentElement) polarityObserver.observe(document.documentElement, opts);
    if (document.body) polarityObserver.observe(document.body, opts);
  }

  function syncVideoPlayback() {
    if (!mediaEl || currentType !== 'video') return;
    const pauseWhenHidden = window.__prismLiteState?.settings?.wallpaper?.pauseWhenHidden !== false;
    const shouldPause = !currentVisible || (pauseWhenHidden && (document.hidden || windowBlurred));
    try {
      if (shouldPause) mediaEl.pause();
      else {
        const p = mediaEl.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch {
      // Ignore autoplay restriction errors
    }
  }

  function syncVisibilityAndScope(wp) {
    const scope = wp?.scope === 'home' || wp?.scope === 'main' ? wp.scope : 'full';
    const visible = scope === 'home' ? isEmptyHomeView() : true;
    currentScope = scope;
    currentVisible = visible;

    document.documentElement.setAttribute('data-prism-wallpaper', 'on');
    document.documentElement.setAttribute('data-prism-wallpaper-scope', scope);
    document.documentElement.setAttribute('data-prism-wallpaper-visible', visible ? '1' : '0');

    if (layerEl) {
      layerEl.style.opacity = visible ? '1' : '0';
      syncLayerGeometry();
      refreshResizeTargets();
    }
    syncShellTags(scope, visible);
    syncVideoPlayback();
  }

  function applyState(state) {
    const wp = state?.settings?.wallpaper || {};
    const wpEnabled = Boolean(state?.settings?.channels?.wallpaper);
    const desc = window.__prismWallpaperMedia || state?.wallpaperMedia || null;
    const effectiveSrc = desc ? (desc.mediaType === 'image' ? (desc.dataUrl || desc.url) : desc.url) : '';

    if (!wpEnabled || !desc || !effectiveSrc) {
      clearStage();
      return;
    }

    ensureStyle();
    const wrap = ensureLayer();
    ensurePolarityObserver();
    syncBackdropPalette();

    const mediaKey = `${desc.mediaType}:${desc.url || ''}:${desc.fileName || ''}`;
    if (currentUrl !== mediaKey || currentType !== desc.mediaType) {
      if (mediaEl) {
        try {
          if (currentType === 'video') {
            mediaEl.pause();
            mediaEl.removeAttribute('src');
            mediaEl.load();
          }
          mediaEl.remove();
        } catch {}
        mediaEl = null;
      }

      if (desc.mediaType === 'video') {
        const video = document.createElement('video');
        video.autoplay = true;
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.preload = 'metadata';
        video.src = effectiveSrc;
        mediaEl = video;
      } else {
        const img = document.createElement('img');
        img.alt = '';
        img.decoding = 'async';
        img.src = effectiveSrc;
        mediaEl = img;
      }

      Object.assign(mediaEl.style, {
        position: 'absolute',
        top: '0px',
        left: '0px',
        width: '100%',
        height: '100%',
        maxWidth: 'none',
        maxHeight: 'none',
        pointerEvents: 'none',
        display: 'block',
        transition: 'opacity 180ms ease, filter 180ms ease',
      });
      wrap.insertBefore(mediaEl, leftVeilEl || scrimEl);
      currentUrl = mediaKey;
      currentType = desc.mediaType;
    }

    const maskMode = wp.maskMode === 'uniform' ? 'uniform' : 'fade';
    const blurPx = Math.max(0, Math.min(24, Number(wp.blurPx) || 0));
    const positionCss = POSITION_MAP[wp.position] || POSITION_MAP.center;
    const mediaOpacity = Math.max(0.2, Math.min(1, Number(wp.mediaOpacity ?? 1)));

    if (mediaEl) {
      // Always adaptively fill stage with aspect-preserving cover fit
      mediaEl.style.objectFit = 'cover';
      mediaEl.style.objectPosition = positionCss;
      mediaEl.style.filter = blurPx > 0 ? `blur(${blurPx}px)` : 'none';
      mediaEl.style.transform = blurPx > 0 ? 'scale(1.04)' : 'none';

      if (maskMode === 'fade') {
        const maskGrad = buildFadeMaskGradient(wp.fadeReach ?? 85);
        mediaEl.style.webkitMaskImage = maskGrad;
        mediaEl.style.maskImage = maskGrad;
        mediaEl.style.opacity = String(mediaOpacity);
      } else {
        mediaEl.style.webkitMaskImage = 'none';
        mediaEl.style.maskImage = 'none';
        mediaEl.style.opacity = '1';
      }
    }

    if (scrimEl) {
      if (maskMode === 'fade') {
        scrimEl.style.backgroundColor = 'transparent';
        scrimEl.style.opacity = '0';
      } else {
        const opacity = Math.max(0, Math.min(0.95, Number(wp.scrimOpacity ?? 0)));
        if (opacity <= 0.001) {
          scrimEl.style.backgroundColor = 'transparent';
          scrimEl.style.opacity = '0';
        } else {
          scrimEl.style.backgroundColor = resolveNativeCanvasCss();
          scrimEl.style.opacity = String(opacity);
        }
      }
    }

    syncVisibilityAndScope(wp);
  }

  function clearStage() {
    document.documentElement.removeAttribute('data-prism-wallpaper');
    document.documentElement.removeAttribute('data-prism-wallpaper-scope');
    document.documentElement.removeAttribute('data-prism-wallpaper-visible');
    currentVisible = false;
    clearShellTags();
    if (polarityObserver) {
      polarityObserver.disconnect();
      polarityObserver = null;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
      observedTargets = [];
    }
    if (resizeRaf) {
      window.cancelAnimationFrame(resizeRaf);
      resizeRaf = 0;
    }
    if (mediaEl) {
      try {
        if (currentType === 'video') {
          mediaEl.pause();
          mediaEl.removeAttribute('src');
          mediaEl.load();
        }
        mediaEl.remove();
      } catch {}
      mediaEl = null;
    }
    if (layerEl) {
      layerEl.remove();
      layerEl = null;
      leftVeilEl = null;
      topVeilEl = null;
      scrimEl = null;
    }
    if (styleEl) {
      styleEl.remove();
      styleEl = null;
    } else {
      document.getElementById(STYLE_ID)?.remove();
    }
    currentUrl = '';
    currentType = '';
  }

  function onState(ev) {
    applyState(ev?.detail || window.__prismLiteState);
  }
  function onWallpaperMedia() {
    applyState(window.__prismLiteState);
  }
  function onBlur() {
    windowBlurred = true;
    syncVideoPlayback();
  }
  function onFocus() {
    windowBlurred = false;
    syncVideoPlayback();
  }
  function onResize() {
    if (!layerEl) return;
    syncLayerGeometry();
  }
  function onDomChange() {
    if (!layerEl) return;
    const wp = window.__prismLiteState?.settings?.wallpaper || {};
    syncVisibilityAndScope(wp);
  }

  window.addEventListener('prism-lite:state', onState);
  window.addEventListener('prism-lite:wallpaper', onWallpaperMedia);
  window.addEventListener('blur', onBlur);
  window.addEventListener('focus', onFocus);
  window.addEventListener('resize', onResize);
  window.addEventListener('popstate', onDomChange);
  if (window.__prismDomBus) {
    visUnsub = window.__prismDomBus.onVisibility(syncVideoPlayback);
    domBusUnsub = window.__prismDomBus.subscribe('wallpaper-stage', onDomChange, {
      throttleMs: 16,
      deferWhileScrolling: false,
    });
  }

  if (window.__prismLiteState) applyState(window.__prismLiteState);

  window.__prismWallpaperController = Object.freeze({
    teardown() {
      try {
        window.removeEventListener('prism-lite:state', onState);
        window.removeEventListener('prism-lite:wallpaper', onWallpaperMedia);
        window.removeEventListener('blur', onBlur);
        window.removeEventListener('focus', onFocus);
        window.removeEventListener('resize', onResize);
        window.removeEventListener('popstate', onDomChange);
        if (visUnsub) visUnsub();
        if (domBusUnsub) domBusUnsub();
        clearStage();
      } catch {
        // Ignore
      }
    },
  });
})();

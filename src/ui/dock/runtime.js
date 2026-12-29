/**
 * antigravity-prism-lite v2 — Right-hand Collapsible Prism Dock (Shadow DOM, zero innerHTML).
 * - Triggered via a 28x28 vector button in Antigravity's pane-titlebar-toolbar, Alt+Shift+P,
 *   or by clicking the composer micro-capsule.
 * - Supports overlay & pinned layouts, 5 tabs (Themes Gallery, Appearance, Wallpaper & CSS,
 *   Modules & Dual Quota Engine, Mascot Extension Slot), and 1-click reset to official default.
 */
(() => {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  try {
    window.__prismDockController?.teardown?.();
  } catch {
    // Ignore prior cleanup errors
  }

  const HOST_ID = 'ag-prism-lite-dock-host';
  const TRIGGER_ID = 'ag-prism-lite-dock-trigger';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SHOW_ACCENT_OVERRIDE_IN_DOCK = false;

  const TABS = [
    { id: 'themes', label: '主题' },
    { id: 'appearance', label: '外观' },
    { id: 'wallpaper', label: '壁纸' },
    { id: 'modules', label: '模块/配额' },
    { id: 'mascot', label: '桌宠' },
  ];

  const ACCENT_CHOICES = [
    { label: '跟随主题', value: '' },
    { label: '冰蓝', value: '#60A5FA' },
    { label: '翡翠', value: '#34D399' },
    { label: '琥珀', value: '#F59E0B' },
    { label: '星紫', value: '#A78BFA' },
    { label: '绯红', value: '#FB7185' },
    { label: '天青', value: '#38BDF8' },
  ];

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'className') node.className = String(v);
      else if (k === 'text') node.textContent = String(v);
      else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
      else node.setAttribute(k, v === true ? '' : String(v));
    }
    for (const child of children) {
      if (child === undefined || child === null || child === false) continue;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
    return node;
  }

  function createPrismIcon(size = 16) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 128 128');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');

    const uid = `pl_${Math.random().toString(36).slice(2, 8)}`;
    const defs = document.createElementNS(SVG_NS, 'defs');
    const makeGrad = (id, x1, y1, x2, y2, stops) => {
      const g = document.createElementNS(SVG_NS, 'linearGradient');
      g.setAttribute('id', id);
      g.setAttribute('x1', String(x1));
      g.setAttribute('y1', String(y1));
      g.setAttribute('x2', String(x2));
      g.setAttribute('y2', String(y2));
      g.setAttribute('gradientUnits', 'userSpaceOnUse');
      for (const [offset, color] of stops) {
        const s = document.createElementNS(SVG_NS, 'stop');
        s.setAttribute('offset', offset);
        s.setAttribute('stop-color', color);
        g.appendChild(s);
      }
      return g;
    };
    defs.append(
      makeGrad(`${uid}_l`, 20, 18, 62, 88, [['0%', '#E0F2FE'], ['45%', '#38BDF8'], ['100%', '#2DD4BF']]),
      makeGrad(`${uid}_r`, 66, 16, 108, 90, [['0%', '#A5B4FC'], ['52%', '#818CF8'], ['100%', '#C084FC']]),
      makeGrad(`${uid}_b`, 24, 100, 104, 108, [['0%', '#38BDF8'], ['50%', '#EC4899'], ['100%', '#FBBF24']]),
    );

    const pLeft = document.createElementNS(SVG_NS, 'path');
    pLeft.setAttribute('d', 'M 60 14 L 18 89 C 16.6 91.5 18.4 94.5 21.2 94.5 L 55 82 C 57.5 81 59.2 78.7 59.4 76 L 62.2 16 C 62.3 13.6 61.1 12.1 60 14 Z');
    pLeft.setAttribute('fill', `url(#${uid}_l)`);

    const pRight = document.createElementNS(SVG_NS, 'path');
    pRight.setAttribute('d', 'M 68 14 L 110 89 C 111.4 91.5 109.6 94.5 106.8 94.5 L 73 82 C 70.5 81 68.8 78.7 68.6 76 L 65.8 16 C 65.7 13.6 66.9 12.1 68 14 Z');
    pRight.setAttribute('fill', `url(#${uid}_r)`);

    const pBase = document.createElementNS(SVG_NS, 'path');
    pBase.setAttribute('d', 'M 27 104 L 64 90 L 101 104 C 103.8 105 103.1 109.5 100.1 109.5 L 27.9 109.5 C 24.9 109.5 24.2 105 27 104 Z');
    pBase.setAttribute('fill', `url(#${uid}_b)`);

    svg.append(defs, pLeft, pRight, pBase);
    return svg;
  }

  function createRefreshIcon(size = 14) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('class', 'refresh-svg');
    const arc = document.createElementNS(SVG_NS, 'path');
    arc.setAttribute('d', 'M13.2 7.1A5.3 5.3 0 1 0 12.7 10.6');
    arc.setAttribute('stroke', 'currentColor');
    arc.setAttribute('stroke-width', '1.65');
    arc.setAttribute('stroke-linecap', 'round');
    const arrow = document.createElementNS(SVG_NS, 'path');
    arrow.setAttribute('d', 'M13.5 3.4V7.2H9.7');
    arrow.setAttribute('stroke', 'currentColor');
    arrow.setAttribute('stroke-width', '1.65');
    arrow.setAttribute('stroke-linecap', 'round');
    arrow.setAttribute('stroke-linejoin', 'round');
    svg.append(arc, arrow);
    return svg;
  }

  function recordThemeRippleOrigin(ev) {
    if (ev && typeof ev.clientX === 'number' && typeof ev.clientY === 'number') {
      document.documentElement.style.setProperty('--prism-vt-x', `${Math.round(ev.clientX)}px`);
      document.documentElement.style.setProperty('--prism-vt-y', `${Math.round(ev.clientY)}px`);
    }
  }

  function sendAction(action) {
    try {
      if (typeof window.__prismLiteBridge === 'function') {
        window.__prismLiteBridge(JSON.stringify(action));
      }
    } catch {
      // Ignore bridge error when disconnected
    }
  }

  function formatCountdown(iso, nowMs) {
    if (!iso) return '满额待计';
    const diff = Date.parse(iso) - nowMs;
    if (!Number.isFinite(diff) || diff <= 0) return '即将重置';
    const totalSec = Math.floor(diff / 1000);
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
    return `${m}m ${String(s).padStart(2, '0')}s`;
  }

  const DOCK_CSS = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      color: var(--prism-text, var(--foreground, #E8EEF9));
    }
    * { box-sizing: border-box; }
    .scrim {
      position: fixed;
      inset: 0;
      z-index: 2147483000;
      background: rgba(0, 0, 0, 0.28);
      backdrop-filter: blur(2px);
      opacity: 0;
      pointer-events: none;
      transition: opacity 160ms ease;
    }
    .scrim.open { opacity: 1; pointer-events: auto; }
    .scrim.pinned { display: none; }
    .drawer {
      position: fixed;
      top: 8px;
      right: 8px;
      bottom: 8px;
      width: var(--dock-w, 408px);
      max-width: calc(100vw - 16px);
      z-index: 2147483001;
      display: flex;
      flex-direction: column;
      border-radius: 16px;
      background: var(--prism-popover-bg, var(--card, rgba(16, 22, 36, 0.96)));
      border: 1px solid var(--prism-border, var(--border, rgba(148, 163, 184, 0.24)));
      box-shadow: 0 24px 56px -12px rgba(0, 0, 0, 0.42);
      backdrop-filter: blur(var(--prism-glass-blur, 20px));
      -webkit-backdrop-filter: blur(var(--prism-glass-blur, 20px));
      color: var(--prism-text, var(--foreground, #E8EEF9));
      transform: translateX(calc(100% + 24px));
      opacity: 0;
      pointer-events: none;
      transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease;
      overflow: hidden;
    }
    .drawer.open {
      transform: translateX(0);
      opacity: 1;
      pointer-events: auto;
    }
    .drawer.pinned {
      top: 0;
      right: 0;
      bottom: 0;
      border-radius: 0;
      border-top: none;
      border-right: none;
      border-bottom: none;
      box-shadow: -8px 0 32px rgba(0, 0, 0, 0.25);
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 14px 10px;
      border-bottom: 1px solid var(--prism-border, rgba(148, 163, 184, 0.18));
      gap: 8px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.01em;
    }
    .brand-icon {
      width: 24px;
      height: 24px;
      border-radius: 7px;
      display: inline-grid;
      place-items: center;
      background: var(--prism-accent-soft, rgba(96, 165, 250, 0.16));
      color: var(--prism-accent, #60A5FA);
    }
    .badge {
      font-size: 10px;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--prism-accent-soft, rgba(96, 165, 250, 0.16));
      color: var(--prism-accent, #60A5FA);
    }
    .header-actions {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .icon-btn {
      appearance: none;
      border: 1px solid transparent;
      background: transparent;
      color: var(--prism-muted, #94A3B8);
      border-radius: 7px;
      height: 28px;
      padding: 0 8px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
    }
    .icon-btn:hover {
      background: var(--prism-accent-soft, rgba(96, 165, 250, 0.14));
      color: var(--prism-text, #E8EEF9);
    }
    .icon-btn.active {
      border-color: var(--prism-accent-border, rgba(96, 165, 250, 0.36));
      background: var(--prism-accent-soft, rgba(96, 165, 250, 0.18));
      color: var(--prism-accent, #60A5FA);
    }
    .tabs {
      display: flex;
      gap: 4px;
      padding: 8px 12px;
      border-bottom: 1px solid var(--prism-border, rgba(148, 163, 184, 0.14));
      overflow-x: auto;
    }
    .tab-btn {
      appearance: none;
      border: 1px solid transparent;
      background: transparent;
      color: var(--prism-muted, #94A3B8);
      font-size: 12px;
      font-weight: 600;
      padding: 5px 10px;
      border-radius: 8px;
      cursor: pointer;
      white-space: nowrap;
      transition: all 120ms ease;
    }
    .tab-btn:hover {
      color: var(--prism-text, #E8EEF9);
      background: var(--prism-subcard, rgba(255, 255, 255, 0.05));
    }
    .tab-btn.active {
      color: var(--prism-accent, #60A5FA);
      background: var(--prism-accent-soft, rgba(96, 165, 250, 0.16));
      border-color: var(--prism-accent-border, rgba(96, 165, 250, 0.34));
    }
    .body {
      flex: 1;
      overflow-y: auto;
      padding: 12px 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .section-title {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--prism-muted, #94A3B8);
      margin: 0 0 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .theme-grid {
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .theme-card {
      appearance: none;
      text-align: left;
      width: 100%;
      padding: 10px 11px;
      border-radius: var(--prism-radius-md, 12px);
      border: 1px solid var(--prism-border, rgba(148, 163, 184, 0.2));
      background: var(--prism-subcard, rgba(255, 255, 255, 0.04));
      color: inherit;
      cursor: pointer;
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: 12px;
      transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1), border-color 150ms ease, box-shadow 150ms ease, background 150ms ease;
    }
    .theme-card:hover {
      transform: translateX(2px);
      border-color: var(--prism-accent-border, rgba(96, 165, 250, 0.45));
    }
    .theme-card.active {
      border-color: var(--prism-accent, #60A5FA);
      background: var(--prism-accent-soft, rgba(96, 165, 250, 0.1));
      box-shadow: 0 0 0 1px var(--prism-accent, #60A5FA), 0 8px 18px -8px var(--prism-accent-border, rgba(96, 165, 250, 0.4));
    }
    .theme-cover {
      width: 86px;
      height: 52px;
      flex-shrink: 0;
      border-radius: 8px;
      display: flex;
      overflow: hidden;
      border: 1px solid rgba(128, 128, 128, 0.24);
      position: relative;
    }
    .theme-cover-side { width: 30%; height: 100%; }
    .theme-cover-main { flex: 1; height: 100%; position: relative; }
    .theme-cover-pill {
      position: absolute;
      right: 6px;
      bottom: 6px;
      width: 24px;
      height: 8px;
      border-radius: 999px;
    }
    .theme-meta {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .theme-name-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 13px;
      font-weight: 700;
    }
    .theme-badges {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      flex-shrink: 0;
    }
    .theme-active-tag {
      font-size: 10px;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--prism-accent, #60A5FA);
      color: var(--prism-accent-fg, #091120);
      font-weight: 700;
    }
    .theme-mode {
      font-size: 10px;
      padding: 1px 6px;
      border-radius: 5px;
      background: var(--prism-track, rgba(148, 163, 184, 0.16));
      color: var(--prism-muted, #94A3B8);
      font-weight: 600;
    }
    .theme-desc {
      font-size: 11.5px;
      line-height: 1.4;
      color: var(--prism-muted, #94A3B8);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .card {
      border-radius: var(--prism-radius-md, 12px);
      border: 1px solid var(--prism-border, rgba(148, 163, 184, 0.18));
      background: var(--prism-subcard, rgba(255, 255, 255, 0.04));
      padding: 11px 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .refresh-icon-btn {
      appearance: none;
      width: 28px;
      height: 28px;
      border-radius: 8px;
      border: 1px solid var(--prism-border, rgba(148, 163, 184, 0.26));
      background: var(--prism-surface-solid, #151D30);
      color: var(--prism-accent, #60A5FA);
      display: inline-grid;
      place-items: center;
      padding: 0;
      cursor: pointer;
      flex-shrink: 0;
      transition: border-color 140ms ease, background 140ms ease, transform 120ms ease;
    }
    .refresh-icon-btn:hover {
      border-color: var(--prism-accent, #60A5FA);
      background: var(--prism-accent-soft, rgba(96, 165, 250, 0.16));
    }
    .refresh-icon-btn:active {
      transform: scale(0.92);
    }
    .refresh-svg {
      display: block;
      transform-origin: 50% 50%;
    }
    .refresh-icon-btn.is-spinning .refresh-svg {
      animation: dock-refresh-spin 0.65s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    }
    @keyframes dock-refresh-spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 12px;
    }
    .row-col {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .field-group {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .row-sub {
      font-size: 11px;
      color: var(--prism-muted, #94A3B8);
      line-height: 1.35;
    }
    .seg {
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
      gap: 4px;
      background: var(--prism-track, rgba(148, 163, 184, 0.14));
      padding: 3px;
      border-radius: 8px;
    }
    .seg-btn {
      appearance: none;
      border: none;
      background: transparent;
      color: var(--prism-muted, #94A3B8);
      font-size: 11px;
      font-weight: 600;
      line-height: 1.25;
      padding: 4px 9px;
      border-radius: 6px;
      white-space: nowrap;
      flex-shrink: 0;
      cursor: pointer;
    }
    .seg-btn.active {
      background: var(--prism-accent, #60A5FA);
      color: var(--prism-accent-fg, #091120);
    }
    .swatches {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
    }
    .swatch {
      width: 24px;
      height: 24px;
      border-radius: 999px;
      border: 2px solid transparent;
      cursor: pointer;
      padding: 0;
      display: grid;
      place-items: center;
      font-size: 10px;
      color: var(--prism-text, #E8EEF9);
      background: var(--prism-track, rgba(148, 163, 184, 0.2));
    }
    .swatch.active {
      border-color: var(--prism-text, #FFFFFF);
      transform: scale(1.08);
    }
    .toggle {
      appearance: none;
      width: 36px;
      height: 20px;
      border-radius: 999px;
      border: 1px solid var(--prism-border, rgba(148, 163, 184, 0.3));
      background: var(--prism-track, rgba(148, 163, 184, 0.22));
      position: relative;
      cursor: pointer;
      flex-shrink: 0;
      transition: background 140ms ease;
    }
    .toggle::after {
      content: "";
      position: absolute;
      top: 2px;
      left: 2px;
      width: 14px;
      height: 14px;
      border-radius: 999px;
      background: #FFFFFF;
      transition: transform 140ms ease;
    }
    .toggle.on {
      background: var(--prism-accent, #60A5FA);
      border-color: var(--prism-accent, #60A5FA);
    }
    .toggle.on::after {
      transform: translateX(16px);
    }
    .slider {
      width: 100%;
      accent-color: var(--prism-accent, #60A5FA);
      cursor: pointer;
    }
    .input, .textarea {
      width: 100%;
      border-radius: 8px;
      border: 1px solid var(--prism-border, var(--border, rgba(148, 163, 184, 0.25)));
      background: var(--prism-canvas, var(--background, #0B0F19));
      color: var(--prism-text, var(--foreground, #E8EEF9));
      padding: 7px 9px;
      font-size: 12px;
      outline: none;
    }
    .textarea {
      min-height: 120px;
      resize: vertical;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      line-height: 1.45;
    }
    .input:focus, .textarea:focus {
      border-color: var(--prism-accent, #60A5FA);
    }
    .btn {
      appearance: none;
      border: 1px solid var(--prism-border, var(--border, rgba(148, 163, 184, 0.26)));
      background: var(--prism-surface-solid, var(--card, #151D30));
      color: var(--prism-text, var(--foreground, #E8EEF9));
      border-radius: 8px;
      padding: 6px 11px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: border-color 120ms ease, background 120ms ease;
    }
    .btn:hover {
      border-color: var(--prism-accent, #60A5FA);
    }
    .btn-primary {
      background: var(--prism-accent, #60A5FA);
      color: var(--prism-accent-fg, #091120);
      border-color: transparent;
    }
    .btn-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .quota-bar-bg {
      height: 6px;
      border-radius: 999px;
      background: var(--prism-track, rgba(148, 163, 184, 0.2));
      overflow: hidden;
    }
    .quota-bar-fill {
      height: 100%;
      border-radius: 999px;
      background: var(--prism-accent-grad, linear-gradient(90deg, #60A5FA, #818CF8));
      transition: width 260ms ease;
    }
    .engine-card {
      padding: 9px 10px;
      border-radius: 9px;
      border: 1px solid var(--prism-border, rgba(148, 163, 184, 0.2));
      background: var(--prism-canvas, rgba(11, 15, 25, 0.55));
      cursor: pointer;
      text-align: left;
      color: inherit;
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .engine-card.active {
      border-color: var(--prism-accent, #60A5FA);
      background: var(--prism-accent-soft, rgba(96, 165, 250, 0.14));
    }
    .footer {
      padding: 10px 14px;
      border-top: 1px solid var(--prism-border, rgba(148, 163, 184, 0.16));
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      color: var(--prism-muted, #94A3B8);
    }
    .status-note {
      font-size: 11px;
      color: var(--prism-accent, #60A5FA);
      min-height: 14px;
    }
  `;

  let hostEl = null;
  let shadow = null;
  let scrimEl = null;
  let drawerEl = null;
  let tabsEl = null;
  let bodyEl = null;
  let pinBtn = null;
  let triggerBtn = null;
  let state = window.__prismLiteState || null;
  let isOpen = false;
  let activeTab = 'themes';
  let localCustomCssDraft = null;
  let localWallpaperDraft = null;
  let domBusUnsub = null;
  let polarityObserver = null;
  let tickTimer = 0;
  let refreshSpinUntil = 0;
  let refreshSpinTimer = 0;

  function isHostNativeDark() {
    const body = document.body;
    const root = document.documentElement;
    // 1. Authoritative Antigravity native theme attribute & React themeModeProvider
    const bodyAgy = body ? body.getAttribute('data-agy-theme') : null;
    if (bodyAgy === 'light') return false;
    if (bodyAgy === 'dark') return true;
    const rootAgy = root ? root.getAttribute('data-agy-theme') : null;
    if (rootAgy === 'light') return false;
    if (rootAgy === 'dark') return true;
    try {
      const ref = window.__prismThemeModeProviderRef;
      const tmp = ref && typeof ref.deref === 'function' ? ref.deref() : ref;
      if (tmp && typeof tmp.getState === 'function') {
        const st = tmp.getState();
        if (st === 2) return false;
        if (st === 3) return true;
      }
    } catch {}
    // 2. Primary Tailwind/host dark class (never let stale theme-dark override light)
    if (body && body.classList.contains('dark')) return true;
    if (body && body.classList.contains('light')) return false;
    if (document.querySelector('#root .dark')) return true;
    if (root && root.style.colorScheme === 'light') return false;
    if (root && root.style.colorScheme === 'dark') return true;
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    } catch {
      return true;
    }
  }

  function syncDockPalette() {
    if (!hostEl) return;
    const activeId = state?.settings?.activeThemeId || 'obsidian-night';
    const hasPluginTheme = activeId !== 'official-default' && Boolean(document.documentElement.getAttribute('data-prism-theme'));
    const vars = [
      '--prism-popover-bg', '--prism-subcard', '--prism-canvas', '--prism-surface-solid',
      '--prism-text', '--prism-muted', '--prism-border', '--prism-track',
      '--prism-accent', '--prism-accent-fg', '--prism-accent-soft', '--prism-accent-border',
      '--prism-accent-grad',
    ];
    if (hasPluginTheme) {
      vars.forEach((v) => hostEl.style.removeProperty(v));
      return;
    }
    const isDark = isHostNativeDark();
    hostEl.style.setProperty('--prism-popover-bg', isDark ? 'rgba(16, 22, 36, 0.96)' : 'rgba(255, 255, 255, 0.96)');
    hostEl.style.setProperty('--prism-subcard', isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.04)');
    hostEl.style.setProperty('--prism-canvas', isDark ? '#0B0F19' : '#F8FAFC');
    hostEl.style.setProperty('--prism-surface-solid', isDark ? '#151D30' : '#FFFFFF');
    hostEl.style.setProperty('--prism-text', isDark ? '#E8EEF9' : '#0F172A');
    hostEl.style.setProperty('--prism-muted', isDark ? '#94A3B8' : '#475569');
    hostEl.style.setProperty('--prism-border', isDark ? 'rgba(148, 163, 184, 0.24)' : 'rgba(15, 23, 42, 0.14)');
    hostEl.style.setProperty('--prism-track', isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.12)');
    hostEl.style.setProperty('--prism-accent', isDark ? '#60A5FA' : '#2563EB');
    hostEl.style.setProperty('--prism-accent-fg', '#FFFFFF');
    hostEl.style.setProperty('--prism-accent-soft', isDark ? 'rgba(96, 165, 250, 0.16)' : 'rgba(37, 99, 235, 0.12)');
    hostEl.style.setProperty('--prism-accent-border', isDark ? 'rgba(96, 165, 250, 0.36)' : 'rgba(37, 99, 235, 0.32)');
    hostEl.style.setProperty('--prism-accent-grad', isDark ? 'linear-gradient(90deg, #60A5FA, #818CF8)' : 'linear-gradient(90deg, #2563EB, #6366F1)');
  }

  function applyPinnedHostAttr() {
    const pinned = Boolean(isOpen && state?.settings?.dockPinned);
    const width = Number(state?.settings?.dockWidth) || 408;
    document.documentElement.style.setProperty('--prism-dock-width', `${width}px`);
    if (pinned) {
      document.documentElement.setAttribute('data-prism-dock-pinned', '1');
    } else {
      document.documentElement.removeAttribute('data-prism-dock-pinned');
    }
  }

  function ensureTriggerButton() {
    if (!document.body) return;
    let btn = document.getElementById(TRIGGER_ID);
    const toolbar = window.__prismHostSelectors
      ? window.__prismHostSelectors.resolve('titlebarToolbar', document)
      : document.querySelector('[data-testid="pane-titlebar-toolbar"]');

    if (!btn) {
      btn = el('button', {
        id: TRIGGER_ID,
        type: 'button',
        title: '打开 Prism Dock (Alt+Shift+P)',
        'aria-label': 'Prism Dock',
        'data-prism-managed': 'true',
        onClick: (ev) => {
          ev.stopPropagation();
          toggle();
        },
      }, createPrismIcon(16));
      Object.assign(btn.style, {
        appearance: 'none',
        width: '28px',
        height: '28px',
        padding: '0',
        margin: '0 2px',
        border: '1px solid transparent',
        borderRadius: '7px',
        background: 'transparent',
        color: 'var(--prism-accent, var(--foreground, #94a3b8))',
        display: 'inline-grid',
        placeItems: 'center',
        cursor: 'pointer',
        WebkitAppRegion: 'no-drag',
      });
    }

    if (toolbar && toolbar.getAttribute('data-testid') === 'pane-titlebar-toolbar') {
      btn.style.position = 'static';
      btn.style.zIndex = '';
      if (btn.parentNode !== toolbar) {
        toolbar.insertBefore(btn, toolbar.firstChild);
      }
    } else if (btn.parentNode !== document.body) {
      Object.assign(btn.style, {
        position: 'fixed',
        top: '10px',
        right: '14px',
        zIndex: '2147482900',
        background: 'var(--prism-capsule-bg, rgba(15, 23, 42, 0.84))',
        border: '1px solid var(--prism-capsule-border, rgba(147, 197, 253, 0.3))',
      });
      document.body.appendChild(btn);
    }
    triggerBtn = btn;
  }

  function renderTabs() {
    if (!tabsEl) return;
    tabsEl.replaceChildren();
    for (const t of TABS) {
      const btn = el('button', {
        type: 'button',
        className: `tab-btn${activeTab === t.id ? ' active' : ''}`,
        text: t.label,
        onClick: () => {
          activeTab = t.id;
          sendAction({ type: 'set_dock_prefs', tab: t.id });
          if (t.id === 'modules') {
            sendAction({ type: 'soft_refresh_quota', reason: 'dock_open' });
          }
          renderTabs();
          renderBody();
        },
      });
      tabsEl.appendChild(btn);
    }
  }

  function makeToggle(checked, onToggle) {
    return el('button', {
      type: 'button',
      role: 'switch',
      'aria-checked': String(Boolean(checked)),
      className: `toggle${checked ? ' on' : ''}`,
      onClick: () => onToggle(!checked),
    });
  }

  function renderThemesTab(container) {
    const themes = (Array.isArray(state?.themes) ? state.themes : []).filter((t) => t.id !== 'official-default');
    const activeId = state?.settings?.activeThemeId || 'obsidian-night';
    const wpEnabled = Boolean(state?.settings?.channels?.wallpaper && state?.settings?.wallpaper?.sourcePath);

    if (wpEnabled) {
      container.appendChild(
        el(
          'div',
          { className: 'card' },
          el(
            'div',
            { className: 'row-col' },
            el('strong', { text: '当前为自定义壁纸模式（与精选主题二选一）' }),
            el('span', {
              className: 'row-sub',
              text: '4 套精选主题已自动停用，客户端原生亮/暗主题可自由切换。点击下方任意主题将自动关闭壁纸并启用该主题。',
            }),
          ),
        ),
      );
    }

    if (themes.length > 0) {
      container.appendChild(el('div', { className: 'section-title', text: '精选主题（从上至下 · 2 暗 2 亮）' }));
      const grid = el('div', { className: 'theme-grid' });
      for (const theme of themes) {
        const isActive = !wpEnabled && theme.id === activeId;
        const preview = Array.isArray(theme.preview) && theme.preview.length === 3
          ? theme.preview
          : ['#111827', '#1F2937', '#60A5FA'];
        const card = el(
          'button',
          {
            type: 'button',
            className: `theme-card${isActive ? ' active' : ''}`,
            onClick: (ev) => {
              recordThemeRippleOrigin(ev);
              sendAction({ type: 'set_theme', themeId: theme.id });
            },
          },
          el(
            'div',
            { className: 'theme-cover' },
            el('div', { className: 'theme-cover-side', style: { background: preview[0] } }),
            el(
              'div',
              { className: 'theme-cover-main', style: { background: preview[1] } },
              el('div', { className: 'theme-cover-pill', style: { background: preview[2] } }),
            ),
          ),
          el(
            'div',
            { className: 'theme-meta' },
            el(
              'div',
              { className: 'theme-name-row' },
              el('span', { text: theme.name }),
              el(
                'span',
                { className: 'theme-badges' },
                isActive ? el('span', { className: 'theme-active-tag', text: '当前使用' }) : null,
                el('span', { className: 'theme-mode', text: theme.mode === 'light' ? '亮色' : '暗色' }),
              ),
            ),
            el('div', { className: 'theme-desc', text: theme.description || '' }),
          ),
        );
        grid.appendChild(card);
      }
      container.appendChild(grid);
    }

    container.appendChild(
      el(
        'div',
        { className: 'card' },
        el(
          'div',
          { className: 'row' },
          el(
            'div',
            { className: 'row-col' },
            el('strong', { text: '官方原版外观' }),
            el('span', { className: 'row-sub', text: '一键移除全部注入样式并无损还原宿主极性' }),
          ),
          el('button', {
            type: 'button',
            className: `btn${!wpEnabled && activeId === 'official-default' ? ' btn-primary' : ''}`,
            text: !wpEnabled && activeId === 'official-default' ? '已还原' : '恢复默认',
            onClick: (ev) => {
              recordThemeRippleOrigin(ev);
              sendAction({ type: 'set_theme', themeId: 'official-default' });
            },
          }),
        ),
      ),
    );
  }

  function renderAppearanceTab(container) {
    const app = state?.settings?.appearance || {};

    const card = el('div', { className: 'card' });

    // Radius scale
    const segRadius = el('div', { className: 'seg' });
    for (const [id, label] of [['compact', '紧凑'], ['default', '标准'], ['rounded', '圆润']]) {
      segRadius.appendChild(el('button', {
        type: 'button',
        className: `seg-btn${(app.radiusScale || 'default') === id ? ' active' : ''}`,
        text: label,
        onClick: () => sendAction({ type: 'set_appearance', patch: { radiusScale: id } }),
      }));
    }
    card.appendChild(
      el(
        'div',
        { className: 'field-group' },
        el('div', { className: 'row' }, el('span', { text: '圆角比例' }), segRadius),
        el('span', { className: 'row-sub', text: '同步调整输入框、代码块、消息气泡、侧栏行与 Dock 卡片弧度' }),
      ),
    );

    // Glass blur slider
    const blurVal = Number.isFinite(Number(app.glassBlur)) ? Number(app.glassBlur) : 16;
    const blurReadout = el('span', { text: `${blurVal}px` });
    const blurInput = el('input', {
      type: 'range',
      min: '0',
      max: '24',
      step: '2',
      value: String(blurVal),
      className: 'slider',
      onInput: (e) => { blurReadout.textContent = `${e.target.value}px`; },
      onChange: (e) => sendAction({ type: 'set_appearance', patch: { glassBlur: Number(e.target.value) } }),
    });
    card.appendChild(
      el(
        'div',
        { className: 'row' },
        el(
          'div',
          { className: 'row-col' },
          el('span', { text: '毛玻璃模糊强度' }),
          el('span', { className: 'row-sub', text: '调节输入框、抽屉与浮层在壁纸或光晕背景上的磨砂透光感' }),
        ),
        blurReadout,
      ),
    );
    card.appendChild(blurInput);

    // Font scale slider
    const fontVal = Number.isFinite(Number(app.fontScale)) ? Number(app.fontScale) : 100;
    const fontReadout = el('span', { text: `${fontVal}%` });
    const fontInput = el('input', {
      type: 'range',
      min: '90',
      max: '115',
      step: '5',
      value: String(fontVal),
      className: 'slider',
      onInput: (e) => { fontReadout.textContent = `${e.target.value}%`; },
      onChange: (e) => sendAction({ type: 'set_appearance', patch: { fontScale: Number(e.target.value) } }),
    });
    card.appendChild(
      el(
        'div',
        { className: 'row' },
        el(
          'div',
          { className: 'row-col' },
          el('span', { text: '对话区字号缩放' }),
          el('span', { className: 'row-sub', text: '仅缩放正文消息与代码阅读字号（90%~115%），不改变顶栏侧栏布局' }),
        ),
        fontReadout,
      ),
    );
    card.appendChild(fontInput);

    // Accent override swatches (code preserved, hidden in Dock UI by default)
    if (SHOW_ACCENT_OVERRIDE_IN_DOCK) {
      const swatches = el('div', { className: 'swatches' });
      for (const item of ACCENT_CHOICES) {
        const active = (app.accentOverride || '') === item.value;
        const btn = el('button', {
          type: 'button',
          title: item.label,
          className: `swatch${active ? ' active' : ''}`,
          style: item.value ? { background: item.value } : {},
          text: item.value ? '' : '自',
          onClick: () => sendAction({ type: 'set_appearance', patch: { accentOverride: item.value } }),
        });
        swatches.appendChild(btn);
      }
      card.appendChild(
        el(
          'div',
          { className: 'row-col' },
          el('span', { text: '强调色覆盖' }),
          el('span', { className: 'row-sub', text: '保留当前主题底色，单独替换全局按钮、侧栏选中态、胶囊与热力图主色' }),
          swatches,
        ),
      );
    }

    // Performance tier
    const segPerf = el('div', { className: 'seg' });
    for (const [id, label] of [['auto', '自动'], ['performance', '省电'], ['balanced', '均衡'], ['quality', '画质']]) {
      segPerf.appendChild(el('button', {
        type: 'button',
        className: `seg-btn${(app.perfMode || 'auto') === id ? ' active' : ''}`,
        text: label,
        onClick: () => sendAction({ type: 'set_appearance', patch: { perfMode: id } }),
      }));
    }
    card.appendChild(
      el(
        'div',
        { className: 'field-group' },
        el('div', { className: 'row' }, el('span', { text: '动效与性能档位' }), segPerf),
        el('span', { className: 'row-sub', text: '省电档自动关闭高耗电毛玻璃模糊与切肤过渡动画，降低集显占用' }),
      ),
    );

    container.appendChild(card);
  }

  function renderWallpaperTab(container) {
    const wp = state?.settings?.wallpaper || {};
    const wpEnabled = Boolean(state?.settings?.channels?.wallpaper);
    const wpStatus = state?.wallpaperStatus || null;
    if (localWallpaperDraft === null) localWallpaperDraft = wp.sourcePath || '';

    const wpCard = el('div', { className: 'card' });
    wpCard.appendChild(
      el(
        'div',
        { className: 'row' },
        el(
          'div',
          { className: 'row-col' },
          el('strong', { text: '本地自定义壁纸（独立模式）' }),
          el('span', {
            className: 'row-sub',
            text: '与精选主题二选一：开启壁纸自动停用 4 套插件主题，保留客户端原生亮/暗模式自由切换',
          }),
        ),
        makeToggle(wpEnabled, (next) => sendAction({ type: 'set_channel', channel: 'wallpaper', enabled: next })),
      ),
    );

    const pathInput = el('input', {
      type: 'text',
      className: 'input',
      placeholder: '粘贴本地图片完整路径（JPG / PNG / WebP / GIF / AVIF）...',
      value: localWallpaperDraft,
      onInput: (e) => { localWallpaperDraft = e.target.value; },
    });
    wpCard.appendChild(pathInput);

    wpCard.appendChild(
      el(
        'div',
        { className: 'btn-row' },
        el('button', {
          type: 'button',
          className: 'btn',
          text: '浏览本地文件',
          onClick: () => sendAction({ type: 'pick_wallpaper_file' }),
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-primary',
          text: '应用壁纸',
          onClick: () => sendAction({ type: 'set_wallpaper', patch: { sourcePath: localWallpaperDraft }, enable: true }),
        }),
        el('button', {
          type: 'button',
          className: 'btn',
          text: '清除',
          onClick: () => {
            localWallpaperDraft = '';
            sendAction({ type: 'set_wallpaper', patch: { sourcePath: '' }, enable: false });
          },
        }),
      ),
    );

    if (wpStatus?.error) {
      wpCard.appendChild(el('div', { className: 'status-note', text: `提示: ${wpStatus.error}` }));
    } else if (wpStatus?.fileName) {
      wpCard.appendChild(el('div', { className: 'status-note', text: `已加载: ${wpStatus.fileName} (${wpStatus.mediaType})` }));
    }

    const maskMode = wp.maskMode === 'uniform' ? 'uniform' : 'fade';
    const nativeDark = isHostNativeDark();
    const segNative = el('div', { className: 'seg' });
    for (const [id, label] of [['light', '原生浅色'], ['dark', '原生深色']]) {
      const isActive = (id === 'dark' && nativeDark) || (id === 'light' && !nativeDark);
      segNative.appendChild(el('button', {
        type: 'button',
        className: `seg-btn${isActive ? ' active' : ''}`,
        text: label,
        onClick: () => {
          sendAction({ type: 'set_native_theme_mode', mode: id });
          window.setTimeout(() => {
            syncDockPalette();
            if (isOpen) renderBody();
          }, 160);
        },
      }));
    }
    wpCard.appendChild(
      el(
        'div',
        { className: 'field-group' },
        el('div', { className: 'row' }, el('span', { text: '客户端原生亮/暗模式' }), segNative),
        el('span', { className: 'row-sub', text: '深色背景图建议切「原生深色」（浅色文字），亮色背景图切「原生浅色」' }),
      ),
    );

    const segMask = el('div', { className: 'seg' });
    for (const [id, label] of [['fade', '底部渐隐'], ['uniform', '均匀遮罩']]) {
      segMask.appendChild(el('button', {
        type: 'button',
        className: `seg-btn${maskMode === id ? ' active' : ''}`,
        text: label,
        onClick: () => sendAction({ type: 'set_wallpaper', patch: { maskMode: id } }),
      }));
    }
    wpCard.appendChild(
      el(
        'div',
        { className: 'field-group' },
        el('div', { className: 'row' }, el('span', { text: '融合方式' }), segMask),
        el('span', {
          className: 'row-sub',
          text: maskMode === 'fade'
            ? '顶部原图通透呈现，向下非线性羽化融入客户端原生亮/暗底色，不遮挡底部输入区'
            : '整张画面叠一层均匀半透明遮罩，适合铺满全窗时统一压暗背景',
        }),
      ),
    );

    const wpScope = wp.scope === 'home' || wp.scope === 'main' ? wp.scope : 'full';
    const segScope = el('div', { className: 'seg' });
    for (const [id, label] of [['full', '全窗口'], ['home', '仅首页'], ['main', '仅右侧区']]) {
      segScope.appendChild(el('button', {
        type: 'button',
        className: `seg-btn${wpScope === id ? ' active' : ''}`,
        text: label,
        onClick: () => sendAction({ type: 'set_wallpaper', patch: { scope: id } }),
      }));
    }
    wpCard.appendChild(
      el(
        'div',
        { className: 'field-group' },
        el('div', { className: 'row' }, el('span', { text: '显示范围' }), segScope),
        el('span', {
          className: 'row-sub',
          text: wpScope === 'full'
            ? '全窗铺满 + 左侧栏横向非线性渐隐磨砂 + 底部纵向渐隐，兼顾沉浸感与文字清晰度'
            : wpScope === 'home'
              ? '仅在新对话首页全窗展示（含左侧与底部双向渐隐），进入对话后平滑淡出'
              : '仅铺满右侧主画布与右侧顶栏，左侧会话栏保持 100% 原生纯底',
        }),
      ),
    );

    const wpPos = wp.position === 'top' || wp.position === 'bottom' ? wp.position : 'center';
    const segPos = el('div', { className: 'seg' });
    for (const [id, label] of [['top', '顶部'], ['center', '居中'], ['bottom', '底部']]) {
      segPos.appendChild(el('button', {
        type: 'button',
        className: `seg-btn${wpPos === id ? ' active' : ''}`,
        text: label,
        onClick: () => sendAction({ type: 'set_wallpaper', patch: { position: id } }),
      }));
    }
    wpCard.appendChild(
      el(
        'div',
        { className: 'field-group' },
        el('div', { className: 'row' }, el('span', { text: '构图锚点' }), segPos),
        el('span', { className: 'row-sub', text: '壁纸自动自适应铺满窗口；人物立绘推荐选「顶部」搭配底部渐隐' }),
      ),
    );

    if (maskMode === 'fade') {
      const fadeReachVal = Math.round(Number(wp.fadeReach ?? 85));
      const fadeReachReadout = el('span', { text: `${fadeReachVal}%` });
      wpCard.appendChild(el('div', { className: 'row' }, el('span', { text: '渐隐覆盖高度（默认 85%）' }), fadeReachReadout));
      wpCard.appendChild(el('input', {
        type: 'range',
        min: '45',
        max: '100',
        step: '5',
        value: String(fadeReachVal),
        className: 'slider',
        onInput: (e) => { fadeReachReadout.textContent = `${e.target.value}%`; },
        onChange: (e) => sendAction({ type: 'set_wallpaper', patch: { fadeReach: Number(e.target.value) } }),
      }));

      const mediaOpVal = Math.round((Number(wp.mediaOpacity ?? 1)) * 100);
      const mediaOpReadout = el('span', { text: `${mediaOpVal}%` });
      wpCard.appendChild(el('div', { className: 'row' }, el('span', { text: '壁纸可见强度' }), mediaOpReadout));
      wpCard.appendChild(el('input', {
        type: 'range',
        min: '20',
        max: '100',
        step: '5',
        value: String(mediaOpVal),
        className: 'slider',
        onInput: (e) => { mediaOpReadout.textContent = `${e.target.value}%`; },
        onChange: (e) => sendAction({ type: 'set_wallpaper', patch: { mediaOpacity: Number(e.target.value) / 100 } }),
      }));
    } else {
      const scrimVal = Math.round((Number(wp.scrimOpacity ?? 0)) * 100);
      const scrimReadout = el('span', { text: `${scrimVal}%` });
      wpCard.appendChild(el('div', { className: 'row' }, el('span', { text: '对话遮罩透明度（0% 为完全无遮挡）' }), scrimReadout));
      wpCard.appendChild(el('input', {
        type: 'range',
        min: '0',
        max: '95',
        step: '5',
        value: String(scrimVal),
        className: 'slider',
        onInput: (e) => { scrimReadout.textContent = `${e.target.value}%`; },
        onChange: (e) => sendAction({ type: 'set_wallpaper', patch: { scrimOpacity: Number(e.target.value) / 100 } }),
      }));
    }

    const wpBlur = Number(wp.blurPx || 0);
    const wpBlurReadout = el('span', { text: `${wpBlur}px` });
    wpCard.appendChild(el('div', { className: 'row' }, el('span', { text: '壁纸背景模糊' }), wpBlurReadout));
    wpCard.appendChild(el('input', {
      type: 'range',
      min: '0',
      max: '20',
      step: '2',
      value: String(wpBlur),
      className: 'slider',
      onInput: (e) => { wpBlurReadout.textContent = `${e.target.value}px`; },
      onChange: (e) => sendAction({ type: 'set_wallpaper', patch: { blurPx: Number(e.target.value) } }),
    }));

    wpCard.appendChild(
      el(
        'div',
        { className: 'field-group' },
        el('strong', { text: '视频壁纸（暂未实现）' }),
        el('span', {
          className: 'row-sub',
          text: '动态视频壁纸功能当前尚未实现，等待后续版本开发；目前支持 JPG / PNG / WebP / GIF / AVIF 静态图片壁纸。',
        }),
      ),
    );
    container.appendChild(wpCard);

    // Custom CSS editor card
    if (localCustomCssDraft === null) localCustomCssDraft = state?.customCss || '';
    const cssCard = el('div', { className: 'card' });
    cssCard.appendChild(
      el(
        'div',
        { className: 'row' },
        el(
          'div',
          { className: 'row-col' },
          el('strong', { text: '自定义 CSS' }),
          el('span', { className: 'row-sub', text: '仅本地生效（自动拦截外部 @import 与远端 url）' }),
        ),
        makeToggle(state?.settings?.customCssEnabled !== false, (next) => sendAction({ type: 'set_custom_css_enabled', enabled: next })),
      ),
    );
    const cssArea = el('textarea', {
      className: 'textarea',
      placeholder: '/* 示例：微调局部样式 */\nhtml[data-prism-theme] pre { border-radius: 12px !important; }',
      onInput: (e) => { localCustomCssDraft = e.target.value; },
    });
    cssArea.value = localCustomCssDraft;
    cssCard.appendChild(cssArea);
    cssCard.appendChild(
      el(
        'div',
        { className: 'btn-row' },
        el('button', {
          type: 'button',
          className: 'btn btn-primary',
          text: '保存并热更新 CSS',
          onClick: () => sendAction({ type: 'save_custom_css', css: localCustomCssDraft }),
        }),
        el('button', {
          type: 'button',
          className: 'btn',
          text: '清空',
          onClick: () => {
            localCustomCssDraft = '';
            cssArea.value = '';
            sendAction({ type: 'save_custom_css', css: '' });
          },
        }),
      ),
    );
    container.appendChild(cssCard);
  }

  function renderModulesTab(container) {
    const settings = state?.settings || {};
    const channels = settings.channels || {};
    const quota = state?.quota || {};
    const engine = settings.quotaEngine || 'renderer-proxy';
    const nowMs = Date.now();

    // Dual Quota Engine Card
    const qCard = el('div', { className: 'card' });
    const isSpinning = Boolean(quota.syncing) || Date.now() < refreshSpinUntil;
    const qRefreshBtn = el('button', {
      type: 'button',
      className: `refresh-icon-btn${isSpinning ? ' is-spinning' : ''}`,
      'aria-label': '刷新配额',
      title: quota.syncing ? '正在同步最新配额…' : '刷新配额',
      onClick: () => {
        refreshSpinUntil = Date.now() + 700;
        qRefreshBtn.classList.add('is-spinning');
        if (refreshSpinTimer) clearTimeout(refreshSpinTimer);
        refreshSpinTimer = window.setTimeout(() => {
          refreshSpinTimer = 0;
          if (!state?.quota?.syncing) {
            qRefreshBtn.classList.remove('is-spinning');
          }
        }, 720);
        sendAction({ type: 'refresh_quota' });
      },
    }, createRefreshIcon(14));
    qCard.appendChild(
      el(
        'div',
        { className: 'row' },
        el('strong', { text: '用量配额引擎（用户自选）' }),
        qRefreshBtn,
      ),
    );

    const engProxy = el(
      'button',
      {
        type: 'button',
        className: `engine-card${engine === 'renderer-proxy' ? ' active' : ''}`,
        onClick: () => sendAction({ type: 'set_quota_engine', engine: 'renderer-proxy' }),
      },
      el('strong', { text: 'Obsidian 同款 · Renderer-Proxy（免 CLI）' }),
      el('span', { className: 'row-sub', text: '直接从当前客户端获取状态，毫秒级响应，无需安装 agy.exe' }),
    );
    const engCli = el(
      'button',
      {
        type: 'button',
        className: `engine-card${engine === 'agy-cli' ? ' active' : ''}`,
        onClick: () => sendAction({ type: 'set_quota_engine', engine: 'agy-cli' }),
      },
      el('strong', { text: '官方 CLI · agy usage --json' }),
      el('span', { className: 'row-sub', text: '调用官方未修改 CLI 二进制，不依赖宿主前端结构（冷启动约 9s）' }),
    );
    qCard.append(engProxy, engCli);

    if (Array.isArray(quota.groups) && quota.groups.length > 0) {
      for (const g of quota.groups) {
        qCard.appendChild(el('div', { className: 'section-title', text: g.name || g.id }));
        for (const b of g.buckets || []) {
          const pct = Math.max(0, Math.min(100, Number(b.remainingPercent ?? Math.round((b.remainingFraction ?? 1) * 100))));
          qCard.appendChild(
            el(
              'div',
              { className: 'row' },
              el('span', { text: b.window === 'weekly' ? '周配额' : b.window === '5h' ? '5h 窗口' : (b.name || b.window) }),
              el(
                'span',
                {},
                `${pct}% · `,
                el('span', { 'data-reset-iso': b.resetTime || '', text: formatCountdown(b.resetTime, nowMs) }),
              ),
            ),
          );
          qCard.appendChild(
            el('div', { className: 'quota-bar-bg' }, el('div', { className: 'quota-bar-fill', style: { width: `${pct}%` } })),
          );
        }
      }
    } else if (quota.errorMessage) {
      qCard.appendChild(el('div', { className: 'row-sub', text: `状态: ${quota.errorMessage}` }));
    } else {
      qCard.appendChild(el('div', { className: 'row-sub', text: '点击右上角刷新图标获取当前个人配额（含 60s 冷却保护）' }));
    }
    container.appendChild(qCard);

    // On-demand channels switches
    const modCard = el('div', { className: 'card' });
    modCard.appendChild(el('strong', { text: '按需功能通道（关闭即 0 B 卸载）' }));
    const items = [
      ['capsule', '底栏棱镜微胶囊', '在输入框底栏展示上下文、配额与 1s 重置倒计时'],
      ['composerDrafts', '输入框跨重启草稿记忆', '关闭客户端后重新打开时，自动恢复各会话输入框内未发送的内容'],
      ['conversationPolish', '干净对话流与柔和 Diff', '弱化多余边框，翡翠左侧条替代刺眼背景色块'],
      ['codeBlockCollapse', '长代码块吸顶折叠', '超过 14 行的代码块自动提供吸顶折叠按钮'],
      ['focusGuard', '流式输出防抢焦点', '回复生成时阻止焦点异常跳离输入区域'],
      ['sidebarReorder', '侧栏会话无损拖拽排序', '0 React DOM 移动，纯本地记住你的会话排布'],
      ['welcomeCard', '空态首页数据看板', '新建空白对话时居中展示统计与 26 周热力图'],
      ['ambient', '光标棱镜背景效果', '仅新对话首屏出现的轻量交互波纹，静止 0 耗电'],
    ];

    for (const [key, title, desc] of items) {
      modCard.appendChild(
        el(
          'div',
          { className: 'row' },
          el('div', { className: 'row-col' }, el('span', { text: title }), el('span', { className: 'row-sub', text: desc })),
          makeToggle(channels[key] !== false, (next) => sendAction({ type: 'set_channel', channel: key, enabled: next })),
        ),
      );
    }

    modCard.appendChild(
      el(
        'div',
        { className: 'btn-row' },
        el('button', {
          type: 'button',
          className: 'btn',
          text: '重置侧栏会话排序',
          onClick: () => sendAction({ type: 'reset_sidebar_order' }),
        }),
        el('button', {
          type: 'button',
          className: 'btn',
          text: '清空本地未发送草稿',
          onClick: () => sendAction({ type: 'clear_all_composer_drafts' }),
        }),
      ),
    );
    container.appendChild(modCard);

    // Seamless launch & shortcut guard card
    const launchCard = el('div', { className: 'card' });
    launchCard.appendChild(el('strong', { text: '无感启动与原版快捷方式守护' }));
    launchCard.appendChild(
      el(
        'div',
        { className: 'row' },
        el(
          'div',
          { className: 'row-col' },
          el('span', { text: '裸启动时弹窗提示平滑重启' }),
          el('span', { className: 'row-sub', text: '若 Antigravity 未带皮肤通道启动，弹窗询问是否一键重启激活' }),
        ),
        makeToggle(settings.promptRelaunchOnBareLaunch !== false, (next) => sendAction({ type: 'set_relaunch_prefs', prompt: next })),
      ),
    );
    launchCard.appendChild(
      el(
        'div',
        { className: 'row' },
        el(
          'div',
          { className: 'row-col' },
          el('span', { text: '裸启动时全自动静默重启' }),
          el('span', { className: 'row-sub', text: '无需确认直接平滑重启接管（类似 Obsidian Prism 无感模式）' }),
        ),
        makeToggle(Boolean(settings.autoRelaunchOnBareLaunch), (next) => sendAction({ type: 'set_relaunch_prefs', auto: next })),
      ),
    );
    launchCard.appendChild(
      el(
        'div',
        { className: 'btn-row' },
        el('button', {
          type: 'button',
          className: 'btn',
          text: '立即检测并修补原版快捷方式',
          onClick: () => sendAction({ type: 'sync_shortcuts_now' }),
        }),
      ),
    );
    if (state?.shortcutSyncNote) {
      launchCard.appendChild(el('div', { className: 'status-note', text: state.shortcutSyncNote }));
    }
    container.appendChild(launchCard);
  }

  function renderMascotTab(container) {
    container.appendChild(
      el(
        'div',
        { className: 'card' },
        el('strong', { text: '桌宠模块（暂未实现）' }),
        el('div', {
          className: 'row-sub',
          text: '该功能目前尚未具体实现，当前仅在 Dock 中预留此扩展位置，不提供任何交互按钮或后台进程开销。',
        }),
        el('div', {
          className: 'row-sub',
          text: '后续扩展版本完成桌宠角色与动画状态机后，将在此处开放展示。',
        }),
      ),
    );
  }

  function renderBody() {
    if (!bodyEl) return;
    bodyEl.replaceChildren();
    if (activeTab === 'themes') renderThemesTab(bodyEl);
    else if (activeTab === 'appearance') renderAppearanceTab(bodyEl);
    else if (activeTab === 'wallpaper') renderWallpaperTab(bodyEl);
    else if (activeTab === 'modules') renderModulesTab(bodyEl);
    else if (activeTab === 'mascot') renderMascotTab(bodyEl);
  }

  function syncDrawerChrome() {
    if (!drawerEl || !scrimEl) return;
    const pinned = Boolean(state?.settings?.dockPinned);
    const width = Number(state?.settings?.dockWidth) || 408;
    drawerEl.style.setProperty('--dock-w', `${width}px`);
    drawerEl.classList.toggle('open', isOpen);
    drawerEl.classList.toggle('pinned', pinned);
    scrimEl.classList.toggle('open', isOpen && !pinned);
    scrimEl.classList.toggle('pinned', pinned);
    if (pinBtn) {
      pinBtn.classList.toggle('active', pinned);
      pinBtn.textContent = pinned ? '已钉住' : '钉住';
    }
    applyPinnedHostAttr();
  }

  function open(tab) {
    if (tab && TABS.some((t) => t.id === tab)) {
      activeTab = tab;
    }
    isOpen = true;
    syncDrawerChrome();
    renderTabs();
    renderBody();
    if (activeTab === 'modules') {
      sendAction({ type: 'soft_refresh_quota', reason: 'dock_open' });
    }
  }

  function close() {
    isOpen = false;
    syncDrawerChrome();
  }

  function toggle(tab) {
    if (isOpen && (!tab || tab === activeTab)) close();
    else open(tab);
  }

  function mount() {
    let host = document.getElementById(HOST_ID);
    if (host) host.remove();
    host = document.createElement('div');
    host.id = HOST_ID;
    host.setAttribute('data-prism-managed', 'true');
    document.body.appendChild(host);
    hostEl = host;
    shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = DOCK_CSS;

    scrimEl = el('div', { className: 'scrim', onClick: close });
    pinBtn = el('button', {
      type: 'button',
      className: 'icon-btn',
      text: '钉住',
      onClick: () => {
        const nextPinned = !Boolean(state?.settings?.dockPinned);
        sendAction({ type: 'set_dock_prefs', pinned: nextPinned });
      },
    });
    const closeBtn = el('button', {
      type: 'button',
      className: 'icon-btn',
      text: '关闭',
      onClick: close,
    });

    const header = el(
      'div',
      { className: 'header' },
      el(
        'div',
        { className: 'brand' },
        el('span', { className: 'brand-icon' }, createPrismIcon(14)),
        el('span', { text: 'Prism Dock' }),
        el('span', { className: 'badge', text: 'v2' }),
      ),
      el('div', { className: 'header-actions' }, pinBtn, closeBtn),
    );

    tabsEl = el('div', { className: 'tabs' });
    bodyEl = el('div', { className: 'body' });
    const footer = el(
      'div',
      { className: 'footer' },
      el('span', { text: '快捷键 Alt+Shift+P' }),
      el('span', { text: typeof window.__prismLiteBridge === 'function' ? 'Sidecar 已连接' : '等待 Sidecar 连接…' }),
    );

    drawerEl = el('aside', { className: 'drawer', role: 'dialog', 'aria-label': 'Prism Dock' }, header, tabsEl, bodyEl, footer);
    shadow.append(style, scrimEl, drawerEl);

    if (!document.getElementById('ag-prism-lite-dock-layout-style')) {
      const dockLayoutStyle = document.createElement('style');
      dockLayoutStyle.id = 'ag-prism-lite-dock-layout-style';
      dockLayoutStyle.setAttribute('data-prism-managed', 'true');
      dockLayoutStyle.textContent = 'html[data-prism-dock-pinned="1"] body { padding-right: var(--prism-dock-width, 408px) !important; box-sizing: border-box !important; transition: padding-right 180ms cubic-bezier(0.22, 1, 0.36, 1) !important; }';
      (document.head || document.documentElement).appendChild(dockLayoutStyle);
    }

    ensureTriggerButton();
    if (state?.settings?.dockTab && TABS.some((t) => t.id === state.settings.dockTab)) {
      activeTab = state.settings.dockTab;
    }
    syncDockPalette();
    syncDrawerChrome();
    renderTabs();
    renderBody();
  }

  function onKeyDown(ev) {
    if (ev.altKey && ev.shiftKey && !ev.ctrlKey && !ev.metaKey && String(ev.key || '').toLowerCase() === 'p') {
      ev.preventDefault();
      ev.stopPropagation();
      toggle();
      return;
    }
    if (ev.key === 'Escape' && isOpen && !state?.settings?.dockPinned) {
      close();
    }
  }

  function onState(ev) {
    const next = ev?.detail || window.__prismLiteState;
    if (!next) return;
    const prevWpPath = state?.settings?.wallpaper?.sourcePath;
    const prevCss = state?.customCss;
    state = next;
    if (prevWpPath !== next?.settings?.wallpaper?.sourcePath) {
      localWallpaperDraft = next?.settings?.wallpaper?.sourcePath || '';
    }
    if (prevCss !== next?.customCss && localCustomCssDraft === prevCss) {
      localCustomCssDraft = next?.customCss || '';
    }
    ensureTriggerButton();
    syncDockPalette();
    syncDrawerChrome();
    if (isOpen) {
      renderTabs();
      renderBody();
    }
  }

  let lastWindowFocusSyncAt = 0;
  function onWindowReturnSync() {
    if (document.hidden) return;
    const now = Date.now();
    if (now - lastWindowFocusSyncAt < 5000) return;
    lastWindowFocusSyncAt = now;
    sendAction({ type: 'soft_refresh_quota', reason: 'window_focus' });
  }

  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('prism-lite:state', onState);
  window.addEventListener('focus', onWindowReturnSync);
  document.addEventListener('visibilitychange', onWindowReturnSync);

  if (window.__prismDomBus) {
    domBusUnsub = window.__prismDomBus.subscribe('dock-trigger', ensureTriggerButton, { throttleMs: 320 });
  }

  if (typeof MutationObserver === 'function') {
    polarityObserver = new MutationObserver(() => {
      syncDockPalette();
      if (isOpen && activeTab === 'wallpaper') renderBody();
    });
    const polOpts = { attributes: true, attributeFilter: ['class', 'data-agy-theme', 'style', 'data-prism-theme'] };
    polarityObserver.observe(document.documentElement, polOpts);
    if (document.body) polarityObserver.observe(document.body, polOpts);
  }

  tickTimer = window.setInterval(() => {
    if (isOpen && activeTab === 'modules' && bodyEl) {
      const nowMs = Date.now();
      bodyEl.querySelectorAll('[data-reset-iso]').forEach((node) => {
        node.textContent = formatCountdown(node.getAttribute('data-reset-iso'), nowMs);
      });
    }
  }, 1000);

  if (document.body) mount();
  else window.addEventListener('DOMContentLoaded', mount, { once: true });

  window.__prismDockController = Object.freeze({
    open,
    close,
    toggle,
    teardown() {
      try {
        window.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('prism-lite:state', onState);
        window.removeEventListener('focus', onWindowReturnSync);
        document.removeEventListener('visibilitychange', onWindowReturnSync);
        if (domBusUnsub) domBusUnsub();
        if (polarityObserver) polarityObserver.disconnect();
        if (tickTimer) clearInterval(tickTimer);
        if (refreshSpinTimer) clearTimeout(refreshSpinTimer);
        document.documentElement.removeAttribute('data-prism-dock-pinned');
        document.getElementById('ag-prism-lite-dock-layout-style')?.remove();
        triggerBtn?.remove();
        hostEl?.remove();
      } catch {
        // Ignore teardown errors
      }
    },
  });
})();

/*
 * antigravity-prism-lite — Route A Inline Composer Toolbar Micro-Pill & Upward Popover (v2.1)
 * Key improvements:
 * - Constant fixed pill width across ALL states (New Chat `0% 0.0K` vs Active Chat `78% 398.3K`)
 *   via locked tier widths + tabular-nums slots, zero length jumping when switching conversations.
 * - Replaces inconsistent Unicode glyphs (`✦`, `↻`, `·`) with uniform pure-DOM SVG icons & CSS
 *   dot separators so every icon, Chinese label, and digit aligns on the exact horizontal midline.
 * - Retains Route A inline composer mounting, 3-tier responsive shrink, top-right auto-fallback,
 *   and detached body-level upward popover.
 * Security invariants:
 * - 100% pure DOM + SVG NS APIs (zero innerHTML / unsafe sinks)
 * - Zero outbound network calls; communicates strictly through __prismLiteBridge
 */
(function initPrismLiteCapsule() {
  const RUNTIME_VERSION = '2.6.0';
  if (typeof window.__prismLiteDisposeCapsule === 'function') {
    window.__prismLiteDisposeCapsule();
  }
  window.__prismLiteCapsuleInitialized = true;
  window.__prismLiteCapsuleVersion = RUNTIME_VERSION;

  const INLINE_HOST_ID = 'ag-prism-lite-inline-slot';
  const FALLBACK_HOST_ID = 'ag-prism-lite-host';
  const POPOVER_HOST_ID = 'ag-prism-lite-popover-host';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const RING_CIRCUMFERENCE = 2 * Math.PI * 5; // r=5 -> ~31.416

  let latestState = window.__prismLiteState || null;
  let expanded = false;
  let activeMode = 'fallback'; // 'inline' | 'fallback'
  let inlineTier = 'full';     // 'full' | 'compact' | 'micro'
  let timerHandle = null;
  let observer = null;
  let polarityObserver = null;
  let resizeObserver = null;
  let observedToolbar = null;
  let mountDebounce = null;
  let refreshSpinUntil = 0;
  let refreshSpinTimer = null;

  function emitAction(action) {
    try {
      if (typeof window.__prismLiteBridge === 'function') {
        window.__prismLiteBridge(JSON.stringify(action));
      }
    } catch {
      // Ignore bridge errors when detached
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function svgEl(tag, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
    }
    return node;
  }

  function createSparkIcon() {
    const svg = svgEl('svg', { class: 'icon-svg spark', viewBox: '0 0 12 12', 'aria-hidden': 'true' });
    svg.appendChild(
      svgEl('path', {
        d: 'M6 0.8L7.45 4.55L11.2 6L7.45 7.45L6 11.2L4.55 7.45L0.8 6L4.55 4.55Z',
        fill: 'currentColor',
      }),
    );
    return svg;
  }

  function createResetIcon() {
    const svg = svgEl('svg', { class: 'icon-svg reset-ico', viewBox: '0 0 12 12', 'aria-hidden': 'true' });
    svg.appendChild(
      svgEl('path', {
        d: 'M9.8 5.2A3.9 3.9 0 1 0 9.5 7.8',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '1.4',
        'stroke-linecap': 'round',
      }),
    );
    svg.appendChild(
      svgEl('path', {
        d: 'M10.1 2.4V5.3H7.2',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '1.4',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
    );
    return svg;
  }

  function createRefreshActionIcon() {
    const svg = svgEl('svg', { class: 'refresh-svg', viewBox: '0 0 16 16', 'aria-hidden': 'true' });
    svg.appendChild(
      svgEl('path', {
        d: 'M13.2 7.1A5.3 5.3 0 1 0 12.7 10.6',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '1.6',
        'stroke-linecap': 'round',
      }),
    );
    svg.appendChild(
      svgEl('path', {
        d: 'M13.5 3.4V7.2H9.7',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '1.6',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
    );
    return svg;
  }

  function formatCountdownSeconds(resetIso) {
    if (!resetIso) return '未计时';
    const diffSec = Math.max(0, Math.floor((Date.parse(resetIso) - Date.now()) / 1000));
    if (!Number.isFinite(diffSec)) return '未计时';
    if (diffSec >= 86400) {
      const d = Math.floor(diffSec / 86400);
      const h = Math.floor((diffSec % 86400) / 3600);
      return `${d}d ${h}h`;
    }
    const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
    const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
    const s = String(diffSec % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  }

  function formatCountdownCompact(resetIso) {
    if (!resetIso) return '满额';
    const diffSec = Math.max(0, Math.floor((Date.parse(resetIso) - Date.now()) / 1000));
    if (!Number.isFinite(diffSec)) return '满额';
    if (diffSec >= 86400) {
      const d = Math.floor(diffSec / 86400);
      const h = Math.floor((diffSec % 86400) / 3600);
      return `${d}d${h}h`;
    }
    const h = Math.floor(diffSec / 3600);
    const m = Math.floor((diffSec % 3600) / 60);
    if (h > 0) return `${h}h${String(m).padStart(2, '0')}m`;
    return `${Math.max(1, m)}m`;
  }

  function formatTokensPill(n) {
    const val = Number(n) || 0;
    if (val >= 1e6) return `${(val / 1e6).toFixed(1)}M`;
    return `${(val / 1e3).toFixed(1)}K`;
  }

  function formatTokensShort(n) {
    const val = Number(n) || 0;
    if (val >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
    if (val >= 1e6) return `${(val / 1e6).toFixed(1)}M`;
    if (val >= 1e3) return `${(val / 1e3).toFixed(1)}K`;
    return String(val);
  }

  function formatFreshness(quota) {
    if (!quota) return '等待同步';
    if (quota.status === 'cli_missing') return '未装 agy CLI';
    if (quota.syncing) return '同步中…';
    if (quota.turnActive) return '本轮消耗中…';
    if (!quota.fetchedAt) return '点击刷新';
    const ageMin = Math.floor((Date.now() - Date.parse(quota.fetchedAt)) / 60000);
    if (ageMin <= 0) return '刚刚同步';
    if (ageMin < 5) return `${ageMin} 分钟前`;
    return '已过期 · 点刷新';
  }

  function getActiveTheme(state) {
    const themes = Array.isArray(state?.themes) ? state.themes : [];
    const id = state?.settings?.activeThemeId || 'obsidian-night';
    return themes.find((t) => t.id === id) || null;
  }

  function findPrimaryFiveHourBucket(quota) {
    const groups = Array.isArray(quota?.groups) ? quota.groups : [];
    const gemini = groups.find((g) => g.id === 'gemini') || groups[0];
    if (!gemini) return null;
    return (gemini.buckets || []).find((b) => b.window === '5h') || gemini.buckets?.[0] || null;
  }

  function isNewEmptyConversation() {
    const composer = document.querySelector('[data-testid="agent-input-box"]');
    if (!composer) return false;
    const rect = composer.getBoundingClientRect();
    if (rect.width < 100 || rect.height < 20) return false;
    const existingTurns = document.querySelectorAll(
      '[data-testid="agent-response"], [data-testid="conversation-navigator-turn"], [data-testid="load-older-messages-button"], [data-message-id]',
    );
    for (const node of existingTurns) {
      if (!node.closest('[data-prism-lite="1"]')) {
        const r = node.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return false;
      }
    }
    return true;
  }

  function getEffectiveContext(state) {
    if (isNewEmptyConversation()) {
      return {
        isEmptyChat: true,
        contextTokens: 0,
        contextLimit: 512000,
        contextPercent: 0,
        isHighContext: false,
        cacheHitRate: 0,
        model: '新对话就绪',
      };
    }
    const pathMatch = String(window.location?.pathname || '').match(/\/c\/([0-9a-f-]{6,})/i);
    const activeConvId = pathMatch ? pathMatch[1].toLowerCase() : '';
    const byId = state?.telemetry?.sessionsById;
    const cs = (activeConvId && byId && byId[activeConvId]) || state?.telemetry?.currentSession || {};
    return {
      isEmptyChat: false,
      contextTokens: cs.contextTokens || 0,
      contextLimit: cs.contextLimit || 512000,
      contextPercent: cs.contextPercent ?? 0,
      isHighContext: Boolean(cs.isHighContext),
      cacheHitRate: cs.cacheHitRate || 0,
      model: cs.model || '—',
    };
  }

  const PILL_CSS = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 11.5px;
      line-height: 1;
    }
    * { box-sizing: border-box; }
    .pill {
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      justify-content: flex-end;
      gap: 6px;
      height: 24px;
      padding: 0 5px;
      border-radius: 6px;
      background: transparent;
      color: var(--text, #E8EEF9);
      border: none;
      box-shadow: none;
      cursor: pointer;
      user-select: none;
      white-space: nowrap;
      font: inherit;
      transition: background 140ms ease, opacity 140ms ease;
    }
    .pill.tier-full,
    .pill.tier-compact,
    .pill.tier-micro { width: auto; }
    .pill.floating {
      height: 28px;
      padding: 0 11px;
      border-radius: 999px;
      background: var(--bg, rgba(16, 23, 40, 0.78));
      border: 1px solid var(--border, rgba(147, 197, 253, 0.24));
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.24);
    }
    .pill:hover {
      background: var(--accent-soft, rgba(96, 165, 250, 0.12));
    }
    .icon-svg {
      display: block;
      width: 12px;
      height: 12px;
      flex-shrink: 0;
    }
    .spark {
      color: var(--accent, #60A5FA);
    }
    .spark.pulse { animation: breath 1.5s ease-in-out infinite; }
    @keyframes breath {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.35; transform: scale(0.76); }
    }
    .reset-ico {
      color: var(--accent, #60A5FA);
    }
    .seg {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 16px;
      line-height: 1;
    }
    .ring {
      display: block;
      width: 12.5px;
      height: 12.5px;
      flex-shrink: 0;
      transform: rotate(-90deg);
    }
    .ring-bg {
      fill: none;
      stroke: var(--track, rgba(148, 163, 184, 0.28));
      stroke-width: 2;
    }
    .ring-fg {
      fill: none;
      stroke: var(--accent, #60A5FA);
      stroke-width: 2;
      stroke-linecap: round;
      transition: stroke-dashoffset 240ms ease, stroke 200ms ease;
    }
    .ring-fg.warn { stroke: #F59E0B; }
    .txt {
      display: inline-flex;
      align-items: center;
      height: 16px;
      line-height: 16px;
      font-size: 11.5px;
      vertical-align: middle;
    }
    .mono {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.01em;
    }
    .strong { font-weight: 600; color: var(--text, #E8EEF9); }
    .muted { color: var(--muted, #8E9EB8); }
    .lbl { font-size: 11.5px; transform: translateY(-0.5px); }
    .accent-txt { color: var(--accent, #60A5FA); font-weight: 600; }
    .slot-pct { min-width: 2.8ch; justify-content: flex-end; }
    .slot-tok { min-width: 4.2ch; justify-content: flex-start; }
    .slot-q { min-width: 2.8ch; justify-content: flex-start; }
    .slot-t { min-width: 3.4ch; justify-content: flex-start; }
    .dot-sep {
      width: 2.5px;
      height: 2.5px;
      border-radius: 50%;
      background: var(--muted, #8E9EB8);
      opacity: 0.48;
      flex-shrink: 0;
    }
    .hide { display: none !important; }
  `;

  function buildPillWidget(isFloating) {
    const hostEl = el(isFloating ? 'div' : 'span');
    hostEl.id = isFloating ? FALLBACK_HOST_ID : INLINE_HOST_ID;
    hostEl.setAttribute('data-prism-lite', '1');

    if (isFloating) {
      hostEl.style.position = 'fixed';
      hostEl.style.top = '52px';
      hostEl.style.right = '18px';
      hostEl.style.zIndex = '2147482900';
      hostEl.style.pointerEvents = 'none';
      hostEl.style.display = 'none';
    } else {
      hostEl.style.display = 'inline-flex';
      hostEl.style.alignItems = 'center';
      hostEl.style.flexShrink = '0';
      hostEl.style.marginLeft = 'auto';
      hostEl.style.marginRight = '8px';
      hostEl.style.verticalAlign = 'middle';
    }

    const shadow = hostEl.attachShadow({ mode: 'closed' });
    const styleEl = document.createElement('style');
    styleEl.textContent = PILL_CSS;
    shadow.appendChild(styleEl);

    const pill = el('button', isFloating ? 'pill floating tier-full' : 'pill tier-full');
    pill.type = 'button';

    const star = createSparkIcon();

    // Segment 1: Context SVG ring + % + tokens (always visible in full tier, e.g. `0% 0.0K`)
    const ctxSeg = el('span', 'seg');
    const ringSvg = svgEl('svg', { class: 'ring', viewBox: '0 0 14 14', 'aria-hidden': 'true' });
    const ringBg = svgEl('circle', { class: 'ring-bg', cx: '7', cy: '7', r: '5' });
    const ringFg = svgEl('circle', {
      class: 'ring-fg',
      cx: '7',
      cy: '7',
      r: '5',
      'stroke-dasharray': RING_CIRCUMFERENCE.toFixed(2),
      'stroke-dashoffset': RING_CIRCUMFERENCE.toFixed(2),
    });
    ringSvg.append(ringBg, ringFg);
    const ctxPct = el('span', 'txt mono strong slot-pct', '0%');
    const ctxTok = el('span', 'txt mono muted slot-tok', '0.0K');
    ctxSeg.append(ringSvg, ctxPct, ctxTok);

    const sep1 = el('span', 'dot-sep');

    // Segment 2: Quota remaining
    const quotaSeg = el('span', 'seg');
    const quotaLbl = el('span', 'txt muted lbl', '额度');
    const quotaVal = el('span', 'txt mono strong slot-q', '—');
    quotaSeg.append(quotaLbl, quotaVal);

    const sep2 = el('span', 'dot-sep');

    // Segment 3: Reset countdown (pure SVG icon + compact time)
    const resetSeg = el('span', 'seg');
    const resetIcon = createResetIcon();
    const resetVal = el('span', 'txt mono accent-txt slot-t', '--');
    resetSeg.append(resetIcon, resetVal);

    pill.append(star, ctxSeg, sep1, quotaSeg, sep2, resetSeg);
    shadow.appendChild(pill);

    pill.addEventListener('click', (evt) => {
      evt.stopPropagation();
      togglePopover();
    });

    return {
      host: hostEl,
      pill,
      star,
      ctxSeg,
      ringFg,
      ctxPct,
      ctxTok,
      sep1,
      quotaSeg,
      quotaLbl,
      quotaVal,
      sep2,
      resetSeg,
      resetVal,
    };
  }

  // Build inline pill (Route A), top-right fallback pill, and detached body popover
  const inlineWidget = buildPillWidget(false);
  const fallbackWidget = buildPillWidget(true);
  if (!fallbackWidget.host.parentNode) {
    (document.body || document.documentElement).appendChild(fallbackWidget.host);
  }

  const popoverHost = document.getElementById(POPOVER_HOST_ID) || document.createElement('div');
  popoverHost.id = POPOVER_HOST_ID;
  popoverHost.setAttribute('data-prism-lite', '1');
  popoverHost.style.position = 'fixed';
  popoverHost.style.zIndex = '2147483000';
  popoverHost.style.pointerEvents = 'none';
  popoverHost.style.display = 'none';
  if (!popoverHost.parentNode) {
    (document.body || document.documentElement).appendChild(popoverHost);
  }

  const popShadow = popoverHost.attachShadow({ mode: 'closed' });
  const popStyle = document.createElement('style');
  popStyle.textContent = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 12px;
      line-height: 1.4;
    }
    * { box-sizing: border-box; }
    .popover {
      pointer-events: auto;
      width: 312px;
      border-radius: 14px;
      background: var(--pop, rgba(14, 21, 38, 0.96));
      color: var(--text, #E8EEF9);
      border: 1px solid var(--border, rgba(147, 197, 253, 0.28));
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.42);
      padding: 13px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .section { border-top: 1px solid var(--border, rgba(147, 197, 253, 0.22)); padding-top: 9px; display: flex; flex-direction: column; gap: 7px; }
    .title { font-weight: 600; display: inline-flex; align-items: center; gap: 6px; }
    .icon-svg { display: block; width: 12px; height: 12px; flex-shrink: 0; color: var(--accent, #60A5FA); }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; }
    .muted { color: var(--muted, #8E9EB8); }
    .link-btn {
      background: none;
      border: none;
      padding: 0;
      color: var(--accent, #60A5FA);
      font: inherit;
      font-weight: 500;
      cursor: pointer;
    }
    .link-btn:hover { text-decoration: underline; }
    .refresh-icon-btn {
      appearance: none;
      width: 26px;
      height: 26px;
      border-radius: 8px;
      border: 1px solid var(--border, rgba(147, 197, 253, 0.24));
      background: var(--sub, rgba(255, 255, 255, 0.05));
      color: var(--accent, #60A5FA);
      display: inline-grid;
      place-items: center;
      padding: 0;
      cursor: pointer;
      transition: background 140ms ease, border-color 140ms ease, transform 120ms ease;
    }
    .refresh-icon-btn:hover {
      background: var(--accent-soft, rgba(96, 165, 250, 0.16));
      border-color: var(--accent, #60A5FA);
    }
    .refresh-icon-btn:active {
      transform: scale(0.92);
    }
    .refresh-svg {
      width: 13.5px;
      height: 13.5px;
      display: block;
      transform-origin: 50% 50%;
    }
    .refresh-icon-btn.is-spinning .refresh-svg {
      animation: prism-refresh-spin 0.65s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    }
    @keyframes prism-refresh-spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    .swatches { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
    .swatch {
      border-radius: 9px;
      border: 1px solid var(--border, rgba(147, 197, 253, 0.22));
      padding: 6px 4px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      cursor: pointer;
      font: inherit;
      transition: transform 120ms ease;
    }
    .swatch:hover { transform: scale(1.04); }
    .swatch-dot { width: 11px; height: 11px; border-radius: 50%; }
    .bar-track { width: 100%; height: 6px; border-radius: 999px; background: var(--track, rgba(148, 163, 184, 0.2)); overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(135deg, var(--accent, #60A5FA), var(--accent-end, #818CF8)); transition: width 260ms ease; }
    .bar-fill.warn { background: linear-gradient(135deg, #F59E0B, #EF4444); }
    .notice {
      padding: 8px 10px;
      border-radius: 10px;
      background: var(--sub, rgba(255, 255, 255, 0.05));
      border: 1px solid var(--border, rgba(147, 197, 253, 0.22));
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .code {
      padding: 5px 7px;
      border-radius: 6px;
      background: rgba(0, 0, 0, 0.25);
      overflow-x: auto;
      white-space: nowrap;
      font-size: 11px;
    }
    .toggle-btn {
      background: var(--sub, rgba(255, 255, 255, 0.05));
      border: 1px solid var(--border, rgba(147, 197, 253, 0.22));
      color: var(--text, #E8EEF9);
      border-radius: 999px;
      padding: 2px 9px;
      font: inherit;
      font-size: 11px;
      cursor: pointer;
    }
    .toggle-btn:hover { border-color: var(--accent, #60A5FA); }
  `;
  popShadow.appendChild(popStyle);
  const popover = el('div', 'popover');
  popShadow.appendChild(popover);

  function isHostNativeDark() {
    const body = document.body;
    const root = document.documentElement;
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

  function applyPaletteToTarget(targetEl, theme) {
    const override = latestState?.settings?.appearance?.accentOverride;
    const hasOverride = typeof override === 'string' && /^#[0-9a-fA-F]{6}$/.test(override);
    if (theme && theme.tokens) {
      const effAccent = hasOverride ? override : theme.tokens.accent;
      const effAccentEnd = hasOverride ? override : theme.tokens.accentEnd;
      targetEl.style.setProperty('--bg', theme.tokens.capsuleBg);
      targetEl.style.setProperty('--pop', theme.tokens.popoverBg);
      targetEl.style.setProperty('--sub', theme.tokens.subcard);
      targetEl.style.setProperty('--text', theme.tokens.text);
      targetEl.style.setProperty('--muted', theme.tokens.muted);
      targetEl.style.setProperty('--border', theme.tokens.capsuleBorder);
      targetEl.style.setProperty('--accent', effAccent);
      targetEl.style.setProperty('--accent-end', effAccentEnd);
      targetEl.style.setProperty('--accent-soft', hasOverride ? `color-mix(in srgb, ${override} 15%, transparent)` : theme.tokens.accentSoft);
      targetEl.style.setProperty('--accent-border', hasOverride ? `color-mix(in srgb, ${override} 35%, transparent)` : theme.tokens.accentBorder);
      targetEl.style.setProperty('--track', theme.tokens.track);
    } else {
      const isDark = isHostNativeDark();
      const effAccent = hasOverride ? override : (isDark ? '#60A5FA' : '#2563EB');
      const effAccentEnd = hasOverride ? override : (isDark ? '#818CF8' : '#6366F1');
      targetEl.style.setProperty('--bg', isDark ? 'rgba(18, 24, 38, 0.86)' : 'rgba(255, 255, 255, 0.86)');
      targetEl.style.setProperty('--pop', isDark ? 'rgba(16, 22, 36, 0.96)' : 'rgba(255, 255, 255, 0.96)');
      targetEl.style.setProperty('--sub', isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(15, 23, 42, 0.05)');
      targetEl.style.setProperty('--text', isDark ? '#E8EEF9' : '#0F172A');
      targetEl.style.setProperty('--muted', isDark ? '#94A3B8' : '#475569');
      targetEl.style.setProperty('--border', isDark ? 'rgba(148, 163, 184, 0.24)' : 'rgba(15, 23, 42, 0.14)');
      targetEl.style.setProperty('--accent', effAccent);
      targetEl.style.setProperty('--accent-end', effAccentEnd);
      targetEl.style.setProperty('--accent-soft', isDark ? 'rgba(96, 165, 250, 0.16)' : 'rgba(37, 99, 235, 0.12)');
      targetEl.style.setProperty('--accent-border', isDark ? 'rgba(96, 165, 250, 0.36)' : 'rgba(37, 99, 235, 0.32)');
      targetEl.style.setProperty('--track', isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.12)');
    }
  }

  function locateComposerToolbarAnchor() {
    const modelBtn = document.querySelector('[data-testid="model-selector-trigger"]');
    if (!modelBtn) return null;

    const permBtn = document.querySelector('[data-testid="permissions-selector-trigger"]');
    let commonToolbar = null;
    if (permBtn) {
      let cur = modelBtn.parentElement;
      while (cur && cur !== document.body && !cur.contains(permBtn)) {
        cur = cur.parentElement;
      }
      if (cur && cur !== document.body) commonToolbar = cur;
    }

    if (!commonToolbar) {
      const box = modelBtn.closest('[data-testid="agent-input-box"]');
      if (!box) return null;
      let cur = modelBtn.parentElement;
      while (cur && cur !== box) {
        if (getComputedStyle(cur).display.includes('flex') && cur.children.length >= 2) {
          commonToolbar = cur;
          break;
        }
        cur = cur.parentElement;
      }
    }
    if (!commonToolbar) return null;

    const leftGroup = Array.from(commonToolbar.children).find((ch) => ch.contains(modelBtn));
    if (!leftGroup) return null;

    const inputBox = modelBtn.closest('[data-testid="agent-input-box"]');
    const boxWidth = Math.round(
      (inputBox ? inputBox.getBoundingClientRect().width : commonToolbar.getBoundingClientRect().width) || 0,
    );
    if (boxWidth < 180) return null;

    return { commonToolbar, leftGroup, boxWidth };
  }

  function resolveStableTier(boxWidth, prevTier) {
    // Use outer composer box width with 28px hysteresis so capsule width can NEVER self-oscillate
    if (prevTier === 'full') {
      if (boxWidth < 520) return boxWidth < 380 ? 'micro' : 'compact';
      return 'full';
    }
    if (prevTier === 'compact') {
      if (boxWidth >= 560) return 'full';
      if (boxWidth < 380) return 'micro';
      return 'compact';
    }
    if (boxWidth >= 560) return 'full';
    if (boxWidth >= 410) return 'compact';
    return 'micro';
  }

  function syncPlacement() {
    const preferInline = (latestState?.settings?.capsulePosition || 'composer-inline') !== 'top-right';

    if (!preferInline) {
      if (inlineWidget.host.parentNode) inlineWidget.host.remove();
      fallbackWidget.host.style.display = 'block';
      activeMode = 'fallback';
      inlineTier = 'full';
      if (expanded) positionPopover();
      return;
    }

    // In default composer-inline mode, NEVER show the top-right fallback widget (zero top/bottom flicker!)
    if (fallbackWidget.host.style.display !== 'none') {
      fallbackWidget.host.style.display = 'none';
    }

    const anchor = locateComposerToolbarAnchor();
    if (!anchor) {
      if (inlineWidget.host.style.display !== 'none') {
        inlineWidget.host.style.display = 'none';
      }
      activeMode = 'inline';
      if (expanded) positionPopover();
      return;
    }

    const { commonToolbar, leftGroup, boxWidth } = anchor;
    // Mount once at the trailing right edge of flex-1 leftGroup (margin-left:auto pushes it cleanly right)
    if (inlineWidget.host.parentElement !== leftGroup) {
      leftGroup.appendChild(inlineWidget.host);
    }

    if (inlineWidget.host.style.display !== 'inline-flex') {
      inlineWidget.host.style.display = 'inline-flex';
    }
    activeMode = 'inline';
    inlineTier = resolveStableTier(boxWidth, inlineTier);

    if (typeof ResizeObserver === 'function') {
      if (!resizeObserver) {
        resizeObserver = new ResizeObserver(() => {
          const box = document.querySelector('[data-testid="agent-input-box"]');
          if (!box) return;
          const nextTier = resolveStableTier(Math.round(box.getBoundingClientRect().width), inlineTier);
          if (nextTier !== inlineTier) {
            inlineTier = nextTier;
            updateLiveCounters();
          }
          if (expanded) positionPopover();
        });
      }
      if (observedToolbar !== commonToolbar) {
        if (observedToolbar) resizeObserver.unobserve(observedToolbar);
        resizeObserver.observe(commonToolbar);
        observedToolbar = commonToolbar;
      }
    }

    if (expanded) positionPopover();
  }

  function positionPopover() {
    if (!expanded) {
      popoverHost.style.display = 'none';
      return;
    }
    popoverHost.style.display = 'block';
    const triggerHost = activeMode === 'inline' && inlineWidget.host.isConnected
      ? inlineWidget.host
      : fallbackWidget.host;
    const rect = triggerHost.getBoundingClientRect();

    if (activeMode === 'inline' && rect.width > 0 && rect.top > 180) {
      const popWidth = 312;
      // Right-align popover with the right-anchored status strip
      const clampedLeft = Math.max(12, Math.min(Math.round(rect.right - popWidth), window.innerWidth - popWidth - 12));
      const targetBottom = Math.max(48, Math.round(window.innerHeight - rect.top + 10));
      popoverHost.style.top = 'auto';
      popoverHost.style.right = 'auto';
      popoverHost.style.left = `${clampedLeft}px`;
      popoverHost.style.bottom = `${targetBottom}px`;
    } else {
      const targetTop = rect.bottom > 0 ? Math.round(rect.bottom + 8) : 88;
      popoverHost.style.bottom = 'auto';
      popoverHost.style.left = 'auto';
      popoverHost.style.top = `${targetTop}px`;
      popoverHost.style.right = '18px';
    }
  }

  function setExpanded(nextExpanded, emit = true) {
    expanded = Boolean(nextExpanded);
    if (expanded) {
      renderPopover();
      positionPopover();
    } else {
      popoverHost.style.display = 'none';
    }
    if (emit) {
      emitAction({ type: 'set_capsule_expanded', expanded });
    }
  }

  function togglePopover() {
    setExpanded(!expanded, true);
  }

  function updatePillWidget(w, state, tier) {
    const quota = state.quota;
    const primary5h = findPrimaryFiveHourBucket(quota);
    const ctx = getEffectiveContext(state);

    // Lock tier width class so length never jumps between new & active chats
    w.pill.classList.remove('tier-full', 'tier-compact', 'tier-micro');
    w.pill.classList.add(`tier-${tier}`);

    // Context ring + text (always populate `0% 0.0K` on empty new chat)
    const pctClamped = Math.max(0, Math.min(100, Number(ctx.contextPercent) || 0));
    const dashOffset = RING_CIRCUMFERENCE * (1 - pctClamped / 100);
    w.ringFg.setAttribute('stroke-dashoffset', dashOffset.toFixed(2));
    w.ringFg.classList.toggle('warn', Boolean(ctx.isHighContext));
    const displayCtxPct = pctClamped > 0 && pctClamped < 10 ? pctClamped.toFixed(1) : String(Math.round(pctClamped));
    w.ctxPct.textContent = `${displayCtxPct}%`;
    w.ctxTok.textContent = formatTokensPill(ctx.contextTokens);

    // Quota + Reset
    let quotaSummary = '';
    if (quota?.status === 'cli_missing') {
      w.quotaLbl.textContent = '';
      w.quotaVal.textContent = '仅换肤';
      w.resetSeg.classList.add('hide');
      w.sep2.classList.add('hide');
      quotaSummary = '未安装 agy CLI（换肤正常可用）';
    } else if (primary5h) {
      w.quotaLbl.textContent = tier === 'micro' ? '' : '额度';
      w.quotaVal.textContent = `${primary5h.remainingPercent}%`;
      w.resetVal.textContent = formatCountdownCompact(primary5h.resetTime);
      const showReset = tier === 'full';
      w.resetSeg.classList.toggle('hide', !showReset);
      w.sep2.classList.toggle('hide', !showReset);
      quotaSummary = `5小时配额剩余 ${primary5h.remainingPercent}% · 距离重置 ${formatCountdownSeconds(primary5h.resetTime)}`;
    } else {
      w.quotaLbl.textContent = tier === 'micro' ? '' : '额度';
      w.quotaVal.textContent = '…';
      w.resetVal.textContent = '--';
      const showReset = tier === 'full';
      w.resetSeg.classList.toggle('hide', !showReset);
      w.sep2.classList.toggle('hide', !showReset);
      quotaSummary = '配额同步中…';
    }

    // Never hide ctxTok in full tier -> fixed layout across empty & active conversations
    w.ctxSeg.classList.toggle('hide', tier === 'micro');
    w.sep1.classList.toggle('hide', tier === 'micro');
    w.ctxTok.classList.toggle('hide', tier !== 'full');
    w.quotaLbl.classList.toggle('hide', tier === 'micro' || quota?.status === 'cli_missing');

    w.star.classList.toggle('pulse', Boolean(quota?.turnActive || quota?.syncing));
    // Intentionally omit native browser `title` tooltip so 1s counter updates never flicker on hover
    if (w.pill.hasAttribute('title')) {
      w.pill.removeAttribute('title');
    }
  }

  function updateLiveCounters() {
    const state = latestState;
    if (!state) return;

    updatePillWidget(inlineWidget, state, inlineTier);
    updatePillWidget(fallbackWidget, state, 'full');

    popover.querySelectorAll('[data-reset-iso]').forEach((node) => {
      node.textContent = formatCountdownSeconds(node.getAttribute('data-reset-iso'));
    });
  }

  function renderPopover() {
    popover.replaceChildren();
    const state = latestState;
    if (!state) return;

    const activeTheme = getActiveTheme(state);
    applyPaletteToTarget(inlineWidget.pill, activeTheme);
    applyPaletteToTarget(fallbackWidget.pill, activeTheme);
    applyPaletteToTarget(popover, activeTheme);

    // Header
    const header = el('div', 'row');
    const title = el('span', 'title');
    title.append(createSparkIcon(), el('span', '', 'Prism Lite'));
    const rightMeta = el('div', 'row');
    rightMeta.append(el('span', 'muted', formatFreshness(state.quota)));
    const dockBtn = el('button', 'link-btn', '打开 Dock');
    dockBtn.type = 'button';
    dockBtn.addEventListener('click', () => {
      setExpanded(false, true);
      window.__prismDockController?.open?.('themes');
    });
    rightMeta.append(dockBtn);
    const closeBtn = el('button', 'link-btn muted', '收起');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => setExpanded(false, true));
    rightMeta.append(closeBtn);
    header.append(title, rightMeta);
    popover.appendChild(header);

    // 1. Quota section (focused purely on quota & context; theme controls live in Prism Dock)
    const quotaSec = el('div', 'section');
    const qHead = el('div', 'row');
    qHead.append(el('span', 'title', '账号配额与重置倒计时'));
    const isSpinning = Boolean(state.quota?.syncing) || Date.now() < refreshSpinUntil;
    const refreshBtn = el('button', `refresh-icon-btn${isSpinning ? ' is-spinning' : ''}`);
    refreshBtn.type = 'button';
    refreshBtn.setAttribute('aria-label', '刷新配额');
    refreshBtn.title = state.quota?.syncing ? '正在同步最新配额…' : '刷新配额';
    refreshBtn.appendChild(createRefreshActionIcon());
    refreshBtn.addEventListener('click', () => {
      refreshSpinUntil = Date.now() + 700;
      refreshBtn.classList.add('is-spinning');
      if (refreshSpinTimer) clearTimeout(refreshSpinTimer);
      refreshSpinTimer = setTimeout(() => {
        refreshSpinTimer = null;
        if (!latestState?.quota?.syncing) {
          refreshBtn.classList.remove('is-spinning');
        }
      }, 720);
      emitAction({ type: 'refresh_quota' });
    });
    qHead.append(refreshBtn);
    quotaSec.appendChild(qHead);

    if (state.quota?.status === 'cli_missing') {
      const box = el('div', 'notice');
      box.append(
        el('div', 'title', '未检测到官方 agy CLI（不影响换肤）'),
        el('div', 'muted', '在终端执行一次官方安装即可免登录查看配额：'),
        el('div', 'mono code', 'irm https://antigravity.google/cli/install.ps1 | iex'),
      );
      quotaSec.appendChild(box);
    } else if (Array.isArray(state.quota?.groups) && state.quota.groups.length > 0) {
      state.quota.groups.forEach((group) => {
        (group.buckets || []).forEach((bucket) => {
          const item = el('div');
          item.style.display = 'flex';
          item.style.flexDirection = 'column';
          item.style.gap = '4px';

          const line = el('div', 'row');
          const label = group.id === 'gemini'
            ? (bucket.window === '5h' ? 'Gemini · 5h 滚动' : 'Gemini · 周限额')
            : (bucket.window === '5h' ? 'Claude/GPT · 5h' : 'Claude/GPT · 周');
          line.append(el('span', '', label));

          const rightVal = el('span', 'mono');
          rightVal.append(el('span', '', `${bucket.remainingPercent}% `));
          const tSpan = el('span', 'muted', formatCountdownSeconds(bucket.resetTime));
          if (bucket.resetTime) tSpan.setAttribute('data-reset-iso', bucket.resetTime);
          rightVal.append(tSpan);
          line.append(rightVal);

          const track = el('div', 'bar-track');
          const fill = el('div', 'bar-fill');
          fill.style.width = `${bucket.remainingPercent}%`;
          track.appendChild(fill);

          item.append(line, track);
          quotaSec.appendChild(item);
        });
      });
    } else {
      quotaSec.appendChild(el('div', 'muted', state.quota?.errorMessage || '正在等待首次同步…'));
    }
    popover.appendChild(quotaSec);

    // 3. Current Session Context & Cache Hit
    const ctxSec = el('div', 'section');
    const cs = getEffectiveContext(state);
    const cHead = el('div', 'row');
    cHead.append(
      el('span', 'title', '当前上下文（512K 线）'),
      el('span', 'mono', `${formatTokensPill(cs.contextTokens)} / 512K · ${cs.contextPercent}%`),
    );
    const cTrack = el('div', 'bar-track');
    const cFill = el('div', cs.isHighContext ? 'bar-fill warn' : 'bar-fill');
    cFill.style.width = `${Math.min(100, cs.contextPercent)}%`;
    cTrack.appendChild(cFill);

    const cMeta = el('div', 'row muted');
    cMeta.append(
      el('span', '', cs.isEmptyChat ? '空白新对话 · 准备就绪' : `缓存命中 ${Math.round((cs.cacheHitRate || 0) * 100)}%`),
      el('span', '', cs.model || '—'),
    );
    ctxSec.append(cHead, cTrack, cMeta);
    popover.appendChild(ctxSec);

    // 4. Preferences toggles
    const prefSec = el('div', 'section');

    const welcomeOn = state.settings?.showWelcomeCard !== false;
    const wRow = el('div', 'row');
    wRow.append(el('span', 'muted', '新对话空态欢迎面板'));
    const wBtn = el('button', 'toggle-btn', welcomeOn ? '已开启' : '已关闭');
    wBtn.type = 'button';
    wBtn.addEventListener('click', () => emitAction({ type: 'set_show_welcome_card', enabled: !welcomeOn }));
    wRow.appendChild(wBtn);

    const ambientOn = state.settings?.cursorAmbient !== false;
    const aRow = el('div', 'row');
    aRow.append(el('span', 'muted', '光标棱镜背景效果'));
    const aBtn = el('button', 'toggle-btn', ambientOn ? '已开启' : '已关闭');
    aBtn.type = 'button';
    aBtn.addEventListener('click', () => emitAction({ type: 'set_cursor_ambient', enabled: !ambientOn }));
    aRow.appendChild(aBtn);

    const posIsInline = (state.settings?.capsulePosition || 'composer-inline') !== 'top-right';
    const pRow = el('div', 'row');
    pRow.append(el('span', 'muted', '状态胶囊停靠位置'));
    const pBtn = el('button', 'toggle-btn', posIsInline ? '输入框底栏' : '右上角');
    pBtn.type = 'button';
    pBtn.addEventListener('click', () => {
      emitAction({
        type: 'set_capsule_position',
        position: posIsInline ? 'top-right' : 'composer-inline',
      });
    });
    pRow.appendChild(pBtn);

    prefSec.append(wRow, aRow, pRow);
    popover.appendChild(prefSec);
  }

  function scheduleMountCheck(mutations) {
    // Ignore mutations originating from our own prism-lite managed elements to prevent observer loops
    if (Array.isArray(mutations) && mutations.length > 0) {
      let relevant = false;
      for (let i = 0; i < mutations.length; i += 1) {
        const t = mutations[i]?.target;
        if (t && t.nodeType === 1 && !t.closest?.('[data-prism-lite="1"], [data-prism-managed="true"]')) {
          relevant = true;
          break;
        }
      }
      if (!relevant) return;
    }
    if (inlineWidget.host.isConnected && activeMode === 'inline') {
      return;
    }
    if (mountDebounce) clearTimeout(mountDebounce);
    mountDebounce = setTimeout(() => {
      syncPlacement();
      updateLiveCounters();
    }, 150);
  }

  function onDocPointerDown(evt) {
    if (!expanded) return;
    const path = typeof evt.composedPath === 'function' ? evt.composedPath() : [evt.target];
    if (
      path.includes(popoverHost) ||
      path.includes(inlineWidget.host) ||
      path.includes(fallbackWidget.host)
    ) {
      return;
    }
    setExpanded(false, true);
  }

  function onKeyDown(evt) {
    if (expanded && evt.key === 'Escape') {
      setExpanded(false, true);
    }
  }

  function onWindowResize() {
    syncPlacement();
    updateLiveCounters();
    if (expanded) positionPopover();
  }

  observer = new MutationObserver(scheduleMountCheck);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  polarityObserver = new MutationObserver(() => {
    const activeTheme = getActiveTheme(latestState);
    if (!activeTheme || !activeTheme.tokens) {
      applyPaletteToTarget(inlineWidget.pill, null);
      applyPaletteToTarget(fallbackWidget.pill, null);
      applyPaletteToTarget(popover, null);
    }
  });
  const polOpts = { attributes: true, attributeFilter: ['class', 'data-agy-theme', 'style'] };
  polarityObserver.observe(document.documentElement, polOpts);
  if (document.body) polarityObserver.observe(document.body, polOpts);
  document.addEventListener('pointerdown', onDocPointerDown, true);
  document.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('resize', onWindowResize);

  window.__prismLiteApplyCapsuleState = function applyCapsuleState(nextState) {
    latestState = nextState;
    const activeTheme = getActiveTheme(nextState);
    applyPaletteToTarget(inlineWidget.pill, activeTheme);
    applyPaletteToTarget(fallbackWidget.pill, activeTheme);
    applyPaletteToTarget(popover, activeTheme);

    if (typeof nextState?.settings?.capsuleExpanded === 'boolean') {
      expanded = nextState.settings.capsuleExpanded;
    }
    syncPlacement();
    renderPopover();
    updateLiveCounters();
    if (expanded) {
      positionPopover();
    } else {
      popoverHost.style.display = 'none';
    }
  };

  function onPrismState(ev) {
    const next = ev?.detail || window.__prismLiteState;
    if (next) window.__prismLiteApplyCapsuleState(next);
  }
  window.addEventListener('prism-lite:state', onPrismState);

  window.__prismLiteDisposeCapsule = function disposeCapsule() {
    if (timerHandle) clearInterval(timerHandle);
    if (mountDebounce) clearTimeout(mountDebounce);
    if (refreshSpinTimer) clearTimeout(refreshSpinTimer);
    if (observer) observer.disconnect();
    if (polarityObserver) polarityObserver.disconnect();
    if (resizeObserver) resizeObserver.disconnect();
    document.removeEventListener('pointerdown', onDocPointerDown, true);
    document.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('resize', onWindowResize);
    window.removeEventListener('prism-lite:state', onPrismState);
    inlineWidget.host.remove();
    fallbackWidget.host.remove();
    popoverHost.remove();
    timerHandle = null;
    window.__prismLiteCapsuleInitialized = false;
    window.__prismLiteCapsuleVersion = null;
  };

  window.__prismCapsuleController = Object.freeze({
    teardown: window.__prismLiteDisposeCapsule,
  });

  timerHandle = setInterval(updateLiveCounters, 1000);
  if (latestState) {
    window.__prismLiteApplyCapsuleState(latestState);
  } else {
    syncPlacement();
  }
})();

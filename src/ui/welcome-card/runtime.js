/*
 * antigravity-prism-lite — Empty New-Chat Stage & Flat Left-Right Welcome Dashboard (v2.1)
 * Key improvements:
 * - Resolves workspace pane cleanly even when [data-testid="conversation-view"] is absent on empty chats
 *   (falls back to [data-testid="overview-panel-host"] and composer center line -> pixel-exact centering).
 * - Decouples native empty-state vertical flex stack via reversible CSS (zero React node relocation):
 *   hides bulky native logo & starter prompts, pins native greeting at top center, anchors composer at
 *   bottom so multiline typing expands upward over the stationary welcome card without moving greeting.
 * - Enlarged, balanced proportions (~756px wide matching composer, ~208px flat height, 10.5px GitHub
 *   26-week aligned heatmap cells with month & weekday labels).
 * Security invariants:
 * - Closed Shadow Root (`#ag-prism-lite-welcome[data-prism-lite="1"]`)
 * - 100% pure DOM element APIs (zero innerHTML / unsafe sinks)
 */
(function initPrismLiteWelcomeCard() {
  const RUNTIME_VERSION = '2.6.0';
  if (typeof window.__prismLiteDisposeWelcome === 'function') {
    window.__prismLiteDisposeWelcome();
  }
  window.__prismLiteWelcomeInitialized = true;
  window.__prismLiteWelcomeVersion = RUNTIME_VERSION;

  const HOST_ID = 'ag-prism-lite-welcome';
  const STAGE_STYLE_ID = 'ag-prism-lite-welcome-stage-css';
  const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  let latestState = window.__prismLiteState || null;
  let activeTab = 'overview'; // overview | models | quota
  let activeRange = 'all';    // all | 30d | 7d
  let observer = null;
  let polarityObserver = null;
  let resizeObserver = null;
  let observedComposer = null;
  let observedPane = null;
  let debounceTimer = null;
  let clockTimer = null;
  let rafAnchorId = 0;
  let suppressShowUntil = 0;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function emitAction(action) {
    try {
      if (typeof window.__prismLiteBridge === 'function') {
        window.__prismLiteBridge(JSON.stringify(action));
      }
    } catch {
      // Ignore bridge errors
    }
  }

  function formatShort(n) {
    const val = Number(n) || 0;
    if (val >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
    if (val >= 1e6) return `${(val / 1e6).toFixed(1)}M`;
    if (val >= 1e3) return `${(val / 1e3).toFixed(1)}K`;
    return String(val);
  }

  function shortenModelName(name) {
    if (!name || name === '—') return '—';
    return String(name)
      .replace(/\s+Tier\b.*$/i, '')
      .replace(/\s+Preview\b.*$/i, '')
      .replace(/\s*\(XHigh\)/i, ' XH')
      .replace(/\s+Extra High/i, ' XH')
      .trim();
  }

  function formatCountdown(resetIso) {
    if (!resetIso) return '未计时';
    const diffSec = Math.max(0, Math.floor((Date.parse(resetIso) - Date.now()) / 1000));
    if (!Number.isFinite(diffSec)) return '未计时';
    if (diffSec >= 86400) {
      return `${Math.floor(diffSec / 86400)}d ${Math.floor((diffSec % 86400) / 3600)}h`;
    }
    const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
    const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
    const s = String(Math.floor(diffSec % 60)).padStart(2, '0');
    return `${h}:${m}:${s}`;
  }

  function getActiveTheme(state) {
    const themes = Array.isArray(state?.themes) ? state.themes : [];
    const id = state?.settings?.activeThemeId || 'obsidian-night';
    return themes.find((t) => t.id === id) || null;
  }

  function ensureStageStyle() {
    let st = document.getElementById(STAGE_STYLE_ID);
    if (!st) {
      st = document.createElement('style');
      st.id = STAGE_STYLE_ID;
      st.setAttribute('data-prism-lite', '1');
      st.textContent = `
        html[data-prism-empty-chat="1"] [data-prism-empty-logo="1"] {
          display: none !important;
        }
        html[data-prism-empty-chat="1"] [data-prism-empty-suggestions="1"] {
          display: none !important;
        }
        html[data-prism-empty-chat="1"] [data-prism-empty-stage="1"] {
          display: flex !important;
          flex-direction: column !important;
          justify-content: space-between !important;
          align-items: center !important;
          min-height: 100% !important;
          height: 100% !important;
          padding-top: 32px !important;
          padding-bottom: 22px !important;
        }
        html[data-prism-empty-chat="1"] [data-prism-empty-hero="1"],
        html[data-prism-empty-chat="1"] [data-prism-empty-hero-chain="1"] {
          justify-content: flex-start !important;
          align-content: flex-start !important;
          margin-top: 0 !important;
          margin-bottom: 0 !important;
          padding-top: 0 !important;
          padding-bottom: 0 !important;
          transform: none !important;
        }
        html[data-prism-empty-chat="1"] [data-prism-empty-hero-root="1"] {
          display: flex !important;
          flex-direction: column !important;
          justify-content: flex-start !important;
          align-items: center !important;
          margin-top: 0 !important;
          margin-bottom: 0 !important;
          padding-top: 34px !important;
          padding-bottom: 0 !important;
        }
        html[data-prism-empty-chat="1"] [data-prism-empty-composer="1"] {
          margin-top: auto !important;
          position: relative !important;
          z-index: 12 !important;
        }
        html[data-prism-empty-chat="1"] [data-prism-greeting="1"] {
          position: relative !important;
          z-index: 6 !important;
          margin-top: 0 !important;
          margin-bottom: 0 !important;
          padding-top: 0 !important;
          text-align: center !important;
        }
      `;
      (document.head || document.documentElement).appendChild(st);
    }
  }

  function clearStageTags() {
    document.documentElement.removeAttribute('data-prism-empty-chat');
    const attrs = [
      'data-prism-greeting',
      'data-prism-empty-logo',
      'data-prism-empty-suggestions',
      'data-prism-empty-stage',
      'data-prism-empty-hero',
      'data-prism-empty-hero-chain',
      'data-prism-empty-hero-root',
      'data-prism-empty-composer',
    ];
    attrs.forEach((attr) => {
      document.querySelectorAll(`[${attr}]`).forEach((node) => node.removeAttribute(attr));
    });
  }

  function isProtectedNode(node, composer, sidebar) {
    if (!node || node === document.body || node === document.documentElement) return true;
    if (composer && (node === composer || node.contains(composer) || composer.contains(node))) return true;
    if (sidebar && (node === sidebar || node.contains(sidebar) || sidebar.contains(node))) return true;
    if (node.closest('[data-prism-lite="1"]')) return true;
    const tid = node.getAttribute('data-testid');
    if (
      tid === 'conversation-navigator' ||
      tid === 'overlay-scrollbar' ||
      tid === 'conversation-view' ||
      tid === 'overview-panel-host'
    ) {
      return true;
    }
    return false;
  }

  /**
   * Resolves the active right-side main workspace pane regardless of whether
   * [data-testid="conversation-view"] is mounted on empty new conversations.
   */
  function findWorkspacePane(composer) {
    const convView = document.querySelector('[data-testid="conversation-view"]');
    if (convView && (!composer || convView.contains(composer))) {
      const r = convView.getBoundingClientRect();
      if (r.width > 220 && r.height > 200) return convView;
    }
    const overview = document.querySelector('[data-testid="overview-panel-host"]');
    if (overview && (!composer || overview.contains(composer))) {
      const r = overview.getBoundingClientRect();
      if (r.width > 220 && r.height > 200) return overview;
    }
    const sidebar = document.querySelector('[data-testid="conversation-list-sidebar"]');
    if (composer) {
      let best = composer.parentElement;
      let cur = composer.parentElement;
      while (cur && cur !== document.body) {
        if (sidebar && cur.contains(sidebar)) break;
        const r = cur.getBoundingClientRect();
        if (r.width > 300 && r.height > 300) best = cur;
        cur = cur.parentElement;
      }
      if (best) return best;
    }
    return null;
  }

  function hasOpenHostModal() {
    const dialogs = document.querySelectorAll('[role="dialog"], [role="alertdialog"], [data-slot="dialog-content"]');
    for (const d of dialogs) {
      if (d.closest('[data-prism-lite="1"]') || d.closest('[data-prism-managed="true"]')) continue;
      const r = d.getBoundingClientRect();
      if (r.width > 120 && r.height > 80) return true;
    }
    return false;
  }

  function isRightAuxPaneOpenOrNarrow(composerRect) {
    const auxSplit = document.querySelector('[data-testid="aux-pane-split"]');
    if (auxSplit) {
      let visiblePanes = 0;
      for (const child of Array.from(auxSplit.children || [])) {
        const r = child.getBoundingClientRect();
        if (r.width >= 140 && r.height >= 160) visiblePanes += 1;
      }
      if (visiblePanes >= 2) return true;
    }
    if (composerRect && composerRect.width < 520) return true;
    return false;
  }

  function isNewEmptyConversation() {
    if (Date.now() < suppressShowUntil) return false;
    if (hasOpenHostModal()) return false;

    // Existing conversation routes always carry /c/<uuid>
    const pathname = String(window.location?.pathname || '');
    if (/\/c\/[0-9a-f-]{6,}/i.test(pathname)) return false;

    const composer = document.querySelector('[data-testid="agent-input-box"], textarea, [contenteditable="true"]');
    if (!composer) return false;
    const rect = composer.getBoundingClientRect();
    if (rect.width < 100 || rect.height < 20) return false;
    if (isRightAuxPaneOpenOrNarrow(rect)) return false;

    // Immediately treat as non-empty if generating or any conversation turn/message exists
    const nonEmptyMarkers = document.querySelectorAll(
      '[data-testid="agent-response"], [data-testid="user-message"], [data-testid="user-message-bubble"], [data-testid="conversation-turn"], [data-testid="planner-response-text"], [data-testid="conversation-navigator-turn"], [data-testid="load-older-messages-button"], [data-testid="input-cancel-button"], [data-message-id]',
    );
    for (const node of nonEmptyMarkers) {
      if (!node.closest('[data-prism-lite="1"]') && !node.closest('[data-prism-managed="true"]')) {
        const r = node.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return false;
      }
    }

    // Only check active main conversation-view cascade-id (NEVER sidebar rows which always carry data-cascade-id)
    const convView = document.querySelector('[data-testid="conversation-view"][data-cascade-id]');
    if (convView) {
      const cid = String(convView.getAttribute('data-cascade-id') || '').trim();
      if (cid && cid !== 'conversation' && cid !== 'new') return false;
    }

    return true;
  }

  /**
   * Finds the native empty-state greeting heading (e.g. "Hey Alex, what should we build today?")
   * anywhere inside the workspace pane above the composer.
   */
  function findGreetingElement(pane, composer, sidebar) {
    if (!pane) return null;
    const composerTop = composer ? composer.getBoundingClientRect().top : window.innerHeight;
    const paneRect = pane.getBoundingClientRect();

    // Pass 1: semantic heading elements
    const headings = pane.querySelectorAll('h1, h2');
    for (const h of headings) {
      if (isProtectedNode(h, composer, sidebar)) continue;
      if (h.closest('button, a')) continue;
      const text = (h.textContent || '').trim();
      if (text.length < 4 || text.length > 160) continue;
      const r = h.getBoundingClientRect();
      if (r.width > 60 && r.height > 14 && r.height < 120 && r.top >= paneRect.top - 10 && r.bottom <= composerTop + 24) {
        return h;
      }
    }

    // Pass 2: prominent large-font centered greeting text
    let best = null;
    let bestScore = 0;
    const candidates = pane.querySelectorAll('div, p, span');
    for (const node of candidates) {
      if (isProtectedNode(node, composer, sidebar)) continue;
      if (node.closest('button, a, input, textarea, [role="button"]')) continue;
      if (node.children.length > 3) continue;
      const text = (node.textContent || '').trim();
      if (text.length < 6 || text.length > 150) continue;
      const r = node.getBoundingClientRect();
      if (r.width < 100 || r.height < 18 || r.height > 110) continue;
      if (r.top < paneRect.top - 10 || r.bottom > composerTop + 24) continue;
      const fs = parseFloat(getComputedStyle(node).fontSize) || 0;
      if (fs >= 18) {
        const score = fs * 10 - node.children.length;
        if (score > bestScore) {
          bestScore = score;
          best = node;
        }
      }
    }
    return best;
  }

  function directChildContaining(parent, target) {
    if (!parent || !target || !parent.contains(target)) return null;
    let cur = target;
    while (cur && cur.parentElement !== parent) {
      cur = cur.parentElement;
    }
    return cur;
  }

  /**
   * Restructures the native empty-state page via purely reversible CSS tags (zero React node moves):
   * - Hides the large decorative Antigravity logo above the greeting
   * - Hides the 3 starter prompt suggestions below the greeting
   * - Decouples the vertically-centered stage into top-pinned greeting + bottom-anchored composer
   */
  function purifyEmptyStage(pane, composer) {
    ensureStageStyle();
    document.documentElement.setAttribute('data-prism-empty-chat', '1');
    if (!pane || !composer) return null;

    const sidebar = document.querySelector('[data-testid="conversation-list-sidebar"]');
    const greeting = findGreetingElement(pane, composer, sidebar);
    if (!greeting) return null;

    greeting.setAttribute('data-prism-greeting', '1');

    // 1. Find Lowest Common Ancestor (stageContainer) of greeting & composer inside pane
    let stageContainer = greeting.parentElement;
    while (stageContainer && stageContainer !== pane && !stageContainer.contains(composer)) {
      stageContainer = stageContainer.parentElement;
    }

    // 2. Clean siblings AND pin every ancestor along the hero-only chain to top
    //    (overrides justify-center / justify-end / my-auto / pt-* regardless of nesting depth)
    let branch = greeting;
    let topmostHero = null;
    while (branch && branch.parentElement && branch.parentElement !== stageContainer && branch.parentElement !== pane) {
      const parent = branch.parentElement;
      if (isProtectedNode(parent, composer, sidebar)) break;
      const siblings = Array.from(parent.children);
      const idx = siblings.indexOf(branch);
      if (idx !== -1) {
        for (let i = 0; i < idx; i++) {
          const sib = siblings[i];
          if (isProtectedNode(sib, composer, sidebar)) continue;
          const textLen = (sib.textContent || '').trim().length;
          if (textLen === 0) {
            // Hide both SVG logo wrappers and empty top flex spacers pushing greeting down
            sib.setAttribute('data-prism-empty-logo', '1');
          }
        }
        for (let i = idx + 1; i < siblings.length; i++) {
          const sib = siblings[i];
          if (isProtectedNode(sib, composer, sidebar)) continue;
          if (sib.querySelector('button, [role="button"]')) {
            sib.setAttribute('data-prism-empty-suggestions', '1');
          }
        }
      }
      parent.setAttribute('data-prism-empty-hero-chain', '1');
      topmostHero = parent;
      branch = parent;
    }

    // 3. Decouple stageContainer into top-pinned hero + bottom-pinned composer
    if (stageContainer && stageContainer.contains(greeting) && stageContainer.contains(composer)) {
      const heroBranch = directChildContaining(stageContainer, greeting);
      const composerBranch = directChildContaining(stageContainer, composer);

      if (heroBranch && composerBranch && heroBranch !== composerBranch) {
        if (!isProtectedNode(stageContainer, composer, sidebar)) {
          stageContainer.setAttribute('data-prism-empty-stage', '1');
        }
        heroBranch.setAttribute('data-prism-empty-hero-chain', '1');
        heroBranch.setAttribute('data-prism-empty-hero-root', '1');
        composerBranch.setAttribute('data-prism-empty-composer', '1');

        const stageChildren = Array.from(stageContainer.children);
        const heroIdx = stageChildren.indexOf(heroBranch);
        const compIdx = stageChildren.indexOf(composerBranch);

        stageChildren.forEach((child, i) => {
          if (child === heroBranch || child === composerBranch) return;
          if (isProtectedNode(child, composer, sidebar)) return;
          if (i < heroIdx && (child.textContent || '').trim().length === 0) {
            child.setAttribute('data-prism-empty-logo', '1');
          } else if (i > heroIdx && i < compIdx && child.querySelector('button, [role="button"]')) {
            child.setAttribute('data-prism-empty-suggestions', '1');
          } else if (i > heroIdx && child.querySelector('button, [role="button"]')) {
            child.setAttribute('data-prism-empty-suggestions', '1');
          }
        });

        let outer = stageContainer.parentElement;
        for (let depth = 0; depth < 3 && outer && outer !== pane; depth++) {
          if (sidebar && outer.contains(sidebar)) break;
          const os = getComputedStyle(outer);
          if (os.display.includes('flex') && os.flexDirection === 'column' && (os.justifyContent === 'center' || os.justifyContent === 'flex-end')) {
            outer.setAttribute('data-prism-empty-stage', '1');
          }
          outer = outer.parentElement;
        }
      } else if (topmostHero) {
        topmostHero.setAttribute('data-prism-empty-hero-root', '1');
      }
    } else if (topmostHero) {
      topmostHero.setAttribute('data-prism-empty-hero-root', '1');
    }

    // 4. Defensive pass: hide any large decorative SVG logo sitting above the greeting inside pane
    const gr = greeting.getBoundingClientRect();
    const svgs = pane.querySelectorAll('svg');
    for (const svg of svgs) {
      if (isProtectedNode(svg, composer, sidebar)) continue;
      if (svg.closest('button, [role="button"], [data-prism-greeting="1"]')) continue;
      const sr = svg.getBoundingClientRect();
      if (sr.width >= 32 && sr.height >= 32 && sr.bottom <= gr.top + 28) {
        let logoBox = svg;
        while (
          logoBox.parentElement &&
          logoBox.parentElement !== pane &&
          !logoBox.parentElement.contains(greeting) &&
          !logoBox.parentElement.contains(composer) &&
          (logoBox.parentElement.textContent || '').trim().length === 0
        ) {
          logoBox = logoBox.parentElement;
        }
        if (!isProtectedNode(logoBox, composer, sidebar)) {
          logoBox.setAttribute('data-prism-empty-logo', '1');
        }
      }
    }

    if (typeof window.__prismLiteRefreshAmbientLayers === 'function') {
      window.__prismLiteRefreshAmbientLayers();
    }

    return greeting;
  }

  function buildFallbackAlignedHeatmap(days24w) {
    const src = Array.isArray(days24w) ? days24w : [];
    const days = src.map((d, idx) => {
      const parsed = new Date(`${d.date}T00:00:00`);
      return {
        date: d.date,
        col: Math.floor(idx / 7),
        weekday: Number.isFinite(parsed.getDay()) ? parsed.getDay() : idx % 7,
        month: Number.isFinite(parsed.getMonth()) ? parsed.getMonth() : 0,
        dayOfMonth: Number.isFinite(parsed.getDate()) ? parsed.getDate() : 1,
        total: d.total || 0,
        messages: 0,
        future: false,
        inRange: true,
        level: d.level || 0,
      };
    });
    const weeks = Math.max(1, Math.ceil(days.length / 7));
    const months = [];
    let lastM = -1;
    for (let c = 0; c < weeks; c++) {
      const first = days[c * 7];
      if (first && first.month !== lastM) {
        if (!months.length || c - months[months.length - 1].col >= 3) {
          months.push({ col: c, label: MONTH_NAMES[first.month] || '' });
          lastM = first.month;
        }
      }
    }
    return { weeks, days, months };
  }

  function updateAnchorPosition() {
    const composer = document.querySelector('[data-testid="agent-input-box"]');
    const pane = findWorkspacePane(composer);
    const greeting = purifyEmptyStage(pane, composer);

    const sidebar = document.querySelector('[data-testid="conversation-list-sidebar"]');
    const sidebarRight = sidebar ? Math.max(0, sidebar.getBoundingClientRect().right) : 0;
    const paneRect = pane
      ? pane.getBoundingClientRect()
      : { left: sidebarRight, top: 46, width: Math.max(320, window.innerWidth - sidebarRight), height: window.innerHeight - 46 };

    const composerRect = composer ? composer.getBoundingClientRect() : null;
    // Pixel-exact horizontal center matching native composer & greeting inside main workspace pane,
    // strictly clamped so the welcome card can never cross over the left sidebar.
    const minLeft = Math.max(Math.round(paneRect.left), Math.round(sidebarRight)) + 16;
    const maxRight = Math.min(window.innerWidth, Math.round(paneRect.right)) - 16;
    const availW = Math.max(300, maxRight - minLeft);

    const preferredWidth = composerRect && composerRect.width > 300
      ? Math.max(composerRect.width, 740)
      : 756;
    const cardWidth = Math.max(320, Math.min(776, Math.round(preferredWidth), availW));

    const rawCenterX = composerRect && composerRect.width > 300
      ? composerRect.left + composerRect.width / 2
      : minLeft + availW / 2;
    const clampedCenterX = Math.max(
      minLeft + cardWidth / 2,
      Math.min(maxRight - cardWidth / 2, rawCenterX),
    );

    host.style.left = `${Math.round(clampedCenterX)}px`;
    host.style.width = `${cardWidth}px`;
    host.style.transform = 'translateX(-50%)';
    host.style.bottom = 'auto';

    // Strictly anchor BELOW the top-pinned native greeting so the card can NEVER overlap the greeting
    let targetTop = Math.round(paneRect.top + 88);
    if (greeting) {
      const gr = greeting.getBoundingClientRect();
      if (gr.height > 10 && gr.bottom > paneRect.top) {
        targetTop = Math.max(Math.round(paneRect.top + 60), Math.round(gr.bottom + 20));
      }
    }
    host.style.top = `${targetTop}px`;

    // Stationary card: composer grows upward from bottom and smoothly overlaps/fades card
    const cardHeight = card.getBoundingClientRect().height || 208;
    const composerTop = composerRect ? composerRect.top : window.innerHeight - 130;
    const overlap = Math.max(0, Math.round((targetTop + cardHeight) - (composerTop - 10)));

    if (overlap <= 0) {
      card.style.clipPath = '';
      card.style.opacity = '1';
      card.style.pointerEvents = 'auto';
    } else {
      const clampedOverlap = Math.min(Math.round(cardHeight), overlap);
      card.style.clipPath = `inset(0px 0px ${clampedOverlap}px 0px)`;
      const ratio = overlap / Math.max(1, cardHeight);
      if (ratio >= 0.58) {
        card.style.opacity = '0';
        card.style.pointerEvents = 'none';
      } else if (ratio > 0.25) {
        const fade = Math.max(0.16, 1 - ((ratio - 0.25) / 0.33) * 0.84);
        card.style.opacity = fade.toFixed(2);
        card.style.pointerEvents = 'auto';
      } else {
        card.style.opacity = '1';
        card.style.pointerEvents = 'auto';
      }
    }
  }

  function scheduleAnchorSync() {
    if (rafAnchorId) return;
    rafAnchorId = window.requestAnimationFrame(() => {
      rafAnchorId = 0;
      if (host.style.display !== 'none') {
        updateAnchorPosition();
      }
    });
  }

  function attachResizeObservers() {
    if (typeof ResizeObserver !== 'function') return;
    if (!resizeObserver) {
      resizeObserver = new ResizeObserver(() => {
        scheduleSyncVisibility();
        scheduleAnchorSync();
      });
    }
    const composer = document.querySelector('[data-testid="agent-input-box"]');
    const pane = findWorkspacePane(composer);
    if (composer && composer !== observedComposer) {
      if (observedComposer) resizeObserver.unobserve(observedComposer);
      resizeObserver.observe(composer);
      observedComposer = composer;
    }
    if (pane && pane !== observedPane) {
      if (observedPane) resizeObserver.unobserve(observedPane);
      resizeObserver.observe(pane);
      observedPane = pane;
    }
  }

  const host = document.getElementById(HOST_ID) || document.createElement('div');
  host.id = HOST_ID;
  host.setAttribute('data-prism-lite', '1');
  host.style.position = 'fixed';
  host.style.left = '50%';
  host.style.top = '136px';
  host.style.transform = 'translateX(-50%)';
  // Strictly below native composer (z-index: 10..12) and official dropdown menus (z-index: 50+)
  host.style.zIndex = '5';
  host.style.width = 'min(768px, calc(100vw - 48px))';
  host.style.pointerEvents = 'none';
  host.style.display = 'none';
  if (!host.parentNode) {
    (document.body || document.documentElement).appendChild(host);
  }

  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 12px;
      line-height: 1.4;
    }
    * { box-sizing: border-box; }
    .card {
      pointer-events: auto;
      border-radius: var(--radius-lg, 16px);
      padding: 13px 16px;
      background: var(--card, rgba(18, 25, 42, 0.84));
      color: var(--text, #E8EEF9);
      border: 1px solid var(--border, rgba(125, 162, 255, 0.22));
      backdrop-filter: blur(var(--glass-blur, 18px));
      -webkit-backdrop-filter: blur(var(--glass-blur, 18px));
      box-shadow: 0 14px 38px rgba(0, 0, 0, 0.28);
      display: flex;
      flex-direction: column;
      gap: 11px;
      transition: opacity 160ms ease;
    }
    .bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 28px;
    }
    .tabs {
      display: inline-flex;
      gap: 2px;
      padding: 2px;
      border-radius: 9px;
      background: var(--sub, rgba(14, 21, 38, 0.72));
      border: 1px solid var(--border, rgba(125, 162, 255, 0.16));
    }
    .tabs.hidden { display: none; }
    .tab {
      background: transparent;
      border: 1px solid transparent;
      color: var(--muted, #8E9EB8);
      border-radius: 7px;
      padding: 4px 11px;
      font: inherit;
      font-size: 11.5px;
      font-weight: 500;
      cursor: pointer;
      transition: background 120ms ease, color 120ms ease;
    }
    .tab:hover { color: var(--text, #E8EEF9); }
    .tab[aria-pressed="true"] {
      background: var(--accent-soft, rgba(96, 165, 250, 0.16));
      color: var(--accent, #60A5FA);
      border-color: var(--accent-border, rgba(96, 165, 250, 0.34));
    }
    /* Balanced flat left-right overview layout */
    .split {
      display: grid;
      grid-template-columns: minmax(250px, 0.88fr) minmax(355px, 1.32fr);
      gap: 12px;
      align-items: stretch;
    }
    @media (max-width: 640px) {
      .split { grid-template-columns: 1fr; }
    }
    .grid6 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      grid-template-rows: repeat(2, minmax(0, 1fr));
      gap: 7px;
    }
    .kpi {
      background: var(--sub, rgba(14, 21, 38, 0.72));
      border: 1px solid var(--border, rgba(125, 162, 255, 0.16));
      border-radius: 10px;
      padding: 9px 8px;
      text-align: center;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 3px;
      min-width: 0;
    }
    .kpi-label {
      color: var(--muted, #8E9EB8);
      font-size: 11px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .kpi-val {
      font-size: 16.5px;
      font-weight: 700;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.02em;
    }
    .kpi-model {
      font-size: 11.5px;
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    /* GitHub-style aligned 26-week heatmap panel */
    .hm-panel {
      background: var(--sub, rgba(14, 21, 38, 0.72));
      border: 1px solid var(--border, rgba(125, 162, 255, 0.16));
      border-radius: 10px;
      padding: 9px 12px 8px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 7px;
      min-width: 0;
      overflow: hidden;
    }
    .hm-scroll {
      overflow-x: auto;
      display: flex;
      justify-content: center;
      scrollbar-width: none;
    }
    .hm-scroll::-webkit-scrollbar { display: none; }
    .hm-frame {
      display: inline-flex;
      flex-direction: column;
      gap: 4px;
    }
    .hm-months {
      display: grid;
      grid-template-columns: 26px repeat(var(--hm-weeks, 26), 10.5px);
      column-gap: 3px;
      align-items: end;
      height: 13px;
      font-size: 10px;
      color: var(--muted, #8E9EB8);
    }
    .hm-month-lbl {
      white-space: nowrap;
      overflow: visible;
      line-height: 1;
    }
    .hm-body {
      display: flex;
      align-items: stretch;
      gap: 3px;
    }
    .hm-days-axis {
      width: 26px;
      display: grid;
      grid-template-rows: repeat(7, 10.5px);
      row-gap: 3px;
      font-size: 9.5px;
      color: var(--muted, #8E9EB8);
      line-height: 10.5px;
      text-align: right;
      padding-right: 4px;
      flex-shrink: 0;
    }
    .hm-grid {
      display: grid;
      grid-auto-flow: column;
      grid-template-rows: repeat(7, 10.5px);
      grid-auto-columns: 10.5px;
      gap: 3px;
    }
    .hm-cell {
      width: 10.5px;
      height: 10.5px;
      border-radius: 2.5px;
      transition: transform 100ms ease, opacity 140ms ease;
    }
    .hm-cell:hover { transform: scale(1.24); }
    .hm-cell.future { visibility: hidden; pointer-events: none; }
    .hm-cell.out-range { opacity: 0.24; }
    .hm-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 10.5px;
      color: var(--muted, #8E9EB8);
    }
    .hm-story {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .hm-legend {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      flex-shrink: 0;
      font-size: 10px;
    }
    .hm-swatch {
      width: 9px;
      height: 9px;
      border-radius: 2px;
      display: inline-block;
    }
    /* Two-column flat panels for Models & Quota tabs */
    .cols2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 9px;
    }
    @media (max-width: 560px) {
      .cols2 { grid-template-columns: 1fr; }
    }
    .item {
      background: var(--sub, rgba(14, 21, 38, 0.72));
      border: 1px solid var(--border, rgba(125, 162, 255, 0.16));
      border-radius: 10px;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
    .trunc { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .muted { color: var(--muted, #8E9EB8); }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; flex-shrink: 0; }
    .track { width: 100%; height: 6px; border-radius: 999px; background: var(--track, rgba(148,163,184,0.2)); overflow: hidden; }
    .fill { height: 100%; border-radius: 999px; background: linear-gradient(135deg, var(--accent, #60A5FA), var(--accent-end, #818CF8)); }
    .group-title { font-weight: 600; font-size: 12px; }
    .empty-msg { padding: 18px 8px; text-align: center; color: var(--muted, #8E9EB8); }
  `;
  shadow.appendChild(style);

  const card = el('div', 'card');
  shadow.appendChild(card);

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

  function applyPalette(theme) {
    const app = latestState?.settings?.appearance || {};
    const wpOn = Boolean(latestState?.settings?.channels?.wallpaper && latestState?.settings?.wallpaper?.sourcePath);
    const override = typeof app.accentOverride === 'string' && /^#[0-9a-fA-F]{6}$/.test(app.accentOverride)
      ? app.accentOverride
      : '';
    const radiusMap = { compact: '12px', default: '16px', rounded: '22px' };
    card.style.setProperty('--radius-lg', radiusMap[app.radiusScale] || '16px');
    const blurPx = app.perfMode === 'performance' ? 0 : (Number.isFinite(Number(app.glassBlur)) ? Number(app.glassBlur) : 18);
    card.style.setProperty('--glass-blur', `${blurPx}px`);

    if (theme && theme.tokens) {
      const cardBg = wpOn
        ? `color-mix(in srgb, ${theme.tokens.surfaceSolid} 72%, transparent)`
        : theme.tokens.popoverBg;
      const subBg = wpOn
        ? `color-mix(in srgb, ${theme.tokens.surfaceSolid} 54%, transparent)`
        : theme.tokens.subcard;
      card.style.setProperty('--card', cardBg);
      card.style.setProperty('--sub', subBg);
      card.style.setProperty('--text', theme.tokens.text);
      card.style.setProperty('--muted', theme.tokens.muted);
      card.style.setProperty('--border', theme.tokens.border);
      card.style.setProperty('--accent', override || theme.tokens.accent);
      card.style.setProperty('--accent-end', override || theme.tokens.accentEnd);
      card.style.setProperty('--accent-soft', override ? `color-mix(in srgb, ${override} 16%, transparent)` : theme.tokens.accentSoft);
      card.style.setProperty('--accent-border', override ? `color-mix(in srgb, ${override} 35%, transparent)` : theme.tokens.accentBorder);
      card.style.setProperty('--track', theme.tokens.track);
    } else {
      const isDark = isHostNativeDark();
      const natAccent = override || (isDark ? '#60A5FA' : '#2563EB');
      const natAccentEnd = override || (isDark ? '#818CF8' : '#6366F1');
      card.style.setProperty('--card', isDark
        ? (wpOn ? 'rgba(17, 22, 34, 0.76)' : 'rgba(18, 23, 35, 0.94)')
        : (wpOn ? 'rgba(255, 255, 255, 0.78)' : 'rgba(255, 255, 255, 0.94)'));
      card.style.setProperty('--sub', isDark
        ? (wpOn ? 'rgba(28, 36, 52, 0.68)' : 'rgba(28, 36, 52, 0.86)')
        : (wpOn ? 'rgba(241, 245, 249, 0.76)' : 'rgba(241, 245, 249, 0.90)'));
      card.style.setProperty('--text', isDark ? '#E8EEF9' : '#0F172A');
      card.style.setProperty('--muted', isDark ? '#94A3B8' : '#475569');
      card.style.setProperty('--border', isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.14)');
      card.style.setProperty('--accent', natAccent);
      card.style.setProperty('--accent-end', natAccentEnd);
      card.style.setProperty('--accent-soft', isDark ? 'rgba(96, 165, 250, 0.16)' : 'rgba(37, 99, 235, 0.12)');
      card.style.setProperty('--accent-border', isDark ? 'rgba(96, 165, 250, 0.36)' : 'rgba(37, 99, 235, 0.32)');
      card.style.setProperty('--track', isDark ? 'rgba(148, 163, 184, 0.20)' : 'rgba(15, 23, 42, 0.12)');
    }
  }

  function renderOverview(slice, theme) {
    const split = el('div', 'split');

    // Left column: compact 3x2 KPI grid
    const grid = el('div', 'grid6');
    const rawModel = slice.topModel || '—';
    const cells = [
      { label: '会话数', value: String(slice.sessionCount || 0) },
      { label: '消息数', value: String(slice.messageCount || 0) },
      { label: 'Token 总量', value: formatShort(slice.totalTokens || 0) },
      { label: '活跃天数', value: String(slice.activeDays || 0) },
      { label: '缓存命中率', value: `${((slice.cacheHitRate || 0) * 100).toFixed(1)}%` },
      { label: '最常用模型', value: shortenModelName(rawModel), tip: rawModel, isModel: true },
    ];
    cells.forEach((c) => {
      const box = el('div', 'kpi');
      if (c.tip) box.title = c.tip;
      box.append(
        el('div', 'kpi-label', c.label),
        el('div', c.isModel ? 'kpi-model' : 'kpi-val', c.value),
      );
      grid.appendChild(box);
    });
    split.appendChild(grid);

    // Right column: GitHub-style aligned 26-week heatmap
    const fallbackScale = isHostNativeDark()
      ? ['rgba(148,163,184,0.14)', 'rgba(96,165,250,0.30)', 'rgba(96,165,250,0.54)', 'rgba(96,165,250,0.78)', '#60A5FA']
      : ['rgba(15,23,42,0.08)', 'rgba(37,99,235,0.25)', 'rgba(37,99,235,0.48)', 'rgba(37,99,235,0.74)', '#2563EB'];
    const scale = theme?.heatScale || fallbackScale;
    const aligned = slice.heatmap26wAligned?.days?.length
      ? slice.heatmap26wAligned
      : buildFallbackAlignedHeatmap(slice.heatmap24w);

    const hmPanel = el('div', 'hm-panel');
    const hmScroll = el('div', 'hm-scroll');
    const hmFrame = el('div', 'hm-frame');

    const monthsRow = el('div', 'hm-months');
    monthsRow.style.setProperty('--hm-weeks', String(aligned.weeks || 26));
    (aligned.months || []).forEach((m) => {
      const lbl = el('span', 'hm-month-lbl', m.label);
      lbl.style.gridColumn = String(m.col + 2);
      monthsRow.appendChild(lbl);
    });
    hmFrame.appendChild(monthsRow);

    const hmBody = el('div', 'hm-body');
    const dayAxis = el('div', 'hm-days-axis');
    ['', 'Mon', '', 'Wed', '', 'Fri', ''].forEach((txt) => {
      dayAxis.appendChild(el('span', '', txt));
    });

    const hmGrid = el('div', 'hm-grid');
    (aligned.days || []).forEach((day) => {
      const sq = el('span', 'hm-cell');
      if (day.future) {
        sq.classList.add('future');
      } else {
        sq.style.background = scale[day.level] || scale[0];
        if (day.inRange === false) sq.classList.add('out-range');
        const wd = WEEKDAY_NAMES[day.weekday] || '';
        const msgPart = day.messages ? ` · ${day.messages} 条消息` : '';
        sq.title = `${day.date}（${wd}）· ${formatShort(day.total)} tokens${msgPart}`;
      }
      hmGrid.appendChild(sq);
    });

    hmBody.append(dayAxis, hmGrid);
    hmFrame.appendChild(hmBody);
    hmScroll.appendChild(hmFrame);
    hmPanel.appendChild(hmScroll);

    const foot = el('div', 'hm-foot');
    const eq = slice.bookEquivalent;
    const eqText = eq?.displayText || `≈ ${slice.waldenBooks || 0} 本《瓦尔登湖》`;
    const story = el('span', 'hm-story', eqText);
    story.title = `当前范围累计 Token ${eqText}`;
    const legend = el('span', 'hm-legend');
    legend.appendChild(el('span', '', 'Less'));
    scale.forEach((clr) => {
      const sw = el('span', 'hm-swatch');
      sw.style.background = clr;
      legend.appendChild(sw);
    });
    legend.appendChild(el('span', '', 'More'));
    foot.append(story, legend);
    hmPanel.appendChild(foot);

    split.appendChild(hmPanel);
    return split;
  }

  function renderModels(slice) {
    if (!slice.models || slice.models.length === 0) {
      return el('div', 'empty-msg', '当前时间范围内暂无本机模型日志');
    }
    const cols = el('div', 'cols2');
    slice.models.slice(0, 4).forEach((m) => {
      const item = el('div', 'item');
      const top = el('div', 'row');
      const nameSpan = el('span', 'trunc', shortenModelName(m.name));
      nameSpan.title = m.name;
      top.append(nameSpan, el('span', 'mono', `${formatShort(m.totalTokens)} · ${m.sharePercent}%`));
      const track = el('div', 'track');
      const fill = el('div', 'fill');
      fill.style.width = `${m.sharePercent}%`;
      track.appendChild(fill);
      const sub = el('div', 'row muted');
      sub.append(el('span', '', `会话 ${m.sessions} 次`), el('span', '', `缓存 ${(m.cacheHitRate * 100).toFixed(1)}%`));
      item.append(top, track, sub);
      cols.appendChild(item);
    });
    return cols;
  }

  function renderQuota(state) {
    const quota = state.quota;
    if (quota?.status === 'cli_missing') {
      const box = el('div', 'item');
      box.append(
        el('div', 'group-title', '未检测到官方 agy CLI（概览与模型统计仍可用）'),
        el('div', 'mono muted', 'irm https://antigravity.google/cli/install.ps1 | iex'),
      );
      return box;
    }
    if (!Array.isArray(quota?.groups) || quota.groups.length === 0) {
      return el('div', 'empty-msg', '正在等待官方 agy CLI 同步配额…');
    }
    const cols = el('div', 'cols2');
    quota.groups.forEach((group) => {
      const item = el('div', 'item');
      item.append(el('div', 'group-title', group.name));
      (group.buckets || []).forEach((b) => {
        const r = el('div', 'row');
        r.append(el('span', 'muted', b.window === '5h' ? '5 小时窗口' : '周限额窗口'));
        const right = el('span', 'mono');
        right.append(el('span', '', `${b.remainingPercent}% · `));
        const tSpan = el('span', 'muted', formatCountdown(b.resetTime));
        if (b.resetTime) tSpan.setAttribute('data-wc-reset', b.resetTime);
        right.append(tSpan);
        r.append(right);
        const track = el('div', 'track');
        const fill = el('div', 'fill');
        fill.style.width = `${b.remainingPercent}%`;
        track.appendChild(fill);
        item.append(r, track);
      });
      cols.appendChild(item);
    });
    return cols;
  }

  function renderCard() {
    card.replaceChildren();
    const state = latestState;
    if (!state) return;

    const theme = getActiveTheme(state);
    applyPalette(theme);

    const header = el('div', 'bar');
    const leftTabs = el('div', 'tabs');
    [
      ['overview', '概览'],
      ['models', '模型'],
      ['quota', '模型配额'],
    ].forEach(([id, label]) => {
      const btn = el('button', 'tab', label);
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(activeTab === id));
      btn.addEventListener('click', () => {
        activeTab = id;
        emitAction({ type: 'set_welcome_prefs', tab: activeTab, range: activeRange });
        renderCard();
        scheduleAnchorSync();
      });
      leftTabs.appendChild(btn);
    });

    const rightTabs = el('div', activeTab === 'quota' ? 'tabs hidden' : 'tabs');
    [
      ['all', '全部'],
      ['30d', '30天'],
      ['7d', '7天'],
    ].forEach(([id, label]) => {
      const btn = el('button', 'tab', label);
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(activeRange === id));
      btn.addEventListener('click', () => {
        activeRange = id;
        emitAction({ type: 'set_welcome_prefs', tab: activeTab, range: activeRange });
        renderCard();
      });
      rightTabs.appendChild(btn);
    });

    header.append(leftTabs, rightTabs);
    card.appendChild(header);

    const slice = state.telemetry?.welcome?.[activeRange] || {
      sessionCount: 0,
      messageCount: 0,
      totalTokens: 0,
      activeDays: 0,
      cacheHitRate: 0,
      topModel: '—',
      waldenBooks: 0,
      models: [],
      heatmap24w: [],
      heatmap26wAligned: null,
    };

    if (activeTab === 'overview') {
      card.appendChild(renderOverview(slice, theme));
    } else if (activeTab === 'models') {
      card.appendChild(renderModels(slice));
    } else if (activeTab === 'quota') {
      card.appendChild(renderQuota(state));
    }
  }

  function hideImmediately(suppressMs = 0) {
    if (suppressMs > 0) {
      suppressShowUntil = Math.max(suppressShowUntil, Date.now() + suppressMs);
    }
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (host.style.display !== 'none') {
      host.style.display = 'none';
    }
    clearStageTags();
  }

  function syncVisibility() {
    const enabled = latestState?.settings?.showWelcomeCard !== false;
    const shouldShow = Boolean(latestState) && enabled && isNewEmptyConversation();
    if (shouldShow) {
      attachResizeObservers();
      host.style.display = 'block';
      updateAnchorPosition();
      scheduleAnchorSync();
    } else {
      hideImmediately(0);
    }
  }

  function scheduleSyncVisibility() {
    // Asymmetric responsiveness: HIDE is always 0ms synchronous so it never flashes over messages;
    // SHOW is lightly debounced (65ms) to avoid flashing during mid-navigation transitions.
    if (!latestState || latestState?.settings?.showWelcomeCard === false || !isNewEmptyConversation()) {
      hideImmediately(0);
      return;
    }
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(syncVisibility, 65);
  }

  function onProactiveHidePointerDown(ev) {
    const target = ev.target;
    if (!target || typeof target.closest !== 'function') return;
    // Clicking any sidebar conversation row or composer send button -> hide immediately before React re-renders
    if (
      target.closest('[data-testid="conversation-row-sidebar"], .agy-sidebar-row, [data-testid="conversation-row-history"]')
      || target.closest('[data-testid="input-send-button"], [data-testid="send-button"]')
    ) {
      hideImmediately(500);
    }
  }

  function onProactiveHideKeyDown(ev) {
    if (ev.key !== 'Enter' || ev.shiftKey || ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing) return;
    const target = ev.target;
    if (target && typeof target.closest === 'function' && target.closest('[data-testid="agent-input-box"]')) {
      const txt = String(target.value ?? target.textContent ?? '').trim();
      if (txt.length > 0) {
        hideImmediately(600);
      }
    }
  }

  function onRouteChange() {
    if (!isNewEmptyConversation()) {
      hideImmediately(350);
    } else {
      scheduleSyncVisibility();
    }
  }

  observer = new MutationObserver(scheduleSyncVisibility);
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-cascade-id'] });
  polarityObserver = new MutationObserver(() => {
    const activeTheme = getActiveTheme(latestState);
    if (!activeTheme || !activeTheme.tokens) {
      renderCard();
    }
  });
  const polOpts = { attributes: true, attributeFilter: ['class', 'data-agy-theme', 'style'] };
  polarityObserver.observe(document.documentElement, polOpts);
  if (document.body) polarityObserver.observe(document.body, polOpts);
  document.addEventListener('pointerdown', onProactiveHidePointerDown, true);
  document.addEventListener('keydown', onProactiveHideKeyDown, true);
  window.addEventListener('popstate', onRouteChange);
  window.addEventListener('hashchange', onRouteChange);
  window.addEventListener('resize', scheduleSyncVisibility);

  clockTimer = setInterval(() => {
    card.querySelectorAll('[data-wc-reset]').forEach((node) => {
      node.textContent = formatCountdown(node.getAttribute('data-wc-reset'));
    });
  }, 1000);

  window.__prismLiteApplyWelcomeState = function applyWelcomeState(nextState) {
    latestState = nextState;
    if (nextState?.settings?.welcomeDefaultTab) activeTab = nextState.settings.welcomeDefaultTab;
    if (nextState?.settings?.welcomeDefaultRange) activeRange = nextState.settings.welcomeDefaultRange;
    renderCard();
    syncVisibility();
  };

  function onPrismState(ev) {
    const next = ev?.detail || window.__prismLiteState;
    if (next) window.__prismLiteApplyWelcomeState(next);
  }
  window.addEventListener('prism-lite:state', onPrismState);

  window.__prismLiteDisposeWelcome = function disposeWelcome() {
    if (observer) observer.disconnect();
    if (polarityObserver) polarityObserver.disconnect();
    if (resizeObserver) resizeObserver.disconnect();
    if (debounceTimer) clearTimeout(debounceTimer);
    if (clockTimer) clearInterval(clockTimer);
    if (rafAnchorId) window.cancelAnimationFrame(rafAnchorId);
    document.removeEventListener('pointerdown', onProactiveHidePointerDown, true);
    document.removeEventListener('keydown', onProactiveHideKeyDown, true);
    window.removeEventListener('popstate', onRouteChange);
    window.removeEventListener('hashchange', onRouteChange);
    window.removeEventListener('resize', scheduleSyncVisibility);
    window.removeEventListener('prism-lite:state', onPrismState);
    clearStageTags();
    const st = document.getElementById(STAGE_STYLE_ID);
    if (st) st.remove();
    host.remove();
    window.__prismLiteWelcomeInitialized = false;
    window.__prismLiteWelcomeVersion = null;
  };

  window.__prismWelcomeCardController = Object.freeze({
    teardown: window.__prismLiteDisposeWelcome,
  });

  if (latestState) {
    window.__prismLiteApplyWelcomeState(latestState);
  }
})();

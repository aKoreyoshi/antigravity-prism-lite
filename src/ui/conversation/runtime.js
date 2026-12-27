/**
 * antigravity-prism-lite v2 — Clean Conversation Flow, Quiet Emerald-Rail Diff,
 * Sticky Collapsible Code Blocks, and Streaming Focus Guard.
 * Pure visual & local DOM layer (zero React Fiber / LS RPC probing, zero innerHTML).
 */
(() => {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  try {
    window.__prismConversationController?.teardown?.();
  } catch {
    // Ignore
  }

  const STYLE_ID = 'ag-prism-lite-conversation-css';
  const CODE_COLLAPSE_THRESHOLD_LINES = 14;
  const MANAGED_ATTR = 'data-prism-code-enhanced';
  const BAR_CLASS = 'ag-prism-code-bar';

  const CONVERSATION_CSS = `
/* Clean borderless step grouping */
html[data-prism-theme][data-prism-conv-polish="1"] [data-testid="worked-for-collapsible"],
html[data-prism-theme][data-prism-conv-polish="1"] [data-testid="tool-group-collapsible"],
html[data-prism-theme][data-prism-conv-polish="1"] [data-testid="thinking-collapsible-trigger"] {
  border-color: color-mix(in srgb, var(--prism-border) 55%, transparent) !important;
  background-color: color-mix(in srgb, var(--prism-subcard) 68%, transparent) !important;
  border-radius: var(--prism-radius-sm, 8px) !important;
  transition: background-color 140ms ease, border-color 140ms ease !important;
}

/* Quiet emerald-rail inline diff surfaces (eliminating glaring neon walls) */
html[data-prism-theme][data-prism-conv-polish="1"] .diff-line-add,
html[data-prism-theme][data-prism-conv-polish="1"] [data-diff-type="add"],
html[data-prism-theme][data-prism-conv-polish="1"] .hljs-addition {
  background-color: rgba(16, 185, 129, 0.09) !important;
  border-left: 2px solid #10B981 !important;
  padding-left: 6px !important;
}

html[data-prism-theme][data-prism-conv-polish="1"] .diff-line-remove,
html[data-prism-theme][data-prism-conv-polish="1"] [data-diff-type="remove"],
html[data-prism-theme][data-prism-conv-polish="1"] .hljs-deletion {
  background-color: rgba(244, 63, 94, 0.09) !important;
  border-left: 2px solid #F43F5E !important;
  padding-left: 6px !important;
}

/* Sticky collapsible code blocks */
html[data-prism-theme] pre[${MANAGED_ATTR}="1"] {
  position: relative !important;
  border-radius: var(--prism-radius-md, 12px) !important;
  border: 1px solid var(--prism-border) !important;
  overflow: auto !important;
}

html[data-prism-theme] pre[${MANAGED_ATTR}="1"][data-prism-collapsed="1"] {
  max-height: 128px !important;
  overflow: hidden !important;
  mask-image: linear-gradient(to bottom, #000 62%, transparent 100%) !important;
  -webkit-mask-image: linear-gradient(to bottom, #000 62%, transparent 100%) !important;
}

.${BAR_CLASS} {
  position: sticky;
  top: 0;
  z-index: 4;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 10px;
  margin: -4px -4px 8px;
  border-radius: 7px;
  background: color-mix(in srgb, var(--prism-surface-solid, #151D30) 90%, transparent);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--prism-border, rgba(148, 163, 184, 0.2));
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 11px;
  color: var(--prism-muted, #94A3B8);
  user-select: none;
}

.${BAR_CLASS} button {
  appearance: none;
  border: 1px solid var(--prism-border, rgba(148, 163, 184, 0.26));
  background: var(--prism-subcard, rgba(255, 255, 255, 0.06));
  color: var(--prism-text, #E8EEF9);
  border-radius: 6px;
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.${BAR_CLASS} button:hover {
  border-color: var(--prism-accent, #60A5FA);
  color: var(--prism-accent, #60A5FA);
}
`;

  let styleEl = null;
  let domBusUnsub = null;
  let lastUserFocusEl = null;
  let lastUserInteractAt = 0;

  function getFlags() {
    const ch = window.__prismLiteState?.settings?.channels || {};
    return {
      polish: ch.conversationPolish !== false,
      collapse: ch.codeBlockCollapse !== false,
      focusGuard: ch.focusGuard !== false,
    };
  }

  function ensureStyle() {
    const existing = document.getElementById(STYLE_ID);
    if (existing) {
      styleEl = existing;
      return;
    }
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.setAttribute('data-prism-managed', 'true');
    st.textContent = CONVERSATION_CSS;
    (document.head || document.documentElement).appendChild(st);
    styleEl = st;
  }

  function isGenerating() {
    if (window.__prismHostSelectors) {
      return Boolean(window.__prismHostSelectors.resolve('inputCancelButton', document));
    }
    return Boolean(document.querySelector('[data-testid="input-cancel-button"]'));
  }

  function enhanceCodeBlocks() {
    const flags = getFlags();
    const root = document.documentElement;
    if (flags.polish) root.setAttribute('data-prism-conv-polish', '1');
    else root.removeAttribute('data-prism-conv-polish');

    if (!flags.collapse) {
      cleanupCodeBlocks();
      return;
    }

    const view = window.__prismHostSelectors
      ? window.__prismHostSelectors.resolve('conversationView', document)
      : document.querySelector('[data-testid="conversation-view"]');
    if (!view) return;

    const pres = view.querySelectorAll('pre');
    for (let i = 0; i < pres.length; i += 1) {
      const pre = pres[i];
      if (pre.getAttribute(MANAGED_ATTR) === '1') continue;
      if (pre.closest('[data-prism-managed="true"]')) continue;
      const text = pre.textContent || '';
      const lineCount = text.split('\n').length;
      if (lineCount < CODE_COLLAPSE_THRESHOLD_LINES) continue;

      pre.setAttribute(MANAGED_ATTR, '1');
      const bar = document.createElement('div');
      bar.className = BAR_CLASS;
      bar.setAttribute('data-prism-managed', 'true');

      const label = document.createElement('span');
      label.textContent = `${lineCount} 行代码`;

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.textContent = '折叠';
      toggleBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const collapsed = pre.getAttribute('data-prism-collapsed') === '1';
        if (collapsed) {
          pre.removeAttribute('data-prism-collapsed');
          toggleBtn.textContent = '折叠';
        } else {
          pre.setAttribute('data-prism-collapsed', '1');
          toggleBtn.textContent = '展开';
        }
      });

      bar.append(label, toggleBtn);
      pre.insertBefore(bar, pre.firstChild);
    }
  }

  function cleanupCodeBlocks() {
    const bars = document.querySelectorAll(`.${BAR_CLASS}`);
    for (const bar of bars) bar.remove();
    const enhanced = document.querySelectorAll(`pre[${MANAGED_ATTR}="1"]`);
    for (const pre of enhanced) {
      pre.removeAttribute(MANAGED_ATTR);
      pre.removeAttribute('data-prism-collapsed');
    }
  }

  function isComposerEditable(el) {
    if (!el || el.nodeType !== 1) return false;
    return Boolean(
      el.closest('[data-testid="agent-input-box"]')
      && (el.tagName === 'TEXTAREA' || el.isContentEditable || el.getAttribute('contenteditable') === 'true'),
    );
  }

  function onPointerOrKey(ev) {
    lastUserInteractAt = Date.now();
    if (isComposerEditable(ev.target)) {
      lastUserFocusEl = ev.target;
    } else if (ev.type === 'pointerdown') {
      lastUserFocusEl = null;
    }
  }

  function onFocusOut(ev) {
    if (!getFlags().focusGuard) return;
    if (!isGenerating()) return;
    if (!isComposerEditable(ev.target)) return;
    // If focus left composer unexpectedly (no recent pointer click elsewhere), gently restore it
    if (!ev.relatedTarget && Date.now() - lastUserInteractAt > 120 && lastUserFocusEl === ev.target) {
      window.requestAnimationFrame(() => {
        if (lastUserFocusEl && document.contains(lastUserFocusEl) && document.activeElement === document.body) {
          try {
            lastUserFocusEl.focus({ preventScroll: true });
          } catch {
            // Ignore focus restoration errors
          }
        }
      });
    }
  }

  function onState() {
    enhanceCodeBlocks();
  }

  ensureStyle();
  enhanceCodeBlocks();

  if (window.__prismDomBus) {
    domBusUnsub = window.__prismDomBus.subscribe('conversation-polish', enhanceCodeBlocks, { throttleMs: 260 });
  }
  document.addEventListener('pointerdown', onPointerOrKey, true);
  document.addEventListener('keydown', onPointerOrKey, true);
  document.addEventListener('focusout', onFocusOut, true);
  window.addEventListener('prism-lite:state', onState);

  window.__prismConversationController = Object.freeze({
    teardown() {
      try {
        if (domBusUnsub) domBusUnsub();
        document.removeEventListener('pointerdown', onPointerOrKey, true);
        document.removeEventListener('keydown', onPointerOrKey, true);
        document.removeEventListener('focusout', onFocusOut, true);
        window.removeEventListener('prism-lite:state', onState);
        document.documentElement.removeAttribute('data-prism-conv-polish');
        cleanupCodeBlocks();
        styleEl?.remove();
      } catch {
        // Ignore
      }
    },
  });
})();

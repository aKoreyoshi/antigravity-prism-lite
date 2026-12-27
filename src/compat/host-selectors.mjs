/**
 * L0 Resilient Host Selector Contract Registry for Google Antigravity 2.x.
 * Pure declarative data & read-only resolution helpers (0 external deps, 0 side effects).
 * Each contract defines 3 tiers: primary -> fallback -> structural (fragile).
 */

export const HOST_SELECTOR_CONTRACTS = Object.freeze({
  sidebarSplit: Object.freeze({
    id: 'sidebarSplit',
    tier: 'critical',
    primary: '[data-testid="sidebar-split"]',
    fallback: '[data-testid="conversation-list-sidebar"], .agy-shell [data-testid="sidebar-sash"]',
    structural: '.agy-shell aside, .agy-shell nav',
  }),
  conversationList: Object.freeze({
    id: 'conversationList',
    tier: 'major',
    primary: '[data-testid="conversation-list-sidebar"]',
    fallback: '[data-testid="sidebar-split"] [role="list"], [data-testid="sidebar"]',
    structural: '.agy-shell aside',
  }),
  titlebarToolbar: Object.freeze({
    id: 'titlebarToolbar',
    tier: 'major',
    primary: '[data-testid="pane-titlebar-toolbar"]',
    fallback: '[data-testid="toggle-overview-panel"], [data-testid="toggle-aux-sidebar"]',
    structural: 'header, [role="banner"]',
  }),
  composerEditor: Object.freeze({
    id: 'composerEditor',
    tier: 'critical',
    primary: '[data-testid="agent-input-box"], [data-testid="composer-editor"]',
    fallback: '.agy-composer [contenteditable="true"], .ProseMirror[contenteditable="true"]',
    structural: 'div[role="textbox"][contenteditable="true"]',
  }),
  composerFooter: Object.freeze({
    id: 'composerFooter',
    tier: 'major',
    primary: '.agy-composer-footer',
    fallback: '[data-testid="input-box-bottom-toolbar"], [data-testid="agent-input-box"] footer, [data-testid="composer-footer"]',
    structural: '[data-testid="agent-input-box"] > div:last-child',
  }),
  modelSelectorTrigger: Object.freeze({
    id: 'modelSelectorTrigger',
    tier: 'critical',
    primary: '[data-testid="model-selector-trigger"]',
    fallback: 'button[aria-haspopup="listbox"][aria-label*="model" i], .agy-model-trigger',
    structural: '.agy-composer-footer button[aria-expanded]',
  }),
  conversationView: Object.freeze({
    id: 'conversationView',
    tier: 'critical',
    primary: '[data-testid="conversation-view"], [data-cascade-id]',
    fallback: '.agy-conversation, [data-testid="chat-panel"]',
    structural: 'main [data-testid*="conversation"]',
  }),
  mainContentBody: Object.freeze({
    id: 'mainContentBody',
    tier: 'critical',
    primary: '[data-testid="main-content-body"]',
    fallback: '.agy-shell main, .agy-home, .agy-shell .surface-glass',
    structural: '.agy-shell > div',
  }),
  inputCancelButton: Object.freeze({
    id: 'inputCancelButton',
    tier: 'optional',
    primary: '[data-testid="input-cancel-button"]',
    fallback: '[data-testid="stop-button"], [data-testid="cancel-button"]',
    structural: '.agy-composer-footer button[aria-label*="stop" i]',
  }),
  stepCollapsible: Object.freeze({
    id: 'stepCollapsible',
    tier: 'optional',
    primary: '[data-testid="worked-for-collapsible"], [data-testid="tool-group-collapsible"], [data-testid="thinking-collapsible-trigger"]',
    fallback: '[data-testid="step-plan-chip"], [data-testid="step-plan"]',
    structural: '[data-testid="conversation-view"] details',
  }),
});

export function resolveContract(doc, contractId) {
  if (!doc || typeof doc.querySelector !== 'function') return null;
  const spec = HOST_SELECTOR_CONTRACTS[contractId];
  if (!spec) return null;
  for (const tier of ['primary', 'fallback', 'structural']) {
    const sel = spec[tier];
    if (!sel) continue;
    try {
      const el = doc.querySelector(sel);
      if (el) return el;
    } catch {
      // Ignore invalid selector in older engines
    }
  }
  return null;
}

export function resolveContractAll(doc, contractId) {
  if (!doc || typeof doc.querySelectorAll !== 'function') return [];
  const spec = HOST_SELECTOR_CONTRACTS[contractId];
  if (!spec) return [];
  for (const tier of ['primary', 'fallback', 'structural']) {
    const sel = spec[tier];
    if (!sel) continue;
    try {
      const list = doc.querySelectorAll(sel);
      if (list && list.length > 0) return Array.from(list);
    } catch {
      // Ignore invalid selector
    }
  }
  return [];
}

export function buildBrowserHostSelectorsScript() {
  const serialized = JSON.stringify(HOST_SELECTOR_CONTRACTS);
  return `(() => {
  'use strict';
  const CONTRACTS = Object.freeze(${serialized});
  function resolve(id, rootDoc) {
    const d = rootDoc || document;
    const spec = CONTRACTS[id];
    if (!d || !spec || typeof d.querySelector !== 'function') return null;
    for (const tier of ['primary', 'fallback', 'structural']) {
      try {
        const el = d.querySelector(spec[tier]);
        if (el) return el;
      } catch {}
    }
    return null;
  }
  function resolveAll(id, rootDoc) {
    const d = rootDoc || document;
    const spec = CONTRACTS[id];
    if (!d || !spec || typeof d.querySelectorAll !== 'function') return [];
    for (const tier of ['primary', 'fallback', 'structural']) {
      try {
        const list = d.querySelectorAll(spec[tier]);
        if (list && list.length > 0) return Array.from(list);
      } catch {}
    }
    return [];
  }
  window.__prismHostSelectors = Object.freeze({ CONTRACTS, resolve, resolveAll });
})();`;
}

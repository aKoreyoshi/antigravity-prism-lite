/**
 * antigravity-prism-lite v2 — Lossless Dual-Mode Sidebar Conversation Drag-to-Reorder.
 * - ZERO React DOM moves (never calls insertBefore/appendChild on host rows).
 * - Automatically supports both standard Flex list containers (CSS `order`) and
 *   Antigravity 2.42+ virtualized lists (remapping inline `transform: translateY(...)`).
 * - Slot-preserving merge: brand-new conversations stay at their native top slot while
 *   known reordered IDs preserve user-defined relative positions.
 */
(() => {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  try {
    window.__prismSidebarReorderController?.teardown?.();
  } catch {
    // Ignore
  }

  const STYLE_ID = 'ag-prism-lite-sidebar-reorder-css';
  const DRAG_THRESHOLD_PX = 6;

  const REORDER_CSS = `
[data-prism-reorder-flow="1"] { display: flex !important; flex-direction: column !important; }
[data-prism-dragging="1"] { opacity: 0.42 !important; transition: opacity 120ms ease !important; }
.ag-prism-drag-ghost {
  position: fixed;
  z-index: 2147483100;
  max-width: 240px;
  padding: 5px 10px;
  border-radius: 8px;
  background: var(--prism-popover-bg, rgba(16, 22, 36, 0.94));
  border: 1px solid var(--prism-accent-border, rgba(96, 165, 250, 0.45));
  color: var(--prism-text, #E8EEF9);
  font: 600 12px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  box-shadow: 0 10px 24px -8px rgba(0, 0, 0, 0.5);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: none;
  transform: translate3d(12px, -50%, 0);
}
.ag-prism-drop-line {
  position: fixed;
  z-index: 2147483099;
  height: 2px;
  border-radius: 2px;
  background: var(--prism-accent, #60A5FA);
  box-shadow: 0 0 8px var(--prism-accent, #60A5FA);
  pointer-events: none;
}
`;

  let styleEl = null;
  let domBusUnsub = null;
  let savedOrder = Array.isArray(window.__prismLiteState?.settings?.sidebarOrder)
    ? [...window.__prismLiteState.settings.sidebarOrder]
    : [];
  const managedRows = new Set();
  const virtualOrigY = new WeakMap();
  const managedFlowContainers = new Set();

  let dragState = null;

  function sendOrder(nextOrder) {
    savedOrder = nextOrder;
    try {
      if (typeof window.__prismLiteBridge === 'function') {
        window.__prismLiteBridge(JSON.stringify({ type: 'set_sidebar_order', order: nextOrder }));
      }
    } catch {
      // Ignore
    }
  }

  function parseTranslateY(el) {
    const raw = String(el?.style?.transform || '');
    const m = raw.match(/translateY\(\s*(-?\d+(?:\.\d+)?)px\s*\)/i);
    return m ? Number(m[1]) : null;
  }

  function replaceTranslateY(raw, nextY) {
    const yStr = `translateY(${Math.round(nextY * 100) / 100}px)`;
    if (!raw) return yStr;
    return /translateY\(\s*-?\d+(?:\.\d+)?px\s*\)/i.test(raw)
      ? raw.replace(/translateY\(\s*-?\d+(?:\.\d+)?px\s*\)/i, yStr)
      : `${raw} ${yStr}`;
  }

  function extractRowKey(row) {
    if (!row) return '';
    const cid = row.getAttribute('data-cascade-id')
      || row.querySelector('[data-cascade-id]')?.getAttribute('data-cascade-id')
      || row.getAttribute('data-conversation-id')
      || '';
    if (cid) return cid.trim();
    const href = row.getAttribute('href') || row.querySelector('a[href]')?.getAttribute('href') || '';
    const m = href.match(/\/c\/([0-9a-f-]{8,})/i);
    if (m) return m[1];
    const title = String(row.getAttribute('aria-label') || row.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 64);
    return title ? `t:${title}` : '';
  }

  function mergeSlotPreserving(items, orderList) {
    if (items.length <= 1 || !orderList.length) return [...items];
    const rank = new Map();
    orderList.forEach((id, idx) => { if (id && !rank.has(id)) rank.set(id, idx); });
    const known = items.filter((it) => rank.has(it.key)).sort((a, b) => rank.get(a.key) - rank.get(b.key));
    if (known.length <= 1) return [...items];
    const out = new Array(items.length);
    for (let i = 0, ki = 0; i < items.length; i += 1) {
      out[i] = rank.has(items[i].key) ? known[ki++] : items[i];
    }
    return out;
  }

  function collectRowEntries() {
    const sidebar = window.__prismHostSelectors
      ? window.__prismHostSelectors.resolve('conversationList', document)
      : document.querySelector('[data-testid="conversation-list-sidebar"]');
    if (!sidebar) return { mode: 'none', container: null, items: [] };

    const rows = Array.from(sidebar.querySelectorAll('[data-testid="conversation-row-sidebar"], .agy-sidebar-row'))
      .filter((r) => !r.closest('[data-prism-managed="true"]'));
    if (rows.length < 2) return { mode: 'none', container: null, items: [] };

    // Group rows by their direct list parent (largest sibling group)
    const groups = new Map();
    for (const row of rows) {
      const parent = row.parentElement;
      if (!parent) continue;
      const key = extractRowKey(row);
      if (!key) continue;
      if (!groups.has(parent)) groups.set(parent, []);
      groups.get(parent).push({ el: row, key });
    }

    let bestParent = null;
    let bestItems = [];
    for (const [parent, items] of groups.entries()) {
      if (items.length > bestItems.length) {
        bestParent = parent;
        bestItems = items;
      }
    }
    if (!bestParent || bestItems.length < 2) return { mode: 'none', container: null, items: [] };

    const virtualCount = bestItems.filter((it) => parseTranslateY(it.el) !== null).length;
    const mode = virtualCount >= 2 ? 'virtual' : 'flow';
    return { mode, container: bestParent, items: bestItems };
  }

  function applyOrdering() {
    const { mode, container, items } = collectRowEntries();
    if (mode === 'none' || !container) return;

    if (mode === 'flow') {
      container.setAttribute('data-prism-reorder-flow', '1');
      managedFlowContainers.add(container);
      const ordered = mergeSlotPreserving(items, savedOrder);
      ordered.forEach((item, idx) => {
        item.el.style.order = String(idx + 1);
        managedRows.add(item.el);
      });
      return;
    }

    // Virtual mode: capture native Y slots sorted ascending, then remap translateY without touching DOM order
    const nativeEntries = items.map((it) => {
      let origY = virtualOrigY.get(it.el);
      if (origY === undefined) {
        origY = parseTranslateY(it.el);
        if (origY !== null) virtualOrigY.set(it.el, origY);
      }
      return { ...it, origY: origY ?? 0 };
    }).sort((a, b) => a.origY - b.origY);

    const slots = nativeEntries.map((e) => e.origY);
    const ordered = mergeSlotPreserving(nativeEntries, savedOrder);
    ordered.forEach((item, idx) => {
      const targetY = slots[idx];
      if (typeof targetY === 'number') {
        item.el.style.transform = replaceTranslateY(item.el.style.transform, targetY);
        managedRows.add(item.el);
      }
    });
  }

  function resetVisualStyles() {
    for (const c of managedFlowContainers) {
      c.removeAttribute('data-prism-reorder-flow');
    }
    managedFlowContainers.clear();
    for (const row of managedRows) {
      row.style.order = '';
      row.removeAttribute('data-prism-dragging');
      const origY = virtualOrigY.get(row);
      if (typeof origY === 'number' && parseTranslateY(row) !== null) {
        row.style.transform = replaceTranslateY(row.style.transform, origY);
      }
    }
    managedRows.clear();
  }

  function endDrag(commit) {
    if (!dragState) return;
    const { active, sourceItem, targetIndex, orderedItems, ghostEl, lineEl } = dragState;
    sourceItem.el.removeAttribute('data-prism-dragging');
    ghostEl?.remove();
    lineEl?.remove();
    dragState = null;

    if (!active || !commit || targetIndex < 0) return;

    const keys = orderedItems.map((it) => it.key);
    const fromIdx = keys.indexOf(sourceItem.key);
    if (fromIdx < 0 || fromIdx === targetIndex) return;
    keys.splice(fromIdx, 1);
    const insertAt = targetIndex > fromIdx ? targetIndex - 1 : targetIndex;
    keys.splice(Math.max(0, Math.min(keys.length, insertAt)), 0, sourceItem.key);

    sendOrder(keys);
    applyOrdering();
  }

  function onPointerDown(ev) {
    if (ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.target && ev.target.closest('button,input,textarea,select,[role="menu"]')) return;
    const row = ev.target?.closest?.('[data-testid="conversation-row-sidebar"], .agy-sidebar-row');
    if (!row || row.closest('[data-prism-managed="true"]')) return;

    const { mode, items } = collectRowEntries();
    if (mode === 'none') return;
    const orderedItems = mergeSlotPreserving(items, savedOrder);
    const sourceItem = orderedItems.find((it) => it.el === row);
    if (!sourceItem) return;

    dragState = {
      active: false,
      startX: ev.clientX,
      startY: ev.clientY,
      sourceItem,
      orderedItems,
      targetIndex: -1,
      ghostEl: null,
      lineEl: null,
    };
  }

  function onPointerMove(ev) {
    if (!dragState) return;
    const dx = ev.clientX - dragState.startX;
    const dy = ev.clientY - dragState.startY;
    if (!dragState.active) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      dragState.active = true;
      dragState.sourceItem.el.setAttribute('data-prism-dragging', '1');

      const ghost = document.createElement('div');
      ghost.className = 'ag-prism-drag-ghost';
      ghost.setAttribute('data-prism-managed', 'true');
      ghost.textContent = String(dragState.sourceItem.el.textContent || '会话').replace(/\s+/g, ' ').trim().slice(0, 40);
      document.body.appendChild(ghost);
      dragState.ghostEl = ghost;

      const line = document.createElement('div');
      line.className = 'ag-prism-drop-line';
      line.setAttribute('data-prism-managed', 'true');
      document.body.appendChild(line);
      dragState.lineEl = line;
    }

    dragState.ghostEl.style.left = `${ev.clientX}px`;
    dragState.ghostEl.style.top = `${ev.clientY}px`;

    // Determine drop slot based on visual bounding rects
    const items = dragState.orderedItems;
    let bestIdx = items.length;
    let lineY = 0;
    let lineLeft = 12;
    let lineWidth = 220;

    for (let i = 0; i < items.length; i += 1) {
      const r = items[i].el.getBoundingClientRect();
      lineLeft = r.left;
      lineWidth = r.width;
      const mid = r.top + r.height / 2;
      if (ev.clientY < mid) {
        bestIdx = i;
        lineY = r.top;
        break;
      }
      lineY = r.bottom;
    }

    dragState.targetIndex = bestIdx;
    dragState.lineEl.style.left = `${lineLeft}px`;
    dragState.lineEl.style.top = `${lineY}px`;
    dragState.lineEl.style.width = `${lineWidth}px`;
  }

  function onPointerUp() {
    if (dragState) endDrag(true);
  }

  function onState(ev) {
    const nextOrder = ev?.detail?.settings?.sidebarOrder;
    if (Array.isArray(nextOrder)) {
      savedOrder = [...nextOrder];
      if (savedOrder.length === 0) {
        resetVisualStyles();
      } else {
        applyOrdering();
      }
    }
  }

  const existing = document.getElementById(STYLE_ID);
  if (existing) existing.remove();
  styleEl = document.createElement('style');
  styleEl.id = STYLE_ID;
  styleEl.setAttribute('data-prism-managed', 'true');
  styleEl.textContent = REORDER_CSS;
  (document.head || document.documentElement).appendChild(styleEl);

  applyOrdering();
  if (window.__prismDomBus) {
    domBusUnsub = window.__prismDomBus.subscribe('sidebar-reorder', applyOrdering, { throttleMs: 240 });
  }
  document.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointermove', onPointerMove, true);
  window.addEventListener('pointerup', onPointerUp, true);
  window.addEventListener('prism-lite:state', onState);

  window.__prismSidebarReorderController = Object.freeze({
    teardown() {
      try {
        endDrag(false);
        if (domBusUnsub) domBusUnsub();
        document.removeEventListener('pointerdown', onPointerDown, true);
        window.removeEventListener('pointermove', onPointerMove, true);
        window.removeEventListener('pointerup', onPointerUp, true);
        window.removeEventListener('prism-lite:state', onState);
        resetVisualStyles();
        styleEl?.remove();
      } catch {
        // Ignore
      }
    },
  });
})();

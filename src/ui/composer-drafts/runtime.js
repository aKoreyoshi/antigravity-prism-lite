/**
 * antigravity-prism-lite v2 — Cross-Restart Composer Input Drafts Persistence.
 * - Automatically saves unsent composer text per conversation (`conv:<uuid>` & `__new_chat__`)
 *   to local `plugin_data/composer-drafts.json` via Sidecar bridge.
 * - Seamlessly restores unsent drafts into Antigravity's Lexical editor after client restart
 *   when the composer is empty, while never duplicating text already held in host memory.
 * - Automatically clears the saved draft when the message is submitted or manually deleted.
 * - 100% pure DOM + ClipboardEvent/DataTransfer APIs (zero innerHTML, zero network calls).
 */
(() => {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  try {
    window.__prismComposerDraftsController?.teardown?.();
  } catch {
    // Ignore prior teardown errors
  }

  const UUID_PATH_RE = /\/c\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;
  const UUID_EXACT_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  let latestDrafts = window.__prismLiteState?.composerDrafts || {};
  let activeScopeKey = '';
  let visitSeq = 0;
  let currentVisitId = '';
  let handledVisitId = '';
  let isComposing = false;
  let suppressInputUntil = 0;
  let saveDebounceTimer = 0;
  let restoreTimer = 0;
  let fallbackInsertTimer = 0;
  let routePollTimer = 0;
  let submitCheckTimers = [];
  let pendingDirty = null; // { key, text }

  function emitAction(action) {
    try {
      if (typeof window.__prismLiteBridge === 'function') {
        window.__prismLiteBridge(JSON.stringify(action));
      }
    } catch {
      // Ignore bridge errors when detached
    }
  }

  function findComposerEditor() {
    const box = document.querySelector('[data-testid="agent-input-box"]');
    if (!box) return null;
    return (
      box.querySelector('[data-lexical-editor="true"][contenteditable="true"]') ||
      box.querySelector('[contenteditable="true"]') ||
      box.querySelector('textarea')
    );
  }

  function resolveDraftScopeKey() {
    const pathname = String(window.location?.pathname || '');
    const pathMatch = pathname.match(UUID_PATH_RE);
    if (pathMatch && pathMatch[1]) {
      return `conv:${pathMatch[1].toLowerCase()}`;
    }

    const convView = document.querySelector('[data-testid="conversation-view"][data-cascade-id]');
    if (convView) {
      const cid = String(convView.getAttribute('data-cascade-id') || '').trim();
      if (UUID_EXACT_RE.test(cid)) {
        return `conv:${cid.toLowerCase()}`;
      }
    }

    if (/\/c\/[0-9a-f-]{6,}/i.test(pathname)) {
      return '';
    }

    const editor = findComposerEditor();
    if (!editor) return '';

    const turns = document.querySelectorAll(
      '[data-testid="agent-response"], [data-testid="user-message"], [data-testid="user-message-bubble"], [data-testid="conversation-turn"], [data-message-id]',
    );
    for (let i = 0; i < turns.length; i += 1) {
      const node = turns[i];
      if (!node.closest('[data-prism-lite="1"], [data-prism-managed="true"]')) {
        const r = node.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return '';
      }
    }

    return '__new_chat__';
  }

  function readEditorText(editor) {
    if (!editor) return '';
    if (editor.tagName === 'TEXTAREA' || editor.tagName === 'INPUT') {
      return String(editor.value || '').replace(/\r\n/g, '\n');
    }

    const children = editor.children;
    if (children && children.length > 0) {
      const lines = [];
      for (let i = 0; i < children.length; i += 1) {
        lines.push(String(children[i].textContent || ''));
      }
      const joined = lines.join('\n');
      return joined.trim() === '' && lines.length <= 1 && lines[0] === '' ? '' : joined;
    }

    return String(editor.textContent || '').replace(/\r\n/g, '\n');
  }

  function commitDraftSync(key, text) {
    if (!key) return;
    if (!text || !text.trim()) {
      delete latestDrafts[key];
      emitAction({ type: 'clear_composer_draft', key });
    } else {
      latestDrafts[key] = { text, updatedAt: Date.now() };
      emitAction({ type: 'save_composer_draft', key, text });
    }
  }

  function flushPendingDirty() {
    if (saveDebounceTimer) {
      clearTimeout(saveDebounceTimer);
      saveDebounceTimer = 0;
    }
    if (!pendingDirty) return;
    const { key, text } = pendingDirty;
    pendingDirty = null;
    commitDraftSync(key, text);
  }

  function placeCaretAtEnd(editor) {
    try {
      const sel = window.getSelection();
      if (!sel) return;
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    } catch {
      // Ignore selection range errors
    }
  }

  function restoreTextIntoEditor(editor, scopeKey, draftText) {
    if (!editor || !editor.isConnected || !draftText || !draftText.trim()) return;
    if (readEditorText(editor).trim().length > 0) {
      handledVisitId = currentVisitId;
      return;
    }

    handledVisitId = currentVisitId;
    suppressInputUntil = Date.now() + 450;

    if (editor.tagName === 'TEXTAREA' || editor.tagName === 'INPUT') {
      try {
        const proto = editor.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) setter.call(editor, draftText);
        else editor.value = draftText;
        editor.dispatchEvent(new Event('input', { bubbles: true }));
      } catch {
        // Ignore
      }
      return;
    }

    try {
      editor.focus({ preventScroll: true });
      placeCaretAtEnd(editor);

      if (typeof DataTransfer === 'function' && typeof ClipboardEvent === 'function') {
        const dt = new DataTransfer();
        dt.setData('text/plain', draftText);
        const pasteEvt = new ClipboardEvent('paste', {
          clipboardData: dt,
          bubbles: true,
          cancelable: true,
        });
        editor.dispatchEvent(pasteEvt);
      }

      // Lexical commits paste updates asynchronously; verify after 50ms before falling back to execCommand
      if (fallbackInsertTimer) clearTimeout(fallbackInsertTimer);
      fallbackInsertTimer = window.setTimeout(() => {
        fallbackInsertTimer = 0;
        if (!editor.isConnected || resolveDraftScopeKey() !== scopeKey) return;
        if (readEditorText(editor).trim().length === 0) {
          suppressInputUntil = Date.now() + 350;
          try {
            editor.focus({ preventScroll: true });
            placeCaretAtEnd(editor);
            document.execCommand('insertText', false, draftText);
          } catch {
            // Ignore
          }
        }
      }, 55);
    } catch {
      // Ignore transient focus/clipboard errors
    }
  }

  function scheduleRestoreCheck(delayMs = 190) {
    if (restoreTimer) clearTimeout(restoreTimer);
    restoreTimer = window.setTimeout(() => {
      restoreTimer = 0;
      const key = resolveDraftScopeKey();
      if (!key) return;
      if (key !== activeScopeKey) {
        activeScopeKey = key;
        visitSeq += 1;
        currentVisitId = `${key}#${visitSeq}`;
      }
      if (handledVisitId === currentVisitId) return;
      if (isComposing) return;

      const editor = findComposerEditor();
      if (!editor) return;

      // If host already preserved text in memory (or user already typed), mark visit handled & do nothing
      if (readEditorText(editor).trim().length > 0) {
        handledVisitId = currentVisitId;
        return;
      }

      const entry = latestDrafts && latestDrafts[key];
      if (entry && typeof entry.text === 'string' && entry.text.trim()) {
        restoreTextIntoEditor(editor, key, entry.text);
      }
    }, delayMs);
  }

  function checkRouteTransition() {
    const key = resolveDraftScopeKey();
    if (key && key !== activeScopeKey) {
      activeScopeKey = key;
      visitSeq += 1;
      currentVisitId = `${key}#${visitSeq}`;
      scheduleRestoreCheck(180);
    }
  }

  function scheduleSnapshotFromUserEdit() {
    if (Date.now() < suppressInputUntil || isComposing) return;
    const keyAtEdit = resolveDraftScopeKey();
    if (!keyAtEdit) return;

    if (keyAtEdit !== activeScopeKey) {
      activeScopeKey = keyAtEdit;
      visitSeq += 1;
      currentVisitId = `${keyAtEdit}#${visitSeq}`;
    }
    handledVisitId = currentVisitId;

    // Wait one animation frame for Lexical to commit the new text node to DOM, while verifying scope hasn't changed
    window.requestAnimationFrame(() => {
      if (Date.now() < suppressInputUntil) return;
      if (resolveDraftScopeKey() !== keyAtEdit) return;
      const editor = findComposerEditor();
      if (!editor) return;
      const textSnap = readEditorText(editor);
      pendingDirty = { key: keyAtEdit, text: textSnap };
      if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
      saveDebounceTimer = window.setTimeout(() => {
        saveDebounceTimer = 0;
        if (!pendingDirty) return;
        const item = pendingDirty;
        pendingDirty = null;
        commitDraftSync(item.key, item.text);
      }, 220);
    });
  }

  function armPostSubmitClear(submittedKey) {
    if (!submittedKey) return;
    for (const delay of [120, 420, 950]) {
      const tid = window.setTimeout(() => {
        const nowKey = resolveDraftScopeKey();
        if (submittedKey === '__new_chat__' && nowKey && nowKey.startsWith('conv:')) {
          if (pendingDirty && pendingDirty.key === '__new_chat__') pendingDirty = null;
          commitDraftSync('__new_chat__', '');
          return;
        }
        if (nowKey === submittedKey) {
          const editor = findComposerEditor();
          if (editor && readEditorText(editor).trim() === '') {
            if (pendingDirty && pendingDirty.key === submittedKey) pendingDirty = null;
            commitDraftSync(submittedKey, '');
          }
        }
      }, delay);
      submitCheckTimers.push(tid);
      if (submitCheckTimers.length > 18) {
        submitCheckTimers = submitCheckTimers.slice(-12);
      }
    }
  }

  function isInsideComposerEditor(target) {
    if (!target || target.nodeType !== 1) return false;
    const editor = findComposerEditor();
    return Boolean(editor && (target === editor || editor.contains(target)));
  }

  function onInput(ev) {
    if (!isInsideComposerEditor(ev.target)) return;
    scheduleSnapshotFromUserEdit();
  }

  function onCompositionStart(ev) {
    if (!isInsideComposerEditor(ev.target)) return;
    isComposing = true;
  }

  function onCompositionEnd(ev) {
    if (!isInsideComposerEditor(ev.target)) return;
    isComposing = false;
    scheduleSnapshotFromUserEdit();
  }

  function onKeyDown(ev) {
    if (!isInsideComposerEditor(ev.target)) return;
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && !isComposing) {
      const key = resolveDraftScopeKey();
      if (key) armPostSubmitClear(key);
    }
  }

  function onPointerDown(ev) {
    const t = ev.target;
    if (!t || t.nodeType !== 1) return;
    const box = t.closest?.('[data-testid="agent-input-box"]');
    if (!box) return;
    const btn = t.closest?.('button');
    if (!btn) return;
    if (btn.closest('[data-prism-lite="1"], [data-prism-managed="true"]')) return;
    const tid = String(btn.getAttribute('data-testid') || '');
    if (
      tid === 'model-selector-trigger' ||
      tid === 'permissions-selector-trigger' ||
      tid === 'input-cancel-button'
    ) {
      return;
    }
    const key = resolveDraftScopeKey();
    if (key) armPostSubmitClear(key);
  }

  function onPrismState(ev) {
    const next = ev?.detail || window.__prismLiteState;
    if (!next) return;
    if (next.composerDrafts && typeof next.composerDrafts === 'object') {
      latestDrafts = { ...next.composerDrafts };
      if (pendingDirty && pendingDirty.key) {
        if (pendingDirty.text && pendingDirty.text.trim()) {
          latestDrafts[pendingDirty.key] = { text: pendingDirty.text, updatedAt: Date.now() };
        } else {
          delete latestDrafts[pendingDirty.key];
        }
      }
    }
    checkRouteTransition();
    scheduleRestoreCheck(140);
  }

  function onPageVisibilityOrUnload() {
    flushPendingDirty();
  }

  document.addEventListener('input', onInput, true);
  document.addEventListener('compositionstart', onCompositionStart, true);
  document.addEventListener('compositionend', onCompositionEnd, true);
  document.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('prism-lite:state', onPrismState);
  window.addEventListener('popstate', checkRouteTransition);
  window.addEventListener('beforeunload', onPageVisibilityOrUnload);
  document.addEventListener('visibilitychange', onPageVisibilityOrUnload);

  routePollTimer = window.setInterval(checkRouteTransition, 450);

  activeScopeKey = resolveDraftScopeKey();
  if (activeScopeKey) {
    visitSeq = 1;
    currentVisitId = `${activeScopeKey}#1`;
  }
  scheduleRestoreCheck(220);

  window.__prismComposerDraftsController = Object.freeze({
    teardown() {
      try {
        flushPendingDirty();
        document.removeEventListener('input', onInput, true);
        document.removeEventListener('compositionstart', onCompositionStart, true);
        document.removeEventListener('compositionend', onCompositionEnd, true);
        document.removeEventListener('keydown', onKeyDown, true);
        document.removeEventListener('pointerdown', onPointerDown, true);
        window.removeEventListener('prism-lite:state', onPrismState);
        window.removeEventListener('popstate', checkRouteTransition);
        window.removeEventListener('beforeunload', onPageVisibilityOrUnload);
        document.removeEventListener('visibilitychange', onPageVisibilityOrUnload);
        if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
        if (restoreTimer) clearTimeout(restoreTimer);
        if (fallbackInsertTimer) clearTimeout(fallbackInsertTimer);
        if (routePollTimer) clearInterval(routePollTimer);
        for (const tid of submitCheckTimers) clearTimeout(tid);
        submitCheckTimers = [];
      } catch {
        // Ignore teardown errors
      }
    },
  });
})();

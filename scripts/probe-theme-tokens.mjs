#!/usr/bin/env node
/**
 * Read-only developer diagnostic helper for host CSS theme adaptation.
 * Captures ONLY CSS custom property names (`--*`) on `:root` and top-level
 * landmark tag/role names — never collects conversation content or user data.
 */

import { assertAllowedCdpMethod, assertLoopbackUrl } from '../src/cdp/allowlist.mjs';
import { discoverLoopbackEndpoint, selectMainRendererTarget } from '../src/cdp/port-discovery.mjs';

async function main() {
  const discovered = await discoverLoopbackEndpoint();
  if (!discovered) {
    process.stdout.write('No active loopback DevToolsActivePort detected.\n');
    process.stdout.write('Launch Antigravity via scripts/setup-shortcut.ps1 first if you want to probe host CSS variables.\n');
    process.exit(0);
  }

  const target = selectMainRendererTarget(discovered.targets);
  if (!target) {
    process.stdout.write('No eligible main renderer page target found.\n');
    process.exit(0);
  }

  const wsUrl = assertLoopbackUrl(target.webSocketDebuggerUrl);
  const ws = new WebSocket(wsUrl);

  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  const probeExpr = `(() => {
    const vars = new Set();
    for (const sheet of document.styleSheets) {
      let rules;
      try { rules = sheet.cssRules; } catch { continue; }
      for (const rule of rules) {
        if (!rule.style) continue;
        for (let i = 0; i < rule.style.length; i++) {
          const name = rule.style[i];
          if (name.startsWith('--')) vars.add(name);
        }
      }
    }
    const sorted = Array.from(vars).sort();
    const cs = getComputedStyle(document.documentElement);
    const sampleKeys = [
      '--background', '--body-background', '--shell', '--color-background',
      '--sidebar', '--color-sidebar', '--card', '--card-border', '--border',
      '--glass', '--glass-border', '--foreground', '--muted', '--muted-foreground',
      '--primary', '--primary-foreground', '--cta', '--cta-foreground',
      '--content', '--surface', '--surface-1', '--surface-2', '--row-bg',
    ];
    const computedSample = {};
    for (const k of sampleKeys) {
      const v = cs.getPropertyValue(k).trim();
      if (v) computedSample[k] = v;
    }
    const landmarks = Array.from(document.querySelectorAll('aside, nav, main, header, [role="main"], [role="navigation"]'))
      .slice(0, 20)
      .map((el) => ({ tag: el.tagName.toLowerCase(), role: el.getAttribute('role') || null }));
    const composerEl = document.querySelector('textarea, [contenteditable="true"]');
    const msgSelectorCount = document.querySelectorAll('[data-message-id], [data-testid*="message"], [data-testid*="turn"], article, .markdown-body, pre code').length;
    const dataTestIds = Array.from(new Set(
      Array.from(document.querySelectorAll('[data-testid]')).map((el) => el.getAttribute('data-testid')),
    )).sort().slice(0, 60);

    function describeNode(node) {
      if (!node) return null;
      const st = getComputedStyle(node);
      const r = node.getBoundingClientRect();
      return {
        tag: node.tagName.toLowerCase(),
        testId: node.getAttribute('data-testid') || null,
        role: node.getAttribute('role') || null,
        display: st.display,
        flexDirection: st.flexDirection,
        justifyContent: st.justifyContent,
        alignItems: st.alignItems,
        gap: st.gap,
        position: st.position,
        zIndex: st.zIndex,
        overflow: st.overflow,
        childCount: node.children.length,
        rect: {
          x: Math.round(r.x),
          y: Math.round(r.y),
          w: Math.round(r.width),
          h: Math.round(r.height),
        },
      };
    }

    const inputBox = document.querySelector('[data-testid="agent-input-box"]');
    const modelBtn = document.querySelector('[data-testid="model-selector-trigger"]');
    const permBtn = document.querySelector('[data-testid="permissions-selector-trigger"]');
    const convView = document.querySelector('[data-testid="conversation-view"]');

    let commonToolbar = null;
    if (modelBtn && permBtn) {
      let cur = modelBtn.parentElement;
      while (cur && !cur.contains(permBtn)) cur = cur.parentElement;
      commonToolbar = cur;
    }

    const toolbarChildren = commonToolbar
      ? Array.from(commonToolbar.children).map((ch) => ({
          ...describeNode(ch),
          containsModel: Boolean(modelBtn && ch.contains(modelBtn)),
          containsPerm: Boolean(permBtn && ch.contains(permBtn)),
        }))
      : [];

    const inputBoxAncestors = [];
    if (inputBox) {
      let cur = inputBox;
      for (let i = 0; i < 6 && cur && cur !== document.body; i++) {
        inputBoxAncestors.push(describeNode(cur));
        cur = cur.parentElement;
      }
    }

    const convViewChildren = convView
      ? Array.from(convView.children).slice(0, 10).map((ch) => ({
          ...describeNode(ch),
          containsComposer: Boolean(inputBox && ch.contains(inputBox)),
        }))
      : [];

    return {
      prismMounted: {
        activeThemeAttr: document.documentElement.getAttribute('data-prism-theme'),
        ambientAttr: document.documentElement.getAttribute('data-prism-ambient'),
        emptyChatAttr: document.documentElement.getAttribute('data-prism-empty-chat'),
        hasStyleEl: Boolean(document.getElementById('ag-prism-lite-style')),
        hasInlineSlot: Boolean(document.getElementById('ag-prism-lite-inline-slot')),
        inlineSlotRect: describeNode(document.getElementById('ag-prism-lite-inline-slot'))?.rect || null,
        hasCapsuleHost: Boolean(document.getElementById('ag-prism-lite-host')),
        capsuleHostDisplay: document.getElementById('ag-prism-lite-host')?.style?.display || null,
        hasPopoverHost: Boolean(document.getElementById('ag-prism-lite-popover-host')),
        hasWelcomeHost: Boolean(document.getElementById('ag-prism-lite-welcome')),
        welcomeDisplay: document.getElementById('ag-prism-lite-welcome')?.style?.display || null,
        welcomeZIndex: document.getElementById('ag-prism-lite-welcome')?.style?.zIndex || null,
        versions: {
          ambient: window.__prismLiteAmbientVersion || null,
          capsule: window.__prismLiteCapsuleVersion || null,
          welcome: window.__prismLiteWelcomeVersion || null,
        },
        hasState: Boolean(window.__prismLiteState),
      },
      rootClasses: Array.from(document.documentElement.classList),
      cssVarCount: sorted.length,
      computedSample,
      landmarks,
      hasComposer: Boolean(composerEl),
      msgSelectorCount,
      dataTestIds,
      composerStructure: {
        inputBox: describeNode(inputBox),
        modelBtn: describeNode(modelBtn),
        modelBtnParent: describeNode(modelBtn?.parentElement),
        permBtn: describeNode(permBtn),
        permBtnParent: describeNode(permBtn?.parentElement),
        commonToolbar: describeNode(commonToolbar),
        toolbarChildren,
        inputBoxAncestors,
      },
      convView: describeNode(convView),
      convViewChildren,
    };
  })()`;

  const method = assertAllowedCdpMethod('Runtime.evaluate');
  const result = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Probe timed out')), 5000);
    ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(String(evt.data));
      if (msg.id === 1) {
        clearTimeout(timer);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result?.result?.value);
      }
    });
    ws.send(JSON.stringify({ id: 1, method, params: { expression: probeExpr, returnByValue: true } }));
  });

  ws.close();
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

main().catch((err) => {
  process.stderr.write(`[probe-theme-tokens] ${err?.message || err}\n`);
  process.exit(1);
});

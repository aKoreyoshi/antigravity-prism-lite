import fs from 'node:fs';
import {
  CHANNEL_REGISTRY,
  buildChannelTeardownExpression,
  resolveEnabledChannelIds,
} from '../channels/registry.mjs';
import { buildBrowserHostSelectorsScript } from '../compat/host-selectors.mjs';
import { DOM_BUS_RUNTIME_PATH } from '../shared/paths.mjs';
import { assertAllowedCdpMethod, assertLoopbackUrl } from './allowlist.mjs';
import { discoverLoopbackEndpoint, selectMainRendererTarget } from './port-discovery.mjs';

const BRIDGE_BINDING_NAME = '__prismLiteBridge';

class LoopbackCdpSession {
  constructor(wsUrl, WebSocketImpl = globalThis.WebSocket) {
    this.wsUrl = assertLoopbackUrl(wsUrl);
    this.WebSocketImpl = WebSocketImpl;
    this.ws = null;
    this.seq = 0;
    this.pending = new Map();
    this.eventHandlers = new Map();
  }

  async connect() {
    if (typeof this.WebSocketImpl !== 'function') {
      throw new Error('Node.js >= 22 native WebSocket is required');
    }
    return new Promise((resolve, reject) => {
      const ws = new this.WebSocketImpl(this.wsUrl);
      this.ws = ws;

      const onOpen = () => {
        cleanupInit();
        resolve();
      };
      const onError = (err) => {
        cleanupInit();
        reject(new Error(`CDP loopback connection failed: ${err?.message || 'socket error'}`));
      };
      const cleanupInit = () => {
        ws.removeEventListener('open', onOpen);
        ws.removeEventListener('error', onError);
      };

      ws.addEventListener('open', onOpen);
      ws.addEventListener('error', onError);

      ws.addEventListener('message', (event) => {
        let msg;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }
        if (typeof msg.id === 'number' && this.pending.has(msg.id)) {
          const { resolve: res, reject: rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) {
            rej(new Error(msg.error.message || 'CDP command error'));
          } else {
            res(msg.result);
          }
        } else if (msg.method && this.eventHandlers.has(msg.method)) {
          for (const fn of this.eventHandlers.get(msg.method)) {
            try {
              fn(msg.params);
            } catch {
              // Isolate handler errors
            }
          }
        }
      });

      ws.addEventListener('close', () => {
        for (const { reject: rej } of this.pending.values()) {
          rej(new Error('CDP session closed'));
        }
        this.pending.clear();
        const closeHandlers = this.eventHandlers.get('__close');
        if (closeHandlers) {
          for (const fn of closeHandlers) {
            try {
              fn();
            } catch {
              // Ignore
            }
          }
        }
      });
    });
  }

  on(eventName, handler) {
    if (!this.eventHandlers.has(eventName)) {
      this.eventHandlers.set(eventName, new Set());
    }
    this.eventHandlers.get(eventName).add(handler);
  }

  send(method, params = {}) {
    assertAllowedCdpMethod(method);
    if (!this.ws || this.ws.readyState !== 1) {
      return Promise.reject(new Error('CDP socket is not open'));
    }
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // Ignore close errors
    }
    this.ws = null;
  }
}

export class CdpThemeInjector {
  constructor(options = {}) {
    this.onAction = options.onAction ?? (() => {});
    this.onDisconnect = options.onDisconnect ?? (() => {});
    this.onPageLoad = options.onPageLoad ?? (() => {});
    this.domBusPath = options.domBusPath || DOM_BUS_RUNTIME_PATH;
    this.channels = options.channels || CHANNEL_REGISTRY;
    this.session = null;
    this.targetId = null;
    this.mountedChannelIds = new Set();
    this.lastSettings = null;
  }

  get connected() {
    return Boolean(this.session);
  }

  async attach(initialSettings = null) {
    if (this.session) return true;
    const discovered = await discoverLoopbackEndpoint();
    if (!discovered) return false;

    const target = selectMainRendererTarget(discovered.targets);
    if (!target) return false;

    const session = new LoopbackCdpSession(target.webSocketDebuggerUrl);
    await session.connect();

    session.on('__close', () => {
      this.session = null;
      this.targetId = null;
      this.mountedChannelIds.clear();
      this.onDisconnect();
    });

    await session.send('Page.enable');
    await session.send('Runtime.enable');
    await session.send('Runtime.addBinding', { name: BRIDGE_BINDING_NAME });

    session.on('Page.loadEventFired', () => {
      this.mountedChannelIds.clear();
      this.onPageLoad();
    });

    session.on('Runtime.bindingCalled', (params) => {
      if (params?.name !== BRIDGE_BINDING_NAME) return;
      try {
        const action = JSON.parse(String(params.payload || '{}'));
        this.onAction(action);
      } catch {
        // Ignore malformed bridge payloads
      }
    });

    this.session = session;
    this.targetId = target.id || null;
    this.mountedChannelIds.clear();

    await this.installBaseRuntime();
    if (initialSettings) {
      await this.syncChannels(initialSettings);
    }
    return true;
  }

  async installBaseRuntime() {
    if (!this.session) return;
    const hostSelectorsSrc = buildBrowserHostSelectorsScript();
    const domBusSrc = fs.existsSync(this.domBusPath) ? fs.readFileSync(this.domBusPath, 'utf8') : '';
    const baseBundle = `${hostSelectorsSrc}\n${domBusSrc}`;

    await this.session.send('Page.addScriptToEvaluateOnNewDocument', { source: baseBundle });
    await this.session.send('Runtime.evaluate', { expression: baseBundle, returnByValue: false });
  }

  /**
   * Declarative on-demand channel sync:
   * - Disabled channels are never injected (0 B) and immediately torn down if previously mounted.
   * - Newly enabled channels are injected on demand.
   */
  async syncChannels(settings) {
    if (!this.session) return;
    this.lastSettings = settings;
    const desired = new Set(resolveEnabledChannelIds(settings));

    // 1. Teardown channels that were turned off
    for (const ch of this.channels) {
      if (!desired.has(ch.id) && this.mountedChannelIds.has(ch.id)) {
        try {
          await this.session.send('Runtime.evaluate', {
            expression: buildChannelTeardownExpression(ch),
            returnByValue: false,
          });
        } catch {
          // Ignore transient teardown errors
        }
        this.mountedChannelIds.delete(ch.id);
      }
    }

    // 2. Inject channels that are enabled and not yet mounted
    for (const ch of this.channels) {
      if (!desired.has(ch.id)) continue;
      if (this.mountedChannelIds.has(ch.id)) continue;
      if (!ch.runtimePath || !fs.existsSync(ch.runtimePath)) continue;

      const src = fs.readFileSync(ch.runtimePath, 'utf8');
      await this.session.send('Runtime.evaluate', {
        expression: src,
        returnByValue: false,
      });
      this.mountedChannelIds.add(ch.id);
    }
  }

  async applyThemeCss(themeId, cssText, themeMode = 'system', appearance = null) {
    if (!this.session) return;
    const isDefault = !cssText || themeId === 'official-default';
    const perfMode = appearance?.perfMode || 'auto';
    const expression = `(() => {
      const STYLE_ID = 'ag-prism-lite-style';
      const VT_STYLE_ID = 'ag-prism-lite-vt-style';
      const root = document.documentElement;
      const body = document.body;
      const DARK_CLASSES = ['dark', 'dark-theme', 'theme-dark', 'vscode-dark'];
      const LIGHT_CLASSES = ['light', 'light-theme', 'theme-light', 'vscode-light'];
      const nextId = ${JSON.stringify(isDefault ? 'official-default' : themeId)};
      const perf = ${JSON.stringify(perfMode)};
      const prevId = root ? (root.getAttribute('data-prism-theme') || 'official-default') : 'official-default';
      const wasBooted = Boolean(window.__prismThemeBooted);
      window.__prismThemeBooted = true;
      const shouldAnimate = wasBooted && prevId !== nextId && perf !== 'performance' && !document.hidden &&
        !(typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

      const ensureVtStyle = () => {
        let vtStyle = document.getElementById(VT_STYLE_ID);
        if (!vtStyle) {
          vtStyle = document.createElement('style');
          vtStyle.id = VT_STYLE_ID;
          vtStyle.setAttribute('data-prism-managed', 'true');
          vtStyle.textContent = [
            '::view-transition-group(root) { animation-duration: 420ms; animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1); }',
            '::view-transition-old(root), ::view-transition-new(root) { animation: none; mix-blend-mode: normal; }',
            '::view-transition-old(root) { z-index: 1; }',
            '::view-transition-new(root) { z-index: 2; animation: prism-theme-radial-reveal 420ms cubic-bezier(0.22, 1, 0.36, 1) both; }',
            '@keyframes prism-theme-radial-reveal {',
            '  from { clip-path: circle(0px at var(--prism-vt-x, calc(100% - 180px)) var(--prism-vt-y, 180px)); opacity: 0.72; }',
            '  to { clip-path: circle(150vmax at var(--prism-vt-x, calc(100% - 180px)) var(--prism-vt-y, 180px)); opacity: 1; }',
            '}',
          ].join('\\n');
          (document.head || root).appendChild(vtStyle);
        }
        return vtStyle;
      };

      const captureHostSnapshot = () => {
        if (window.__prismHostPolaritySnapshot) return window.__prismHostPolaritySnapshot;
        const snap = {
          rootClasses: [],
          bodyClasses: [],
          rootAgyTheme: root ? root.getAttribute('data-agy-theme') : null,
          bodyAgyTheme: body ? body.getAttribute('data-agy-theme') : null,
          rootColorScheme: root ? root.style.colorScheme : '',
        };
        for (const cls of [...DARK_CLASSES, ...LIGHT_CLASSES]) {
          if (root && root.classList.contains(cls)) snap.rootClasses.push(cls);
          if (body && body.classList.contains(cls)) snap.bodyClasses.push(cls);
        }
        window.__prismHostPolaritySnapshot = snap;
        return snap;
      };

      const restoreHostPolarity = () => {
        const snap = window.__prismHostPolaritySnapshot;
        if (!snap) return;
        for (const cls of [...DARK_CLASSES, ...LIGHT_CLASSES]) {
          if (root) root.classList.toggle(cls, snap.rootClasses.includes(cls));
          if (body) body.classList.toggle(cls, snap.bodyClasses.includes(cls));
        }
        if (root) {
          if (snap.rootAgyTheme === null) root.removeAttribute('data-agy-theme');
          else root.setAttribute('data-agy-theme', snap.rootAgyTheme);
          root.style.colorScheme = snap.rootColorScheme || '';
        }
        if (body) {
          if (snap.bodyAgyTheme === null) body.removeAttribute('data-agy-theme');
          else body.setAttribute('data-agy-theme', snap.bodyAgyTheme);
        }
      };

      const stopPolarityObserver = () => {
        if (window.__prismPolarityObserver) {
          try { window.__prismPolarityObserver.disconnect(); } catch {}
          window.__prismPolarityObserver = null;
        }
      };

      const startPolarityObserver = (mode) => {
        stopPolarityObserver();
        if (typeof MutationObserver !== 'function') return;
        const obs = new MutationObserver(() => {
          if (window.__prismSyncingPolarity) return;
          if (!root || !root.getAttribute('data-prism-theme')) return;
          const wantDark = mode === 'dark';
          const hostFlippedToDark = Boolean(
            (body && (body.classList.contains('dark') || body.getAttribute('data-agy-theme') === 'dark')) ||
            (root && root.classList.contains('dark'))
          );
          const hostFlippedToLight = Boolean(
            (body && (body.classList.contains('light') || body.getAttribute('data-agy-theme') === 'light')) ||
            (root && root.classList.contains('light'))
          );
          const schemeMismatch = root.style.colorScheme && root.style.colorScheme !== (wantDark ? 'dark' : 'light');
          const polarityMismatch = (wantDark && hostFlippedToLight && !hostFlippedToDark) ||
            (!wantDark && hostFlippedToDark) ||
            schemeMismatch;
          if (!polarityMismatch) return;

          // Update host native snapshot if user switched official Antigravity theme in Settings
          if (window.__prismHostPolaritySnapshot && (hostFlippedToDark !== wantDark || hostFlippedToLight === wantDark)) {
            const snap = window.__prismHostPolaritySnapshot;
            if (hostFlippedToDark && !wantDark) {
              snap.bodyClasses = ['dark', 'dark-theme', 'theme-dark'];
              snap.rootColorScheme = 'dark';
              if (snap.bodyAgyTheme !== null) snap.bodyAgyTheme = 'dark';
            } else if (hostFlippedToLight && wantDark) {
              snap.bodyClasses = ['light', 'light-theme', 'theme-light'];
              snap.rootColorScheme = 'light';
              if (snap.bodyAgyTheme !== null) snap.bodyAgyTheme = 'light';
            }
          }
          applyPolarity(mode);
        });
        const opts = { attributes: true, attributeFilter: ['class', 'data-agy-theme', 'style'] };
        if (root) obs.observe(root, opts);
        if (body) obs.observe(body, opts);
        window.__prismPolarityObserver = obs;
      };

      const applyPolarity = (mode) => {
        window.__prismSyncingPolarity = true;
        try {
          const snap = captureHostSnapshot();
          const isDark = mode === 'dark';
          const hadDark = snap.bodyClasses.some((c) => DARK_CLASSES.includes(c)) || snap.rootClasses.some((c) => DARK_CLASSES.includes(c));
          const hadLight = snap.bodyClasses.some((c) => LIGHT_CLASSES.includes(c)) || snap.rootClasses.some((c) => LIGHT_CLASSES.includes(c));

          const syncEl = (el, origList) => {
            if (!el) return;
            for (const cls of DARK_CLASSES) {
              if (isDark) {
                if (origList.includes(cls) || (!hadDark && cls === 'dark')) el.classList.add(cls);
              } else {
                el.classList.remove(cls);
              }
            }
            for (const cls of LIGHT_CLASSES) {
              if (!isDark) {
                if (origList.includes(cls) || (!hadLight && cls === 'light')) el.classList.add(cls);
              } else {
                el.classList.remove(cls);
              }
            }
          };

          syncEl(root, snap.rootClasses);
          syncEl(body, snap.bodyClasses);
          if (root) {
            root.style.colorScheme = isDark ? 'dark' : 'light';
            if (snap.rootAgyTheme !== null) root.setAttribute('data-agy-theme', isDark ? 'dark' : 'light');
          }
          if (body && snap.bodyAgyTheme !== null) {
            body.setAttribute('data-agy-theme', isDark ? 'dark' : 'light');
          }
        } finally {
          window.__prismSyncingPolarity = false;
        }
      };

      if (window.__prismDomBus && typeof window.__prismDomBus.setPerfMode === 'function') {
        window.__prismDomBus.setPerfMode(perf);
      }

      const findNativeThemeModeProvider = () => {
        try {
          const cached = window.__prismThemeModeProviderRef;
          const unwrapped = cached && typeof cached.deref === 'function' ? cached.deref() : cached;
          if (unwrapped && typeof unwrapped.pushUpdate === 'function' && typeof unwrapped.getState === 'function') {
            return unwrapped;
          }
        } catch {}
        try {
          const rootEl = document.getElementById('root') || document.body;
          if (!rootEl) return null;
          const fk = Object.keys(rootEl).find((k) => k.startsWith('__reactContainer$') || k.startsWith('__reactFiber$'));
          if (!fk || !rootEl[fk]) return null;
          const q = [rootEl[fk]];
          const seen = new Set();
          let idx = 0;
          while (idx < q.length && seen.size < 2600) {
            const f = q[idx++];
            if (!f || seen.has(f)) continue;
            seen.add(f);
            const v = f.memoizedProps && f.memoizedProps.value;
            const tmp = v && typeof v === 'object' ? v.themeModeProvider : null;
            if (tmp && typeof tmp.pushUpdate === 'function' && typeof tmp.getState === 'function') {
              try {
                window.__prismThemeModeProviderRef = typeof WeakRef === 'function' ? new WeakRef(tmp) : tmp;
              } catch {}
              return tmp;
            }
            if (f.child) q.push(f.child);
            if (f.sibling) q.push(f.sibling);
          }
        } catch {}
        return null;
      };

      const syncNativeHostThemeMode = (mode) => {
        if (mode !== 'dark' && mode !== 'light') return false;
        const targetEnum = mode === 'dark' ? 3 : 2; // Antigravity ThemeMode enum: 1=system, 2=light, 3=dark
        try {
          const tmp = findNativeThemeModeProvider();
          if (!tmp) return false;
          if (tmp.getState() !== targetEnum) {
            tmp.pushUpdate(targetEnum);
          }
          // Keep host polarity snapshot aligned with the newly synced native light/dark mode
          const snap = captureHostSnapshot();
          if (mode === 'dark') {
            snap.bodyClasses = ['dark', 'dark-theme', 'theme-dark'];
            snap.rootColorScheme = 'dark';
            if (snap.bodyAgyTheme !== null) snap.bodyAgyTheme = 'dark';
          } else {
            snap.bodyClasses = ['light', 'light-theme', 'theme-light'];
            snap.rootColorScheme = 'light';
            if (snap.bodyAgyTheme !== null) snap.bodyAgyTheme = 'light';
          }
          return true;
        } catch {
          return false;
        }
      };

      const commitDomTheme = () => {
        const existing = document.getElementById(STYLE_ID);
        if (${isDefault ? 'true' : 'false'}) {
          stopPolarityObserver();
          if (existing) existing.remove();
          restoreHostPolarity();
          root.removeAttribute('data-prism-theme');
          root.removeAttribute('data-prism-mode');
          if (body) {
            body.removeAttribute('data-prism-theme');
            body.removeAttribute('data-prism-mode');
          }
          return;
        }

        let style = existing;
        if (!style) {
          style = document.createElement('style');
          style.id = STYLE_ID;
          style.setAttribute('data-prism-managed', 'true');
          (document.head || root).appendChild(style);
        }
        style.textContent = ${JSON.stringify(cssText)};
        applyPolarity(${JSON.stringify(themeMode)});
        root.setAttribute('data-prism-theme', ${JSON.stringify(themeId)});
        root.setAttribute('data-prism-mode', ${JSON.stringify(themeMode)});
        if (body) {
          body.setAttribute('data-prism-theme', ${JSON.stringify(themeId)});
          body.setAttribute('data-prism-mode', ${JSON.stringify(themeMode)});
        }
        syncNativeHostThemeMode(${JSON.stringify(themeMode)});
        startPolarityObserver(${JSON.stringify(themeMode)});
      };

      if (shouldAnimate && typeof document.startViewTransition === 'function') {
        try {
          if (window.__prismActiveThemeVt && typeof window.__prismActiveThemeVt.skipTransition === 'function') {
            window.__prismActiveThemeVt.skipTransition();
          }
        } catch {}
        const vtStyle = ensureVtStyle();
        try {
          const vt = document.startViewTransition(() => {
            commitDomTheme();
          });
          window.__prismActiveThemeVt = vt;
          if (vt && vt.finished && typeof vt.finished.finally === 'function') {
            vt.finished.finally(() => {
              if (window.__prismActiveThemeVt === vt) window.__prismActiveThemeVt = null;
              if (${isDefault ? 'true' : 'false'}) vtStyle.remove();
            });
          }
          return;
        } catch {
          if (${isDefault ? 'true' : 'false'}) vtStyle.remove();
        }
      }

      if (shouldAnimate && root) {
        root.setAttribute('data-prism-theme-transition', '1');
        commitDomTheme();
        clearTimeout(window.__prismThemeTransTimer);
        window.__prismThemeTransTimer = setTimeout(() => {
          root.removeAttribute('data-prism-theme-transition');
        }, 340);
        return;
      }

      commitDomTheme();
      if (${isDefault ? 'true' : 'false'}) {
        document.getElementById(VT_STYLE_ID)?.remove();
      }
    })();`;

    await this.session.send('Runtime.evaluate', { expression, returnByValue: false });
  }

  async applyCustomCss(sanitizedCss) {
    if (!this.session) return;
    const css = String(sanitizedCss || '');
    const expression = `(() => {
      const STYLE_ID = 'ag-prism-lite-custom-css';
      const existing = document.getElementById(STYLE_ID);
      const cssText = ${JSON.stringify(css)};
      if (!cssText.trim()) {
        if (existing) existing.remove();
        return;
      }
      let style = existing;
      if (!style) {
        style = document.createElement('style');
        style.id = STYLE_ID;
        style.setAttribute('data-prism-managed', 'true');
        (document.head || document.documentElement).appendChild(style);
      }
      if (style.textContent !== cssText) style.textContent = cssText;
    })();`;
    await this.session.send('Runtime.evaluate', { expression, returnByValue: false });
  }

  async pushState(statePayload) {
    if (!this.session) return;
    const expression = `(() => {
      const next = ${JSON.stringify(statePayload)};
      window.__prismLiteState = next;
      window.dispatchEvent(new CustomEvent('prism-lite:state', { detail: next }));
    })();`;
    await this.session.send('Runtime.evaluate', { expression, returnByValue: false });
  }

  async pushWallpaperMedia(mediaDescriptor) {
    if (!this.session) return;
    const expression = `(() => {
      const media = ${JSON.stringify(mediaDescriptor || null)};
      window.__prismWallpaperMedia = media;
      window.dispatchEvent(new CustomEvent('prism-lite:wallpaper', { detail: media }));
    })();`;
    await this.session.send('Runtime.evaluate', { expression, returnByValue: false });
  }

  async evaluateReadOnly(expression) {
    if (!this.session) {
      throw new Error('CDP session is not connected');
    }
    const res = await this.session.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res?.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || 'Renderer read-only evaluation failed');
    }
    return res?.result?.value;
  }

  async removeInjectedTheme() {
    if (!this.session) return;
    await this.applyThemeCss('official-default', '', 'system');
    await this.applyCustomCss('');
  }

  disconnect() {
    this.session?.close();
    this.session = null;
    this.targetId = null;
    this.mountedChannelIds.clear();
  }
}

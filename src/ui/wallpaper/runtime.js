/**
 * antigravity-prism-lite v2 — Local Static/Video Wallpaper Stage + Scrim + Idle Pause.
 * - Renders read-only media served by the loopback single-file asset server.
 * - Automatically pauses video playback when window is hidden or blurred (0 CPU/GPU).
 * - Cleanly restores solid host surfaces on teardown.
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
  let layerEl = null;
  let mediaEl = null;
  let scrimEl = null;
  let currentUrl = '';
  let currentType = '';
  let windowBlurred = false;
  let visUnsub = null;

  function ensureLayer() {
    if (layerEl && document.contains(layerEl)) return layerEl;
    const existing = document.getElementById(LAYER_ID);
    if (existing) existing.remove();

    const wrap = document.createElement('div');
    wrap.id = LAYER_ID;
    wrap.setAttribute('data-prism-managed', 'true');
    Object.assign(wrap.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '0',
      pointerEvents: 'none',
      overflow: 'hidden',
    });

    const scrim = document.createElement('div');
    Object.assign(scrim.style, {
      position: 'absolute',
      inset: '0',
      pointerEvents: 'none',
      transition: 'opacity 180ms ease, background-color 180ms ease',
    });
    wrap.appendChild(scrim);
    document.body.insertBefore(wrap, document.body.firstChild);
    layerEl = wrap;
    scrimEl = scrim;
    return wrap;
  }

  function syncVideoPlayback() {
    if (!mediaEl || currentType !== 'video') return;
    const pauseWhenHidden = window.__prismLiteState?.settings?.wallpaper?.pauseWhenHidden !== false;
    const shouldPause = pauseWhenHidden && (document.hidden || windowBlurred);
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

  function applyState(state) {
    const wp = state?.settings?.wallpaper || {};
    const wpEnabled = Boolean(state?.settings?.channels?.wallpaper);
    const desc = window.__prismWallpaperMedia || state?.wallpaperMedia || null;
    const effectiveSrc = desc ? (desc.mediaType === 'image' ? (desc.dataUrl || desc.url) : desc.url) : '';

    if (!wpEnabled || !desc || !effectiveSrc) {
      clearStage();
      return;
    }

    const wrap = ensureLayer();
    document.documentElement.setAttribute('data-prism-wallpaper', 'on');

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
        inset: '0',
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        display: 'block',
      });
      wrap.insertBefore(mediaEl, scrimEl);
      currentUrl = mediaKey;
      currentType = desc.mediaType;
    }

    if (mediaEl) {
      const blurPx = Math.max(0, Math.min(24, Number(wp.blurPx) || 0));
      mediaEl.style.objectFit = wp.fit === 'contain' ? 'contain' : 'cover';
      mediaEl.style.filter = blurPx > 0 ? `blur(${blurPx}px)` : 'none';
      mediaEl.style.transform = blurPx > 0 ? 'scale(1.04)' : 'none';
    }

    if (scrimEl) {
      const opacity = Math.max(0, Math.min(0.95, Number(wp.scrimOpacity ?? 0)));
      if (opacity <= 0.001) {
        scrimEl.style.backgroundColor = 'transparent';
        scrimEl.style.opacity = '0';
      } else {
        const mode = document.documentElement.getAttribute('data-prism-mode') || 'dark';
        scrimEl.style.backgroundColor = mode === 'light' ? 'var(--prism-canvas, #F3F6FB)' : 'var(--prism-canvas, #0B0F19)';
        scrimEl.style.opacity = String(opacity);
      }
    }

    syncVideoPlayback();
  }

  function clearStage() {
    document.documentElement.removeAttribute('data-prism-wallpaper');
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
      scrimEl = null;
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

  window.addEventListener('prism-lite:state', onState);
  window.addEventListener('prism-lite:wallpaper', onWallpaperMedia);
  window.addEventListener('blur', onBlur);
  window.addEventListener('focus', onFocus);
  if (window.__prismDomBus) {
    visUnsub = window.__prismDomBus.onVisibility(syncVideoPlayback);
  }

  if (window.__prismLiteState) applyState(window.__prismLiteState);

  window.__prismWallpaperController = Object.freeze({
    teardown() {
      try {
        window.removeEventListener('prism-lite:state', onState);
        window.removeEventListener('prism-lite:wallpaper', onWallpaperMedia);
        window.removeEventListener('blur', onBlur);
        window.removeEventListener('focus', onFocus);
        if (visUnsub) visUnsub();
        clearStage();
      } catch {
        // Ignore
      }
    },
  });
})();

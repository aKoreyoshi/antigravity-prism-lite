import { readJsonSafe, writeJsonAtomicSync } from '../shared/state-io.mjs';

export const MAX_DRAFT_ENTRIES = 60;
export const MAX_DRAFT_TEXT_CHARS = 24_000;
const VALID_KEY_RE = /^(?:__new_chat__|conv:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

export function sanitizeDraftKey(rawKey) {
  const key = String(rawKey || '').trim().toLowerCase();
  if (rawKey === '__new_chat__' || key === '__new_chat__') return '__new_chat__';
  return VALID_KEY_RE.test(key) ? key : '';
}

/**
 * Local-only per-conversation unsent composer draft store.
 * Persists strictly inside plugin_data/composer-drafts.json (mode 0600) so unsent
 * composer text survives Antigravity client restarts and crashes.
 */
export class ComposerDraftStore {
  constructor(options = {}) {
    this.filePath = options.filePath || null;
    this.maxEntries = Number(options.maxEntries) > 0 ? Number(options.maxEntries) : MAX_DRAFT_ENTRIES;
    this.maxChars = Number(options.maxChars) > 0 ? Number(options.maxChars) : MAX_DRAFT_TEXT_CHARS;
    this.now = options.now ?? (() => Date.now());
    this.drafts = this._loadInitial();
  }

  _loadInitial() {
    if (!this.filePath) return {};
    const raw = readJsonSafe(this.filePath, null);
    const entries = raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw.drafts && typeof raw.drafts === 'object' ? raw.drafts : raw)
      : {};
    const cleaned = {};
    for (const [k, v] of Object.entries(entries)) {
      const safeKey = sanitizeDraftKey(k);
      if (!safeKey || !v || typeof v !== 'object') continue;
      const text = typeof v.text === 'string' ? v.text.slice(0, this.maxChars) : '';
      if (!text.trim()) continue;
      const updatedAt = Number.isFinite(Number(v.updatedAt)) ? Number(v.updatedAt) : 0;
      cleaned[safeKey] = { text, updatedAt };
    }
    return this._prune(cleaned);
  }

  _prune(mapObj) {
    const pairs = Object.entries(mapObj);
    if (pairs.length <= this.maxEntries) return mapObj;
    pairs.sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
    const trimmed = {};
    for (const [k, v] of pairs.slice(0, this.maxEntries)) {
      trimmed[k] = v;
    }
    return trimmed;
  }

  _persist() {
    if (!this.filePath) return;
    try {
      writeJsonAtomicSync(this.filePath, {
        version: 1,
        drafts: this.drafts,
      });
    } catch {
      // Ignore transient disk write failures
    }
  }

  getAll() {
    return { ...this.drafts };
  }

  get(rawKey) {
    const key = sanitizeDraftKey(rawKey);
    return key ? (this.drafts[key] || null) : null;
  }

  set(rawKey, rawText) {
    const key = sanitizeDraftKey(rawKey);
    if (!key) return false;
    const text = String(rawText ?? '').replace(/\r\n/g, '\n').slice(0, this.maxChars);
    if (!text.trim()) {
      return this.delete(key);
    }
    const prev = this.drafts[key];
    if (prev && prev.text === text) return false;
    this.drafts = this._prune({
      ...this.drafts,
      [key]: {
        text,
        updatedAt: this.now(),
      },
    });
    this._persist();
    return true;
  }

  delete(rawKey) {
    const key = sanitizeDraftKey(rawKey);
    if (!key || !Object.prototype.hasOwnProperty.call(this.drafts, key)) return false;
    const next = { ...this.drafts };
    delete next[key];
    this.drafts = next;
    this._persist();
    return true;
  }

  clearAll() {
    if (Object.keys(this.drafts).length === 0) return false;
    this.drafts = {};
    this._persist();
    return true;
  }
}

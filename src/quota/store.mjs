import { readJsonSafe, writeJsonAtomicSync } from '../shared/state-io.mjs';
import { computeFreshnessState } from './provider.mjs';

export const MIN_FORCE_REFRESH_COOLDOWN_MS = 60_000;
const MIN_PASSIVE_READ_DEBOUNCE_MS = 1_200;

/**
 * QuotaStore (v2 Dual-Engine with QuotaForceRefreshGuard):
 * - Supports hot-switching between official `agy-cli` and Obsidian-style `renderer-proxy`.
 * - Enforces global 60s cooldown guard on forced upstream refreshes (`forceRefresh: true`)
 *   and `agy-cli` process spawns, concurrency deduplication, and trailing refresh scheduling.
 * - On `renderer-proxy`, passive startup reads do NOT lock out the user's first manual refresh,
 *   and manual clicks inside the 60s force-refresh cooldown safely downgrade to a local passive
 *   in-renderer status read (`forceRefresh: false`) so UI feedback is immediate with zero spam.
 */
export class QuotaStore {
  constructor(options = {}) {
    this.providers = options.providers || (options.provider ? { [options.source || 'agy-cli']: options.provider } : {});
    this.activeEngine = options.activeEngine || options.source || Object.keys(this.providers)[0] || 'agy-cli';
    this.cacheFile = options.cacheFile || null;
    this.cooldownMs = Math.max(MIN_FORCE_REFRESH_COOLDOWN_MS, Number(options.cooldownMs) || MIN_FORCE_REFRESH_COOLDOWN_MS);
    this.manualCooldownMs = options.manualCooldownMs ?? MIN_FORCE_REFRESH_COOLDOWN_MS;
    this.turnStopDelayMs = options.turnStopDelayMs ?? 2_500;
    this.now = options.now ?? (() => Date.now());
    this.onChange = options.onChange ?? (() => {});

    this.snapshot = this.cacheFile ? readJsonSafe(this.cacheFile, null) : null;
    this.lastAttemptAt = 0;
    this.lastForceRefreshAt = 0;
    this.inFlight = null;
    this.trailingTimer = null;
    this.turnStopTimer = null;
    this.resetTimer = null;
    this.turnActive = false;
    this._scheduleResetCalibration();
  }

  get provider() {
    return this.providers[this.activeEngine] || Object.values(this.providers)[0] || null;
  }

  setEngine(engineId) {
    if (!engineId || !this.providers[engineId]) return false;
    if (this.activeEngine === engineId) return false;
    this.activeEngine = engineId;
    // Allow immediate refresh when user intentionally switches engine
    this.lastAttemptAt = 0;
    this.lastForceRefreshAt = 0;
    this._persistAndNotify();
    return true;
  }

  getCooldownRemainingMs() {
    if (!this.lastForceRefreshAt) return 0;
    const rem = this.lastForceRefreshAt + this.manualCooldownMs - this.now();
    return rem > 0 ? rem : 0;
  }

  getSnapshot() {
    const base = this.snapshot || {
      status: 'empty',
      source: this.activeEngine,
      fetchedAt: null,
      freshnessState: 'empty',
      turnActive: this.turnActive,
      errorCode: null,
      errorMessage: null,
      groups: [],
    };
    const nowMs = this.now();
    return {
      ...base,
      engine: this.activeEngine,
      source: base.source || this.activeEngine,
      syncing: Boolean(this.inFlight),
      turnActive: this.turnActive,
      cooldownRemainingMs: this.getCooldownRemainingMs(),
      freshnessState: computeFreshnessState({ ...base, syncing: Boolean(this.inFlight) }, nowMs),
    };
  }

  setTurnActive(active) {
    this.turnActive = Boolean(active);
    this._persistAndNotify();
  }

  onTurnStart() {
    if (this.turnStopTimer) {
      clearTimeout(this.turnStopTimer);
      this.turnStopTimer = null;
    }
    this.setTurnActive(true);
  }

  onTurnStop() {
    this.setTurnActive(false);
    if (this.turnStopTimer) clearTimeout(this.turnStopTimer);
    this.turnStopTimer = setTimeout(() => {
      this.turnStopTimer = null;
      this.requestRefresh({ reason: 'turn_stop' });
    }, this.turnStopDelayMs);
  }

  async requestRefresh({ reason = 'auto', manual = false } = {}) {
    const activeProvider = this.provider;
    if (!activeProvider) return this.getSnapshot();

    if (this.inFlight) {
      return this.inFlight;
    }

    const nowMs = this.now();
    const chosenEngine = this.activeEngine;
    const forceElapsed = nowMs - this.lastForceRefreshAt;
    const forceInCooldown = this.lastForceRefreshAt > 0 && forceElapsed < this.manualCooldownMs;

    if (chosenEngine === 'agy-cli') {
      // agy-cli spawns an external binary; strictly gate all calls by 60s cooldown
      const minInterval = manual ? this.manualCooldownMs : this.cooldownMs;
      const elapsed = nowMs - this.lastAttemptAt;
      if (this.lastAttemptAt > 0 && elapsed < minInterval) {
        if (!manual && !this.trailingTimer) {
          const waitMs = Math.max(50, minInterval - elapsed);
          this.trailingTimer = setTimeout(() => {
            this.trailingTimer = null;
            this.requestRefresh({ reason: `${reason}_trailing` });
          }, waitMs);
        }
        return this.getSnapshot();
      }
    } else {
      // renderer-proxy: auto/passive polls respect cooldownMs, except manual click, turn_stop,
      // or reset_calibration which read passive in-renderer memory immediately while forceRefresh stays 60s-guarded
      const passiveElapsed = nowMs - this.lastAttemptAt;
      const allowImmediatePassive = manual || reason === 'turn_stop' || reason === 'reset_calibration';
      if (!allowImmediatePassive && this.lastAttemptAt > 0 && passiveElapsed < this.cooldownMs) {
        if (!this.trailingTimer) {
          const waitMs = Math.max(50, this.cooldownMs - passiveElapsed);
          this.trailingTimer = setTimeout(() => {
            this.trailingTimer = null;
            this.requestRefresh({ reason: `${reason}_trailing` });
          }, waitMs);
        }
        return this.getSnapshot();
      }
      if (this.lastAttemptAt > 0 && passiveElapsed < MIN_PASSIVE_READ_DEBOUNCE_MS) {
        return this.getSnapshot();
      }
    }

    if (this.trailingTimer) {
      clearTimeout(this.trailingTimer);
      this.trailingTimer = null;
    }

    // QuotaForceRefreshGuard: downgrade forceRefresh -> false if inside 60s force-refresh cooldown
    const wantsForce = manual || reason === 'reset_calibration';
    const effectiveForce = Boolean(wantsForce && !forceInCooldown);
    this.lastAttemptAt = nowMs;
    if (effectiveForce || chosenEngine === 'agy-cli') {
      this.lastForceRefreshAt = nowMs;
    }

    const run = (async () => {
      this.onChange(this.getSnapshot());
      try {
        const result = await activeProvider.fetchQuota(this.snapshot, {
          forceRefresh: effectiveForce,
          reason,
        });
        this.snapshot = {
          ...result,
          source: result?.source || chosenEngine,
          turnActive: this.turnActive,
        };
      } finally {
        this.inFlight = null;
        this._persistAndNotify();
      }
      return this.getSnapshot();
    })();

    this.inFlight = run;
    return run;
  }

  dispose() {
    if (this.trailingTimer) clearTimeout(this.trailingTimer);
    if (this.turnStopTimer) clearTimeout(this.turnStopTimer);
    if (this.resetTimer) clearTimeout(this.resetTimer);
    this.trailingTimer = null;
    this.turnStopTimer = null;
    this.resetTimer = null;
  }

  _scheduleResetCalibration() {
    if (this.resetTimer) {
      clearTimeout(this.resetTimer);
      this.resetTimer = null;
    }
    const groups = Array.isArray(this.snapshot?.groups) ? this.snapshot.groups : [];
    const nowMs = this.now();
    let earliestResetMs = Infinity;
    for (const g of groups) {
      for (const b of g?.buckets || []) {
        if (!b?.resetTime) continue;
        const ts = Date.parse(b.resetTime);
        if (Number.isFinite(ts) && ts > nowMs && ts < earliestResetMs) {
          earliestResetMs = ts;
        }
      }
    }
    if (!Number.isFinite(earliestResetMs)) return;
    // Calibrate 4 seconds after the earliest quota window expires (capped within 24h to avoid 32-bit timer overflow)
    const waitMs = Math.min(Math.max(4_000, earliestResetMs - nowMs + 4_000), 24 * 60 * 60 * 1000);
    this.resetTimer = setTimeout(() => {
      this.resetTimer = null;
      this.requestRefresh({ reason: 'reset_calibration', manual: false });
    }, waitMs);
    if (typeof this.resetTimer.unref === 'function') {
      this.resetTimer.unref();
    }
  }

  _persistAndNotify() {
    this._scheduleResetCalibration();
    const snap = this.getSnapshot();
    if (this.cacheFile && this.snapshot) {
      try {
        writeJsonAtomicSync(this.cacheFile, {
          ...this.snapshot,
          syncing: false,
        });
      } catch {
        // Ignore transient write errors to keep daemon resilient
      }
    }
    this.onChange(snap);
  }
}

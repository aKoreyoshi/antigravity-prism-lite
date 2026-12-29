/**
 * QuotaProvider contract & pure normalization utilities.
 * Keeps data collection decoupled from UI surfaces and sidecar scheduling.
 */

export const EPOCH_SENTINEL_MS = 86_400_000; // <= 1970-01-02 treated as inactive/unstarted window

export function normalizeResetTime(rawResetTime, remainingFraction = null) {
  // Full / unconsumed buckets (100% remaining) have not started a new active countdown window
  // even when the server returns a prospective rolling reset timestamp.
  if (typeof remainingFraction === 'number' && Number.isFinite(remainingFraction) && remainingFraction >= 0.9999) {
    return { resetTime: null, timerState: 'idle' };
  }
  if (typeof rawResetTime !== 'string' || !rawResetTime.trim()) {
    return { resetTime: null, timerState: 'idle' };
  }
  const ts = Date.parse(rawResetTime);
  if (!Number.isFinite(ts) || ts <= EPOCH_SENTINEL_MS) {
    return { resetTime: null, timerState: 'idle' };
  }
  return {
    resetTime: new Date(ts).toISOString(),
    timerState: 'counting',
  };
}

export function normalizeGroupId(name = '') {
  const lower = String(name).toLowerCase();
  if (/gemini|neon|carbon|helium|hydrogen|argon|orchestrator/.test(lower)) return 'gemini';
  if (/claude|anthropic|sonnet|opus|haiku|gpt|openai|\bo[134]\b/.test(lower)) return 'third_party';
  return lower.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'default';
}

export function normalizeAgyUsagePayload(payload, now = new Date()) {
  const fetchedAt = now.toISOString();
  const data = payload?.command?.data;
  const rawGroups = Array.isArray(data?.groups) ? data.groups : [];

  const groups = rawGroups.map((group) => {
    const rawBuckets = Array.isArray(group.buckets) ? group.buckets : [];
    const buckets = rawBuckets.map((bucket) => {
      const fraction = typeof bucket.remaining_fraction === 'number'
        ? Math.min(1, Math.max(0, bucket.remaining_fraction))
        : 1;
      const { resetTime, timerState } = normalizeResetTime(bucket.reset_time, fraction);

      return {
        id: String(bucket.id || `${normalizeGroupId(group.name)}-${bucket.window || 'unknown'}`),
        name: String(bucket.name || ''),
        window: String(bucket.window || 'unknown'),
        remainingFraction: fraction,
        remainingPercent: Math.round(fraction * 100),
        resetTime,
        timerState,
        description: typeof bucket.description === 'string' ? bucket.description : '',
      };
    });

    return {
      id: normalizeGroupId(group.name),
      name: String(group.name || 'Models'),
      description: typeof group.description === 'string' ? group.description : '',
      buckets,
    };
  });

  return {
    status: 'ok',
    source: 'agy-cli',
    fetchedAt,
    freshnessState: 'fresh',
    turnActive: false,
    errorCode: null,
    errorMessage: null,
    groups,
  };
}

export function createDegradedQuotaSnapshot(status, errorCode, errorMessage, previousSnapshot = null) {
  return {
    status,
    source: previousSnapshot?.source || 'agy-cli',
    fetchedAt: previousSnapshot?.fetchedAt || null,
    freshnessState: status === 'cli_missing' ? 'unavailable' : 'stale',
    turnActive: Boolean(previousSnapshot?.turnActive),
    errorCode,
    errorMessage,
    groups: Array.isArray(previousSnapshot?.groups) ? previousSnapshot.groups : [],
  };
}

export function computeFreshnessState(snapshot, nowMs = Date.now(), staleThresholdMs = 5 * 60 * 1000) {
  if (!snapshot) return 'empty';
  if (snapshot.status === 'cli_missing') return 'unavailable';
  if (snapshot.syncing) return 'syncing';
  if (!snapshot.fetchedAt) return 'stale';
  const ageMs = nowMs - Date.parse(snapshot.fetchedAt);
  if (!Number.isFinite(ageMs) || ageMs > staleThresholdMs) return 'stale';
  return 'fresh';
}

export class QuotaProvider {
  async fetchQuota() {
    throw new Error('QuotaProvider.fetchQuota() must be implemented');
  }
}

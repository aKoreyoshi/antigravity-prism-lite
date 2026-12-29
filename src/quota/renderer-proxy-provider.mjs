import {
  QuotaProvider,
  createDegradedQuotaSnapshot,
  normalizeGroupId,
  normalizeResetTime,
} from './provider.mjs';

/**
 * Engine B (Obsidian-style): Read-only In-Renderer Quota Provider.
 * - Zero process/log token probing, zero external network calls, zero OAuth extraction.
 * - Invokes the host renderer's read-only `getUserStatus` (and optional in-renderer
 *   `modelQuotaApi` / `cloudCodeService.retrieveUserQuotaSummary`) through the active
 *   loopback CDP session.
 * - Serializes strictly numeric quota pools + reset timestamps into a BigInt-safe JSON
 *   string inside the renderer before crossing CDP `returnByValue: true` so Protobuf-ES
 *   `BigInt` timestamps (`resetTime.seconds`) never trigger CDP `-32000`.
 */

export function parseProtoTimestamp(ts) {
  if (ts === null || ts === undefined || ts === '') return null;
  if (typeof ts === 'bigint') {
    const n = Number(ts);
    if (!Number.isFinite(n) || n <= 0) return null;
    return new Date(n > 1e11 ? n : n * 1000).toISOString();
  }
  if (typeof ts === 'number' && Number.isFinite(ts)) {
    if (ts <= 0) return null;
    const ms = ts > 1e11 ? ts : ts * 1000;
    return new Date(ms).toISOString();
  }
  if (typeof ts === 'string') {
    const trimmed = ts.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed);
      if (Number.isFinite(num) && num > 0) {
        return new Date(num > 1e11 ? num : num * 1000).toISOString();
      }
    }
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
  }
  if (typeof ts === 'object') {
    const sec = Number(ts.seconds ?? ts.sec ?? 0);
    const nanos = Number(ts.nanos ?? 0);
    if (Number.isFinite(sec) && sec > 0) {
      return new Date(sec * 1000 + Math.floor((Number.isFinite(nanos) && nanos >= 0 ? nanos : 0) / 1e6)).toISOString();
    }
  }
  return null;
}

function normalizeWindowKey(rawWin = '', rawId = '', rawName = '') {
  const s = `${rawWin} ${rawId} ${rawName}`.toLowerCase();
  if (/5\s*h|five.?hour|5hr|rolling/.test(s)) return '5h';
  if (/week|7\s*d|1w/.test(s)) return 'weekly';
  return String(rawWin || '5h').toLowerCase();
}

function readFraction(item) {
  if (!item || typeof item !== 'object') return null;
  const candidates = [
    item.remainingFraction,
    item.remaining_fraction,
    item.remaining?.remainingFraction,
    item.remaining?.case === 'remainingFraction' ? item.remaining?.value : undefined,
    item.remaining?.value,
    item.remaining,
  ];
  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Math.min(1, Math.max(0, val));
    }
    if (typeof val === 'bigint') {
      const n = Number(val);
      if (Number.isFinite(n)) return Math.min(1, Math.max(0, n));
    }
    if (typeof val === 'string' && val.trim() !== '') {
      const n = Number(val);
      if (Number.isFinite(n)) return Math.min(1, Math.max(0, n));
    }
  }
  return null;
}

function collectLiveFiveHourPools(configs) {
  const liveByGroup = new Map();
  if (!Array.isArray(configs)) return liveByGroup;

  for (const cfg of configs) {
    const qi = cfg?.quotaInfo;
    const frac = readFraction(qi);
    if (frac === null) continue;
    const label = String(cfg?.label || cfg?.modelId || cfg?.modelOrAlias?.model || 'Gemini Models');
    const gId = normalizeGroupId(label);
    const gName = gId === 'gemini' ? 'Gemini Models' : gId === 'third_party' ? 'Claude and GPT models' : label;
    const { resetTime, timerState } = normalizeResetTime(parseProtoTimestamp(qi?.resetTime ?? qi?.reset_time), frac);

    const existing = liveByGroup.get(gId);
    if (!existing || frac < existing.remainingFraction) {
      liveByGroup.set(gId, {
        id: gId,
        name: gName,
        remainingFraction: frac,
        resetTime,
        timerState,
      });
    }
  }
  return liveByGroup;
}

/**
 * Pure normalizer converting host renderer `getUserStatus` + `quotaSummary` projections
 * into the unified QuotaSnapshot format shared with AgyCliProvider.
 */
export function normalizeRendererQuotaPayload(raw, now = new Date()) {
  const fetchedAt = now.toISOString();
  const groups = [];

  const configs = raw?.userStatus?.cascadeModelConfigData?.clientModelConfigs;
  const liveFiveHour = collectLiveFiveHourPools(configs);
  const summaryIsLiveFetch = raw?.quotaSummaryLive === true;

  const summaryGroups = Array.isArray(raw?.quotaSummary?.groups)
    ? raw.quotaSummary.groups
    : Array.isArray(raw?.groups)
      ? raw.groups
      : [];

  if (summaryGroups.length > 0) {
    for (const g of summaryGroups) {
      if (!g || typeof g !== 'object') continue;
      const gName = String(g.displayName || g.name || g.label || g.id || 'Models');
      const gId = normalizeGroupId(gName);
      const rawBuckets = Array.isArray(g.buckets) ? g.buckets : [];
      const buckets = [];

      for (const b of rawBuckets) {
        if (!b || typeof b !== 'object' || b.disabled === true) continue;
        let frac = readFraction(b);
        if (frac === null) continue;
        const bTitle = String(b.displayName || b.name || '');
        const win = normalizeWindowKey(b.window, b.bucketId || b.id, bTitle);
        let { resetTime, timerState } = normalizeResetTime(parseProtoTimestamp(b.resetTime ?? b.reset_time), frac);

        // Overlay live 5h rolling fraction from getUserStatus when quotaSummary came from older Redux cache
        const livePool = win === '5h' ? liveFiveHour.get(gId) : null;
        if (livePool && !summaryIsLiveFetch) {
          frac = livePool.remainingFraction;
          const liveNorm = normalizeResetTime(livePool.resetTime, frac);
          resetTime = liveNorm.resetTime;
          timerState = liveNorm.timerState;
        } else {
          const finalNorm = normalizeResetTime(resetTime, frac);
          resetTime = finalNorm.resetTime;
          timerState = finalNorm.timerState;
        }

        buckets.push({
          id: String(b.bucketId || b.id || `${gId}-${win}`),
          name: bTitle || (win === '5h' ? 'Five Hour Limit Remaining' : 'Weekly Limit Remaining'),
          window: win,
          remainingFraction: frac,
          remainingPercent: Math.round(frac * 100),
          resetTime,
          timerState,
          description: typeof b.description === 'string' ? b.description : '',
        });
      }

      if (buckets.length > 0) {
        groups.push({
          id: gId,
          name: gName,
          description: typeof g.description === 'string' ? g.description : '',
          buckets,
        });
      }
    }
  } else if (liveFiveHour.size > 0) {
    for (const item of liveFiveHour.values()) {
      groups.push({
        id: item.id,
        name: item.name,
        description: '',
        buckets: [
          {
            id: `${item.id}-5h`,
            name: 'Five Hour Limit Remaining',
            window: '5h',
            remainingFraction: item.remainingFraction,
            remainingPercent: Math.round(item.remainingFraction * 100),
            resetTime: item.resetTime,
            timerState: item.timerState,
            description: '',
          },
        ],
      });
    }
  }

  return {
    status: groups.length > 0 ? 'ok' : 'empty',
    source: 'renderer-proxy',
    fetchedAt,
    freshnessState: groups.length > 0 ? 'fresh' : 'stale',
    turnActive: false,
    errorCode: null,
    errorMessage: null,
    groups,
  };
}

/**
 * Builds the read-only in-renderer expression evaluated over loopback CDP.
 * Returns a BigInt-safe JSON string containing ONLY numeric quota pools and reset timestamps;
 * never reads prompts, tokens, or emails.
 */
export function buildRendererQuotaProbeExpression({ forceRefresh = false } = {}) {
  const forceFlag = forceRefresh ? 'true' : 'false';
  return `(async () => {
    const safeJson = (obj) => JSON.stringify(obj, (_k, v) => (typeof v === 'bigint' ? Number(v) : v));
    const projectTs = (v) => {
      if (v === null || v === undefined || v === '') return null;
      if (typeof v === 'string') return v;
      if (typeof v === 'number' || typeof v === 'bigint') return Number(v);
      if (typeof v === 'object') {
        if (typeof v.toISOString === 'function') return v.toISOString();
        if (v.seconds !== undefined || v.sec !== undefined) {
          return { seconds: Number(v.seconds ?? v.sec ?? 0), nanos: Number(v.nanos ?? 0) };
        }
      }
      return null;
    };
    const safeNum = (v) => {
      if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
      if (typeof v === 'bigint') return Number(v);
      if (typeof v === 'string' && v.trim() !== '') {
        const n = Number(v);
        return Number.isFinite(n) ? n : undefined;
      }
      return undefined;
    };
    const projectBucket = (b) => {
      const remObj = b && b.remaining && typeof b.remaining === 'object' ? b.remaining : null;
      const frac = safeNum(
        b && (
          b.remainingFraction ??
          b.remaining_fraction ??
          (remObj ? (remObj.case === 'remainingFraction' ? remObj.value : (remObj.remainingFraction ?? remObj.value)) : b.remaining)
        )
      );
      return {
        bucketId: String((b && (b.bucketId || b.id)) || ''),
        displayName: String((b && (b.displayName || b.name)) || ''),
        window: String((b && b.window) || ''),
        description: typeof (b && b.description) === 'string' ? b.description : '',
        disabled: Boolean(b && b.disabled),
        ...(frac !== undefined ? { remainingFraction: frac } : {}),
        resetTime: projectTs(b && (b.resetTime ?? b.reset_time)),
      };
    };
    const projectGroups = (arr) => {
      if (!Array.isArray(arr) || arr.length === 0) return [];
      return arr
        .filter((g) => g && typeof g === 'object')
        .slice(0, 16)
        .map((g) => ({
          id: String(g.id || ''),
          displayName: String(g.displayName || g.name || g.label || ''),
          description: typeof g.description === 'string' ? g.description : '',
          buckets: Array.isArray(g.buckets) ? g.buckets.filter(Boolean).slice(0, 16).map(projectBucket) : [],
        }));
    };

    try {
      const isLsObj = (v) => Boolean(v && typeof v === 'object' && typeof v.getUserStatus === 'function');
      const isReduxStore = (st) => {
        if (!st || typeof st.getState !== 'function') return false;
        try {
          const s = st.getState();
          return Boolean(s && typeof s === 'object' && (s.modelQuotaApi || s.trajectorySummaries));
        } catch { return false; }
      };
      const isCloudSvc = (v) => Boolean(v && typeof v === 'object' && typeof v.retrieveUserQuotaSummary === 'function');

      const findFiber = (el) => {
        if (!el || typeof el !== 'object') return null;
        for (const k of Object.keys(el)) {
          if (k.startsWith('__reactFiber$') || k.startsWith('__reactContainer$')) return el[k] || null;
        }
        return null;
      };

      let ls = null;
      let reduxStore = null;
      let cloudSvc = null;

      const inspectObj = (obj) => {
        if (!obj || typeof obj !== 'object') return;
        if (!ls && isLsObj(obj)) ls = obj;
        if (!ls && isLsObj(obj.value)) ls = obj.value;
        const st = obj.store || (obj.value && obj.value.store);
        if (!reduxStore && isReduxStore(st)) reduxStore = st;
        const cs = (obj.core && obj.core.cloudCodeService) || obj.cloudCodeService ||
          (obj.value && obj.value.core && obj.value.core.cloudCodeService) || (obj.value && obj.value.cloudCodeService);
        if (!cloudSvc && isCloudSvc(cs)) cloudSvc = cs;
      };

      const anchors = document.querySelectorAll(
        '[data-testid="conversation-view"],[data-testid="agent-input-box"],[data-testid="new-conversation-button"],[data-testid="sidebar-split"],#root'
      );
      for (let i = 0; i < anchors.length; i += 1) {
        for (let f = findFiber(anchors[i]), d = 0; f && d < 68; f = f.return, d += 1) {
          inspectObj(f.memoizedProps);
          for (let ctx = f.dependencies && f.dependencies.firstContext; ctx; ctx = ctx.next) {
            inspectObj(ctx.memoizedValue);
          }
          if (ls && reduxStore && cloudSvc) break;
        }
      }

      if (!ls) {
        const rootFiber = findFiber(document.getElementById('root') || document.body);
        if (rootFiber) {
          const queue = [rootFiber];
          const seen = new Set();
          let idx = 0;
          while (idx < queue.length && seen.size < 2800) {
            const cur = queue[idx++];
            if (!cur || seen.has(cur)) continue;
            seen.add(cur);
            inspectObj(cur.memoizedProps);
            if (ls) break;
            if (cur.child) queue.push(cur.child);
            if (cur.sibling) queue.push(cur.sibling);
          }
        }
      }

      if (!ls) {
        return safeJson({ ok: false, code: 'host_ls_unavailable', message: '未检测到宿主状态接口' });
      }

      const wantForce = ${forceFlag};
      const raw = await ls.getUserStatus(wantForce ? { forceRefresh: true } : {});
      const us = (raw && raw.userStatus) || {};
      const localKeyMode = us.isUsingLocalGeminiApiKey === true;

      let projectedGroups = projectGroups(
        (raw && raw.quotaSummary && raw.quotaSummary.groups) || (raw && raw.groups) || []
      );
      let quotaSummaryLive = projectedGroups.length > 0;

      // Read passive Redux RTK Query cache for getModelQuota (zero network overhead)
      let reduxCacheAgeMs = Infinity;
      if (projectedGroups.length === 0 && reduxStore) {
        try {
          const queries = reduxStore.getState()?.modelQuotaApi?.queries;
          if (queries && typeof queries === 'object') {
            let bestGroups = null;
            let bestAt = -1;
            for (const k of Object.keys(queries)) {
              const q = queries[k];
              if (!q || q.status !== 'fulfilled' || !Array.isArray(q.data?.groups) || q.data.groups.length === 0) continue;
              const at = Number(q.fulfilledTimeStamp || 0);
              if (at >= bestAt) {
                bestAt = at;
                bestGroups = q.data.groups;
              }
            }
            if (bestGroups) {
              projectedGroups = projectGroups(bestGroups);
              if (bestAt > 0) reduxCacheAgeMs = Math.max(0, Date.now() - bestAt);
            }
          }
        } catch {}
      }

      // On manual force-refresh (guarded by 60s QuotaForceRefreshGuard), cold start without Redux groups,
      // or stale Redux cache (> 3 min), invoke host's read-only cloudCodeService.retrieveUserQuotaSummary
      if (!localKeyMode && cloudSvc && (wantForce || projectedGroups.length === 0 || reduxCacheAgeMs > 180000)) {
        try {
          const qs = await cloudSvc.retrieveUserQuotaSummary(wantForce);
          const cg = projectGroups((qs && qs.groups) || (qs && qs.response && qs.response.groups) || []);
          if (cg.length > 0) {
            projectedGroups = cg;
            quotaSummaryLive = true;
          }
        } catch {}
      }

      const rawConfigs = Array.isArray(us?.cascadeModelConfigData?.clientModelConfigs)
        ? us.cascadeModelConfigData.clientModelConfigs.slice(0, 48).map((c) => ({
            label: String((c && c.label) || ''),
            modelId: String((c && c.modelId) || ''),
            quotaInfo: c && c.quotaInfo ? {
              remainingFraction: safeNum(
                c.quotaInfo.remainingFraction ?? (c.quotaInfo.remaining && c.quotaInfo.remaining.remainingFraction)
              ),
              resetTime: projectTs(c.quotaInfo.resetTime ?? c.quotaInfo.reset_time),
            } : null,
          }))
        : [];

      return safeJson({
        ok: true,
        payload: {
          quotaSummaryLive,
          quotaSummary: { groups: projectedGroups },
          userStatus: { cascadeModelConfigData: { clientModelConfigs: rawConfigs } },
        },
      });
    } catch (err) {
      return safeJson({ ok: false, code: 'renderer_proxy_error', message: String((err && err.message) || err) });
    }
  })()`;
}

export class RendererProxyQuotaProvider extends QuotaProvider {
  constructor(options = {}) {
    super();
    this.invokeRenderer = options.invokeRenderer;
    this.now = options.now ?? (() => new Date());
  }

  async fetchQuota(previousSnapshot = null, options = {}) {
    if (typeof this.invokeRenderer !== 'function') {
      return {
        ...createDegradedQuotaSnapshot('error', 'cdp_disconnected', '未连接宿主窗口（请以调试模式启动 Antigravity）', previousSnapshot),
        source: 'renderer-proxy',
      };
    }

    try {
      const expr = buildRendererQuotaProbeExpression({ forceRefresh: Boolean(options.forceRefresh) });
      const rawRes = await this.invokeRenderer(expr);
      const res = typeof rawRes === 'string' ? JSON.parse(rawRes) : rawRes;
      if (!res || res.ok !== true) {
        return {
          ...createDegradedQuotaSnapshot(
            'error',
            res?.code || 'renderer_proxy_error',
            res?.message || '宿主配额接口暂不可用，可在 Dock 中切换为官方 agy CLI 引擎',
            previousSnapshot,
          ),
          source: 'renderer-proxy',
        };
      }
      return normalizeRendererQuotaPayload(res.payload, this.now());
    } catch (err) {
      return {
        ...createDegradedQuotaSnapshot(
          'error',
          'renderer_proxy_exception',
          err?.message || '宿主配额查询失败',
          previousSnapshot,
        ),
        source: 'renderer-proxy',
      };
    }
  }
}

import { readJsonSafe, writeJsonAtomicSync } from '../shared/state-io.mjs';
import {
  TRANSCRIPT_PARSER_VERSION,
  discoverTranscriptFiles,
  formatLocalDateKey,
  parseTranscriptFile,
} from './transcript-reader.mjs';

export const AUTO_COMPACT_CONTEXT_LIMIT = 512_000;
export const WALDEN_TOKENS_PER_BOOK = 152_000; // Legacy estimate kept for backwards compatibility
export const MAX_BOOKS_PER_TIER = 10;

export const BOOK_EQUIVALENT_TIERS = Object.freeze([
  Object.freeze({ title: '《小王子》', unit: '本', tokens: 25_000 }),
  Object.freeze({ title: '《瓦尔登湖》', unit: '本', tokens: 152_000 }),
  Object.freeze({ title: '《三体》全集', unit: '套', tokens: 1_200_000 }),
  Object.freeze({ title: '《资治通鉴》', unit: '部', tokens: 4_200_000 }),
  Object.freeze({ title: '《二十四史》', unit: '套', tokens: 45_000_000 }),
  Object.freeze({ title: '《永乐大典》', unit: '部', tokens: 370_000_000 }),
  Object.freeze({ title: '《四库全书》', unit: '套', tokens: 1_100_000_000 }),
  Object.freeze({ title: '维基百科全库', unit: '座', tokens: 5_500_000_000 }),
]);

/**
 * Dynamically maps accumulated token volume to an intuitive literary/encyclopedia milestone.
 * Stays on the current tier while count <= 10; advances to the next tier once count > 10.
 * The top tier ("维基百科全库") remains fixed and can exceed 10.
 */
export function computeBookEquivalent(totalTokens) {
  const tokens = Math.max(0, Number(totalTokens) || 0);
  let idx = 0;
  let count = Math.round((tokens / BOOK_EQUIVALENT_TIERS[0].tokens) * 10) / 10;

  while (idx < BOOK_EQUIVALENT_TIERS.length - 1 && count > MAX_BOOKS_PER_TIER) {
    idx += 1;
    count = Math.round((tokens / BOOK_EQUIVALENT_TIERS[idx].tokens) * 10) / 10;
  }

  const tier = BOOK_EQUIVALENT_TIERS[idx];
  const nextTier = idx < BOOK_EQUIVALENT_TIERS.length - 1 ? BOOK_EQUIVALENT_TIERS[idx + 1] : null;
  const countText = count % 1 === 0 ? String(count) : count.toFixed(1);

  return {
    title: tier.title,
    unit: tier.unit,
    tokensPerUnit: tier.tokens,
    count,
    displayText: `≈ ${countText} ${tier.unit}${tier.title}`,
    nextTitle: nextTier ? nextTier.title : null,
    isTopTier: !nextTier,
  };
}

export function formatPrettyModelName(rawModel) {
  if (!rawModel || rawModel === 'unknown') return 'Unknown Model';
  return String(rawModel)
    .split('-')
    .map((part) => {
      if (part === 'xhigh') return '(XHigh)';
      if (part === 'gpt') return 'GPT';
      if (/^\d/.test(part)) return part;
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

function getCutoffDateKey(nowDate, daysBack) {
  if (!daysBack) return null;
  const d = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() - (daysBack - 1));
  return formatLocalDateKey(d);
}

function computeStreaks(sortedDateKeys, todayKey) {
  if (!sortedDateKeys.length) return { currentStreak: 0, longestStreak: 0 };
  const dateSet = new Set(sortedDateKeys);

  // Longest streak
  let longest = 0;
  let run = 0;
  let prevTime = null;
  for (const key of sortedDateKeys) {
    const t = Date.parse(`${key}T00:00:00Z`);
    if (prevTime !== null && t - prevTime === 86_400_000) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longest) longest = run;
    prevTime = t;
  }

  // Current streak ending today or yesterday
  let current = 0;
  let cursor = Date.parse(`${todayKey}T00:00:00Z`);
  if (!dateSet.has(todayKey)) {
    cursor -= 86_400_000;
  }
  while (dateSet.has(new Date(cursor).toISOString().slice(0, 10))) {
    current += 1;
    cursor -= 86_400_000;
  }

  return { currentStreak: current, longestStreak: longest };
}

function computePeakWindow(hourMap) {
  let bestStart = 20;
  let bestSum = -1;
  for (let start = 0; start < 24; start++) {
    const sum =
      (hourMap[String(start)] || 0) +
      (hourMap[String((start + 1) % 24)] || 0) +
      (hourMap[String((start + 2) % 24)] || 0);
    if (sum > bestSum) {
      bestSum = sum;
      bestStart = start;
    }
  }
  const end = (bestStart + 3) % 24;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(bestStart)}:00–${pad(end)}:00`;
}

const MONTH_SHORT_NAMES = Object.freeze([
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]);

function buildHeatmapDays(dailyMap, nowDate, numDays) {
  const days = [];
  let maxTotal = 0;
  for (let offset = numDays - 1; offset >= 0; offset--) {
    const d = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() - offset);
    const key = formatLocalDateKey(d);
    const total = dailyMap[key]?.total || 0;
    if (total > maxTotal) maxTotal = total;
    days.push({ date: key, total });
  }
  return days.map((entry) => {
    let level = 0;
    if (entry.total > 0 && maxTotal > 0) {
      const ratio = entry.total / maxTotal;
      level = ratio < 0.2 ? 1 : ratio < 0.45 ? 2 : ratio < 0.75 ? 3 : 4;
    }
    return { ...entry, level };
  });
}

/**
 * Builds a GitHub-style weekday-aligned calendar grid (Sunday = row 0 .. Saturday = row 6)
 * spanning `numWeeks` week columns ending on the week containing `nowDate`.
 * Future trailing days in the final week are marked `future: true`.
 * Preserves full history across `7d` / `30d` slices and tags each day with `inRange`.
 */
export function buildAlignedHeatmap(fullDailyMap, nowDate, numWeeks = 26, rangeCutoffKey = null) {
  const today = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  const todayDow = today.getDay(); // 0=Sun .. 6=Sat
  const lastWeekSunday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - todayDow);
  const startSunday = new Date(
    lastWeekSunday.getFullYear(),
    lastWeekSunday.getMonth(),
    lastWeekSunday.getDate() - (numWeeks - 1) * 7,
  );

  const rawDays = [];
  let maxTotal = 0;

  for (let col = 0; col < numWeeks; col++) {
    for (let row = 0; row < 7; row++) {
      const d = new Date(startSunday.getFullYear(), startSunday.getMonth(), startSunday.getDate() + col * 7 + row);
      const future = d.getTime() > today.getTime();
      const key = formatLocalDateKey(d);
      const total = future ? 0 : (fullDailyMap[key]?.total || 0);
      const messages = future ? 0 : (fullDailyMap[key]?.messages || 0);
      if (!future && total > maxTotal) maxTotal = total;
      rawDays.push({
        date: key,
        col,
        weekday: row,
        month: d.getMonth(),
        dayOfMonth: d.getDate(),
        total,
        messages,
        future,
        inRange: !future && (!rangeCutoffKey || key >= rangeCutoffKey),
      });
    }
  }

  const days = rawDays.map((entry) => {
    let level = 0;
    if (!entry.future && entry.total > 0 && maxTotal > 0) {
      const ratio = entry.total / maxTotal;
      level = ratio < 0.2 ? 1 : ratio < 0.45 ? 2 : ratio < 0.75 ? 3 : 4;
    }
    return { ...entry, level };
  });

  // Compute collision-free GitHub-style month labels anchored to week columns
  const months = [];
  let lastMonth = -1;
  for (let col = 0; col < numWeeks; col++) {
    const colDays = days.slice(col * 7, col * 7 + 7).filter((d) => !d.future);
    if (!colDays.length) continue;
    const firstOfMonth = colDays.find((d) => d.dayOfMonth === 1);
    const chosen = firstOfMonth || (col === 0 ? colDays[0] : null);
    if (!chosen || chosen.month === lastMonth) continue;

    if (months.length > 0 && col - months[months.length - 1].col < 3) {
      // Avoid crowding adjacent month labels at the left edge by replacing col 0 if a new month starts right away
      if (months[months.length - 1].col === 0) {
        months[months.length - 1] = { col, label: MONTH_SHORT_NAMES[chosen.month] };
        lastMonth = chosen.month;
      }
      continue;
    }
    months.push({ col, label: MONTH_SHORT_NAMES[chosen.month] });
    lastMonth = chosen.month;
  }

  return { weeks: numWeeks, days, months };
}

function buildFullDailyMap(sessions, sourceFilter = 'all') {
  const fullDailyMap = {};
  for (const s of sessions) {
    if (sourceFilter !== 'all' && s.source !== sourceFilter) continue;
    for (const [dateKey, dStats] of Object.entries(s.daily || {})) {
      if (!fullDailyMap[dateKey]) {
        fullDailyMap[dateKey] = { input: 0, cache: 0, output: 0, total: 0, messages: 0 };
      }
      fullDailyMap[dateKey].input += dStats.input || 0;
      fullDailyMap[dateKey].cache += dStats.cache || 0;
      fullDailyMap[dateKey].output += dStats.output || 0;
      fullDailyMap[dateKey].total += dStats.total || 0;
      fullDailyMap[dateKey].messages += dStats.messages || 0;
    }
  }
  return fullDailyMap;
}

function aggregateSlice(sessions, { sourceFilter = 'all', daysBack = null, nowDate = new Date() } = {}) {
  const cutoffKey = getCutoffDateKey(nowDate, daysBack);
  const todayKey = formatLocalDateKey(nowDate);
  const fullDailyMap = buildFullDailyMap(sessions, sourceFilter);

  let sessionCount = 0;
  let subagentCount = 0;
  let messageCount = 0;
  let inputTokens = 0;
  let cacheReadTokens = 0;
  let outputTokens = 0;
  let localLogBytes = 0;
  const dailyMap = {};
  const hourMap = {};
  const modelTotals = {};

  for (const s of sessions) {
    if (sourceFilter !== 'all' && s.source !== sourceFilter) continue;

    // Determine whether this session has activity inside the requested date window
    const matchingDailyEntries = Object.entries(s.daily || {}).filter(([dateKey]) => {
      return !cutoffKey || dateKey >= cutoffKey;
    });

    const inWindow = !cutoffKey
      ? true
      : matchingDailyEntries.length > 0 ||
        (s.lastActiveAt && formatLocalDateKey(new Date(s.lastActiveAt)) >= cutoffKey);

    if (!inWindow) continue;

    sessionCount += 1;
    subagentCount += s.subagentCount || 0;
    localLogBytes += s.size || 0;

    if (!cutoffKey) {
      messageCount += s.messageCount || 0;
      inputTokens += s.inputTokens || 0;
      cacheReadTokens += s.cacheReadTokens || 0;
      outputTokens += s.outputTokens || 0;

      for (const [mName, mStats] of Object.entries(s.models || {})) {
        if (!modelTotals[mName]) {
          modelTotals[mName] = { input: 0, cache: 0, output: 0, total: 0, sessions: 0 };
        }
        modelTotals[mName].input += mStats.input;
        modelTotals[mName].cache += mStats.cache;
        modelTotals[mName].output += mStats.output;
        modelTotals[mName].total += mStats.input + mStats.cache + mStats.output;
        modelTotals[mName].sessions += 1;
      }
    } else {
      for (const [, dStats] of matchingDailyEntries) {
        messageCount += dStats.messages || 0;
        inputTokens += dStats.input || 0;
        cacheReadTokens += dStats.cache || 0;
        outputTokens += dStats.output || 0;
      }
      // Attribute windowed totals proportionally to models used in session
      const sessionTotal = (s.inputTokens || 0) + (s.cacheReadTokens || 0) + (s.outputTokens || 0);
      const winTotal = matchingDailyEntries.reduce((acc, [, d]) => acc + (d.total || 0), 0);
      const ratio = sessionTotal > 0 ? Math.min(1, winTotal / sessionTotal) : 1;
      for (const [mName, mStats] of Object.entries(s.models || {})) {
        if (!modelTotals[mName]) {
          modelTotals[mName] = { input: 0, cache: 0, output: 0, total: 0, sessions: 0 };
        }
        const mIn = Math.round(mStats.input * ratio);
        const mCache = Math.round(mStats.cache * ratio);
        const mOut = Math.round(mStats.output * ratio);
        modelTotals[mName].input += mIn;
        modelTotals[mName].cache += mCache;
        modelTotals[mName].output += mOut;
        modelTotals[mName].total += mIn + mCache + mOut;
        modelTotals[mName].sessions += 1;
      }
    }

    for (const [dateKey, dStats] of matchingDailyEntries) {
      if (!dailyMap[dateKey]) {
        dailyMap[dateKey] = { input: 0, cache: 0, output: 0, total: 0, messages: 0 };
      }
      dailyMap[dateKey].input += dStats.input || 0;
      dailyMap[dateKey].cache += dStats.cache || 0;
      dailyMap[dateKey].output += dStats.output || 0;
      dailyMap[dateKey].total += dStats.total || 0;
      dailyMap[dateKey].messages += dStats.messages || 0;
    }

    for (const [hKey, count] of Object.entries(s.hours || {})) {
      hourMap[hKey] = (hourMap[hKey] || 0) + count;
    }
  }

  const totalTokens = inputTokens + cacheReadTokens + outputTokens;
  const totalPrompt = inputTokens + cacheReadTokens;
  const cacheHitRate = totalPrompt > 0 ? cacheReadTokens / totalPrompt : 0;

  const activeDateKeys = Object.keys(dailyMap).filter((k) => dailyMap[k].total > 0).sort();
  const { currentStreak, longestStreak } = computeStreaks(activeDateKeys, todayKey);

  let peakDayDate = null;
  let peakDayTokens = 0;
  for (const [dateKey, dStats] of Object.entries(dailyMap)) {
    if (dStats.total > peakDayTokens) {
      peakDayTokens = dStats.total;
      peakDayDate = dateKey;
    }
  }

  const models = Object.entries(modelTotals)
    .map(([rawName, stats]) => {
      const mPrompt = stats.input + stats.cache;
      return {
        rawName,
        name: formatPrettyModelName(rawName),
        totalTokens: stats.total,
        sharePercent: totalTokens > 0 ? Math.round((stats.total / totalTokens) * 100) : 0,
        cacheHitRate: mPrompt > 0 ? stats.cache / mPrompt : 0,
        sessions: stats.sessions,
      };
    })
    .sort((a, b) => b.totalTokens - a.totalTokens);

  const todayTokens = dailyMap[todayKey]?.total || 0;

  return {
    sessionCount,
    mainSessionCount: sessionCount,
    subagentCount,
    messageCount,
    inputTokens,
    cacheReadTokens,
    outputTokens,
    totalTokens,
    cacheHitRate,
    activeDays: activeDateKeys.length,
    currentStreak,
    longestStreak,
    peakDayDate,
    peakDayTokens,
    todayTokens,
    topModel: models[0]?.name || '—',
    models,
    peakHours: computePeakWindow(hourMap),
    waldenBooks: Math.round((totalTokens / WALDEN_TOKENS_PER_BOOK) * 10) / 10,
    bookEquivalent: computeBookEquivalent(totalTokens),
    localLogBytes,
    heatmap52w: buildHeatmapDays(dailyMap, nowDate, 52 * 7),
    heatmap26wAligned: buildAlignedHeatmap(fullDailyMap, nowDate, 26, cutoffKey),
    heatmap24w: buildHeatmapDays(dailyMap, nowDate, 24 * 7),
    heatmap30d: buildHeatmapDays(dailyMap, nowDate, 30),
    trend14d: buildHeatmapDays(dailyMap, nowDate, 14),
  };
}

export class TelemetryAggregator {
  constructor(options = {}) {
    this.cacheFile = options.cacheFile || null;
    this.customRoots = options.customRoots || null;
    this.now = options.now ?? (() => new Date());
    this.index = this.cacheFile ? readJsonSafe(this.cacheFile, {}) : {};
    if (!this.index || typeof this.index !== 'object') this.index = {};
  }

  async refresh(activeTranscriptPath = null) {
    const discovered = discoverTranscriptFiles(this.customRoots);
    const seenPaths = new Set();
    let dirty = false;

    for (const fileInfo of discovered) {
      seenPaths.add(fileInfo.filePath);
      const cached = this.index[fileInfo.filePath];
      if (
        !cached
        || cached.parserVersion !== TRANSCRIPT_PARSER_VERSION
        || cached.mtimeMs !== fileInfo.mtimeMs
        || cached.size !== fileInfo.size
      ) {
        try {
          this.index[fileInfo.filePath] = await parseTranscriptFile(fileInfo);
          dirty = true;
        } catch {
          // Keep resilient against concurrently written lines
        }
      }
    }

    for (const existingPath of Object.keys(this.index)) {
      if (!seenPaths.has(existingPath)) {
        delete this.index[existingPath];
        dirty = true;
      }
    }

    if (dirty && this.cacheFile) {
      try {
        writeJsonAtomicSync(this.cacheFile, this.index);
      } catch {
        // Ignore transient cache write failure
      }
    }

    const sessions = Object.values(this.index);
    const nowDate = this.now();

    // Pick current session: prefer explicit activeTranscriptPath from hooks, else most recently modified
    let current = activeTranscriptPath && this.index[activeTranscriptPath]
      ? this.index[activeTranscriptPath]
      : null;
    if (!current && sessions.length > 0) {
      current = [...sessions].sort((a, b) => (b.mtimeMs || 0) - (a.mtimeMs || 0))[0];
    }

    const projectSessionCtx = (s) => {
      const ctxTokens = s?.latestContextTokens || 0;
      const ctxPct = Math.min(100, Math.round((ctxTokens / AUTO_COMPACT_CONTEXT_LIMIT) * 1000) / 10);
      return {
        sessionId: s?.sessionId || null,
        contextTokens: ctxTokens,
        contextLimit: AUTO_COMPACT_CONTEXT_LIMIT,
        contextPercent: ctxPct,
        isHighContext: ctxPct >= 75,
        cacheHitRate: s?.latestCacheHitRate || 0,
        model: formatPrettyModelName(s?.latestModel),
      };
    };

    const sessionsById = {};
    for (const s of sessions) {
      if (s?.sessionId) {
        sessionsById[String(s.sessionId).toLowerCase()] = projectSessionCtx(s);
      }
    }

    return {
      updatedAt: nowDate.toISOString(),
      currentSession: projectSessionCtx(current),
      sessionsById,
      welcome: {
        all: aggregateSlice(sessions, { sourceFilter: 'all', daysBack: null, nowDate }),
        '30d': aggregateSlice(sessions, { sourceFilter: 'all', daysBack: 30, nowDate }),
        '7d': aggregateSlice(sessions, { sourceFilter: 'all', daysBack: 7, nowDate }),
      },
      insights: {
        all: aggregateSlice(sessions, { sourceFilter: 'all', daysBack: null, nowDate }),
        app: aggregateSlice(sessions, { sourceFilter: 'app', daysBack: null, nowDate }),
        cli: aggregateSlice(sessions, { sourceFilter: 'cli', daysBack: null, nowDate }),
      },
    };
  }
}

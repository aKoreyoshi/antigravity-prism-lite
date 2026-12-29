import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { resolveReadOnlyLogRoots } from '../shared/paths.mjs';

/**
 * Pure read-only discovery and streaming parser for Antigravity local `transcript.jsonl` logs.
 * Never reads credentials or SQLite state databases; never mutates or deletes any host files.
 */

export function discoverTranscriptFiles(customRoots) {
  const { appBrainRoot, cliRoot } = resolveReadOnlyLogRoots(customRoots);
  const results = [];

  // 1. Antigravity Desktop App logs: ~/.gemini/antigravity/brain/<conv-id>/.system_generated/logs/transcript.jsonl
  if (appBrainRoot && fs.existsSync(appBrainRoot)) {
    let entries = [];
    try {
      entries = fs.readdirSync(appBrainRoot, { withFileTypes: true });
    } catch {
      entries = [];
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const transcriptPath = path.join(appBrainRoot, entry.name, '.system_generated', 'logs', 'transcript.jsonl');
      if (fs.existsSync(transcriptPath)) {
        try {
          const stat = fs.statSync(transcriptPath);
          results.push({
            sessionId: entry.name,
            source: 'app',
            filePath: transcriptPath,
            mtimeMs: stat.mtimeMs,
            size: stat.size,
          });
        } catch {
          // Skip unreadable files gracefully
        }
      }
    }
  }

  // 2. Antigravity CLI logs (best-effort shallow scan under ~/.gemini/antigravity-cli)
  if (cliRoot && fs.existsSync(cliRoot)) {
    scanCliTranscripts(cliRoot, results, 0);
  }

  return results;
}

function scanCliTranscripts(dir, out, depth) {
  if (depth > 4) return;
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanCliTranscripts(full, out, depth + 1);
    } else if (entry.isFile() && entry.name === 'transcript.jsonl') {
      try {
        const stat = fs.statSync(full);
        const sessionId = path.basename(path.dirname(path.dirname(path.dirname(full)))) || path.basename(dir);
        out.push({
          sessionId: `cli:${sessionId}`,
          source: 'cli',
          filePath: full,
          mtimeMs: stat.mtimeMs,
          size: stat.size,
        });
      } catch {
        // Ignore unreadable file
      }
    }
  }
}

export function formatLocalDateKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const TRANSCRIPT_PARSER_VERSION = 2;

export async function parseTranscriptFile(fileInfo) {
  const summary = {
    parserVersion: TRANSCRIPT_PARSER_VERSION,
    sessionId: fileInfo.sessionId,
    source: fileInfo.source,
    filePath: fileInfo.filePath,
    mtimeMs: fileInfo.mtimeMs,
    size: fileInfo.size,
    inputTokens: 0,
    cacheReadTokens: 0,
    outputTokens: 0,
    messageCount: 0,
    subagentCount: 0,
    latestContextTokens: 0,
    latestCacheHitRate: 0,
    latestModel: null,
    lastActiveAt: null,
    models: {},
    daily: {},
    hours: {},
  };

  const stream = fs.createReadStream(fileInfo.filePath, { encoding: 'utf8' });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

  try {
    for await (const line of rl) {
      const trimmed = line.trim();
      if (!trimmed || trimmed[0] !== '{') continue;

      let step;
      try {
        step = JSON.parse(trimmed);
      } catch {
        continue;
      }

      const createdTs = typeof step.created_at === 'string' ? Date.parse(step.created_at) : NaN;
      const validDate = Number.isFinite(createdTs) ? new Date(createdTs) : null;
      const dateKey = validDate ? formatLocalDateKey(validDate) : null;

      if (validDate) {
        const iso = validDate.toISOString();
        if (!summary.lastActiveAt || iso > summary.lastActiveAt) {
          summary.lastActiveAt = iso;
        }
        const hKey = String(validDate.getHours());
        summary.hours[hKey] = (summary.hours[hKey] || 0) + 1;
      }

      if (step.type === 'USER_INPUT' || step.type === 'PLANNER_RESPONSE') {
        summary.messageCount += 1;
      }

      if (Array.isArray(step.tool_calls)) {
        for (const call of step.tool_calls) {
          if (call?.name === 'invoke_subagent') {
            summary.subagentCount += 1;
          }
        }
      }

      if (step.type === 'PLANNER_RESPONSE') {
        const input = Number(step.input_tokens) || 0;
        const cache = Number(step.cache_read_tokens) || 0;
        const output = Number(step.output_tokens) || 0;
        const total = input + cache + output;

        summary.inputTokens += input;
        summary.cacheReadTokens += cache;
        summary.outputTokens += output;

        const promptTokens = input + cache;
        // Include output_tokens of the completed reply because it now occupies the active context window
        summary.latestContextTokens = promptTokens + output;
        summary.latestCacheHitRate = promptTokens > 0 ? cache / promptTokens : 0;

        const modelName = typeof step.model === 'string' && step.model.trim()
          ? step.model.trim()
          : 'unknown';
        summary.latestModel = modelName;

        if (!summary.models[modelName]) {
          summary.models[modelName] = { input: 0, cache: 0, output: 0, turns: 0 };
        }
        summary.models[modelName].input += input;
        summary.models[modelName].cache += cache;
        summary.models[modelName].output += output;
        summary.models[modelName].turns += 1;

        if (dateKey) {
          if (!summary.daily[dateKey]) {
            summary.daily[dateKey] = { input: 0, cache: 0, output: 0, total: 0, messages: 0 };
          }
          summary.daily[dateKey].input += input;
          summary.daily[dateKey].cache += cache;
          summary.daily[dateKey].output += output;
          summary.daily[dateKey].total += total;
          summary.daily[dateKey].messages += 1;
        }
      }
    }
  } finally {
    rl.close();
    stream.destroy();
  }

  return summary;
}

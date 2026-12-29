import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  BOOK_EQUIVALENT_TIERS,
  TelemetryAggregator,
  computeBookEquivalent,
} from '../src/telemetry/insights-aggregator.mjs';

test('aggregates read-only App + CLI transcripts into context, welcome slices, and insights', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-telemetry-test-'));
  const appBrainRoot = path.join(tmpDir, 'antigravity', 'brain');
  const cliRoot = path.join(tmpDir, 'antigravity-cli');
  const cacheFile = path.join(tmpDir, 'telemetry-cache.json');

  const appLogDir = path.join(appBrainRoot, 'conv-001', '.system_generated', 'logs');
  const cliLogDir = path.join(cliRoot, 'sessions', 'cli-001');
  fs.mkdirSync(appLogDir, { recursive: true });
  fs.mkdirSync(cliLogDir, { recursive: true });

  const appLines = [
    JSON.stringify({ step_index: 0, type: 'USER_INPUT', created_at: '2026-12-14T12:00:00Z' }),
    JSON.stringify({
      step_index: 1,
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-14T12:01:00Z',
      model: 'gemini-4-neon-xhigh',
      input_tokens: 10000,
      cache_read_tokens: 90000,
      output_tokens: 2000,
      tool_calls: [{ name: 'invoke_subagent' }],
    }),
  ].join('\n');

  const cliLines = [
    JSON.stringify({ step_index: 0, type: 'USER_INPUT', created_at: '2026-12-01T08:00:00Z' }),
    JSON.stringify({
      step_index: 1,
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-01T08:01:00Z',
      model: 'gemini-4-carbon',
      input_tokens: 5000,
      cache_read_tokens: 45000,
      output_tokens: 1000,
    }),
  ].join('\n');

  const appTranscript = path.join(appLogDir, 'transcript.jsonl');
  const cliTranscript = path.join(cliLogDir, 'transcript.jsonl');
  fs.writeFileSync(appTranscript, appLines, 'utf8');
  fs.writeFileSync(cliTranscript, cliLines, 'utf8');

  try {
    const aggregator = new TelemetryAggregator({
      cacheFile,
      customRoots: { appBrainRoot, cliRoot },
      now: () => new Date('2026-12-14T13:00:00Z'),
    });

    const report = await aggregator.refresh(appTranscript);

    // Current session context (input + cache_read + output of completed reply) & cache hit
    assert.equal(report.currentSession.contextTokens, 102_000);
    assert.equal(report.currentSession.cacheHitRate, 0.9);
    assert.equal(report.currentSession.model, 'Gemini 4 Neon (XHigh)');
    assert.equal(report.sessionsById['conv-001'].contextTokens, 102_000);

    // Welcome 7d vs all range slicing
    assert.equal(report.welcome.all.sessionCount, 2);
    assert.equal(report.welcome.all.totalTokens, 153_000);
    assert.equal(report.welcome['7d'].sessionCount, 1);
    assert.equal(report.welcome['7d'].totalTokens, 102_000);

    // Insights source filtering (all / app / cli)
    assert.equal(report.insights.all.subagentCount, 1);
    assert.equal(report.insights.app.sessionCount, 1);
    assert.equal(report.insights.cli.sessionCount, 1);
    assert.equal(report.insights.all.heatmap52w.length, 52 * 7);
    assert.equal(report.insights.all.trend14d.length, 14);
    assert.ok(report.insights.all.waldenBooks >= 1);
    assert.ok(fs.existsSync(cacheFile));

    // Aligned 26-week GitHub-style calendar heatmap (2026-12-14 is Monday => weekday 1)
    const hmAll = report.welcome.all.heatmap26wAligned;
    const hm7d = report.welcome['7d'].heatmap26wAligned;
    assert.equal(hmAll.weeks, 26);
    assert.equal(hmAll.days.length, 26 * 7);
    assert.equal(hmAll.days[0].weekday, 0); // Column starts on Sunday
    const todayCell = hmAll.days.find((d) => d.date === '2026-12-14');
    assert.ok(todayCell);
    assert.equal(todayCell.weekday, 1); // Monday
    assert.equal(todayCell.future, false);
    assert.ok(todayCell.level > 0);
    // Trailing Tue..Sat in final week are marked future
    const futureCount = hmAll.days.filter((d) => d.future).length;
    assert.equal(futureCount, 5);
    // Month labels exist and are non-overlapping
    assert.ok(hmAll.months.length >= 4);
    for (let i = 1; i < hmAll.months.length; i++) {
      assert.ok(hmAll.months[i].col - hmAll.months[i - 1].col >= 3);
    }
    // 7d slice preserves historical activity in heatmap while flagging out-of-range days
    const dec1In7d = hm7d.days.find((d) => d.date === '2026-12-01');
    const dec14In7d = hm7d.days.find((d) => d.date === '2026-12-14');
    assert.ok(dec1In7d && dec1In7d.total > 0);
    assert.equal(dec1In7d.inRange, false);
    assert.equal(dec14In7d.inRange, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('computeBookEquivalent scales dynamically across tiers with a 10-unit cap and uncapped top tier', () => {
  // <= 10 copies of 《小王子》 (25K each)
  const tiny = computeBookEquivalent(100_000);
  assert.equal(tiny.title, '《小王子》');
  assert.equal(tiny.count, 4);
  assert.equal(tiny.displayText, '≈ 4 本《小王子》');
  assert.equal(tiny.nextTitle, '《瓦尔登湖》');

  // Exactly 10.0 stays on current tier
  const atCap = computeBookEquivalent(250_000);
  assert.equal(atCap.title, '《小王子》');
  assert.equal(atCap.count, 10);

  // Exceeding 10 advances to 《瓦尔登湖》
  const nextTier = computeBookEquivalent(260_000);
  assert.equal(nextTier.title, '《瓦尔登湖》');
  assert.equal(nextTier.count, 1.7);

  // 565.5M -> 《永乐大典》 (exceeds 10 * 45M = 450M of 《二十四史》)
  const large = computeBookEquivalent(565_500_000);
  assert.equal(large.title, '《永乐大典》');
  assert.equal(large.unit, '部');
  assert.equal(large.count, 1.5);
  assert.equal(large.displayText, '≈ 1.5 部《永乐大典》');

  // Top tier (维基百科全库) remains fixed and can exceed 10
  const huge = computeBookEquivalent(100_000_000_000);
  assert.equal(huge.title, BOOK_EQUIVALENT_TIERS.at(-1).title);
  assert.equal(huge.isTopTier, true);
  assert.equal(huge.nextTitle, null);
  assert.ok(huge.count > 10);
  assert.equal(huge.displayText, '≈ 18.2 座维基百科全库');
});

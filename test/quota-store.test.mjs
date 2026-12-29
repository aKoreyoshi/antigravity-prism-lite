import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeAgyUsagePayload, normalizeResetTime } from '../src/quota/provider.mjs';
import {
  RendererProxyQuotaProvider,
  buildRendererQuotaProbeExpression,
  normalizeRendererQuotaPayload,
  parseProtoTimestamp,
} from '../src/quota/renderer-proxy-provider.mjs';
import { QuotaStore } from '../src/quota/store.mjs';

const SAMPLE_AGY_USAGE = {
  status: 'SUCCESS',
  command: {
    name: 'usage',
    data: {
      groups: [
        {
          name: 'Gemini Models',
          description: 'Gemini 3.1 Pro, Gemini 3 Flash',
          buckets: [
            {
              id: 'gemini-weekly',
              name: 'Weekly Limit Remaining',
              window: 'weekly',
              remaining_fraction: 0.892,
              reset_time: '2026-12-21T02:27:08Z',
            },
            {
              id: 'gemini-5h',
              name: 'Five Hour Limit Remaining',
              window: '5h',
              remaining_fraction: 1.0,
            },
          ],
        },
        {
          name: 'Claude and GPT models',
          description: 'Claude Sonnet 4.6, GPT-OSS 120B',
          buckets: [
            {
              id: '3p-5h',
              name: 'Five Hour Limit Remaining',
              window: '5h',
              remaining_fraction: 0.76,
              reset_time: '1970-01-01T00:00:00Z',
            },
          ],
        },
      ],
    },
  },
};

test('normalizes agy usage --json payload including omitted and epoch-sentinel reset times', () => {
  const snap = normalizeAgyUsagePayload(SAMPLE_AGY_USAGE, new Date('2026-12-14T10:00:00Z'));
  assert.equal(snap.status, 'ok');
  assert.equal(snap.source, 'agy-cli');
  assert.equal(snap.groups.length, 2);

  const weekly = snap.groups[0].buckets[0];
  assert.equal(weekly.remainingPercent, 89);
  assert.equal(weekly.timerState, 'counting');

  const fiveHour = snap.groups[0].buckets[1];
  assert.equal(fiveHour.resetTime, null);
  assert.equal(fiveHour.timerState, 'idle');

  const sentinel = normalizeResetTime('1970-01-01T00:00:00Z');
  assert.equal(sentinel.resetTime, null);
  assert.equal(sentinel.timerState, 'idle');
});

test('normalizes Obsidian-style renderer-proxy quotaSummary payload into unified format', () => {
  const raw = {
    quotaSummary: {
      groups: [
        {
          id: 'gemini',
          name: 'Gemini Models',
          buckets: [
            {
              id: 'gemini-5h',
              window: '5h',
              remainingFraction: 0.74,
              resetTime: '2026-12-25T18:00:00Z',
            },
            {
              id: 'gemini-weekly',
              window: 'weekly',
              remainingFraction: 0.91,
              resetTime: { seconds: 1798761600, nanos: 0 },
            },
          ],
        },
      ],
    },
  };
  const snap = normalizeRendererQuotaPayload(raw, new Date('2026-12-25T14:00:00Z'));
  assert.equal(snap.status, 'ok');
  assert.equal(snap.source, 'renderer-proxy');
  assert.equal(snap.groups[0].buckets.length, 2);
  assert.equal(snap.groups[0].buckets[0].remainingPercent, 74);
  assert.equal(snap.groups[0].buckets[1].window, 'weekly');
  assert.equal(snap.groups[0].buckets[1].timerState, 'counting');

  // Full (100%) 5h bucket must suppress prospective/stale server resetTime and remain idle
  const full5h = normalizeRendererQuotaPayload({
    quotaSummaryLive: false,
    quotaSummary: {
      groups: [
        {
          displayName: 'Gemini Models',
          buckets: [
            { bucketId: 'gemini-5h', window: '5h', remainingFraction: 1, resetTime: { seconds: 1798564594, nanos: 0 } },
          ],
        },
      ],
    },
    userStatus: {
      cascadeModelConfigData: {
        clientModelConfigs: [
          { label: 'Gemini Neon (High)', quotaInfo: { remainingFraction: 1, resetTime: { seconds: 1798564594, nanos: 0 } } },
        ],
      },
    },
  }, new Date('2026-12-29T12:00:00Z'));
  assert.equal(full5h.groups[0].buckets[0].remainingPercent, 100);
  assert.equal(full5h.groups[0].buckets[0].resetTime, null);
  assert.equal(full5h.groups[0].buckets[0].timerState, 'idle');
});

test('handles Protobuf BigInt resetTime timestamps and JSON-string CDP payloads without throwing', async () => {
  const iso = parseProtoTimestamp({ seconds: 1798192069n, nanos: 0 });
  assert.equal(typeof iso, 'string');
  assert.match(iso, /^2026-12-/);

  const expr = buildRendererQuotaProbeExpression({ forceRefresh: true });
  assert.match(expr, /typeof v === 'bigint'/);

  let receivedForceFlags = [];
  const provider = new RendererProxyQuotaProvider({
    now: () => new Date('2026-12-25T07:20:00Z'),
    invokeRenderer: async (probeSrc) => {
      receivedForceFlags.push(probeSrc.includes('const wantForce = true'));
      // Simulate BigInt-safe JSON string returned across CDP returnByValue
      return JSON.stringify(
        {
          ok: true,
          payload: {
            quotaSummaryLive: false,
            quotaSummary: {
              groups: [
                {
                  displayName: 'Gemini Models',
                  buckets: [
                    { bucketId: 'gemini-weekly', displayName: 'Weekly Limit Remaining', window: 'weekly', remainingFraction: 0.91, resetTime: { seconds: 1798761600, nanos: 0 } },
                    { bucketId: 'gemini-5h', displayName: 'Five Hour Limit Remaining', window: '5h', remainingFraction: 0.71, resetTime: { seconds: 1798190000, nanos: 0 } },
                  ],
                },
              ],
            },
            userStatus: {
              cascadeModelConfigData: {
                clientModelConfigs: [
                  {
                    label: 'Gemini Neon (High)',
                    quotaInfo: { remainingFraction: 0.3454, resetTime: { seconds: Number(1798192069n), nanos: 0 } },
                  },
                ],
              },
            },
          },
        },
      );
    },
  });

  let clock = 1_700_000_000_000;
  const store = new QuotaStore({
    providers: { 'renderer-proxy': provider },
    activeEngine: 'renderer-proxy',
    cooldownMs: 60_000,
    manualCooldownMs: 60_000,
    now: () => clock,
  });

  try {
    // 1. Passive startup refresh does NOT consume user's manual forceRefresh budget
    await store.requestRefresh({ reason: 'cdp_attached', manual: false });
    assert.deepEqual(receivedForceFlags, [false]);
    assert.equal(store.getSnapshot().groups[0].buckets[1].remainingPercent, 35);

    // 2. First manual click 3s later immediately gets forceRefresh: true
    clock += 3_000;
    await store.requestRefresh({ reason: 'manual_click', manual: true });
    assert.deepEqual(receivedForceFlags, [false, true]);

    // 3. Second manual click inside 60s cooldown downgrades to passive read (forceRefresh: false)
    clock += 5_000;
    await store.requestRefresh({ reason: 'manual_click', manual: true });
    assert.deepEqual(receivedForceFlags, [false, true, false]);
  } finally {
    store.dispose();
  }
});

test('QuotaStore enforces 60s cooldown and allows hot-switching between agy-cli and renderer-proxy', async () => {
  let clock = 1_700_000_000_000;
  let cliCalls = 0;
  let proxyCalls = 0;

  const cliProvider = {
    async fetchQuota() {
      cliCalls += 1;
      return normalizeAgyUsagePayload(SAMPLE_AGY_USAGE, new Date(clock));
    },
  };
  const proxyProvider = new RendererProxyQuotaProvider({
    now: () => new Date(clock),
    invokeRenderer: async () => {
      proxyCalls += 1;
      return {
        ok: true,
        payload: {
          quotaSummary: {
            groups: [
              {
                name: 'Gemini Models',
                buckets: [{ id: 'g5h', window: '5h', remainingFraction: 0.82, resetTime: null }],
              },
            ],
          },
        },
      };
    },
  });

  const store = new QuotaStore({
    providers: { 'agy-cli': cliProvider, 'renderer-proxy': proxyProvider },
    activeEngine: 'agy-cli',
    cooldownMs: 60_000,
    manualCooldownMs: 60_000,
    now: () => clock,
  });

  try {
    await store.requestRefresh({ reason: 'first', manual: true });
    assert.equal(cliCalls, 1);
    assert.equal(store.getSnapshot().source, 'agy-cli');

    // Within 60s cooldown -> blocked
    clock += 20_000;
    await store.requestRefresh({ reason: 'spam', manual: true });
    assert.equal(cliCalls, 1);
    assert.ok(store.getCooldownRemainingMs() > 0);

    // Hot switch to renderer-proxy -> immediately allowed
    assert.equal(store.setEngine('renderer-proxy'), true);
    await store.requestRefresh({ reason: 'engine_switch', manual: true });
    assert.equal(proxyCalls, 1);
    assert.equal(store.getSnapshot().source, 'renderer-proxy');
    assert.equal(store.getSnapshot().groups[0].buckets[0].remainingPercent, 82);
  } finally {
    store.dispose();
  }
});

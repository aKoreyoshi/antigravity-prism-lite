#!/usr/bin/env node
/**
 * Ultra-fast (< 10ms) official Antigravity lifecycle hook signal emitter.
 * Triggered on PreInvocation (gated on invocationNum === 0) and Stop.
 * Writes a tiny atomic signal JSON into PLUGIN_DATA and returns {} immediately
 * so the agent execution loop is never blocked.
 */

import fs from 'node:fs';
import { resolveDataFiles } from '../src/shared/paths.mjs';
import { writeJsonAtomicSync } from '../src/shared/state-io.mjs';

function main() {
  let raw = '';
  try {
    raw = fs.readFileSync(0, 'utf8');
  } catch {
    process.stdout.write('{}');
    return;
  }

  let payload = null;
  try {
    payload = raw.trim() ? JSON.parse(raw) : null;
  } catch {
    process.stdout.write('{}');
    return;
  }

  if (!payload || typeof payload !== 'object') {
    process.stdout.write('{}');
    return;
  }

  const eventName = payload.hookEventName;
  let signalEvent = null;

  if (eventName === 'PreInvocation') {
    // Only emit turn_start on the first model invocation of a user turn
    if (Number(payload.invocationNum) === 0) {
      signalEvent = 'turn_start';
    }
  } else if (eventName === 'Stop') {
    signalEvent = 'turn_stop';
  }

  if (signalEvent) {
    try {
      const { hookSignalFile } = resolveDataFiles();
      writeJsonAtomicSync(hookSignalFile, {
        event: signalEvent,
        conversationId: typeof payload.conversationId === 'string' ? payload.conversationId : '',
        transcriptPath: typeof payload.transcriptPath === 'string' ? payload.transcriptPath : '',
        modelName: typeof payload.modelName === 'string' ? payload.modelName : '',
        ts: Date.now(),
      });
    } catch {
      // Fail open so hook never disrupts agent loop
    }
  }

  process.stdout.write('{}');
}

main();

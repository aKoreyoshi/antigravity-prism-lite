/**
 * Pure lexical helpers for --remote-debugging-port=0 argument management.
 * Zero regex backtracking, preserves quoted tokens and all existing user flags.
 */

export const CDP_OPT_IN_SWITCH = '--remote-debugging-port=0';

function findSwitchEndIndex(commandLine, needle) {
  const raw = String(commandLine || '');
  if (!raw) return -1;
  const low = raw.toLowerCase();
  let from = 0;
  while (from <= low.length - needle.length) {
    const idx = low.indexOf(needle, from);
    if (idx < 0) return -1;
    const prev = idx === 0 ? ' ' : low[idx - 1];
    const afterIdx = idx + needle.length;
    const next = afterIdx >= low.length ? ' ' : low[afterIdx];
    const prevOk = prev === ' ' || prev === '\t' || prev === '"' || prev === "'";
    const nextOk = next === '=' || next === ' ' || next === '\t' || next === '"' || next === "'";
    if (prevOk && nextOk) return afterIdx;
    from = idx + needle.length;
  }
  return -1;
}

export function hasRemoteDebuggingPortSwitch(commandLine) {
  return findSwitchEndIndex(commandLine, '--remote-debugging-port') >= 0;
}

export function appendCdpFlagToArguments(rawArgs) {
  const orig = String(rawArgs || '');
  if (hasRemoteDebuggingPortSwitch(orig)) {
    return { args: orig, changed: false };
  }
  const trimmed = orig.trim();
  if (!trimmed) {
    return { args: CDP_OPT_IN_SWITCH, changed: true };
  }
  return { args: `${trimmed} ${CDP_OPT_IN_SWITCH}`, changed: true };
}

export function stripCdpFlagFromArguments(rawArgs) {
  const s = String(rawArgs || '');
  if (!s) return { args: '', changed: false };
  const tokens = [];
  let i = 0;
  let removed = false;

  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i])) i += 1;
    if (i >= s.length) break;
    const start = i;
    let quote = '';
    while (i < s.length) {
      const ch = s[i];
      if (quote) {
        if (ch === '\\' && i + 1 < s.length) i += 2;
        else {
          if (ch === quote) quote = '';
          i += 1;
        }
      } else if (ch === '"' || ch === "'") {
        quote = ch;
        i += 1;
      } else if (/\s/.test(ch)) {
        break;
      } else {
        i += 1;
      }
    }
    const token = s.slice(start, i);
    const unquoted = token.replace(/^["']|["']$/g, '').toLowerCase();
    if (unquoted === CDP_OPT_IN_SWITCH) {
      removed = true;
      continue;
    }
    tokens.push(token);
  }

  return {
    args: removed ? tokens.join(' ') : s,
    changed: removed,
  };
}

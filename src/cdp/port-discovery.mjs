import fs from 'node:fs';
import { resolveDevToolsPortCandidates } from '../shared/paths.mjs';
import { assertLoopbackUrl } from './allowlist.mjs';

const NON_HOST_PROTOCOL_RE = /^(?:devtools:\/\/|(?:data|about|chrome(?:-extension)?|edge|blob|plugin|agy-(?:mcp-app|browser-stream|favicon)):)/i;
const SENSITIVE_QUERY_RE = /([?&](?:token|auth|signature|key|secret|csrf|_workstationAccessToken|_cloudshellAccessToken)=)[^&\s#"']+/gi;

export function redactSensitiveUrl(rawUrl) {
  if (rawUrl === null || rawUrl === undefined) return '';
  return String(rawUrl)
    .replace(/(https?:\/\/)[^/\s:@]+:[^/\s@]+@/gi, '$1***@')
    .replace(SENSITIVE_QUERY_RE, '$1<REDACTED>');
}

export function isEligibleHostTarget(target) {
  if (!target || target.type !== 'page' || !target.webSocketDebuggerUrl) return false;
  const url = String(target.url || '').trim();
  const title = String(target.title || '').trim();
  if (!url) return false;
  if (NON_HOST_PROTOCOL_RE.test(url)) return false;
  if (/^(?:untitled|launchpad)$/i.test(title) || /\/launchpad(?:\.html)?(?:[?#]|$)/i.test(url)) {
    return false;
  }
  return true;
}

/**
 * Discovers local loopback CDP endpoint written by Electron when launched with
 * `--remote-debugging-port=0` (DevToolsActivePort).
 * Fails softly (returns null) when user launches Antigravity without debugging enabled.
 */
export function readDevToolsActivePortFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (lines.length < 2) return null;

    const port = Number(lines[0]);
    const wsPath = lines[1];
    if (!Number.isInteger(port) || port < 1024 || port > 65535) return null;
    if (!wsPath.startsWith('/devtools/')) return null;

    return {
      port,
      wsPath,
      httpBase: assertLoopbackUrl(`http://127.0.0.1:${port}`).replace(/\/+$/, ''),
      browserWsUrl: assertLoopbackUrl(`ws://127.0.0.1:${port}${wsPath}`),
      portFile: filePath,
    };
  } catch {
    return null;
  }
}

export async function discoverLoopbackEndpoint(options = {}) {
  const candidates = options.candidates || resolveDevToolsPortCandidates();
  const fetchImpl = options.fetchImpl || globalThis.fetch;

  for (const filePath of candidates) {
    const info = readDevToolsActivePortFile(filePath);
    if (!info) continue;

    try {
      const listUrl = assertLoopbackUrl(`${info.httpBase}/json/list`);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      try {
        const res = await fetchImpl(listUrl, { signal: controller.signal });
        if (!res.ok) continue;
        const targets = await res.json();
        if (Array.isArray(targets)) {
          return { ...info, targets };
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Stale DevToolsActivePort file from an exited instance; keep scanning
    }
  }

  return null;
}

export function selectMainRendererTarget(targets = []) {
  const pages = targets.filter(isEligibleHostTarget);
  if (pages.length === 0) return null;

  const preferred = pages.find(
    (t) => /antigravity/i.test(String(t.title || '')) || /index\.html/i.test(String(t.url || '')),
  );
  return preferred || pages[0];
}

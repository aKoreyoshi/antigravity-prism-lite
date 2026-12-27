/**
 * Strict CDP security gateway for antigravity-prism-lite.
 * - Permanent method allowlist (minimal visual-only injection set)
 * - Explicit denylist for high-risk domains (Network, Fetch, Debugger, DOM, Storage, etc.)
 * - Loopback-only host enforcement (127.0.0.1 / localhost / ::1)
 */

export const ALLOWED_CDP_METHODS = Object.freeze(new Set([
  'Target.getTargets',
  'Target.attachToTarget',
  'Page.enable',
  'Page.addScriptToEvaluateOnNewDocument',
  'Runtime.enable',
  'Runtime.evaluate',
  'Runtime.addBinding',
]));

export const FORBIDDEN_CDP_PREFIXES = Object.freeze([
  'Network.',
  'Fetch.',
  'Debugger.',
  'DOM.',
  'Storage.',
  'Audits.',
  'Security.',
  'Input.',
  'IndexedDB.',
  'CacheStorage.',
]);

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export function assertAllowedCdpMethod(method) {
  if (typeof method !== 'string' || !method.trim()) {
    throw new Error('CDP method must be a non-empty string');
  }
  for (const prefix of FORBIDDEN_CDP_PREFIXES) {
    if (method.startsWith(prefix)) {
      throw new Error(`Security gate blocked forbidden CDP domain method: ${method}`);
    }
  }
  if (!ALLOWED_CDP_METHODS.has(method)) {
    throw new Error(`Security gate rejected non-allowlisted CDP method: ${method}`);
  }
  return method;
}

export function assertLoopbackUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid loopback URL: ${String(rawUrl)}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'ws:') {
    throw new Error(`Unsupported CDP protocol: ${parsed.protocol}`);
  }
  if (!LOOPBACK_HOSTS.has(parsed.hostname)) {
    throw new Error(`Security gate blocked non-loopback CDP host: ${parsed.hostname}`);
  }
  return parsed.toString();
}

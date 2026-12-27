import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PLUGIN_ROOT = process.env.PLUGIN_ROOT
  ? path.resolve(process.env.PLUGIN_ROOT)
  : path.resolve(__dirname, '..', '..');

export const THEMES_DIR = path.join(PLUGIN_ROOT, 'src', 'themes');
export const HOST_ADAPTER_CSS_PATH = path.join(PLUGIN_ROOT, 'src', 'theme-engine', 'host-adapter.css');
export const HOST_SELECTORS_PATH = path.join(PLUGIN_ROOT, 'src', 'compat', 'host-selectors.mjs');
export const DOM_BUS_RUNTIME_PATH = path.join(PLUGIN_ROOT, 'src', 'runtime', 'dom-bus.js');
export const DOCK_RUNTIME_PATH = path.join(PLUGIN_ROOT, 'src', 'ui', 'dock', 'runtime.js');
export const CAPSULE_RUNTIME_PATH = path.join(PLUGIN_ROOT, 'src', 'ui', 'capsule', 'runtime.js');
export const COMPOSER_DRAFTS_RUNTIME_PATH = path.join(PLUGIN_ROOT, 'src', 'ui', 'composer-drafts', 'runtime.js');
export const CONVERSATION_RUNTIME_PATH = path.join(PLUGIN_ROOT, 'src', 'ui', 'conversation', 'runtime.js');
export const WALLPAPER_RUNTIME_PATH = path.join(PLUGIN_ROOT, 'src', 'ui', 'wallpaper', 'runtime.js');
export const SIDEBAR_REORDER_RUNTIME_PATH = path.join(PLUGIN_ROOT, 'src', 'ui', 'sidebar-reorder', 'runtime.js');
export const WELCOME_RUNTIME_PATH = path.join(PLUGIN_ROOT, 'src', 'ui', 'welcome-card', 'runtime.js');
export const AMBIENT_RUNTIME_PATH = path.join(PLUGIN_ROOT, 'src', 'ui', 'ambient', 'runtime.js');
export const MASCOT_RUNTIME_PATH = path.join(PLUGIN_ROOT, 'src', 'ui', 'mascot', 'runtime.js');

export function resolvePluginDataDir(overrideDir) {
  if (overrideDir) return path.resolve(overrideDir);
  if (process.env.PLUGIN_DATA) return path.resolve(process.env.PLUGIN_DATA);
  return path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'antigravity-prism-lite');
}

export function resolveDataFiles(overrideDir) {
  const dir = resolvePluginDataDir(overrideDir);
  return {
    dataDir: dir,
    settingsFile: path.join(dir, 'settings.json'),
    customCssFile: path.join(dir, 'custom.css'),
    patchedShortcutsFile: path.join(dir, 'patched-shortcuts.json'),
    composerDraftsFile: path.join(dir, 'composer-drafts.json'),
    quotaCacheFile: path.join(dir, 'quota-cache.json'),
    telemetryCacheFile: path.join(dir, 'telemetry-cache.json'),
    hookSignalFile: path.join(dir, 'hook-signal.json'),
  };
}

export function resolvePluginInstallDir() {
  return path.join(os.homedir(), '.gemini', 'config', 'plugins', 'antigravity-prism-lite');
}

/**
 * Read-only log roots written by official Antigravity App and CLI.
 * Strictly excludes credential databases or OAuth directories.
 */
export function resolveReadOnlyLogRoots(customRoots) {
  if (customRoots) return customRoots;
  const geminiRoot = path.join(os.homedir(), '.gemini');
  return {
    appBrainRoot: path.join(geminiRoot, 'antigravity', 'brain'),
    cliRoot: path.join(geminiRoot, 'antigravity-cli'),
  };
}

/**
 * Locate official unmodified `agy` CLI binary:
 * 1. Explicit env PRISM_AGY_BIN
 * 2. PATH lookup
 * 3. Platform default install location (%LOCALAPPDATA%\agy\bin\agy.exe or ~/.local/bin/agy)
 */
export function resolveAgyBinaryPath(env = process.env, platform = process.platform) {
  if (env.PRISM_AGY_BIN && fs.existsSync(env.PRISM_AGY_BIN)) {
    return env.PRISM_AGY_BIN;
  }

  const exeNames = platform === 'win32' ? ['agy.exe', 'agy.cmd', 'agy'] : ['agy'];
  const pathEnv = env.PATH || env.Path || '';
  const pathDirs = pathEnv.split(path.delimiter).filter(Boolean);

  for (const dir of pathDirs) {
    for (const exe of exeNames) {
      const candidate = path.join(dir, exe);
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
  }

  const fallbackCandidates = platform === 'win32'
    ? [
        env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'agy', 'bin', 'agy.exe') : '',
        path.join(os.homedir(), 'AppData', 'Local', 'agy', 'bin', 'agy.exe'),
      ]
    : [
        path.join(os.homedir(), '.local', 'bin', 'agy'),
        '/usr/local/bin/agy',
      ];

  for (const candidate of fallbackCandidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

/**
 * Candidate Electron userData locations where Chromium writes DevToolsActivePort
 * when the user launches Antigravity with --remote-debugging-port=0.
 */
export function resolveDevToolsPortCandidates(env = process.env, platform = process.platform) {
  const candidates = [];
  if (env.PRISM_DEVTOOLS_PORT_FILE) {
    candidates.push(path.resolve(env.PRISM_DEVTOOLS_PORT_FILE));
  }
  if (platform === 'win32') {
    const appData = env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    const localAppData = env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    candidates.push(
      path.join(appData, 'Antigravity', 'DevToolsActivePort'),
      path.join(appData, 'antigravity', 'DevToolsActivePort'),
      path.join(localAppData, 'Antigravity', 'DevToolsActivePort'),
    );
  } else if (platform === 'darwin') {
    const support = path.join(os.homedir(), 'Library', 'Application Support');
    candidates.push(
      path.join(support, 'Antigravity', 'DevToolsActivePort'),
      path.join(support, 'antigravity', 'DevToolsActivePort'),
    );
  } else {
    const cfg = env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
    candidates.push(
      path.join(cfg, 'Antigravity', 'DevToolsActivePort'),
      path.join(cfg, 'antigravity', 'DevToolsActivePort'),
    );
  }
  return [...new Set(candidates)];
}

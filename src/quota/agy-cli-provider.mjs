import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolveAgyBinaryPath } from '../shared/paths.mjs';
import {
  QuotaProvider,
  createDegradedQuotaSnapshot,
  normalizeAgyUsagePayload,
} from './provider.mjs';

const execFileAsync = promisify(execFile);

export class AgyCliProvider extends QuotaProvider {
  constructor(options = {}) {
    super();
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.resolveBinary = options.resolveBinary ?? (() => resolveAgyBinaryPath());
    this.execRunner = options.execRunner ?? execFileAsync;
  }

  async fetchQuota(previousSnapshot = null) {
    const binPath = this.resolveBinary();
    if (!binPath) {
      return createDegradedQuotaSnapshot(
        'cli_missing',
        'AGY_NOT_FOUND',
        '未检测到官方 agy CLI，换肤与本地只读日志统计不受影响。',
        previousSnapshot,
      );
    }

    try {
      const { stdout } = await this.execRunner(binPath, ['usage', '--json'], {
        timeout: this.timeoutMs,
        maxBuffer: 2 * 1024 * 1024,
        windowsHide: true,
      });

      const parsed = JSON.parse(String(stdout || '').trim());
      if (parsed?.status !== 'SUCCESS' || !parsed?.command?.data) {
        return createDegradedQuotaSnapshot(
          'error',
          'AGY_UNEXPECTED_RESPONSE',
          'agy usage --json 返回异常状态，可能当前处于 API Key 模式或未登录。',
          previousSnapshot,
        );
      }

      return normalizeAgyUsagePayload(parsed);
    } catch (err) {
      const msg = String(err?.stderr || err?.message || err);
      const isTimeout = Boolean(err?.killed) || /ETIMEDOUT|timed out/i.test(msg);
      const isAuth = /login|auth|sign in|unauthenticated|api key/i.test(msg);

      return createDegradedQuotaSnapshot(
        isAuth ? 'auth_required' : 'error',
        isTimeout ? 'AGY_TIMEOUT' : isAuth ? 'AGY_AUTH_REQUIRED' : 'AGY_EXEC_ERROR',
        isTimeout
          ? 'agy usage --json 查询超时，已保留上次缓存。'
          : isAuth
            ? 'agy CLI 尚未完成官方账号登录，或当前为个人 API Key 模式。'
            : '执行 agy usage --json 失败，已保留上次缓存。',
        previousSnapshot,
      );
    }
  }
}

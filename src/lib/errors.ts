/**
 * Typed error taxonomy and discriminated-union Result<T, AppError> contract.
 * Ensures zero silent catch blocks and prevents secret/PII leakage in error messages.
 */

export type AppErrorCode =
  | 'OFFLINE_CLOUD_BLOCKED'
  | 'NANO_UNAVAILABLE'
  | 'NANO_DOWNLOADING'
  | 'MODEL_TIMEOUT'
  | 'RATE_LIMITED'
  | 'APP_CHECK_FAILED'
  | 'AI_SCHEMA_INVALID'
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_MIME'
  | 'MAGIC_BYTES_MISMATCH'
  | 'TOKEN_LIMIT_EXCEEDED'
  | 'FIREBASE_NOT_CONFIGURED'
  | 'INVALID_INPUT'
  | 'UNEXPECTED_ERROR';

export interface AppError {
  readonly code: AppErrorCode;
  readonly message: string;
  readonly recoveryHint: string;
  readonly retryable: boolean;
}

export type Result<T, E = AppError> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(data: T): Result<T, never> {
  return { ok: true, data };
}

export function err<E = AppError>(error: E): Result<never, E> {
  return { ok: false, error };
}

export function makeError(
  code: AppErrorCode,
  message: string,
  recoveryHint: string,
  retryable = false,
): AppError {
  return {
    code,
    message: sanitizeErrorText(message),
    recoveryHint,
    retryable,
  };
}

/**
 * Redacts potential API keys, bearer tokens, or emails from error strings
 * before surfacing to UI or telemetry.
 */
export function sanitizeErrorText(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]')
    .slice(0, 320);
}

export function normalizeUnknownError(error: unknown, fallbackHint: string): AppError {
  if (error instanceof Error) {
    const msg = sanitizeErrorText(error.message);
    const lower = msg.toLowerCase();
    if (lower.includes('app check') || lower.includes('appcheck') || lower.includes('403')) {
      return makeError(
        'APP_CHECK_FAILED',
        `Firebase App Check verification failed: ${msg}`,
        'Verify your App Check debug token (dev) or reCAPTCHA site key (prod) in Firebase Console.',
        false,
      );
    }
    if (lower.includes('429') || lower.includes('quota') || lower.includes('rate')) {
      return makeError(
        'RATE_LIMITED',
        `Rate limit or Spark free quota reached: ${msg}`,
        'Wait a moment before retrying, or continue using local deterministic + on-device triage.',
        true,
      );
    }
    if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('aborted')) {
      return makeError(
        'MODEL_TIMEOUT',
        `Inference request timed out: ${msg}`,
        'Retry with shorter sanitized text or check your connection.',
        true,
      );
    }
    if (lower.includes('network') || lower.includes('offline') || lower.includes('fetch')) {
      return makeError(
        'OFFLINE_CLOUD_BLOCKED',
        `Network unavailable for cloud inference: ${msg}`,
        'Reconnect to the internet for Cloud Escalation, or use Offline On-Device / Deterministic Triage.',
        true,
      );
    }
    return makeError('UNEXPECTED_ERROR', msg || 'Unknown runtime error', fallbackHint, true);
  }
  return makeError('UNEXPECTED_ERROR', 'An unexpected non-Error failure occurred.', fallbackHint, true);
}

/**
 * Wraps a promise with a deterministic timeout and optional external AbortSignal.
 */
export async function runWithTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<Result<T, AppError>> {
  const controller = new AbortController();

  const onExternalAbort = (): void => {
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      return err(
        makeError('MODEL_TIMEOUT', 'Operation was cancelled before start.', 'Try running the analysis again.', true),
      );
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  let timerId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timerId = setTimeout(() => {
      controller.abort();
      reject(new Error(`Request timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  const opPromise = operation(controller.signal);
  // Prevent unhandled promise rejection if timeoutPromise settles before opPromise rejects.
  opPromise.catch((lateRejection: unknown) => {
    void lateRejection;
  });

  try {
    const value = await Promise.race([opPromise, timeoutPromise]);
    return ok(value);
  } catch (caught: unknown) {
    return err(
      normalizeUnknownError(
        caught,
        'Ensure your network or on-device model is ready and try again.',
      ),
    );
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

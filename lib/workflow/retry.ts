/**
 * Bounded retry with exponential backoff for flaky external calls
 * (agent-browser inspection, LLM gateway). Pure and dependency-free
 * so it can be unit-tested without mocking timers at call sites.
 */

export type RetryOptions = {
  /** Total attempts including the first one. Default 2. */
  attempts?: number
  /** Delay before the first retry; doubles each retry. Default 500ms. */
  baseDelayMs?: number
  /** Cooperative cancellation — aborts between attempts. */
  signal?: AbortSignal
  /** Return false to fail fast on non-transient errors. Default: always retry. */
  shouldRetry?: (error: unknown) => boolean
  /** Called before each retry so callers can trace/log. */
  onRetry?: (error: unknown, attempt: number) => void
}

const sleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal?.reason instanceof Error ? signal.reason : new Error("Aborted"))
    }
    signal?.addEventListener("abort", onAbort, { once: true })
  })

/** Run `fn`, retrying up to `attempts` total times with exponential backoff. */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const attempts = Math.max(1, options.attempts ?? 2)
  const baseDelayMs = options.baseDelayMs ?? 500
  let lastError: unknown

  for (let attempt = 1; attempt <= attempts; attempt++) {
    options.signal?.throwIfAborted()
    try {
      return await fn()
    } catch (error) {
      lastError = error
      const isLastAttempt = attempt === attempts
      if (isLastAttempt || options.shouldRetry?.(error) === false) {
        throw error
      }
      options.onRetry?.(error, attempt)
      await sleep(baseDelayMs * 2 ** (attempt - 1), options.signal)
    }
  }

  throw lastError
}

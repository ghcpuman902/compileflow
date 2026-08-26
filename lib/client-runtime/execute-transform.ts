/**
 * Isolated Function runner for `transform(input)`.
 *
 * Used by the Formula factory on the server (`run_on_sample`) and by tests.
 * Browser Play must use the Web Worker (`execute-transform-worker.ts`) — this
 * is not a Play fallback.
 */
import { TRANSFORM_TIMEOUT_MS, type TransformRunResult } from "@/lib/factory/transform-contract"
import { wrapTransformSource } from "@/lib/client-runtime/wrap-transform"

const withTimeout = async <T>(
  work: Promise<T>,
  timeoutMs: number,
): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`transform timed out after ${timeoutMs}ms`))
    }, timeoutMs)
  })
  try {
    return await Promise.race([work, timeout])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export const executeTransformIsolated = async (
  source: string,
  input: unknown,
  timeoutMs = TRANSFORM_TIMEOUT_MS,
): Promise<TransformRunResult> => {
  const body = `
${wrapTransformSource(source)}
const __raw = __fn(input);
return Promise.resolve(__raw).then((output) => ({ output, logs: __logs }));
`
  try {
    const runner = new Function("input", body) as (
      input: unknown,
    ) => Promise<{ output: unknown; logs: string[] }>
    const { output, logs } = await withTimeout(runner(input), timeoutMs)
    return { output, logs }
  } catch (error) {
    return {
      output: undefined,
      logs: [],
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

export const stripCodeFences = (raw: string): string => {
  const trimmed = raw.trim()
  const fence = trimmed.match(/^```[a-zA-Z0-9]*\s*\n([\s\S]*?)\n?```$/)
  return fence ? fence[1].trim() : trimmed
}

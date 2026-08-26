/**
 * Browser Play / client `run_on_sample` harness.
 * No server fallback — if Workers are missing, Play fails closed.
 */
import { TRANSFORM_TIMEOUT_MS, type TransformRunResult } from "@/lib/factory/transform-contract"

type WorkerResponse = {
  id: string
  output: unknown
  logs: string[]
  error?: string
}

const workersSupported = (): boolean =>
  typeof window !== "undefined" && typeof Worker !== "undefined"

export const assertWorkersSupported = (): void => {
  if (!workersSupported()) {
    throw new Error(
      "Web Workers are required to play Formula nodes. This browser cannot run factory-born scripts.",
    )
  }
}

export const executeTransformInWorker = async (
  source: string,
  input: unknown,
  timeoutMs = TRANSFORM_TIMEOUT_MS,
): Promise<TransformRunResult> => {
  assertWorkersSupported()

  const worker = new Worker(
    new URL("./transform.worker.ts", import.meta.url),
    { type: "module" },
  )

  const id = `tf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

  return new Promise<TransformRunResult>((resolve) => {
    let settled = false
    const finish = (result: TransformRunResult) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      worker.terminate()
      resolve(result)
    }

    const timer = setTimeout(() => {
      finish({
        output: undefined,
        logs: [],
        error: `transform timed out after ${timeoutMs}ms`,
      })
    }, timeoutMs)

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      if (event.data?.id !== id) return
      finish({
        output: event.data.output,
        logs: event.data.logs ?? [],
        error: event.data.error,
      })
    }

    worker.onerror = (event) => {
      finish({
        output: undefined,
        logs: [],
        error: event.message || "Worker failed",
      })
    }

    worker.postMessage({ id, source, input })
  })
}

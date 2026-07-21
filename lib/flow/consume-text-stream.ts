export type ConsumeTextStreamOptions = {
  signal?: AbortSignal
  onChunk: (text: string) => void
  throttleMs?: number
}

export type ConsumeTextStreamResult =
  | { ok: true; text: string }
  | { ok: false; error: string }

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"))
      return
    }

    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort)
      resolve()
    }, ms)

    const onAbort = () => {
      window.clearTimeout(timer)
      reject(new DOMException("Aborted", "AbortError"))
    }

    signal?.addEventListener("abort", onAbort, { once: true })
  })

export const consumeTextStream = async (
  response: Response,
  { signal, onChunk, throttleMs = 32 }: ConsumeTextStreamOptions,
): Promise<ConsumeTextStreamResult> => {
  if (!response.ok) {
    let error = `Request failed (${response.status})`
    try {
      const payload = (await response.json()) as { error?: string }
      if (payload.error) error = payload.error
    } catch {
      // ignore parse errors
    }
    return { ok: false, error }
  }

  if (!response.body) {
    return { ok: false, error: "Empty response body" }
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let text = ""
  let pendingFlush = false
  let lastFlushAt = 0

  const flush = () => {
    pendingFlush = false
    lastFlushAt = Date.now()
    onChunk(text)
  }

  const scheduleFlush = () => {
    if (pendingFlush) return
    pendingFlush = true

    const elapsed = Date.now() - lastFlushAt
    const delay = Math.max(0, throttleMs - elapsed)

    void wait(delay, signal)
      .then(flush)
      .catch(() => {
        pendingFlush = false
      })
  }

  try {
    while (true) {
      if (signal?.aborted) {
        await reader.cancel()
        return { ok: false, error: "Aborted" }
      }

      const { done, value } = await reader.read()
      if (done) break

      text += decoder.decode(value, { stream: true })
      scheduleFlush()
    }

    text += decoder.decode()
    flush()
    return { ok: true, text }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return { ok: false, error: "Aborted" }
    }
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    }
  } finally {
    reader.releaseLock()
  }
}

/**
 * NDJSON streaming response helper for long-running pipeline routes.
 * Each emitted event is one JSON line; the terminal event carries the result
 * or error so the response stays self-describing.
 */

export function ndjsonResponse<TEvent>(
  run: (emit: (event: TEvent) => void) => Promise<void>,
): Response {
  const encoder = new TextEncoder()

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false
      const emit = (event: TEvent) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
        } catch {
          // Client disconnected mid-stream; stop emitting.
          closed = true
        }
      }

      try {
        await run(emit)
      } finally {
        if (!closed) {
          closed = true
          try {
            controller.close()
          } catch {
            // already errored/cancelled
          }
        }
      }
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  })
}

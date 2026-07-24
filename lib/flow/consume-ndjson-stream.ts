/**
 * Client-side NDJSON stream consumer: parses one JSON event per line from a
 * fetch Response body.
 */
export async function consumeNdjsonStream<TEvent>(
  response: Response,
  onEvent: (event: TEvent) => void,
): Promise<void> {
  const reader = response.body?.getReader()
  if (!reader) throw new Error("Response has no readable body")

  const decoder = new TextDecoder()
  let buffer = ""

  const emitLine = (line: string) => {
    const trimmed = line.trim()
    if (!trimmed) return
    try {
      onEvent(JSON.parse(trimmed) as TEvent)
    } catch {
      // Skip malformed lines rather than aborting the whole stream.
    }
  }

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    let newlineIndex = buffer.indexOf("\n")
    while (newlineIndex >= 0) {
      emitLine(buffer.slice(0, newlineIndex))
      buffer = buffer.slice(newlineIndex + 1)
      newlineIndex = buffer.indexOf("\n")
    }
  }

  emitLine(buffer)
}

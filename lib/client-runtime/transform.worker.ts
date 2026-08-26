/// <reference lib="webworker" />

import { wrapTransformSource } from "@/lib/client-runtime/wrap-transform"

type WorkerRequest = {
  id: string
  source: string
  input: unknown
}

type WorkerResponse = {
  id: string
  output: unknown
  logs: string[]
  error?: string
}

const shadowNetwork = () => {
  const deny = () => {
    throw new Error("network disabled")
  }
  try {
    self.fetch = deny as typeof fetch
  } catch {
    // ignore if the binding is not writable
  }
  try {
    ;(self as unknown as { XMLHttpRequest?: unknown }).XMLHttpRequest = undefined
    ;(self as unknown as { WebSocket?: unknown }).WebSocket = undefined
    ;(self as unknown as { indexedDB?: unknown }).indexedDB = undefined
    self.importScripts = deny as typeof importScripts
  } catch {
    // ignore
  }
}

shadowNetwork()

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, source, input } = event.data
  const reply = (payload: Omit<WorkerResponse, "id">) => {
    const message: WorkerResponse = { id, ...payload }
    self.postMessage(message)
  }

  try {
    const body = `
${wrapTransformSource(source)}
const __raw = __fn(__input);
return Promise.resolve(__raw).then((output) => ({ output, logs: __logs }));
`
    const runner = new Function("__input", body) as (
      input: unknown,
    ) => Promise<{ output: unknown; logs: string[] }>
    void runner(input)
      .then(({ output, logs }) => reply({ output, logs }))
      .catch((error: unknown) => {
        reply({
          output: undefined,
          logs: [],
          error: error instanceof Error ? error.message : String(error),
        })
      })
  } catch (error) {
    reply({
      output: undefined,
      logs: [],
      error: error instanceof Error ? error.message : String(error),
    })
  }
}

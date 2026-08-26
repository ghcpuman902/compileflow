/**
 * Typed tools for the Formula factory ToolLoopAgent.
 * Freeze writes nothing to the server tool cache — the client stores source
 * on the node (IndexedDB workspace).
 */
import { tool } from "ai"
import { z } from "zod"

import { executeTransformIsolated, stripCodeFences } from "@/lib/client-runtime/execute-transform"
import { TRANSFORM_CONTRACT } from "@/lib/factory/transform-contract"
import type { TransformFactorySession } from "@/lib/factory/transform-session"

const previewValue = (value: unknown, max = 4000): string => {
  try {
    const text = typeof value === "string" ? value : JSON.stringify(value, null, 2)
    return text.length > max ? `${text.slice(0, max)}…` : text
  } catch {
    return String(value)
  }
}

export const createTransformFactoryTools = (session: TransformFactorySession) => ({
  get_sample: tool({
    description:
      "Read the wired upstream canvas output that this formula must transform. Call this first.",
    inputSchema: z.object({}),
    execute: async () => {
      session.onProgress?.({ step: "sample", detail: "Reading wired upstream sample" })
      return {
        ok: true as const,
        contract: TRANSFORM_CONTRACT,
        intent: session.intent,
        samplePreview: previewValue(session.sample),
        sampleType: session.sample === null ? "null" : typeof session.sample,
      }
    },
  }),

  write_transform: tool({
    description:
      "Submit or replace the JS source that implements transform(input). Does not run the sample by itself.",
    inputSchema: z.object({
      source: z
        .string()
        .min(12)
        .describe("Full source defining transform(input). Prefer a plain JS function."),
    }),
    execute: async ({ source }) => {
      session.source = stripCodeFences(source)
      session.frozen = false
      session.sampleRanOk = false
      session.lastRun = null
      session.onProgress?.({
        step: "write",
        detail: `Wrote ${session.source.length} bytes`,
      })
      return {
        ok: true as const,
        bytes: session.source.length,
        hint: "Call run_on_sample next.",
      }
    },
  }),

  run_on_sample: tool({
    description:
      "Execute the current transform against the wired sample using the same wrap/timeout as Play.",
    inputSchema: z.object({}),
    execute: async () => {
      if (!session.source) {
        return { ok: false as const, error: "No source — call write_transform first." }
      }
      session.onProgress?.({ step: "test", detail: "Running transform on sample" })
      const result = await executeTransformIsolated(session.source, session.sample)
      session.lastRun = result
      session.sampleRanOk = !result.error
      return {
        ok: session.sampleRanOk,
        outputPreview: previewValue(result.output),
        logs: result.logs.slice(0, 20),
        error: result.error,
      }
    },
  }),

  freeze_transform: tool({
    description:
      "Freeze the current transform after run_on_sample succeeds. The client stores the source on the node — nothing is cached on the server.",
    inputSchema: z.object({}),
    execute: async () => {
      if (!session.source) {
        return { ok: false as const, error: "Missing source" }
      }
      if (!session.sampleRanOk) {
        return {
          ok: false as const,
          error: "Sample run has not succeeded — fix via write_transform + run_on_sample",
        }
      }
      session.frozen = true
      session.onProgress?.({ step: "freeze", detail: "Frozen onto the node (no server cache)" })
      return {
        ok: true as const,
        sourceBytes: session.source.length,
        outputPreview: previewValue(session.lastRun?.output),
      }
    },
  }),
})

export type TransformFactoryTools = ReturnType<typeof createTransformFactoryTools>

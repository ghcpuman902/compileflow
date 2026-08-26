import type { Diagnostic } from "@/lib/engine/types/diagnostics"
import type { TypedValue } from "@/lib/engine/types/typed-value"

export type NodeRunRecord = {
  nodeId: string
  kind: string
  ok: boolean
  durationMs: number
  outputs: Record<string, TypedValue>
  diagnostics: Diagnostic[]
}

export type WorkflowRunResult = {
  ok: boolean
  order: string[]
  nodes: NodeRunRecord[]
  diagnostics: Diagnostic[]
  durationMs: number
}

export type ExecuteOptions = {
  /** Stop after these node ids (inclusive). */
  stopAt?: string[]
  /** Only run these entry nodes and their dependents. */
  entryNodeIds?: string[]
}

export type RunCommonWorkflowResult = {
  ok: boolean
  summary: string
  diagnostics: Array<{ severity: string; code: string; message: string }>
  outputs?: Record<string, unknown>
}

export const summarizeWorkflowRun = (
  result: WorkflowRunResult,
  sinkNodeId: string,
): RunCommonWorkflowResult => {
  const sink = result.nodes.find((n) => n.nodeId === sinkNodeId)
  const diagnostics = [
    ...result.diagnostics,
    ...(sink?.diagnostics ?? []),
  ].map((d) => ({
    severity: d.severity,
    code: d.code,
    message: d.message,
  }))

  const outputs: Record<string, unknown> = {}
  if (sink) {
    for (const [key, tv] of Object.entries(sink.outputs)) {
      outputs[key] = tv.value
    }
  }

  const summary = sink
    ? sink.ok
      ? `ok · ${Object.keys(sink.outputs).join(", ") || "no outputs"} · ${Math.round(sink.durationMs)}ms`
      : `error · ${diagnostics.find((d) => d.severity === "error")?.message ?? "failed"}`
    : result.ok
      ? "ok"
      : "failed"

  return {
    ok: result.ok && (sink?.ok ?? false),
    summary,
    diagnostics,
    outputs,
  }
}

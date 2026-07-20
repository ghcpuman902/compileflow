"use server"

import { ensureEngineBootstrapped } from "@/lib/engine/bootstrap"
import { executeWorkflow } from "@/lib/engine/executor/executor"
import type { WorkflowGraph } from "@/lib/engine/graph/ir"

export type RunCommonWorkflowInput = {
  graph: WorkflowGraph
  sinkNodeId: string
}

export type RunCommonWorkflowResult = {
  ok: boolean
  summary: string
  diagnostics: Array<{ severity: string; code: string; message: string }>
  outputs?: Record<string, unknown>
}

export const runCommonWorkflowAction = async (
  input: RunCommonWorkflowInput,
): Promise<RunCommonWorkflowResult> => {
  ensureEngineBootstrapped()
  const result = await executeWorkflow(input.graph, {
    stopAt: [input.sinkNodeId],
  })

  const sink = result.nodes.find((n) => n.nodeId === input.sinkNodeId)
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

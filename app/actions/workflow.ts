"use server"

import { ensureEngineBootstrapped } from "@/lib/engine/bootstrap"
import { executeWorkflow } from "@/lib/engine/executor/executor"
import {
  summarizeWorkflowRun,
  type RunCommonWorkflowResult,
} from "@/lib/engine/executor/types"
import type { WorkflowGraph } from "@/lib/engine/graph/ir"

export type RunCommonWorkflowInput = {
  graph: WorkflowGraph
  sinkNodeId: string
}

export type { RunCommonWorkflowResult }

export const runCommonWorkflowAction = async (
  input: RunCommonWorkflowInput,
): Promise<RunCommonWorkflowResult> => {
  ensureEngineBootstrapped()
  const result = await executeWorkflow(input.graph, {
    stopAt: [input.sinkNodeId],
  })
  return summarizeWorkflowRun(result, input.sinkNodeId)
}

/**
 * Browser workflow executor — registers isomorphic nodes only (no server HTML parser).
 */
import { ensureClientEngineBootstrapped } from "@/lib/engine/bootstrap-client"
import { runWorkflowGraph } from "@/lib/engine/executor/run-graph"
import {
  summarizeWorkflowRun,
  type ExecuteOptions,
  type RunCommonWorkflowResult,
} from "@/lib/engine/executor/types"
import type { WorkflowGraph } from "@/lib/engine/graph/ir"

export const executeClientWorkflow = async (
  graph: WorkflowGraph,
  sinkNodeId: string,
  options: ExecuteOptions = {},
): Promise<RunCommonWorkflowResult> => {
  ensureClientEngineBootstrapped()
  const result = await runWorkflowGraph(graph, {
    ...options,
    stopAt: options.stopAt ?? [sinkNodeId],
  })
  return summarizeWorkflowRun(result, sinkNodeId)
}

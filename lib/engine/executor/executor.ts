/**
 * Server workflow executor — registers jsdom-capable builtins, then runs the graph.
 */
import type { WorkflowGraph } from "@/lib/engine/graph/ir"
import { ensureEngineBootstrapped } from "@/lib/engine/bootstrap"
import { runWorkflowGraph } from "@/lib/engine/executor/run-graph"
import type { ExecuteOptions, WorkflowRunResult } from "@/lib/engine/executor/types"

export type {
  ExecuteOptions,
  NodeRunRecord,
  WorkflowRunResult,
} from "@/lib/engine/executor/types"

export const executeWorkflow = async (
  graph: WorkflowGraph,
  options: ExecuteOptions = {},
): Promise<WorkflowRunResult> => {
  ensureEngineBootstrapped()
  return runWorkflowGraph(graph, options)
}

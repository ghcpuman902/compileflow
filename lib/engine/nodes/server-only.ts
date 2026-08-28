/**
 * Engine kinds that cannot run in the browser (linkedom / server-only modules).
 */
import type { WorkflowGraph } from "@/lib/engine/graph/ir"

export const SERVER_ONLY_ENGINE_KINDS = new Set(["html-to-markdown"])

export const isClientSafeEngineKind = (kind: string): boolean =>
  !SERVER_ONLY_ENGINE_KINDS.has(kind)

export const graphNeedsServer = (graph: WorkflowGraph): boolean =>
  graph.nodes.some((node) => SERVER_ONLY_ENGINE_KINDS.has(node.kind))

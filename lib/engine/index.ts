/**
 * Public engine API.
 */
export { ensureEngineBootstrapped } from "@/lib/engine/bootstrap"
export { ensureClientEngineBootstrapped } from "@/lib/engine/bootstrap-client"
export {
  SEMANTIC_TYPES,
  SOCKET_COLORS,
  SEMANTIC_TYPE_LABELS,
  type SemanticTypeId,
} from "@/lib/engine/types/data-types"
export {
  socketType,
  socketTypeKey,
  socketLabel,
  socketColor,
  socketTypesEqual,
  type SocketType,
  type PortSpec,
  type Cardinality,
} from "@/lib/engine/types/sockets"
export {
  typedValue,
  validateTypedValue,
  type TypedValue,
  type ConversionDefinition,
} from "@/lib/engine/types/typed-value"
export type { Diagnostic, DiagnosticSeverity } from "@/lib/engine/types/diagnostics"
export {
  registerConversion,
  getConversion,
  canConnectSockets,
  convertValue,
  listConversions,
} from "@/lib/engine/conversions/registry"
export {
  registerNode,
  getNodeDefinition,
  listNodeDefinitions,
  type NodeDefinition,
} from "@/lib/engine/nodes/registry"
export type { WorkflowGraph, WorkflowNode, WorkflowEdge } from "@/lib/engine/graph/ir"
export { validateWorkflow } from "@/lib/engine/graph/validate"
export { toposort } from "@/lib/engine/graph/toposort"
export {
  executeWorkflow,
  type WorkflowRunResult,
  type NodeRunRecord,
  type ExecuteOptions,
} from "@/lib/engine/executor/executor"

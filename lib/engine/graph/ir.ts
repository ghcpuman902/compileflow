/**
 * Typed workflow IR — UI-independent graph representation.
 */
import type { SocketType } from "@/lib/engine/types/sockets"

export type WorkflowNode = {
  id: string
  kind: string
  config?: Record<string, unknown>
  /** Optional inline constant outputs for source nodes (e.g. text input). */
  constants?: Record<string, unknown>
}

export type WorkflowEdge = {
  id: string
  source: string
  sourceHandle: string
  target: string
  targetHandle: string
}

export type WorkflowGraph = {
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
}

export type PortBinding = {
  nodeId: string
  handle: string
  type: SocketType
}

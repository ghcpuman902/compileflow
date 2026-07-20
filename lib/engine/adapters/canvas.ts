/**
 * Canvas ↔ engine adapter for deterministic common-node subgraphs.
 */
import type { Edge, Node } from "@xyflow/react"

import { ensureClientEngineBootstrapped } from "@/lib/engine/bootstrap-client"
import { getNodeDefinition } from "@/lib/engine/nodes/registry"
import type { WorkflowGraph, WorkflowNode, WorkflowEdge } from "@/lib/engine/graph/ir"
import type { CommonNodeData, FlowNodeData } from "@/lib/flow/canvas-types"

export const isCommonCanvasNode = (
  node: Node,
): node is Node & { data: CommonNodeData } =>
  node.type === "common" &&
  !!node.data &&
  (node.data as FlowNodeData).kind === "common"

export const compileCommonSubgraph = (
  nodes: Node[],
  edges: Edge[],
  /** Include only these node ids and their upstream common ancestors. */
  sinkIds?: string[],
): WorkflowGraph => {
  ensureClientEngineBootstrapped()

  const commonNodes = nodes.filter(isCommonCanvasNode)
  const commonIds = new Set(commonNodes.map((n) => n.id))

  let included = new Set(commonIds)
  if (sinkIds?.length) {
    included = new Set(sinkIds.filter((id) => commonIds.has(id)))
    let changed = true
    while (changed) {
      changed = false
      for (const edge of edges) {
        if (
          included.has(edge.target) &&
          commonIds.has(edge.source) &&
          !included.has(edge.source)
        ) {
          included.add(edge.source)
          changed = true
        }
      }
    }
  }

  const workflowNodes: WorkflowNode[] = commonNodes
    .filter((n) => included.has(n.id))
    .map((n) => {
      const data = n.data as CommonNodeData
      return {
        id: n.id,
        kind: data.engineKind,
        config: { ...(data.config ?? {}) },
        constants: data.constants,
      }
    })

  const workflowEdges: WorkflowEdge[] = edges
    .filter(
      (e) =>
        included.has(e.source) &&
        included.has(e.target) &&
        commonIds.has(e.source) &&
        commonIds.has(e.target),
    )
    .map((e) => ({
      id: e.id,
      source: e.source,
      sourceHandle: e.sourceHandle ?? "out",
      target: e.target,
      targetHandle: e.targetHandle ?? "in",
    }))

  return { nodes: workflowNodes, edges: workflowEdges }
}

/** Resolve output socket type for a canvas node handle (common nodes only). */
export const getCommonPortType = (
  engineKind: string,
  handle: string,
  direction: "input" | "output",
) => {
  ensureClientEngineBootstrapped()
  const def = getNodeDefinition(engineKind)
  if (!def) return null
  const ports = direction === "input" ? def.inputs : def.outputs
  return ports.find((p) => p.id === handle)?.type ?? null
}

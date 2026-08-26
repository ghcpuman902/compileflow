/**
 * Canvas ↔ engine adapter for deterministic common-node subgraphs.
 * Bridges legacy Text / LLM / Spider outputs into synthetic text-input nodes
 * so wired graphs execute without missing_upstream.
 */
import type { Edge, Node } from "@xyflow/react"

import { ensureClientEngineBootstrapped } from "@/lib/engine/bootstrap-client"
import { getNodeDefinition } from "@/lib/engine/nodes/registry"
import type {
  WorkflowGraph,
  WorkflowNode,
  WorkflowEdge,
} from "@/lib/engine/graph/ir"
import type { CommonNodeData, FlowNodeData } from "@/lib/flow/canvas-types"
import { resolveNodeOutputText } from "@/lib/flow/node-output-text"
import { canConnectSockets } from "@/lib/engine/conversions/registry"
import { socketType } from "@/lib/engine/types/sockets"

export const isCommonCanvasNode = (
  node: Node,
): node is Node & { data: CommonNodeData } =>
  node.type === "common" &&
  !!node.data &&
  (node.data as FlowNodeData).kind === "common"

const TEXT_SOCKET = socketType("text")

const resolveLegacyBridgeHandle = (
  engineKind: string,
  preferredHandle: string,
): string | null => {
  const def = getNodeDefinition(engineKind)
  if (!def) return null
  const preferred = def.inputs.find((p) => p.id === preferredHandle)
  if (preferred && canConnectSockets(TEXT_SOCKET, preferred.type)) {
    return preferred.id
  }
  for (const port of def.inputs) {
    if (canConnectSockets(TEXT_SOCKET, port.type)) return port.id
  }
  return null
}

export const compileCommonSubgraph = (
  nodes: Node[],
  edges: Edge[],
  /** Include only these node ids and their upstream common ancestors. */
  sinkIds?: string[],
): WorkflowGraph => {
  ensureClientEngineBootstrapped()

  const commonNodes = nodes.filter(isCommonCanvasNode)
  const commonIds = new Set(commonNodes.map((n) => n.id))
  const nodeById = new Map(nodes.map((n) => [n.id, n]))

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

  // Bridge legacy upstream (url / llm / spider) → common sinks as synthetic text-input
  for (const edge of edges) {
    if (!included.has(edge.target) || !commonIds.has(edge.target)) continue
    if (commonIds.has(edge.source)) continue

    const sourceNode = nodeById.get(edge.source)
    const targetNode = nodeById.get(edge.target)
    if (!sourceNode || !targetNode || !isCommonCanvasNode(targetNode)) continue

    const legacyTypes = new Set(["url", "llm", "spider", "formula"])
    if (!sourceNode.type || !legacyTypes.has(sourceNode.type)) continue

    const text = resolveNodeOutputText(
      sourceNode.type,
      sourceNode.data as FlowNodeData,
      edge.sourceHandle,
    )

    const targetHandle =
      resolveLegacyBridgeHandle(
        targetNode.data.engineKind,
        edge.targetHandle ?? "in",
      ) ?? edge.targetHandle ?? "in"

    const bridgeId = `__bridge_${edge.source}_${edge.id}`
    workflowNodes.push({
      id: bridgeId,
      kind: "text-input",
      config: { text },
    })
    workflowEdges.push({
      id: `bridge-${edge.id}`,
      source: bridgeId,
      sourceHandle: "text",
      target: edge.target,
      targetHandle,
    })
  }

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

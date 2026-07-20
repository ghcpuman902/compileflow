/**
 * Blender-style connection policy:
 * - Legacy node pairs keep their allowlist (product constraints).
 * - Common↔common edges use exact match OR registered direct conversion.
 * - Common↔legacy treats legacy sockets as text (morph when convertible).
 */
import type { Connection, Node } from "@xyflow/react"

import type { FlowNodeKind, CommonNodeData, FlowNodeData } from "@/lib/flow/canvas-types"
import {
  COLLECTION_FORMATS,
  DOC_FORMATS,
} from "@/lib/workflow/content-types"
import { spiderOutputHandleId } from "@/lib/workflow/spider-output"
import { ensureClientEngineBootstrapped } from "@/lib/engine/bootstrap-client"
import { canConnectSockets } from "@/lib/engine/conversions/registry"
import { getNodeDefinition } from "@/lib/engine/nodes/registry"
import { socketType, type SocketType } from "@/lib/engine/types/sockets"

type AllowedEdge = {
  sourceType: string
  sourceHandle: string
  targetType: string
  targetHandle: string
}

const spiderOutputHandles = [
  "out",
  ...COLLECTION_FORMATS.map(spiderOutputHandleId),
  ...DOC_FORMATS.map(spiderOutputHandleId),
]

const spiderToTarget = (
  targetType: FlowNodeKind,
  targetHandle = "in",
): AllowedEdge[] =>
  spiderOutputHandles.map((sourceHandle) => ({
    sourceType: "spider",
    sourceHandle,
    targetType,
    targetHandle,
  }))

const LEGACY_EDGES: AllowedEdge[] = [
  {
    sourceType: "url",
    sourceHandle: "out",
    targetType: "discover-factory",
    targetHandle: "in",
  },
  {
    sourceType: "url",
    sourceHandle: "out",
    targetType: "spider",
    targetHandle: "in",
  },
  {
    sourceType: "url",
    sourceHandle: "out",
    targetType: "preview",
    targetHandle: "in",
  },
  {
    sourceType: "url",
    sourceHandle: "out",
    targetType: "llm",
    targetHandle: "in",
  },
  ...spiderToTarget("llm"),
  {
    sourceType: "llm",
    sourceHandle: "out",
    targetType: "llm",
    targetHandle: "in",
  },
  ...spiderToTarget("preview"),
  {
    sourceType: "llm",
    sourceHandle: "out",
    targetType: "preview",
    targetHandle: "in",
  },
]

const TEXT_SOCKET: SocketType = socketType("text")

const getCommonEngineKind = (node: Node): string | null => {
  if (node.type !== "common") return null
  const data = node.data as FlowNodeData
  if (data?.kind !== "common") return null
  return (data as CommonNodeData).engineKind
}

const resolvePortType = (
  node: Node,
  handle: string,
  direction: "output" | "input",
): SocketType | null => {
  ensureClientEngineBootstrapped()

  if (node.type === "common") {
    const engineKind = getCommonEngineKind(node)
    if (!engineKind) return null
    const def = getNodeDefinition(engineKind)
    if (!def) return null
    const ports = direction === "output" ? def.outputs : def.inputs
    return ports.find((p) => p.id === handle)?.type ?? null
  }

  // Legacy sockets behave as text for conversion purposes
  if (direction === "output") {
    if (node.type === "url" && handle === "out") return TEXT_SOCKET
    if (node.type === "llm" && handle === "out") return TEXT_SOCKET
    if (node.type === "spider") return TEXT_SOCKET
  }
  if (direction === "input") {
    if (
      (node.type === "preview" ||
        node.type === "llm" ||
        node.type === "discover-factory" ||
        node.type === "spider") &&
      handle === "in"
    ) {
      return TEXT_SOCKET
    }
  }
  return null
}

export const isAllowedConnection = (
  connection: Connection,
  nodes: Node[],
): boolean => {
  const source = nodes.find((node) => node.id === connection.source)
  const target = nodes.find((node) => node.id === connection.target)
  if (!source?.type || !target?.type) return false

  const sourceHandle = connection.sourceHandle ?? "out"
  const targetHandle = connection.targetHandle ?? "in"

  // Both common → typed sockets + registered conversion
  if (source.type === "common" && target.type === "common") {
    const from = resolvePortType(source, sourceHandle, "output")
    const to = resolvePortType(target, targetHandle, "input")
    if (!from || !to) return false
    return canConnectSockets(from, to)
  }

  // Common → legacy (preview/llm/spider/discover): require conversion to text
  if (source.type === "common" && target.type !== "common") {
    const from = resolvePortType(source, sourceHandle, "output")
    const to = resolvePortType(target, targetHandle, "input")
    if (!from || !to) return false
    return canConnectSockets(from, to)
  }

  // Legacy → common: text (or url lines) into typed input when convertible
  if (source.type !== "common" && target.type === "common") {
    const from = resolvePortType(source, sourceHandle, "output")
    const to = resolvePortType(target, targetHandle, "input")
    if (!from || !to) return false
    return canConnectSockets(from, to)
  }

  return LEGACY_EDGES.some(
    (rule) =>
      rule.sourceType === source.type &&
      rule.targetType === target.type &&
      rule.sourceHandle === sourceHandle &&
      rule.targetHandle === targetHandle,
  )
}

export const getConnectableTargetKinds = (
  sourceNodeId: string,
  sourceHandle: string | null,
  nodes: Node[],
): FlowNodeKind[] => {
  ensureClientEngineBootstrapped()
  const source = nodes.find((node) => node.id === sourceNodeId)
  if (!source?.type) return []

  const handle = sourceHandle ?? "out"
  const kinds = new Set<FlowNodeKind>()

  for (const rule of LEGACY_EDGES) {
    if (rule.sourceType === source.type && rule.sourceHandle === handle) {
      kinds.add(rule.targetType as FlowNodeKind)
    }
  }

  // Common nodes can connect to any common/preview/llm if conversion allows
  if (source.type === "common") {
    kinds.add("common")
    kinds.add("preview")
    kinds.add("llm")
  }

  // Text/url/spider/llm can feed common nodes when convertible
  if (
    source.type === "url" ||
    source.type === "llm" ||
    source.type === "spider"
  ) {
    kinds.add("common")
  }

  return [...kinds]
}

export const findEdgeToTargetHandle = (
  edges: { id: string; target: string; targetHandle?: string | null }[],
  targetId: string,
  targetHandle?: string | null,
) =>
  edges.find(
    (edge) =>
      edge.target === targetId &&
      (edge.targetHandle ?? null) === (targetHandle ?? null),
  )

/** Engine kinds shown in the Add Node menu as first-class transforms. */
export const ADDABLE_COMMON_KINDS = [
  "text-input",
  "split-lines",
  "parse-urls",
  "normalize-text",
  "html-to-markdown",
  "clean-markdown",
  "parse-json",
  "stringify-json",
  "csv-to-records",
  "records-to-csv",
  "validate-records",
  "select-fields",
  "json-to-records",
  "join-lines",
  "dedupe-list",
] as const

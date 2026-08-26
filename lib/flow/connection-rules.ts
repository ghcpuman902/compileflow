/**
 * Blender-style connection policy with concrete socket-aware candidates.
 * - Legacy pairs keep their allowlist.
 * - Common↔common: exact match OR registered direct conversion.
 * - Preview accepts any common output (universal sink).
 * - LLM / other legacy inputs still require conversion to text.
 */
import type { Connection, Node } from "@xyflow/react"

import type {
  FlowNodeKind,
  CommonNodeData,
  FlowNodeData,
} from "@/lib/flow/canvas-types"
import {
  COLLECTION_FORMATS,
  DOC_FORMATS,
} from "@/lib/workflow/content-types"
import { spiderOutputHandleId } from "@/lib/workflow/spider-output"
import { ensureClientEngineBootstrapped } from "@/lib/engine/bootstrap-client"
import { canConnectSockets } from "@/lib/engine/conversions/registry"
import {
  getNodeDefinition,
  listNodeDefinitions,
} from "@/lib/engine/nodes/registry"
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
  {
    sourceType: "url",
    sourceHandle: "out",
    targetType: "formula",
    targetHandle: "in",
  },
  {
    sourceType: "llm",
    sourceHandle: "out",
    targetType: "formula",
    targetHandle: "in",
  },
  {
    sourceType: "formula",
    sourceHandle: "out",
    targetType: "formula",
    targetHandle: "in",
  },
  {
    sourceType: "formula",
    sourceHandle: "out",
    targetType: "preview",
    targetHandle: "in",
  },
  {
    sourceType: "formula",
    sourceHandle: "out",
    targetType: "llm",
    targetHandle: "in",
  },
  ...spiderToTarget("formula"),
]

const TEXT_SOCKET: SocketType = socketType("text")

/** Engine kinds shown as first-class transforms. */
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

export type AddableCommonKind = (typeof ADDABLE_COMMON_KINDS)[number]

/** Concrete candidate for Add & Connect menus. */
export type ConnectionCandidate = {
  id: string
  /** Canvas node type to create. */
  canvasKind: FlowNodeKind
  /** Engine kind when canvasKind === "common". */
  engineKind?: string
  label: string
  description?: string
  category?: string
  color?: string
  /** Handle on the newly created node. */
  newNodeHandle: string
  /** Direction of the pending wire relative to the new node. */
  wireDirection: "into-new" | "from-new"
}

const getCommonEngineKind = (node: Node): string | null => {
  if (node.type !== "common") return null
  const data = node.data as FlowNodeData
  if (data?.kind !== "common") return null
  return (data as CommonNodeData).engineKind
}

export const resolvePortType = (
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

  if (direction === "output") {
    if (node.type === "url" && handle === "out") return TEXT_SOCKET
    if (node.type === "llm" && handle === "out") return TEXT_SOCKET
    if (node.type === "formula" && handle === "out") return TEXT_SOCKET
    if (node.type === "spider") return TEXT_SOCKET
  }
  if (direction === "input") {
    if (
      (node.type === "preview" ||
        node.type === "llm" ||
        node.type === "discover-factory" ||
        node.type === "spider" ||
        node.type === "formula") &&
      handle === "in"
    ) {
      return TEXT_SOCKET
    }
  }
  return null
}

const resolveEnginePortType = (
  engineKind: string,
  handle: string,
  direction: "output" | "input",
): SocketType | null => {
  ensureClientEngineBootstrapped()
  const def = getNodeDefinition(engineKind)
  if (!def) return null
  const ports = direction === "output" ? def.outputs : def.inputs
  return ports.find((p) => p.id === handle)?.type ?? null
}

/** Preview is a universal sink for typed common outputs. */
const canConnectToPreview = (
  from: SocketType | null,
  sourceIsCommon: boolean,
): boolean => {
  if (!from) return false
  if (sourceIsCommon) return true
  return canConnectSockets(from, TEXT_SOCKET)
}

const canConnectToLegacyTextSink = (from: SocketType | null): boolean => {
  if (!from) return false
  return canConnectSockets(from, TEXT_SOCKET)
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

  if (source.type === "common" && target.type === "preview") {
    const from = resolvePortType(source, sourceHandle, "output")
    return canConnectToPreview(from, true)
  }

  if (target.type === "formula") {
    const from = resolvePortType(source, sourceHandle, "output")
    return Boolean(from)
  }

  if (source.type === "common" && target.type === "common") {
    const from = resolvePortType(source, sourceHandle, "output")
    const to = resolvePortType(target, targetHandle, "input")
    if (!from || !to) return false
    return canConnectSockets(from, to)
  }

  if (source.type === "common" && target.type !== "common") {
    const from = resolvePortType(source, sourceHandle, "output")
    const to = resolvePortType(target, targetHandle, "input")
    if (!from || !to) return false
    return canConnectSockets(from, to)
  }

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

const pickBestInputHandle = (
  engineKind: string,
  from: SocketType,
): string | null => {
  const def = getNodeDefinition(engineKind)
  if (!def) return null
  // Prefer exact match, then any convertible required (non-optional) input,
  // then optional convertible inputs.
  const ranked = [...def.inputs].sort((a, b) => {
    const aExact = a.type.semantic === from.semantic && a.type.cardinality === from.cardinality ? 0 : 1
    const bExact = b.type.semantic === from.semantic && b.type.cardinality === from.cardinality ? 0 : 1
    if (aExact !== bExact) return aExact - bExact
    const aOpt = a.optional ? 1 : 0
    const bOpt = b.optional ? 1 : 0
    return aOpt - bOpt
  })
  for (const port of ranked) {
    if (canConnectSockets(from, port.type)) return port.id
  }
  return null
}

const pickBestOutputHandle = (
  engineKind: string,
  to: SocketType,
): string | null => {
  const def = getNodeDefinition(engineKind)
  if (!def) return null
  for (const port of def.outputs) {
    if (canConnectSockets(port.type, to)) return port.id
  }
  return null
}

/**
 * Candidates when releasing a wire from an output onto empty canvas.
 * New node becomes the TARGET of the pending connection.
 */
export const getCompatibleTargetCandidates = (
  sourceNodeId: string,
  sourceHandle: string | null,
  nodes: Node[],
): ConnectionCandidate[] => {
  ensureClientEngineBootstrapped()
  const source = nodes.find((node) => node.id === sourceNodeId)
  if (!source?.type) return []

  const handle = sourceHandle ?? "out"
  const from = resolvePortType(source, handle, "output")
  const candidates: ConnectionCandidate[] = []
  const seen = new Set<string>()

  const push = (candidate: ConnectionCandidate) => {
    if (seen.has(candidate.id)) return
    seen.add(candidate.id)
    candidates.push(candidate)
  }

  // Legacy allowlist targets (preview, llm, discover) — skip spider (spawned)
  for (const rule of LEGACY_EDGES) {
    if (rule.sourceType !== source.type || rule.sourceHandle !== handle) continue
    if (rule.targetType === "spider") continue

    if (rule.targetType === "preview") {
      if (!canConnectToPreview(from, source.type === "common")) continue
    } else if (rule.targetType === "llm" || rule.targetType === "discover-factory") {
      if (!canConnectToLegacyTextSink(from)) continue
    }

    push({
      id: `legacy:${rule.targetType}`,
      canvasKind: rule.targetType as FlowNodeKind,
      label:
        rule.targetType === "preview"
          ? "Preview"
          : rule.targetType === "llm"
            ? "LLM (Gemini)"
            : rule.targetType === "formula"
              ? "Formula"
              : "Discover",
      description:
        rule.targetType === "preview"
          ? "Inspect structured output"
          : rule.targetType === "llm"
            ? "Prompt Gemini with this text"
            : rule.targetType === "formula"
              ? "AI-written transform — Play in the browser"
              : "Quick discovery factory",
      newNodeHandle: rule.targetHandle,
      wireDirection: "into-new",
    })
  }

  // Common → preview / llm even when not in LEGACY_EDGES for this source type
  if (source.type === "common" && from) {
    if (canConnectToPreview(from, true)) {
      push({
        id: "legacy:preview",
        canvasKind: "preview",
        label: "Preview",
        description: "Inspect structured output",
        newNodeHandle: "in",
        wireDirection: "into-new",
      })
    }
    if (canConnectToLegacyTextSink(from)) {
      push({
        id: "legacy:llm",
        canvasKind: "llm",
        label: "LLM (Gemini)",
        description: "Prompt Gemini with this text",
        newNodeHandle: "in",
        wireDirection: "into-new",
      })
    }
    push({
      id: "legacy:formula",
      canvasKind: "formula",
      label: "Formula",
      description: "AI-written transform — Play in the browser",
      newNodeHandle: "in",
      wireDirection: "into-new",
    })
  }

  // Common engine kinds that can receive this socket
  if (from) {
    for (const engineKind of ADDABLE_COMMON_KINDS) {
      const def = getNodeDefinition(engineKind)
      if (!def || def.inputs.length === 0) continue
      const targetHandle = pickBestInputHandle(engineKind, from)
      if (!targetHandle) continue
      push({
        id: `common:${engineKind}`,
        canvasKind: "common",
        engineKind,
        label: def.label,
        description: def.description,
        category: def.category,
        color: def.color,
        newNodeHandle: targetHandle,
        wireDirection: "into-new",
      })
    }
  }

  return candidates
}

/**
 * Candidates when releasing a wire from an input onto empty canvas.
 * New node becomes the SOURCE of the pending connection.
 */
export const getCompatibleSourceCandidates = (
  targetNodeId: string,
  targetHandle: string | null,
  nodes: Node[],
): ConnectionCandidate[] => {
  ensureClientEngineBootstrapped()
  const target = nodes.find((node) => node.id === targetNodeId)
  if (!target?.type) return []

  const handle = targetHandle ?? "in"
  const to = resolvePortType(target, handle, "input")
  const candidates: ConnectionCandidate[] = []
  const seen = new Set<string>()

  const push = (candidate: ConnectionCandidate) => {
    if (seen.has(candidate.id)) return
    seen.add(candidate.id)
    candidates.push(candidate)
  }

  // Text node as upstream when target accepts text (or preview universal)
  if (
    target.type === "preview" ||
    (to && canConnectSockets(TEXT_SOCKET, to))
  ) {
    push({
      id: "legacy:url",
      canvasKind: "url",
      label: "Text",
      description: "Paste URLs or notes — one line per item",
      newNodeHandle: "out",
      wireDirection: "from-new",
    })
  }

  // LLM as upstream when target accepts text
  if (to && canConnectSockets(TEXT_SOCKET, to)) {
    push({
      id: "legacy:llm",
      canvasKind: "llm",
      label: "LLM (Gemini)",
      description: "Transform text using a prompt and Gemini",
      newNodeHandle: "out",
      wireDirection: "from-new",
    })
    push({
      id: "legacy:formula",
      canvasKind: "formula",
      label: "Formula",
      description: "AI-written transform — Play in the browser",
      newNodeHandle: "out",
      wireDirection: "from-new",
    })
  }

  // Common engine kinds whose outputs can feed this input
  for (const engineKind of ADDABLE_COMMON_KINDS) {
    const def = getNodeDefinition(engineKind)
    if (!def || def.outputs.length === 0) continue

    let sourceHandle: string | null = null
    if (target.type === "preview") {
      // Universal sink — any output works; prefer first output
      sourceHandle = def.outputs[0]?.id ?? null
    } else if (to) {
      sourceHandle = pickBestOutputHandle(engineKind, to)
    }

    if (!sourceHandle) continue

    push({
      id: `common:${engineKind}`,
      canvasKind: "common",
      engineKind,
      label: def.label,
      description: def.description,
      category: def.category,
      color: def.color,
      newNodeHandle: sourceHandle,
      wireDirection: "from-new",
    })
  }

  return candidates
}

/** @deprecated Prefer getCompatibleTargetCandidates — kept for coarse callers. */
export const getConnectableTargetKinds = (
  sourceNodeId: string,
  sourceHandle: string | null,
  nodes: Node[],
): FlowNodeKind[] => {
  const kinds = new Set<FlowNodeKind>()
  for (const candidate of getCompatibleTargetCandidates(
    sourceNodeId,
    sourceHandle,
    nodes,
  )) {
    kinds.add(candidate.canvasKind)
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

/** Remove edges whose handles no longer exist after a kind change. */
export const filterEdgesForCommonKind = (
  edges: { id: string; source: string; target: string; sourceHandle?: string | null; targetHandle?: string | null }[],
  nodeId: string,
  engineKind: string,
) => {
  ensureClientEngineBootstrapped()
  const def = getNodeDefinition(engineKind)
  if (!def) return edges
  const inputIds = new Set(def.inputs.map((p) => p.id))
  const outputIds = new Set(def.outputs.map((p) => p.id))

  return edges.filter((edge) => {
    if (edge.source === nodeId) {
      const handle = edge.sourceHandle ?? "out"
      return outputIds.has(handle)
    }
    if (edge.target === nodeId) {
      const handle = edge.targetHandle ?? "in"
      return inputIds.has(handle)
    }
    return true
  })
}

export const listAddableCommonDefinitions = () => {
  ensureClientEngineBootstrapped()
  return ADDABLE_COMMON_KINDS.map((kind) => getNodeDefinition(kind)).filter(
    (d): d is NonNullable<typeof d> => Boolean(d),
  )
}

export { resolveEnginePortType, listNodeDefinitions }

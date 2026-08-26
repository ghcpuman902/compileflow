/**
 * Pure copy/paste helpers for canvas nodes and edges.
 * The clipboard itself lives at module scope so copies survive workspace
 * switches within a tab session.
 */
import type { Edge, Node } from "@xyflow/react"

import { makeCanvasNodeId } from "@/lib/flow/canvas-id"
import type {
  DiscoverFactoryData,
  FlowNodeData,
  SpiderNodeData,
} from "@/lib/flow/canvas-types"

export type CanvasClipboardPayload = {
  nodes: Node[]
  edges: Edge[]
}

export const PASTE_OFFSET = 32

let clipboard: CanvasClipboardPayload | null = null

export const setCanvasClipboard = (payload: CanvasClipboardPayload | null) => {
  clipboard = payload
}

export const getCanvasClipboard = (): CanvasClipboardPayload | null => clipboard

/** Reset transient run/build state so copies start clean. */
export const sanitizeNodeDataForCopy = (data: FlowNodeData): FlowNodeData => {
  switch (data.kind) {
    case "llm":
      return { ...data, streaming: false }
    case "common":
      return {
        ...data,
        runState: "idle",
        lastRunSummary: undefined,
        lastDiagnostics: undefined,
        lastOutputs: undefined,
      }
    case "discover-factory": {
      const reset: DiscoverFactoryData = {
        kind: "discover-factory",
        confidenceThreshold: data.confidenceThreshold,
        maxDiscoverPages: data.maxDiscoverPages,
        extraContext: data.extraContext,
        phase: "idle",
        settingsLocked: false,
        activitySteps: [],
        pendingDiscovery: null,
        selectedSuggestionIndex: 0,
        spiderNodeId: null,
        previewNodeId: null,
        spiderNested: false,
        embeddedSpider: null,
        discovery: null,
      }
      return reset
    }
    case "spider":
      return {
        ...data,
        runState: "idle",
        run: undefined,
        runError: undefined,
      }
    case "formula":
      return {
        ...data,
        runState: "idle",
        lastOutput: undefined,
        lastError: undefined,
        buildProgress: undefined,
      }
    default:
      return { ...data }
  }
}

const nodeIdPrefix = (node: Node): string =>
  node.type === "discover-factory" ? "discover" : (node.type ?? "node")

/**
 * Collect the selected nodes plus the edges fully contained in the selection.
 * Children whose parent is not selected are converted to absolute positions.
 */
export const collectClipboardPayload = (
  nodes: Node[],
  edges: Edge[],
): CanvasClipboardPayload | null => {
  const selected = nodes.filter((node) => node.selected)
  if (selected.length === 0) return null

  const selectedIds = new Set(selected.map((node) => node.id))

  const clonedNodes = selected.map((node) => {
    const parentIncluded = node.parentId
      ? selectedIds.has(node.parentId)
      : false
    const parent = node.parentId
      ? nodes.find((item) => item.id === node.parentId)
      : undefined
    const position =
      !parentIncluded && parent
        ? {
            x: parent.position.x + node.position.x,
            y: parent.position.y + node.position.y,
          }
        : { ...node.position }

    return {
      ...node,
      position,
      parentId: parentIncluded ? node.parentId : undefined,
      extent: parentIncluded ? node.extent : undefined,
      selected: false,
      data: sanitizeNodeDataForCopy(node.data as FlowNodeData),
    }
  })

  const clonedEdges: Edge[] = []
  for (const edge of edges) {
    if (!selectedIds.has(edge.source) || !selectedIds.has(edge.target)) continue
    clonedEdges.push({ ...edge, selected: false })
  }

  return { nodes: clonedNodes, edges: clonedEdges }
}

/**
 * Materialize a clipboard payload into fresh nodes/edges with new ids,
 * remapped edges, and an offset applied to top-level nodes.
 */
export const materializeClipboardPayload = (
  payload: CanvasClipboardPayload,
  offset: { x: number; y: number },
  makeId: (prefix: string) => string = makeCanvasNodeId,
): { nodes: Node[]; edges: Edge[] } => {
  const idMap = new Map<string, string>()
  for (const node of payload.nodes) {
    idMap.set(node.id, makeId(nodeIdPrefix(node)))
  }

  const nodes = payload.nodes.map((node) => {
    const id = idMap.get(node.id)!
    const parentId =
      node.parentId && idMap.has(node.parentId)
        ? idMap.get(node.parentId)
        : undefined
    // Children keep positions relative to their (also pasted) parent.
    const position = parentId
      ? { ...node.position }
      : { x: node.position.x + offset.x, y: node.position.y + offset.y }

    let data = sanitizeNodeDataForCopy(node.data as FlowNodeData)
    if (data.kind === "spider") {
      const factoryId = idMap.get((data as SpiderNodeData).factoryId)
      if (factoryId) data = { ...data, factoryId }
    }

    return { ...node, id, parentId, position, selected: true, data }
  })

  const edges = payload.edges.flatMap((edge) => {
    const source = idMap.get(edge.source)
    const target = idMap.get(edge.target)
    if (!source || !target) return []
    return [
      {
        ...edge,
        id: `e-${source}-${target}-${edge.targetHandle ?? "in"}`,
        source,
        target,
        selected: false,
      },
    ]
  })

  return { nodes, edges }
}

/** Top-left corner of a node group, used to paste at the pointer position. */
export const clipboardBounds = (
  nodes: Node[],
): { x: number; y: number } | null => {
  const topLevel = nodes.filter((node) => !node.parentId)
  if (topLevel.length === 0) return null
  let x = Number.POSITIVE_INFINITY
  let y = Number.POSITIVE_INFINITY
  for (const node of topLevel) {
    if (node.position.x < x) x = node.position.x
    if (node.position.y < y) y = node.position.y
  }
  return { x, y }
}

/**
 * Compact, YAML-convertible canvas snapshot for agent debugging.
 *
 * Exposed on `window.__compileflow` from the canvas so a browser agent can
 * read graph state without screenshots.
 */
import type { Edge, Node } from "@xyflow/react"

import type {
  DiscoverFactoryData,
  FlowNodeData,
  SpiderNodeData,
  SpiderPayload,
} from "@/lib/flow/canvas-types"

export const CANVAS_AGENT_SNAPSHOT_KIND = "compileflow-canvas"
export const CANVAS_AGENT_SNAPSHOT_VERSION = 1

export type CanvasAgentWorkspace = {
  id: string
  title: string
}

export type CanvasAgentNode = {
  id: string
  type: string
  position: { x: number; y: number }
  parentId?: string
  selected?: boolean
  data: Record<string, unknown>
}

export type CanvasAgentEdge = {
  id: string
  source: string
  target: string
  sourceHandle: string | null
  targetHandle: string | null
}

export type CanvasAgentSnapshot = {
  kind: typeof CANVAS_AGENT_SNAPSHOT_KIND
  version: number
  workspace: CanvasAgentWorkspace
  nodes: CanvasAgentNode[]
  edges: CanvasAgentEdge[]
}

export type CompileFlowAgentApi = {
  snapshot: () => CanvasAgentSnapshot
  yaml: () => string
  json: () => CanvasAgentSnapshot
  playDiscover: () => { ok: boolean; factoryId?: string; error?: string }
  confirmDiscover: () => { ok: boolean; factoryId?: string; error?: string }
  stopDiscover: () => { ok: boolean; factoryId?: string; error?: string }
  runSpider: () => { ok: boolean; spiderId?: string; error?: string }
  setUrlText: (text: string) => { ok: boolean; nodeId?: string; error?: string }
}

declare global {
  interface Window {
    __compileflow?: CompileFlowAgentApi
  }
}

const round = (value: number): number => Math.round(value * 100) / 100

const compactSuggestion = (suggestion: unknown): Record<string, unknown> | null => {
  if (!suggestion || typeof suggestion !== "object") return null
  const s = suggestion as {
    label?: string
    family?: string
    entity?: string
    confidence?: number
  }
  return {
    label: s.label,
    family: s.family,
    entity: s.entity,
    confidence: s.confidence,
  }
}

const compactDiscovery = (discovery: unknown): Record<string, unknown> | null => {
  if (!discovery || typeof discovery !== "object") return null
  const d = discovery as {
    runId?: string
    probedUrls?: string[]
    pendingUrls?: string[]
    topConfidence?: number
    confidenceMet?: boolean
    inputIntent?: string
    totalInputUrls?: number
    suggestions?: unknown[]
  }
  return {
    runId: d.runId,
    probedUrls: d.probedUrls,
    pendingUrls: d.pendingUrls,
    topConfidence: d.topConfidence,
    confidenceMet: d.confidenceMet,
    inputIntent: d.inputIntent,
    totalInputUrls: d.totalInputUrls,
    suggestions: (d.suggestions ?? [])
      .map(compactSuggestion)
      .filter((item): item is Record<string, unknown> => item !== null),
  }
}

const compactSpiderPayload = (spider: SpiderPayload): Record<string, unknown> => ({
  label: spider.label,
  itemType: spider.itemType,
  cardinality: spider.cardinality,
  outputFamily: spider.outputFamily,
  outputFormat: spider.outputFormat,
  extraContext: spider.extraContext,
  confidence: spider.confidence,
  entity: spider.entity,
  suggestion: compactSuggestion(spider.suggestion),
  discovery: compactDiscovery(spider.discovery),
  runId: spider.runId,
  buildStatus: spider.buildStatus,
  build: spider.build
    ? {
        family: spider.build.family,
        format: spider.build.format,
        recordCount: spider.build.recordCount,
        testsPassed: spider.build.testsPassed,
        testsTotal: spider.build.testsTotal,
        repairCount: spider.build.repairCount,
        agent: spider.build.agent,
        preview: spider.build.preview?.slice(0, 400),
      }
    : undefined,
  buildError: spider.buildError,
  runState: spider.runState,
  run: spider.run
    ? {
        recordCount: spider.run.recordCount,
        urlsRun: spider.run.urlsRun,
        preview: spider.run.preview?.slice(0, 400),
        failures: spider.run.failures,
      }
    : undefined,
  runError: spider.runError,
})

const compactNodeData = (data: unknown): Record<string, unknown> => {
  if (!data || typeof data !== "object") return {}
  const kind = (data as FlowNodeData).kind

  switch (kind) {
    case "url":
      return { kind, url: (data as { url: string }).url }
    case "preview":
      return {
        kind,
        itemIndex: (data as { itemIndex: number }).itemIndex,
        mode: (data as { mode: string }).mode,
      }
    case "llm":
      return {
        kind,
        prompt: (data as { prompt: string }).prompt,
        modelType: (data as { modelType: string }).modelType,
        streaming: (data as { streaming?: boolean }).streaming,
        preview: (data as { preview?: string }).preview?.slice(0, 400),
      }
    case "common":
      return {
        kind,
        engineKind: (data as { engineKind: string }).engineKind,
        config: (data as { config: unknown }).config,
        runState: (data as { runState: string }).runState,
        lastRunSummary: (data as { lastRunSummary?: string }).lastRunSummary,
      }
    case "formula":
      return {
        kind,
        intent: (data as { intent: string }).intent,
        buildStatus: (data as { buildStatus: string }).buildStatus,
        runState: (data as { runState?: string }).runState,
        lastError: (data as { lastError?: string }).lastError,
        lastOutput: (data as { lastOutput?: unknown }).lastOutput,
      }
    case "discover-factory": {
      const d = data as DiscoverFactoryData
      return {
        kind,
        phase: d.phase,
        error: d.error,
        extraContext: d.extraContext,
        confidenceThreshold: d.confidenceThreshold,
        maxDiscoverPages: d.maxDiscoverPages,
        settingsLocked: d.settingsLocked,
        activitySteps: d.activitySteps,
        selectedSuggestionIndex: d.selectedSuggestionIndex,
        spiderNodeId: d.spiderNodeId,
        previewNodeId: d.previewNodeId,
        spiderNested: d.spiderNested,
        discovery: compactDiscovery(d.discovery ?? d.pendingDiscovery),
        embeddedSpider: d.embeddedSpider
          ? compactSpiderPayload(d.embeddedSpider)
          : null,
      }
    }
    case "spider": {
      const d = data as SpiderNodeData
      return {
        kind,
        factoryId: d.factoryId,
        detached: d.detached,
        ...compactSpiderPayload(d),
      }
    }
    default:
      return { ...(data as Record<string, unknown>) }
  }
}

export const buildCanvasAgentSnapshot = (input: {
  workspace: CanvasAgentWorkspace
  nodes: Node[]
  edges: Edge[]
}): CanvasAgentSnapshot => ({
  kind: CANVAS_AGENT_SNAPSHOT_KIND,
  version: CANVAS_AGENT_SNAPSHOT_VERSION,
  workspace: input.workspace,
  nodes: input.nodes.map((node) => ({
    id: node.id,
    type: node.type ?? "unknown",
    position: { x: round(node.position.x), y: round(node.position.y) },
    parentId: node.parentId,
    selected: node.selected || undefined,
    data: compactNodeData(node.data),
  })),
  edges: input.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle ?? null,
    targetHandle: edge.targetHandle ?? null,
  })),
})

const needsQuotes = (value: string): boolean =>
  value === "" ||
  /[:#{}[\],&*?|<>=!%@`'"\\]/.test(value) ||
  /^(true|false|null|~|yes|no)$/i.test(value) ||
  /^\s|\s$/.test(value) ||
  /[\n\r]/.test(value) ||
  /^-?\d+(\.\d+)?$/.test(value)

const quote = (value: string): string =>
  `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`

const dumpScalar = (value: string | number | boolean | null): string => {
  if (value === null) return "null"
  if (typeof value === "boolean") return value ? "true" : "false"
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "null"
  }
  return needsQuotes(value) ? quote(value) : value
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value)

const pad = (indent: number) => "  ".repeat(indent)

const dumpYamlValue = (value: unknown, indent: number): string[] => {
  if (value === undefined) return []
  if (
    value === null ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return [`${pad(indent)}${dumpScalar(value)}`]
  }
  if (typeof value === "string") {
    if (value.includes("\n")) {
      return [
        `${pad(indent)}|`,
        ...value.split("\n").map((line) => `${pad(indent + 1)}${line}`),
      ]
    }
    return [`${pad(indent)}${dumpScalar(value)}`]
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return [`${pad(indent)}[]`]
    return value.flatMap((item) => {
      if (item === undefined) return []
      if (isPlainObject(item)) {
        const entries = Object.entries(item).filter(([, v]) => v !== undefined)
        if (entries.length === 0) return [`${pad(indent)}- {}`]
        const [firstKey, firstVal] = entries[0]!
        const firstLines = dumpYamlPair(firstKey, firstVal, indent + 1)
        const first = firstLines[0] ?? `${pad(indent + 1)}{}`
        const rest = [
          ...firstLines.slice(1),
          ...entries.slice(1).flatMap(([k, v]) => dumpYamlPair(k, v, indent + 1)),
        ]
        return [`${pad(indent)}- ${first.trimStart()}`, ...rest]
      }
      const nested = dumpYamlValue(item, indent + 1)
      if (nested.length === 0) return [`${pad(indent)}- null`]
      if (nested.length === 1) {
        return [`${pad(indent)}- ${nested[0]!.trimStart()}`]
      }
      return [`${pad(indent)}-`, ...nested]
    })
  }

  if (isPlainObject(value)) {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined)
    if (entries.length === 0) return [`${pad(indent)}{}`]
    return entries.flatMap(([key, nested]) => dumpYamlPair(key, nested, indent))
  }

  return [`${pad(indent)}${quote(String(value))}`]
}

const dumpYamlPair = (
  key: string,
  value: unknown,
  indent: number,
): string[] => {
  if (value === undefined) return []
  if (Array.isArray(value)) {
    if (value.length === 0) return [`${pad(indent)}${key}: []`]
    return [`${pad(indent)}${key}:`, ...dumpYamlValue(value, indent + 1)]
  }
  if (isPlainObject(value)) {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined)
    if (entries.length === 0) return [`${pad(indent)}${key}: {}`]
    return [`${pad(indent)}${key}:`, ...dumpYamlValue(value, indent + 1)]
  }
  if (typeof value === "string" && value.includes("\n")) {
    return [
      `${pad(indent)}${key}: |`,
      ...value.split("\n").map((line) => `${pad(indent + 1)}${line}`),
    ]
  }
  return [`${pad(indent)}${key}: ${dumpScalar(value as string | number | boolean | null)}`]
}

/** YAML dump of a canvas snapshot — stable enough for agents to grep. */
export const canvasAgentSnapshotToYaml = (
  snapshot: CanvasAgentSnapshot,
): string => `${dumpYamlValue(snapshot, 0).join("\n")}\n`

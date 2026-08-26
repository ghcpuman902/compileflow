"use client"

import {
  startTransition,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react"
import { useTheme } from "next-themes"
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  reconnectEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type FinalConnectionState,
  type Node,
  type NodeChange,
  type OnConnectStartParams,
  type Viewport,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"

import { AddNodeMenu, type AddNodeSelection } from "@/components/xyflow/canvas/add-node-menu"
import {
  CompileFlowProvider,
  type CompileFlowActions,
} from "@/components/xyflow/canvas/compile-flow-context"
import { makeDiscoverFactoryData } from "@/lib/flow/discover-factory-data"
import { canvasNodeTypes } from "@/components/xyflow/canvas/node-types"
import { CompileFlowToolbar } from "@/components/workflow/compile-flow-toolbar"
import type { QuickDiscoveryResult } from "@/lib/discovery/quick-discover"
import {
  FACTORY_EXPANDED_HEIGHT,
  FACTORY_SPIDER_INSET,
  NODE_DEFAULT_SIZE,
  factoryHeightWithNestedSpider,
  type DiscoverFactoryData,
  type FlowNodeData,
  type FlowNodeKind,
  type SpiderNodeData,
  type UrlNodeData,
  type LlmNodeData,
  type CommonNodeData,
  type FormulaNodeData,
  makeFormulaNodeData,
} from "@/lib/flow/canvas-types"
import {
  buildDiscoverSteps,
  completeAllSteps,
  finishBuildStep,
  setRunningStep,
} from "@/lib/flow/discover-activity"
import {
  findEdgeToTargetHandle,
  getCompatibleSourceCandidates,
  getCompatibleTargetCandidates,
  isAllowedConnection,
  type ConnectionCandidate,
} from "@/lib/flow/connection-rules"
import { ensureClientEngineBootstrapped } from "@/lib/engine/bootstrap-client"
import { getNodeDefinition } from "@/lib/engine/nodes/registry"
import { selectionFromSuggestion } from "@/lib/workflow/discovery-intent"
import { resolveOutput } from "@/lib/workflow/content-types"
import type { Suggestion } from "@/lib/workflow/content-types"
import type {
  BuildStreamEvent,
  DiscoverStreamEvent,
} from "@/lib/workflow/pipeline-events"
import {
  completeBuildProgress,
  failBuildProgress,
  foldBuildProgressEvent,
} from "@/lib/workflow/fold-build-progress"
import { consumeNdjsonStream } from "@/lib/flow/consume-ndjson-stream"
import { parseUrlLines } from "@/lib/workflow/sample-urls"
import { makeCanvasNodeId } from "@/lib/flow/canvas-id"
import {
  buildCanvasAgentSnapshot,
  canvasAgentSnapshotToYaml,
  type CompileFlowAgentApi,
} from "@/lib/flow/canvas-agent-snapshot"
import {
  createCanvasHistory,
  pushSnapshot,
  redoCanvasHistory,
  undoCanvasHistory,
  type CanvasHistory,
} from "@/lib/flow/canvas-history"
import {
  PASTE_OFFSET,
  clipboardBounds,
  collectClipboardPayload,
  getCanvasClipboard,
  materializeClipboardPayload,
  setCanvasClipboard,
  type CanvasClipboardPayload,
} from "@/lib/flow/canvas-clipboard"
import {
  collectSpiderRunIds,
  parseWorkspaceExport,
  serializeWorkspaceExport,
  workspaceExportFilename,
} from "@/lib/flow/workspace-transfer"
import { createWorkspace } from "@/lib/flow/workspace-store"
import type { CompiledTool } from "@/lib/workflow/content-types"
import { ShortcutHelpDialog } from "@/components/workflow/shortcut-help-dialog"
import { useCanvasGraphPersistence } from "@/hooks/use-canvas-graph-persistence"
import { useCanvasViewportPersistence } from "@/hooks/use-canvas-viewport-persistence"
import {
  useWorkspaceCanvas,
  type AddNodeRequest,
} from "@/components/workflow/workspace-canvas-context"
import {
  defaultInterchangeFormat,
  getSpiderOutputFamily,
  spiderOutputHandleId,
} from "@/lib/workflow/spider-output"
import { SpiderInspectPanel } from "@/components/workflow/spider-inspect-panel"
import { FormulaInspectPanel } from "@/components/workflow/formula-inspect-panel"
import { useIsMobile } from "@/hooks/use-mobile"

const DEFAULT_RUN_CONCURRENCY = 4
const PANE_CLICK_DISTANCE_DESKTOP = 6
const PANE_CLICK_DISTANCE_MOBILE = 10
const SPAWN_GAP_X = 72

const edgeStyle = { stroke: "var(--flow-edge-stroke)", strokeWidth: 1.5 }
const markerEnd = {
  type: MarkerType.ArrowClosed,
  color: "var(--flow-edge-stroke)",
  width: 12,
  height: 12,
}

const makeTextNode = (
  position: { x: number; y: number },
  content = "",
): Node => {
  const { width, height } = NODE_DEFAULT_SIZE.url
  return {
    id: makeCanvasNodeId("text"),
    type: "url",
    position,
    data: { kind: "url", url: content } satisfies UrlNodeData,
    style: { width, height },
  }
}

const makeFlowNode = (
  kind: FlowNodeKind,
  position: { x: number; y: number },
  options?: { engineKind?: string },
): Node => {
  const { width, height } = NODE_DEFAULT_SIZE[kind]
  const id = makeCanvasNodeId(kind === "discover-factory" ? "discover" : kind)

  switch (kind) {
    case "url":
      return makeTextNode(position)
    case "discover-factory":
      return {
        id,
        type: "discover-factory",
        position,
        data: makeDiscoverFactoryData(),
        style: { width, height },
      }
    case "preview":
      return {
        id,
        type: "preview",
        position,
        data: { kind: "preview", itemIndex: 0, mode: "auto" },
        style: { width, height },
      }
    case "llm":
      return {
        id,
        type: "llm",
        position,
        data: {
          kind: "llm",
          prompt: "",
          modelType: "gemini",
          reasoningLevel: "none",
          outputMethod: "text",
        } satisfies LlmNodeData,
        style: { width, height },
      }
    case "common": {
      ensureClientEngineBootstrapped()
      const engineKind = options?.engineKind ?? "text-input"
      const def = getNodeDefinition(engineKind)
      return {
        id,
        type: "common",
        position,
        data: {
          kind: "common",
          engineKind,
          config: { ...(def?.defaultConfig ?? {}) },
          runState: "idle",
        } satisfies CommonNodeData,
        style: { width, height },
      }
    }
    case "formula":
      return {
        id,
        type: "formula",
        position,
        data: makeFormulaNodeData(),
        style: { width, height },
      }
    default:
      return makeTextNode(position)
  }
}

const getNodeSize = (node: Node) => ({
  width: Number(node.style?.width ?? node.measured?.width ?? 240),
  height: Number(node.style?.height ?? node.measured?.height ?? 160),
})

const CompileFlowCanvasInner = ({ workspaceId }: { workspaceId: string }) => {
  const { resolvedTheme } = useTheme()
  const isDarkCanvas = resolvedTheme === "dark"
  const isMobile = useIsMobile()
  const {
    setNodeCount,
    registerAddNodeHandler,
    registerInspectPanelControls,
    setActiveWorkspaceId,
    bumpWorkspacesRevision,
    activeWorkspaceTitle,
  } = useWorkspaceCanvas()
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const { fitView, getNodes, getNode, getViewport, screenToFlowPosition } =
    useReactFlow()
  const [hydratedViewport, setHydratedViewport] = useState<
    Viewport | undefined | null
  >(null)
  const [helpOpen, setHelpOpen] = useState(false)

  const handleHydrated = useCallback((viewport: Viewport | undefined) => {
    setHydratedViewport(viewport)
  }, [])

  const { writer, persistenceEnabled, saveState } = useCanvasGraphPersistence({
    workspaceId,
    nodes,
    edges,
    setNodes,
    setEdges,
    onHydrated: handleHydrated,
  })

  const { defaultViewport, handleViewportChange } = useCanvasViewportPersistence({
    writer,
    persistenceEnabled,
    hydratedViewport,
  })

  useEffect(() => {
    setNodeCount(nodes.length)
  }, [nodes.length, setNodeCount])

  const edgeReconnectSuccessful = useRef(true)
  const isPointerOverCanvas = useRef(false)
  const pointerScreenRef = useRef<{ x: number; y: number } | null>(null)
  /** Suppresses free-add pane click when a wire drag ends on the background. */
  const suppressPaneClickRef = useRef(false)

  const nodesRef = useRef(nodes)
  const edgesRef = useRef(edges)
  useEffect(() => {
    nodesRef.current = nodes
    edgesRef.current = edges
  }, [nodes, edges])

  // ----- Undo/redo history (structural changes only) -----
  const historyRef = useRef<CanvasHistory | null>(null)
  if (historyRef.current === null) {
    historyRef.current = createCanvasHistory()
  }
  const snapshotGuardRef = useRef(false)

  /**
   * Record the current graph BEFORE a structural mutation. Deduped within the
   * same tick so a delete that removes nodes + connected edges is one entry.
   */
  const takeSnapshot = useCallback(() => {
    if (snapshotGuardRef.current) return
    snapshotGuardRef.current = true
    window.setTimeout(() => {
      snapshotGuardRef.current = false
    }, 0)
    const history = historyRef.current
    if (!history) return
    historyRef.current = pushSnapshot(history, {
      nodes: nodesRef.current,
      edges: edgesRef.current,
    })
  }, [])

  const handleUndo = useCallback(() => {
    const history = historyRef.current
    if (!history) return
    const result = undoCanvasHistory(history, {
      nodes: nodesRef.current,
      edges: edgesRef.current,
    })
    if (!result) return
    historyRef.current = result.history
    setNodes(result.snapshot.nodes)
    setEdges(result.snapshot.edges)
  }, [setEdges, setNodes])

  const handleRedo = useCallback(() => {
    const history = historyRef.current
    if (!history) return
    const result = redoCanvasHistory(history, {
      nodes: nodesRef.current,
      edges: edgesRef.current,
    })
    if (!result) return
    historyRef.current = result.history
    setNodes(result.snapshot.nodes)
    setEdges(result.snapshot.edges)
  }, [setEdges, setNodes])

  const handleNodesChange = useCallback(
    (changes: NodeChange<Node>[]) => {
      if (changes.some((change) => change.type === "remove")) takeSnapshot()
      onNodesChange(changes)
    },
    [onNodesChange, takeSnapshot],
  )

  const handleEdgesChange = useCallback(
    (changes: EdgeChange<Edge>[]) => {
      if (changes.some((change) => change.type === "remove")) takeSnapshot()
      onEdgesChange(changes)
    },
    [onEdgesChange, takeSnapshot],
  )

  const handleNodeDragStart = useCallback(() => {
    takeSnapshot()
  }, [takeSnapshot])

  /** In-flight discover/build requests per factory, for the Stop button. */
  const factoryAbortControllersRef = useRef(new Map<string, AbortController>())

  const beginFactoryRequest = useCallback((factoryId: string) => {
    factoryAbortControllersRef.current.get(factoryId)?.abort()
    const controller = new AbortController()
    factoryAbortControllersRef.current.set(factoryId, controller)
    return controller
  }, [])

  const stopDiscoverFactory = useCallback((factoryId: string) => {
    factoryAbortControllersRef.current.get(factoryId)?.abort()
    factoryAbortControllersRef.current.delete(factoryId)
  }, [])

  useEffect(() => {
    const controllers = factoryAbortControllersRef.current
    return () => {
      for (const controller of controllers.values()) controller.abort()
      controllers.clear()
    }
  }, [])

  const [addMenu, setAddMenu] = useState<{
    x: number
    y: number
    flowPos: { x: number; y: number }
    pendingConnection?: {
      direction: "from-source" | "from-target"
      nodeId: string
      handleId: string | null
    }
    candidates?: ConnectionCandidate[]
    allowedKinds?: FlowNodeKind[]
  } | null>(null)
  const [inspectSpiderId, setInspectSpiderId] = useState<string | null>(null)
  const [inspectFormulaId, setInspectFormulaId] = useState<string | null>(null)
  const lastInspectKindRef = useRef<"spider" | "formula" | null>(null)
  const lastInspectSpiderIdRef = useRef<string | null>(null)
  const lastInspectFormulaIdRef = useRef<string | null>(null)
  const canvasAreaRef = useRef<HTMLDivElement>(null)

  const openSpiderInspect = useCallback((spiderId: string) => {
    lastInspectKindRef.current = "spider"
    lastInspectSpiderIdRef.current = spiderId
    setInspectFormulaId(null)
    setInspectSpiderId(spiderId)
  }, [])

  const closeSpiderInspect = useCallback(() => {
    setInspectSpiderId(null)
  }, [])

  const openFormulaInspect = useCallback((formulaId: string) => {
    lastInspectKindRef.current = "formula"
    lastInspectFormulaIdRef.current = formulaId
    setInspectSpiderId(null)
    setInspectFormulaId(formulaId)
  }, [])

  const closeFormulaInspect = useCallback(() => {
    setInspectFormulaId(null)
  }, [])

  const toggleInspectPanel = useCallback(() => {
    if (inspectSpiderId || inspectFormulaId) {
      setInspectSpiderId(null)
      setInspectFormulaId(null)
      return
    }
    if (
      lastInspectKindRef.current === "formula" &&
      lastInspectFormulaIdRef.current
    ) {
      setInspectFormulaId(lastInspectFormulaIdRef.current)
      return
    }
    if (lastInspectSpiderIdRef.current) {
      setInspectSpiderId(lastInspectSpiderIdRef.current)
    }
  }, [inspectFormulaId, inspectSpiderId])

  useEffect(() => {
    registerInspectPanelControls({
      isOpen: Boolean(inspectSpiderId || inspectFormulaId),
      canOpen: Boolean(
        lastInspectSpiderIdRef.current || lastInspectFormulaIdRef.current,
      ),
      toggle: toggleInspectPanel,
    })
    return () => registerInspectPanelControls(null)
  }, [
    inspectFormulaId,
    inspectSpiderId,
    registerInspectPanelControls,
    toggleInspectPanel,
  ])

  const updateNodeData = useCallback(
    (nodeId: string, updater: (data: FlowNodeData) => FlowNodeData) => {
      startTransition(() => {
        setNodes((current) =>
          current.map((node) =>
            node.id === nodeId
              ? { ...node, data: updater(node.data as FlowNodeData) }
              : node,
          ),
        )
      })
    },
    [setNodes],
  )

  const getUpstreamUrls = useCallback((targetId: string) => {
    const incoming = edgesRef.current.filter(
      (edge) => edge.target === targetId && edge.targetHandle === "in",
    )
    const nodeById = new Map(
      nodesRef.current.map((node) => [node.id, node] as const),
    )
    const urls: string[] = []
    for (const edge of incoming) {
      const source = nodeById.get(edge.source)
      if (source?.type === "url") {
        urls.push(...parseUrlLines((source.data as UrlNodeData).url))
      }
    }
    return urls
  }, [])

  const getPreviewSourceId = useCallback((previewId: string) => {
    const edge = edgesRef.current.find(
      (item) =>
        item.target === previewId && item.targetHandle === "in",
    )
    return edge?.source ?? null
  }, [])

  const getNodeData = useCallback((nodeId: string) => {
    const node = nodesRef.current.find((item) => item.id === nodeId)
    return (node?.data as FlowNodeData) ?? null
  }, [])

  const getNodeType = useCallback((nodeId: string) => {
    const node = nodesRef.current.find((item) => item.id === nodeId)
    return node?.type ?? null
  }, [])

  /**
   * Apply a patch to a spider wherever it currently lives: embedded inside its
   * factory (pre-extraction) and/or materialized as a standalone node.
   */
  const patchSpider = useCallback(
    (
      factoryId: string,
      spiderId: string,
      updater: (spider: SpiderNodeData) => Partial<SpiderNodeData>,
    ) => {
      startTransition(() => {
        setNodes((current) =>
          current.map((node) => {
            if (node.id === spiderId && node.type === "spider") {
              const data = node.data as SpiderNodeData
              return { ...node, data: { ...data, ...updater(data) } }
            }
            if (node.id === factoryId && node.type === "discover-factory") {
              const data = node.data as DiscoverFactoryData
              if (!data.embeddedSpider) return node
              const spider = data.embeddedSpider as SpiderNodeData
              return {
                ...node,
                data: {
                  ...data,
                  embeddedSpider: { ...spider, ...updater(spider) },
                },
              }
            }
            return node
          }),
        )
      })
    },
    [setNodes],
  )

  const buildSpider = useCallback(
    async (factoryId: string, spiderId: string, spider: SpiderNodeData) => {
      const discovery = spider.discovery
      if (!discovery) return

      const { family, format } = resolveOutput(
        spider.itemType,
        spider.cardinality,
        spider.outputFamily ?? spider.suggestion?.family,
      )

      patchSpider(factoryId, spiderId, () => ({
        buildStatus: "building",
        buildError: undefined,
        buildProgress: {
          step: "start",
          detail: "Starting build…",
          actions: [],
        },
        toolSource: undefined,
        toolSchema: undefined,
      }))

      const controller = beginFactoryRequest(factoryId)

      const setBuildStepDetail = (detail?: string) => {
        updateNodeData(factoryId, (data) => {
          const d = data as DiscoverFactoryData
          return {
            ...d,
            activitySteps: d.activitySteps.map((step) =>
              step.id === "build" && step.status === "running"
                ? { ...step, detail }
                : step,
            ),
          }
        })
      }

      type BuildArtifactPayload = {
        family: "document" | "collection"
        format: string
        preview: string
        records?: unknown[]
        testsPassed: number
        testsTotal: number
        repairCount: number
        buildModelCalls: number
        agent?: "cursor" | "gemini"
        tool?: {
          source: string
          schema: Record<string, unknown>
        }
      }

      try {
        const response = await fetch("/api/build", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            stream: true,
            runId: discovery.runId,
            family,
            format,
            entity: spider.entity,
            discovery,
            extraContext: spider.extraContext,
          }),
        })

        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          throw new Error(
            payload?.error || `Build failed (${response.status})`,
          )
        }

        let artifact: BuildArtifactPayload | null = null
        let streamError: string | null = null

        await consumeNdjsonStream<BuildStreamEvent<BuildArtifactPayload>>(
          response,
          (event) => {
            if (event.type === "progress") {
              setBuildStepDetail(event.detail)
              patchSpider(factoryId, spiderId, (current) => ({
                buildProgress: foldBuildProgressEvent(
                  current.buildProgress,
                  event,
                ),
              }))
            } else if (event.type === "result") {
              artifact = event.artifact
            } else if (event.type === "error") {
              streamError = event.error
            }
          },
        )

        if (streamError) throw new Error(streamError)
        if (!artifact) throw new Error("Build produced no artifact")
        const built: BuildArtifactPayload = artifact

        patchSpider(factoryId, spiderId, (current) => ({
          buildStatus: "approved",
          buildProgress: completeBuildProgress(current.buildProgress),
          toolSource: built.tool?.source,
          toolSchema: built.tool?.schema,
          build: {
            family: built.family,
            format: built.format,
            preview: built.preview,
            recordCount: built.records?.length ?? 0,
            testsPassed: built.testsPassed,
            testsTotal: built.testsTotal,
            repairCount: built.repairCount,
            buildModelCalls: built.buildModelCalls,
            agent: built.agent ?? "gemini",
            records: built.records ?? [],
          },
        }))

        updateNodeData(factoryId, (data) => {
          const d = data as DiscoverFactoryData
          if (d.phase !== "building") return d
          return {
            ...d,
            phase: "done",
            activitySteps: finishBuildStep(d.activitySteps, {
              status: "complete",
              detail: `${built.testsPassed}/${built.testsTotal} golden tests passed`,
            }),
          }
        })
      } catch (error) {
        const stopped = controller.signal.aborted
        const message = stopped
          ? "Stopped by user"
          : error instanceof Error
            ? error.message
            : "Build failed"
        patchSpider(factoryId, spiderId, (current) => ({
          buildStatus: "failed",
          buildError: message,
          buildProgress: failBuildProgress(current.buildProgress, message),
        }))

        updateNodeData(factoryId, (data) => {
          const d = data as DiscoverFactoryData
          if (d.phase !== "building") return d
          return {
            ...d,
            phase: "done",
            activitySteps: finishBuildStep(d.activitySteps, {
              status: "error",
              detail: message,
            }),
          }
        })
      } finally {
        if (factoryAbortControllersRef.current.get(factoryId) === controller) {
          factoryAbortControllersRef.current.delete(factoryId)
        }
      }
    },
    [beginFactoryRequest, patchSpider, updateNodeData],
  )

  const runSpider = useCallback(
    async (spiderId: string) => {
      const node = nodesRef.current.find((item) => item.id === spiderId)
      if (!node || node.type !== "spider") return
      const spider = node.data as SpiderNodeData
      if (spider.buildStatus !== "approved" || !spider.runId) return

      const urls = getUpstreamUrls(spiderId)
      if (urls.length === 0) {
        patchSpider(spider.factoryId, spiderId, () => ({
          runState: "error",
          runError: "Connect a text node with URLs to the spider input",
        }))
        return
      }

      const { family, format } = resolveOutput(
        spider.itemType,
        spider.cardinality,
        spider.outputFamily ?? spider.suggestion?.family,
      )

      patchSpider(spider.factoryId, spiderId, () => ({
        runState: "running",
        runError: undefined,
      }))

      try {
        const response = await fetch("/api/spider/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            runId: spider.runId,
            family,
            format,
            entity: spider.entity,
            urls,
            concurrency: spider.runConcurrency ?? DEFAULT_RUN_CONCURRENCY,
          }),
        })
        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          throw new Error(
            payload?.error || `Run failed (${response.status})`,
          )
        }
        const payload = await response.json()
        if (payload.error || !payload.result) {
          throw new Error(payload.error || "Run failed")
        }

        patchSpider(spider.factoryId, spiderId, () => ({
          runState: "done",
          run: {
            preview: payload.result.preview,
            recordCount: payload.result.recordCount,
            urlsRun: payload.result.urlsRun,
            urlsRequested: payload.result.urlsRequested,
            failures: payload.result.failures ?? [],
            records: payload.result.records ?? [],
          },
        }))
      } catch (error) {
        patchSpider(spider.factoryId, spiderId, () => ({
          runState: "error",
          runError: error instanceof Error ? error.message : "Run failed",
        }))
      }
    },
    [getUpstreamUrls, patchSpider],
  )

  const embedSpiderInFactory = useCallback(
    (
      factoryId: string,
      discovery: QuickDiscoveryResult,
      suggestion: Suggestion,
      urlSourceId: string | null,
    ) => {
      const spiderId = makeCanvasNodeId("spider")
      const selection = selectionFromSuggestion(
        discovery.totalInputUrls,
        suggestion,
      )
      const factory = nodesRef.current.find((node) => node.id === factoryId)
      const extraContext = (factory?.data as DiscoverFactoryData | undefined)
        ?.extraContext
      const { family: outputFamily, format: outputFormat } = resolveOutput(
        selection.itemType,
        selection.cardinality,
        selection.family,
      )

      const spiderPayload: SpiderNodeData = {
        kind: "spider",
        label: suggestion.label.slice(0, 48) ?? "Spider",
        itemType: selection.itemType,
        cardinality: selection.cardinality,
        outputFamily,
        outputFormat,
        runConcurrency: DEFAULT_RUN_CONCURRENCY,
        extraContext: extraContext?.trim() ? extraContext.trim() : undefined,
        confidence: suggestion.confidence ?? discovery.topConfidence,
        entity: suggestion.entity,
        suggestion,
        discovery,
        runId: discovery.runId,
        buildStatus: "unbuilt",
        runState: "idle",
        detached: false,
        factoryId,
      }

      setNodes((current) =>
        current.map((node) => {
          if (node.id !== factoryId) return node
          const data = node.data as DiscoverFactoryData
          return {
            ...node,
            style: {
              ...node.style,
              width: NODE_DEFAULT_SIZE["discover-factory"].width,
              height: FACTORY_EXPANDED_HEIGHT,
            },
            data: {
              ...data,
              phase: "building",
              pendingDiscovery: null,
              spiderNodeId: spiderId,
              embeddedSpider: spiderPayload,
              discovery,
            },
          }
        }),
      )

      // Store url source on factory for edge when materialized — keep in discovery meta
      void urlSourceId
      return { spiderId, spider: spiderPayload }
    },
    [setNodes],
  )

  /**
   * Spawn spider nested inside an expanded Discover factory slot (with live
   * I/O sockets), auto-wire text → spider → preview, and open inspect.
   */
  const spawnSpiderGraph = useCallback(
    (
      factoryId: string,
      discovery: QuickDiscoveryResult,
      suggestion: Suggestion,
      urlSourceId: string | null,
    ) => {
      const factory = nodesRef.current.find((node) => node.id === factoryId)
      if (!factory) return null

      const spiderId = makeCanvasNodeId("spider")
      const previewId = makeCanvasNodeId("preview")
      const selection = selectionFromSuggestion(
        discovery.totalInputUrls,
        suggestion,
      )
      const factoryData = factory.data as DiscoverFactoryData
      const extraContext = factoryData.extraContext
      const { family: outputFamily, format: outputFormat } = resolveOutput(
        selection.itemType,
        selection.cardinality,
        selection.family,
      )

      const spiderPayload: SpiderNodeData = {
        kind: "spider",
        label: suggestion.label.slice(0, 48) ?? "Spider",
        itemType: selection.itemType,
        cardinality: selection.cardinality,
        outputFamily,
        outputFormat,
        runConcurrency: DEFAULT_RUN_CONCURRENCY,
        extraContext: extraContext?.trim() ? extraContext.trim() : undefined,
        confidence: suggestion.confidence ?? discovery.topConfidence,
        entity: suggestion.entity,
        suggestion,
        discovery,
        runId: discovery.runId,
        buildStatus: "building",
        buildProgress: {
          step: "start",
          detail: "Spawning spider…",
          actions: [],
        },
        runState: "idle",
        detached: false,
        factoryId,
      }

      const factoryWidth =
        Number(factory.style?.width) ||
        NODE_DEFAULT_SIZE["discover-factory"].width
      const spiderSize = NODE_DEFAULT_SIZE.spider
      const previewSize = NODE_DEFAULT_SIZE.preview
      const nestedHeight = factoryHeightWithNestedSpider(spiderSize.height)
      const nestedWidth = Math.max(
        factoryWidth,
        spiderSize.width + FACTORY_SPIDER_INSET.x * 2,
      )

      // Nested spider sits in the factory's bottom slot (relative coords).
      const spiderPosition = {
        x: FACTORY_SPIDER_INSET.x,
        y: nestedHeight - spiderSize.height - FACTORY_SPIDER_INSET.bottom,
      }
      const previewPosition = {
        x: factory.position.x + nestedWidth + SPAWN_GAP_X,
        y: factory.position.y + spiderPosition.y,
      }

      const outputHandle = spiderOutputHandleId(
        outputFormat ?? defaultInterchangeFormat(outputFamily),
      )

      takeSnapshot()

      const spiderNode: Node = {
        id: spiderId,
        type: "spider",
        parentId: factoryId,
        extent: "parent",
        position: spiderPosition,
        draggable: true,
        selected: true,
        data: spiderPayload,
        style: {
          width: spiderSize.width,
          height: spiderSize.height,
          zIndex: 10,
        },
      }

      const previewNode: Node = {
        id: previewId,
        type: "preview",
        position: previewPosition,
        data: { kind: "preview", itemIndex: 0, mode: "auto" },
        style: {
          width: previewSize.width,
          height: previewSize.height,
        },
      }

      setNodes((current) => {
        const withoutOld = current.filter((node) => {
          if (node.id === factoryData.spiderNodeId) return false
          if (node.id === factoryData.previewNodeId) return false
          if (
            node.type === "spider" &&
            (node.data as SpiderNodeData).factoryId === factoryId
          ) {
            return false
          }
          return true
        })

        return [
          ...withoutOld.map((node) => {
            if (node.id !== factoryId) {
              return node.selected ? { ...node, selected: false } : node
            }
            const data = node.data as DiscoverFactoryData
            return {
              ...node,
              selected: false,
              style: {
                ...node.style,
                width: nestedWidth,
                height: nestedHeight,
              },
              data: {
                ...data,
                phase: "building" as const,
                pendingDiscovery: null,
                spiderNodeId: spiderId,
                previewNodeId: previewId,
                spiderNested: true,
                embeddedSpider: null,
                discovery,
              },
            }
          }),
          spiderNode,
          previewNode,
        ]
      })

      setEdges((current) => {
        const removeIds = new Set(
          [factoryData.spiderNodeId, factoryData.previewNodeId].filter(
            (id): id is string => Boolean(id),
          ),
        )
        let next = current.filter(
          (edge) =>
            !removeIds.has(edge.source) && !removeIds.has(edge.target),
        )

        if (urlSourceId) {
          next = next.filter(
            (edge) =>
              !(edge.target === spiderId && edge.targetHandle === "in"),
          )
          next = addEdge(
            {
              id: `e-${urlSourceId}-${spiderId}`,
              source: urlSourceId,
              sourceHandle: "out",
              target: spiderId,
              targetHandle: "in",
              animated: true,
              style: edgeStyle,
              markerEnd,
              reconnectable: true,
            },
            next,
          )
        }

        next = next.filter(
          (edge) =>
            !(edge.target === previewId && edge.targetHandle === "in"),
        )
        next = addEdge(
          {
            id: `e-${spiderId}-${previewId}`,
            source: spiderId,
            sourceHandle: outputHandle,
            target: previewId,
            targetHandle: "in",
            animated: true,
            style: edgeStyle,
            markerEnd,
            reconnectable: true,
          },
          next,
        )

        return next
      })

      setInspectSpiderId(spiderId)
      return { spiderId, spider: spiderPayload, previewId }
    },
    [setEdges, setNodes, takeSnapshot],
  )

  const confirmDiscoverOutput = useCallback(
    (factoryId: string) => {
      const factory = nodesRef.current.find((node) => node.id === factoryId)
      if (!factory) return

      const factoryData = factory.data as DiscoverFactoryData
      const discovery = factoryData.pendingDiscovery ?? factoryData.discovery
      if (!discovery?.suggestions.length) return

      const suggestion =
        discovery.suggestions[factoryData.selectedSuggestionIndex ?? 0] ??
        discovery.suggestions[0]

      const urlEdge = edgesRef.current.find(
        (edge) => edge.target === factoryId && edge.targetHandle === "in",
      )
      const urlSourceId = urlEdge?.source ?? null

      // Spawn spider + preview on canvas once header types are known from discovery.
      const spawned = spawnSpiderGraph(
        factoryId,
        discovery,
        suggestion,
        urlSourceId,
      )
      if (spawned) {
        void buildSpider(factoryId, spawned.spiderId, spawned.spider)
        return
      }

      // Fallback: legacy embed-then-extract path.
      const { spiderId, spider } = embedSpiderInFactory(
        factoryId,
        discovery,
        suggestion,
        urlSourceId,
      )
      void buildSpider(factoryId, spiderId, spider)
    },
    [buildSpider, embedSpiderInFactory, spawnSpiderGraph],
  )

  const materializeSpider = useCallback(
    (factoryId: string, screenPosition: { x: number; y: number }) => {
      const factory = nodesRef.current.find((node) => node.id === factoryId)
      if (!factory) return

      const factoryData = factory.data as DiscoverFactoryData
      if (!factoryData.embeddedSpider || !factoryData.spiderNodeId) return

      const spiderId = factoryData.spiderNodeId
      const flowPosition = screenToFlowPosition(screenPosition)

      takeSnapshot()

      const spiderNode: Node = {
        id: spiderId,
        type: "spider",
        position: flowPosition,
        draggable: true,
        data: {
          kind: "spider",
          ...factoryData.embeddedSpider,
          detached: true,
          factoryId,
        } satisfies SpiderNodeData,
        style: { width: 260, height: 180, zIndex: 1000 },
      }

      setNodes((current) => {
        const already = current.some((node) => node.id === spiderId)
        const cleared = current.map((node) => {
          if (node.id !== factoryId) return node
          const data = node.data as DiscoverFactoryData
          return {
            ...node,
            data: { ...data, embeddedSpider: null },
          }
        })
        return already ? cleared : [...cleared, spiderNode]
      })

      const urlEdge = edgesRef.current.find(
        (edge) => edge.target === factoryId && edge.targetHandle === "in",
      )
      const urlSourceId = urlEdge?.source ?? null

      if (urlSourceId) {
        setEdges((current) => {
          const exists = current.some(
            (edge) =>
              edge.source === urlSourceId &&
              edge.target === spiderId &&
              edge.targetHandle === "in",
          )
          if (exists) return current
          return addEdge(
            {
              id: `e-spider-${Date.now()}`,
              source: urlSourceId,
              sourceHandle: "out",
              target: spiderId,
              targetHandle: "in",
              animated: true,
              style: edgeStyle,
              markerEnd,
              reconnectable: true,
            },
            current,
          )
        })
      }

      // Auto-spawn a preview and wire spider → preview when extracting legacy embeds.
      if (!factoryData.previewNodeId) {
        const previewId = makeCanvasNodeId("preview")
        const spiderSize = NODE_DEFAULT_SIZE.spider
        const previewSize = NODE_DEFAULT_SIZE.preview
        const outputFamily = getSpiderOutputFamily(factoryData.embeddedSpider)
        const outputFormat =
          factoryData.embeddedSpider.outputFormat ??
          defaultInterchangeFormat(outputFamily)
        const previewPosition = {
          x: flowPosition.x + spiderSize.width + SPAWN_GAP_X,
          y: flowPosition.y,
        }

        setNodes((current) => {
          const already = current.some((node) => node.id === previewId)
          if (already) return current
          return [
            ...current.map((node) => {
              if (node.id !== factoryId) return node
              const data = node.data as DiscoverFactoryData
              return {
                ...node,
                data: { ...data, previewNodeId: previewId },
              }
            }),
            {
              id: previewId,
              type: "preview",
              position: previewPosition,
              data: { kind: "preview", itemIndex: 0, mode: "auto" },
              style: {
                width: previewSize.width,
                height: previewSize.height,
              },
            },
          ]
        })

        setEdges((current) =>
          addEdge(
            {
              id: `e-${spiderId}-${previewId}`,
              source: spiderId,
              sourceHandle: spiderOutputHandleId(outputFormat),
              target: previewId,
              targetHandle: "in",
              animated: true,
              style: edgeStyle,
              markerEnd,
              reconnectable: true,
            },
            current.filter(
              (edge) =>
                !(edge.target === previewId && edge.targetHandle === "in"),
            ),
          ),
        )
      }

      setInspectSpiderId(spiderId)
    },
    [screenToFlowPosition, setEdges, setNodes, takeSnapshot],
  )

  const runDiscoverFactory = useCallback(
    async (factoryId: string) => {
      const urls = getUpstreamUrls(factoryId)
      if (urls.length === 0) {
        updateNodeData(factoryId, (data) => {
          const d = data as DiscoverFactoryData
          return {
            ...d,
            phase: "error",
            error: "Connect a text node to the discover input first",
          }
        })
        return
      }

      const factoryNode = nodesRef.current.find((node) => node.id === factoryId)
      const factoryData = factoryNode?.data as DiscoverFactoryData | undefined
      const threshold = factoryData?.confidenceThreshold ?? 0.55
      const maxProbe = factoryData?.maxDiscoverPages ?? 5
      const extraContext = factoryData?.extraContext ?? ""

      const initialSteps = buildDiscoverSteps(urls.length)
      initialSteps[0] = { ...initialSteps[0], status: "running" }

      updateNodeData(factoryId, (data) => {
        const d = data as DiscoverFactoryData
        return {
          ...d,
          phase: "running",
          settingsLocked: true,
          activitySteps: initialSteps,
          error: undefined,
          spiderNodeId: null,
          previewNodeId: null,
          spiderNested: false,
          embeddedSpider: null,
          discovery: null,
          pendingDiscovery: null,
          selectedSuggestionIndex: 0,
          startedAt: Date.now(),
        }
      })

      // Remove any previously spawned spider + preview from this factory
      const previousSpiderId = factoryData?.spiderNodeId
      const previousPreviewId = factoryData?.previewNodeId
      setNodes((current) => {
        const next = current
          .filter((node) => {
            if (node.id === previousSpiderId || node.id === previousPreviewId) {
              return false
            }
            if (node.type !== "spider") return true
            return (node.data as SpiderNodeData).factoryId !== factoryId
          })
          .map((node) => {
            if (node.id !== factoryId) return node
            return {
              ...node,
              style: {
                ...node.style,
                width: NODE_DEFAULT_SIZE["discover-factory"].width,
                height: NODE_DEFAULT_SIZE["discover-factory"].height,
              },
            }
          })
        // Avoid a fresh array when nothing was removed — a no-op identity
        // change retriggers persistence and can cascade into update loops.
        return next.length === current.length &&
          next.every((node, index) => node === current[index])
          ? current
          : next
      })
      if (previousSpiderId || previousPreviewId) {
        setEdges((current) => {
          const next = current.filter(
            (edge) =>
              edge.source !== previousSpiderId &&
              edge.target !== previousSpiderId &&
              edge.source !== previousPreviewId &&
              edge.target !== previousPreviewId,
          )
          return next.length === current.length ? current : next
        })
      }
      if (previousSpiderId) {
        setInspectSpiderId((current) =>
          current === previousSpiderId ? null : current,
        )
      }

      const advanceActivity = (stepId: string, detail?: string) => {
        updateNodeData(factoryId, (data) => {
          const d = data as DiscoverFactoryData
          return {
            ...d,
            activitySteps: setRunningStep(d.activitySteps, stepId, detail),
          }
        })
      }

      const controller = beginFactoryRequest(factoryId)

      try {
        advanceActivity("read", `${urls.length} URL${urls.length === 1 ? "" : "s"} connected`)

        advanceActivity(
          "probe",
          `Fetching ${urls[0].replace(/^https?:\/\//, "").slice(0, 52)}…`,
        )

        const response = await fetch("/api/discover", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            stream: true,
            mode: "quick",
            urls,
            confidenceThreshold: threshold,
            maxProbe,
            extraContext,
          }),
        })

        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          throw new Error(
            payload?.error || `Discover failed (${response.status})`,
          )
        }

        let result: QuickDiscoveryResult | null = null
        let streamError: string | null = null

        await consumeNdjsonStream<DiscoverStreamEvent<QuickDiscoveryResult>>(
          response,
          (event) => {
            if (event.type === "progress") {
              const counter =
                event.index && event.total
                  ? ` (${event.index}/${event.total})`
                  : ""
              if (event.step === "probe") {
                advanceActivity("probe", `${event.detail}${counter}`)
              } else if (
                event.step === "probe-result" ||
                event.step === "probe-error"
              ) {
                advanceActivity("inspect", `${event.detail}${counter}`)
              }
            } else if (event.type === "result") {
              result = event.result
            } else if (event.type === "error") {
              streamError = event.error
            }
          },
        )

        if (streamError) throw new Error(streamError)
        if (!result) {
          throw new Error("No discovery result returned")
        }
        const discovered: QuickDiscoveryResult = result

        advanceActivity(
          "inspect",
          `Probed ${discovered.probedUrls.length} page${discovered.probedUrls.length === 1 ? "" : "s"}`,
        )
        advanceActivity(
          "score",
          `Top confidence ${(discovered.topConfidence * 100).toFixed(0)}%`,
        )

        updateNodeData(factoryId, (data) => {
          const d = data as DiscoverFactoryData
          return {
            ...d,
            phase: "select-output",
            pendingDiscovery: discovered,
            selectedSuggestionIndex: 0,
            discovery: discovered,
            activitySteps: completeAllSteps(
              d.activitySteps,
              discovered.suggestions[0]
                ? `${discovered.suggestions[0].label.slice(0, 40)} · pick output`
                : "Pick an output type",
            ),
          }
        })
      } catch (error) {
        if (controller.signal.aborted) {
          // User pressed Stop — reset the factory to an editable idle state.
          updateNodeData(factoryId, (data) => {
            const d = data as DiscoverFactoryData
            return {
              ...d,
              phase: "idle",
              settingsLocked: false,
              activitySteps: [],
              error: undefined,
              startedAt: undefined,
            }
          })
          return
        }
        updateNodeData(factoryId, (data) => {
          const d = data as DiscoverFactoryData
          return {
            ...d,
            phase: "error",
            error: error instanceof Error ? error.message : "Discover failed",
            activitySteps: d.activitySteps.map((step) =>
              step.status === "running" || step.status === "pending"
                ? { ...step, status: "error" as const }
                : step,
            ),
          }
        })
      } finally {
        if (factoryAbortControllersRef.current.get(factoryId) === controller) {
          factoryAbortControllersRef.current.delete(factoryId)
        }
      }
    },
    [beginFactoryRequest, getUpstreamUrls, setEdges, setNodes, updateNodeData],
  )

  const detachSpider = useCallback(
    (spiderNode: Node, parentNode: Node) => {
      const absolutePosition = {
        x: parentNode.position.x + spiderNode.position.x,
        y: parentNode.position.y + spiderNode.position.y,
      }
      const spiderWidth =
        Number(spiderNode.style?.width) || NODE_DEFAULT_SIZE.spider.width

      setNodes((current) =>
        current.map((node) => {
          if (node.id === spiderNode.id) {
            return {
              ...node,
              parentId: undefined,
              extent: undefined,
              position: absolutePosition,
              data: {
                ...(node.data as SpiderNodeData),
                detached: true,
              },
              style: {
                ...node.style,
                width: spiderWidth,
                zIndex: 1000,
              },
            }
          }
          if (node.id === parentNode.id) {
            const data = node.data as DiscoverFactoryData
            return {
              ...node,
              style: {
                ...node.style,
                width: NODE_DEFAULT_SIZE["discover-factory"].width,
                height: NODE_DEFAULT_SIZE["discover-factory"].height,
              },
              data: {
                ...data,
                spiderNested: false,
              },
            }
          }
          return node
        }),
      )
    },
    [setNodes],
  )

  const handleNodeDragStop = useCallback(
    (_event: MouseEvent | TouchEvent, node: Node) => {
      if (node.type !== "spider" || !node.parentId) return
      const parent = getNode(node.parentId)
      if (!parent) return

      const { width, height } = getNodeSize(parent)
      const margin = 24
      const outside =
        node.position.x < -margin ||
        node.position.y < -margin ||
        node.position.x > width - 80 ||
        node.position.y > height - 60

      if (outside) detachSpider(node, parent)
    },
    [detachSpider, getNode],
  )

  const handleAddNode = useCallback(
    (selection: AddNodeSelection) => {
      if (!addMenu) return
      const node = makeFlowNode(selection.kind, addMenu.flowPos, {
        engineKind:
          selection.kind === "common" ? selection.engineKind : undefined,
      })
      const pending = addMenu.pendingConnection
      const candidate = addMenu.candidates?.find((c) => {
        if (selection.kind === "common") {
          return (
            c.canvasKind === "common" && c.engineKind === selection.engineKind
          )
        }
        return c.canvasKind === selection.kind && !c.engineKind
      })

      const nextNodes = [
        ...nodesRef.current.map((item) => ({ ...item, selected: false })),
        { ...node, selected: true },
      ]

      takeSnapshot()
      setNodes(nextNodes)

      if (pending && candidate) {
        const connection: Connection =
          pending.direction === "from-source"
            ? {
                source: pending.nodeId,
                sourceHandle: pending.handleId,
                target: node.id,
                targetHandle: candidate.newNodeHandle,
              }
            : {
                source: node.id,
                sourceHandle: candidate.newNodeHandle,
                target: pending.nodeId,
                targetHandle: pending.handleId,
              }

        if (isAllowedConnection(connection, nextNodes)) {
          setEdges((current) => {
            const withoutTarget = current.filter(
              (edge) =>
                !(
                  edge.target === connection.target &&
                  (edge.targetHandle ?? null) ===
                    (connection.targetHandle ?? null)
                ),
            )
            return addEdge(
              {
                ...connection,
                style: edgeStyle,
                markerEnd,
                reconnectable: true,
              },
              withoutTarget,
            )
          })
        }
      }

      setAddMenu(null)
    },
    [addMenu, setNodes, setEdges, takeSnapshot],
  )

  const openAddMenuAtScreen = useCallback(
    (screen: { x: number; y: number }) => {
      setAddMenu({
        x: screen.x,
        y: screen.y,
        flowPos: screenToFlowPosition(screen),
      })
    },
    [screenToFlowPosition],
  )

  const openAddMenuAtPointer = useCallback(() => {
    if (!isPointerOverCanvas.current || !pointerScreenRef.current) return
    openAddMenuAtScreen(pointerScreenRef.current)
  }, [openAddMenuAtScreen])

  const openAddMenuAtCanvasCenter = useCallback(() => {
    const rect = canvasAreaRef.current?.getBoundingClientRect()
    if (!rect) return
    openAddMenuAtScreen({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    })
  }, [openAddMenuAtScreen])

  const addNodeAtCanvasCenter = useCallback(
    (request?: AddNodeRequest) => {
      if (!request?.kind) {
        openAddMenuAtCanvasCenter()
        return
      }

      const rect = canvasAreaRef.current?.getBoundingClientRect()
      if (!rect) return
      const flowPos = screenToFlowPosition({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      })

      const node = makeFlowNode(request.kind, flowPos, {
        engineKind:
          request.kind === "common"
            ? (request.engineKind ?? "text-input")
            : undefined,
      })
      takeSnapshot()
      setNodes((current) => [
        ...current.map((item) => ({ ...item, selected: false })),
        { ...node, selected: true },
      ])
    },
    [openAddMenuAtCanvasCenter, screenToFlowPosition, setNodes, takeSnapshot],
  )

  useEffect(() => {
    registerAddNodeHandler(addNodeAtCanvasCenter)
    return () => registerAddNodeHandler(null)
  }, [addNodeAtCanvasCenter, registerAddNodeHandler])

  const trackCanvasPointer = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      isPointerOverCanvas.current = true
      pointerScreenRef.current = { x: event.clientX, y: event.clientY }
    },
    [],
  )

  const handleCanvasPointerLeave = useCallback(() => {
    isPointerOverCanvas.current = false
  }, [])

  const handlePaneClick = useCallback(
    (event: React.MouseEvent) => {
      if (suppressPaneClickRef.current) return

      isPointerOverCanvas.current = true
      pointerScreenRef.current = { x: event.clientX, y: event.clientY }
      openAddMenuAtScreen({ x: event.clientX, y: event.clientY })
    },
    [openAddMenuAtScreen],
  )

  const handlePaneContextMenu = useCallback(
    (event: MouseEvent | React.MouseEvent) => {
      event.preventDefault()
      isPointerOverCanvas.current = true
      pointerScreenRef.current = { x: event.clientX, y: event.clientY }
      openAddMenuAtScreen({ x: event.clientX, y: event.clientY })
    },
    [openAddMenuAtScreen],
  )
  const handleConnect = useCallback(
    (connection: Connection) => {
      if (!isAllowedConnection(connection, nodesRef.current)) return

      takeSnapshot()
      setEdges((current) => {
        const withoutTarget = current.filter(
          (edge) =>
            !(
              edge.target === connection.target &&
              (edge.targetHandle ?? null) === (connection.targetHandle ?? null)
            ),
        )
        return addEdge(
          { ...connection, style: edgeStyle, markerEnd, reconnectable: true },
          withoutTarget,
        )
      })
    },
    [setEdges, takeSnapshot],
  )

  const handleConnectStart = useCallback(
    (_event: MouseEvent | TouchEvent, params: OnConnectStartParams) => {
      if (params.handleType !== "target" || !params.nodeId) return

      const existing = findEdgeToTargetHandle(
        edgesRef.current,
        params.nodeId,
        params.handleId,
      )
      if (!existing) return

      takeSnapshot()
      setEdges((current) => current.filter((edge) => edge.id !== existing.id))
    },
    [setEdges, takeSnapshot],
  )

  const handleConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent, connectionState: FinalConnectionState) => {
      suppressPaneClickRef.current = true

      const finishConnectGesture = () => {
        window.setTimeout(() => {
          suppressPaneClickRef.current = false
        }, 0)
      }

      if (connectionState.isValid === true) {
        finishConnectGesture()
        return
      }
      if (!connectionState.fromNode || !connectionState.fromHandle) {
        finishConnectGesture()
        return
      }

      const clientX =
        "clientX" in event ? event.clientX : event.changedTouches[0]?.clientX
      const clientY =
        "clientY" in event ? event.clientY : event.changedTouches[0]?.clientY
      if (clientX == null || clientY == null) {
        finishConnectGesture()
        return
      }

      const nodeId = connectionState.fromNode.id
      const handleId = connectionState.fromHandle.id ?? null
      const handleType = connectionState.fromHandle.type

      let candidates: ConnectionCandidate[] = []
      let pendingConnection:
        | {
            direction: "from-source" | "from-target"
            nodeId: string
            handleId: string | null
          }
        | undefined

      if (handleType === "source") {
        candidates = getCompatibleTargetCandidates(
          nodeId,
          handleId,
          nodesRef.current,
        )
        pendingConnection = {
          direction: "from-source",
          nodeId,
          handleId,
        }
      } else if (handleType === "target") {
        candidates = getCompatibleSourceCandidates(
          nodeId,
          handleId,
          nodesRef.current,
        )
        pendingConnection = {
          direction: "from-target",
          nodeId,
          handleId,
        }
      }

      if (candidates.length === 0 || !pendingConnection) {
        finishConnectGesture()
        return
      }

      const menuState = {
        x: clientX,
        y: clientY,
        flowPos: screenToFlowPosition({ x: clientX, y: clientY }),
        pendingConnection,
        candidates,
      }

      // Defer so onPaneClick from the same release does not open the free-add menu.
      window.setTimeout(() => {
        setAddMenu(menuState)
        suppressPaneClickRef.current = false
      }, 0)
    },
    [screenToFlowPosition],
  )

  const handleReconnectStart = useCallback(() => {
    edgeReconnectSuccessful.current = false
  }, [])

  const handleReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      if (!isAllowedConnection(newConnection, nodesRef.current)) return

      edgeReconnectSuccessful.current = true
      takeSnapshot()
      setEdges((current) => {
        const withoutTarget = current.filter(
          (edge) =>
            edge.id === oldEdge.id ||
            !(
              edge.target === newConnection.target &&
              (edge.targetHandle ?? null) ===
                (newConnection.targetHandle ?? null)
            ),
        )
        const next = reconnectEdge(oldEdge, newConnection, withoutTarget)
        return next.map((edge) =>
          edge.id === oldEdge.id
            ? {
                ...edge,
                style: edgeStyle,
                markerEnd,
                reconnectable: true,
              }
            : edge,
        )
      })
    },
    [setEdges, takeSnapshot],
  )

  const handleIsValidConnection = useCallback(
    (connection: Connection | Edge) => {
      return isAllowedConnection(
        {
          source: connection.source,
          target: connection.target,
          sourceHandle: connection.sourceHandle ?? null,
          targetHandle: connection.targetHandle ?? null,
        },
        nodesRef.current,
      )
    },
    [],
  )

  const handleReconnectEnd = useCallback(
    (_event: MouseEvent | TouchEvent, edge: Edge) => {
      if (!edgeReconnectSuccessful.current) {
        takeSnapshot()
        setEdges((current) => current.filter((item) => item.id !== edge.id))
      }
      edgeReconnectSuccessful.current = true
    },
    [setEdges, takeSnapshot],
  )

  /** Paste (or duplicate) a clipboard payload onto the canvas. */
  const pasteClipboard = useCallback(
    (payload: CanvasClipboardPayload, options?: { atPointer?: boolean }) => {
      let offset = { x: PASTE_OFFSET, y: PASTE_OFFSET }
      if (
        options?.atPointer &&
        isPointerOverCanvas.current &&
        pointerScreenRef.current
      ) {
        const bounds = clipboardBounds(payload.nodes)
        if (bounds) {
          const flowPos = screenToFlowPosition(pointerScreenRef.current)
          offset = { x: flowPos.x - bounds.x, y: flowPos.y - bounds.y }
        }
      }

      const { nodes: newNodes, edges: newEdges } = materializeClipboardPayload(
        payload,
        offset,
      )
      if (newNodes.length === 0) return

      takeSnapshot()
      setNodes((current) => [
        ...current.map((node) => ({ ...node, selected: false })),
        ...newNodes,
      ])
      if (newEdges.length > 0) {
        setEdges((current) => [...current, ...newEdges])
      }
    },
    [screenToFlowPosition, setEdges, setNodes, takeSnapshot],
  )

  const copySelection = useCallback(() => {
    const payload = collectClipboardPayload(nodesRef.current, edgesRef.current)
    if (!payload) return false
    setCanvasClipboard(payload)
    return true
  }, [])

  const duplicateSelection = useCallback(() => {
    const payload = collectClipboardPayload(nodesRef.current, edgesRef.current)
    if (!payload) return
    pasteClipboard(payload)
  }, [pasteClipboard])

  /** Download the workspace (graph + frozen spider tools) as a JSON file. */
  const handleExportWorkspace = useCallback(async () => {
    const runIds = collectSpiderRunIds(nodesRef.current)
    const tools: Record<string, CompiledTool> = {}
    await Promise.all(
      runIds.map(async (runId) => {
        try {
          const response = await fetch(
            `/api/spider/tool?runId=${encodeURIComponent(runId)}`,
          )
          if (!response.ok) return
          const payload = (await response.json()) as { tool?: CompiledTool }
          if (payload.tool) tools[runId] = payload.tool
        } catch {
          // Tool stays server-side only; the graph still exports.
        }
      }),
    )

    const file = serializeWorkspaceExport(
      {
        title: activeWorkspaceTitle,
        nodes: nodesRef.current,
        edges: edgesRef.current,
        viewport: getViewport(),
      },
      tools,
    )

    const blob = new Blob([JSON.stringify(file, null, 2)], {
      type: "application/json",
    })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = workspaceExportFilename(activeWorkspaceTitle)
    anchor.click()
    URL.revokeObjectURL(url)
  }, [activeWorkspaceTitle, getViewport])

  /** Import a workspace export file into a NEW workspace and switch to it. */
  const handleImportWorkspaceFile = useCallback(
    async (file: File) => {
      const parsed = parseWorkspaceExport(await file.text())
      if (!parsed.ok) {
        window.alert(`Import failed: ${parsed.error}`)
        return
      }

      // Restore frozen tools so imported spiders can run without a rebuild.
      await Promise.all(
        Object.entries(parsed.file.tools).map(([runId, tool]) =>
          fetch("/api/spider/tool", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ runId, tool }),
          }).catch(() => undefined),
        ),
      )

      const created = await createWorkspace({
        title: parsed.file.title,
        nodes: parsed.file.nodes,
        edges: parsed.file.edges,
        viewport: parsed.file.viewport,
      })
      bumpWorkspacesRevision()
      setActiveWorkspaceId(created.id)
    },
    [bumpWorkspacesRevision, setActiveWorkspaceId],
  )

  const onCanvasKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement
    const tag = target.tagName
    if (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      target.isContentEditable
    ) {
      return
    }

    const isMod = event.metaKey || event.ctrlKey

    if (isMod && (event.key === "z" || event.key === "Z")) {
      event.preventDefault()
      if (event.shiftKey) {
        handleRedo()
      } else {
        handleUndo()
      }
      return
    }

    if (isMod && (event.key === "c" || event.key === "C")) {
      // Let native copy win when the user has text selected.
      if (window.getSelection()?.toString()) return
      if (copySelection()) event.preventDefault()
      return
    }

    if (isMod && (event.key === "v" || event.key === "V")) {
      const payload = getCanvasClipboard()
      if (!payload) return
      event.preventDefault()
      pasteClipboard(payload, { atPointer: true })
      return
    }

    if (isMod && (event.key === "d" || event.key === "D")) {
      event.preventDefault()
      duplicateSelection()
      return
    }

    if (isMod) return

    if (event.key === "?") {
      event.preventDefault()
      setHelpOpen(true)
      return
    }

    if (event.shiftKey && (event.key === "A" || event.key === "a")) {
      event.preventDefault()
      openAddMenuAtPointer()
      return
    }

    if (event.key === "f" || event.key === "F") {
      event.preventDefault()
      fitView({ padding: 0.15, duration: 300 })
      return
    }

    if (event.key === ".") {
      event.preventDefault()
      const selected = getNodes().filter((node) => node.selected)
      if (selected.length) {
        fitView({ nodes: selected, padding: 0.4, duration: 300 })
      }
    }
  })

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      onCanvasKeyDown(event)
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [])

  const actions = useMemo<CompileFlowActions>(
    () => ({
      updateNodeData,
      runDiscoverFactory,
      stopDiscoverFactory,
      confirmDiscoverOutput,
      runSpider,
      materializeSpider,
      openSpiderInspect,
      closeSpiderInspect,
      inspectSpiderId,
      openFormulaInspect,
      closeFormulaInspect,
      inspectFormulaId,
      getPreviewSourceId,
      getNodeData,
      getNodeType,
    }),
    [
      closeFormulaInspect,
      closeSpiderInspect,
      confirmDiscoverOutput,
      getNodeData,
      getNodeType,
      getPreviewSourceId,
      inspectFormulaId,
      inspectSpiderId,
      materializeSpider,
      openFormulaInspect,
      openSpiderInspect,
      runDiscoverFactory,
      runSpider,
      stopDiscoverFactory,
      updateNodeData,
    ],
  )

  useEffect(() => {
    const findFactoryId = () =>
      nodesRef.current.find((node) => node.type === "discover-factory")?.id

    const api: CompileFlowAgentApi = {
      snapshot: () =>
        buildCanvasAgentSnapshot({
          workspace: { id: workspaceId, title: activeWorkspaceTitle },
          nodes: nodesRef.current,
          edges: edgesRef.current,
        }),
      yaml: () => canvasAgentSnapshotToYaml(api.snapshot()),
      json: () => api.snapshot(),
      playDiscover: () => {
        const factoryId = findFactoryId()
        if (!factoryId) return { ok: false, error: "no discover-factory node" }
        runDiscoverFactory(factoryId)
        return { ok: true, factoryId }
      },
      confirmDiscover: () => {
        const factoryId = findFactoryId()
        if (!factoryId) return { ok: false, error: "no discover-factory node" }
        confirmDiscoverOutput(factoryId)
        return { ok: true, factoryId }
      },
      stopDiscover: () => {
        const factoryId = findFactoryId()
        if (!factoryId) return { ok: false, error: "no discover-factory node" }
        stopDiscoverFactory(factoryId)
        return { ok: true, factoryId }
      },
      runSpider: () => {
        const spider = nodesRef.current.find((node) => node.type === "spider")
        if (!spider) return { ok: false, error: "no spider node" }
        runSpider(spider.id)
        return { ok: true, spiderId: spider.id }
      },
      setUrlText: (text: string) => {
        const urlNode = nodesRef.current.find((node) => node.type === "url")
        if (!urlNode) return { ok: false, error: "no url node" }
        updateNodeData(urlNode.id, () => ({ kind: "url", url: text }))
        return { ok: true, nodeId: urlNode.id }
      },
    }

    window.__compileflow = api
    return () => {
      if (window.__compileflow === api) delete window.__compileflow
    }
  }, [
    activeWorkspaceTitle,
    confirmDiscoverOutput,
    runDiscoverFactory,
    runSpider,
    stopDiscoverFactory,
    updateNodeData,
    workspaceId,
  ])

  return (
    <CompileFlowProvider value={actions}>
      <div className="absolute inset-0 flex overflow-hidden bg-muted/30">
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <CompileFlowToolbar
          nodeCount={nodes.length}
          saveState={saveState}
          onAddNode={openAddMenuAtCanvasCenter}
          onExport={() => void handleExportWorkspace()}
          onImportFile={(file) => void handleImportWorkspaceFile(file)}
          onOpenHelp={() => setHelpOpen(true)}
        />

        <div
          ref={canvasAreaRef}
          className="relative min-h-0 flex-1 overflow-hidden"
          onPointerEnter={trackCanvasPointer}
          onPointerMove={trackCanvasPointer}
          onPointerLeave={handleCanvasPointerLeave}
        >
          {!persistenceEnabled ? (
            <div className="absolute inset-0 flex items-center justify-center font-mono text-xs text-muted-foreground">
              Loading graph…
            </div>
          ) : (
          <ReactFlow
            className="react-flow-canvas"
            nodes={nodes}
            edges={edges}
            nodeTypes={canvasNodeTypes}
            onNodesChange={handleNodesChange}
            onEdgesChange={handleEdgesChange}
            onConnect={handleConnect}
            onConnectStart={handleConnectStart}
            onConnectEnd={handleConnectEnd}
            onReconnect={handleReconnect}
            onReconnectStart={handleReconnectStart}
            onReconnectEnd={handleReconnectEnd}
            isValidConnection={handleIsValidConnection}
            edgesReconnectable
            onNodeDragStart={handleNodeDragStart}
            onNodeDragStop={handleNodeDragStop}
            onPaneClick={handlePaneClick}
            onPaneContextMenu={handlePaneContextMenu}
            defaultViewport={defaultViewport}
            onViewportChange={handleViewportChange}
            minZoom={0.15}
            maxZoom={2}
            colorMode={isDarkCanvas ? "dark" : "light"}
            deleteKeyCode={["Backspace", "Delete", "x", "X"]}
            panOnDrag={[0, 1]}
            paneClickDistance={
              isMobile ? PANE_CLICK_DISTANCE_MOBILE : PANE_CLICK_DISTANCE_DESKTOP
            }
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              color={isDarkCanvas ? "#232323" : "#d4d4d8"}
              gap={22}
              size={1}
            />
            <Controls
              position="bottom-right"
              showInteractive={false}
              className="react-flow-controls-blender"
            />

            <Panel position="bottom-left">
              <div className="rounded border border-border bg-background/85 px-2 py-1 backdrop-blur-sm">
              <span className="font-mono text-[9px] text-muted-foreground">
                {isMobile
                  ? "Tap empty canvas to add"
                  : "Click empty canvas to add"}
                &nbsp;·&nbsp;Shift+A&nbsp;·&nbsp;X/⌫&nbsp;delete&nbsp;·&nbsp;⌘Z&nbsp;undo
                ·&nbsp;F&nbsp;fit&nbsp;·&nbsp;?&nbsp;shortcuts
              </span>
              </div>
            </Panel>
          </ReactFlow>
          )}

          {addMenu ? (
            <AddNodeMenu
              x={addMenu.x}
              y={addMenu.y}
              allowedKinds={addMenu.allowedKinds}
              candidates={addMenu.candidates}
              autofocusSearch={!isMobile}
              onSelect={handleAddNode}
              onClose={() => setAddMenu(null)}
            />
          ) : null}
        </div>

        <ShortcutHelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
        </div>

        {inspectSpiderId ? (
          <SpiderInspectPanel
            spiderId={inspectSpiderId}
            spider={
              (nodes.find((node) => node.id === inspectSpiderId)?.data as
                | SpiderNodeData
                | undefined) ?? null
            }
            onClose={closeSpiderInspect}
          />
        ) : null}

        {inspectFormulaId ? (
          <FormulaInspectPanel
            formulaId={inspectFormulaId}
            formula={
              (nodes.find((node) => node.id === inspectFormulaId)?.data as
                | FormulaNodeData
                | undefined) ?? null
            }
            onClose={closeFormulaInspect}
          />
        ) : null}
      </div>
    </CompileFlowProvider>
  )
}

export const CompileFlowCanvas = ({ workspaceId }: { workspaceId: string }) => {
  return (
    <ReactFlowProvider>
      <CompileFlowCanvasInner workspaceId={workspaceId} />
    </ReactFlowProvider>
  )
}

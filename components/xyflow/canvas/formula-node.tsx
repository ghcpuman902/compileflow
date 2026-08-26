"use client"

import { memo, useEffect, useRef, useState, startTransition } from "react"
import {
  NodeResizer,
  type NodeProps,
  useNodeConnections,
  useStore,
} from "@xyflow/react"
import {
  Code2,
  FunctionSquare,
  Loader2,
  Play,
  Sparkles,
  Square,
} from "lucide-react"

import {
  BlenderInputSocket,
  BlenderOutputRail,
} from "@/components/xyflow/canvas/blender-node-sockets"
import { useCompileFlow } from "@/components/xyflow/canvas/compile-flow-context"
import { useFlowNodeLayout } from "@/components/xyflow/canvas/use-flow-node-layout"
import { consumeNdjsonStream } from "@/lib/flow/consume-ndjson-stream"
import {
  flowBorderVioletDefault,
  flowBorderVioletSelected,
  flowHeaderViolet,
  flowHeaderVioletControl,
  flowHeaderVioletIcon,
  flowHeaderVioletTitle,
  flowNodeBadge,
  flowNodeBody,
  flowNodeDivider,
  flowNodeHint,
  flowNodeScrollArea,
  flowNodeShell,
  flowResizerHandle,
} from "@/lib/flow/node-chrome"
import { executeTransformInWorker } from "@/lib/client-runtime/execute-transform-worker"
import { resolveNodeOutputValue } from "@/lib/flow/node-output-text"
import type { FlowNodeData, FormulaNodeData } from "@/lib/flow/canvas-types"
import type { BuildStreamEvent } from "@/lib/workflow/pipeline-events"
import { cn } from "@/lib/utils"

const DEFAULT_H = 240
const VIOLET = "#8b5cf6"

type FormulaArtifact = {
  source: string
  lastOutput?: unknown
  lastTest?: FormulaNodeData["lastTest"]
}

const previewSnippet = (value: unknown): string => {
  if (value === undefined) return ""
  try {
    const text = typeof value === "string" ? value : JSON.stringify(value, null, 2)
    return text.split("\n").slice(0, 5).join("\n")
  } catch {
    return String(value)
  }
}

export const FormulaNode = memo(function FormulaNode({
  id,
  data,
  selected,
}: NodeProps & { data: FormulaNodeData }) {
  const {
    updateNodeData,
    openFormulaInspect,
    inspectFormulaId,
  } = useCompileFlow()
  const { shellRef, userSized, handleResizeStart } = useFlowNodeLayout(
    id,
    DEFAULT_H,
  )
  const [intentValue, setIntentValue] = useState(data.intent || "")
  const [editing, setEditing] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const connections = useNodeConnections({
    id,
    handleType: "target",
    handleId: "in",
  })
  const sourceId = connections[0]?.source ?? null
  const sourceHandle = connections[0]?.sourceHandle ?? null
  const sourceNode = useStore((state) =>
    sourceId ? state.nodes.find((node) => node.id === sourceId) : undefined,
  )

  useEffect(() => {
    setIntentValue(data.intent || "")
  }, [data.intent])

  useEffect(() => {
    if (editing) textareaRef.current?.focus()
  }, [editing])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const isBuilding = data.buildStatus === "building"
  const isRunning = data.runState === "running"
  const canPlay = data.buildStatus === "approved" && Boolean(data.toolSource) && !isRunning
  const isInspecting = inspectFormulaId === id

  const sample = sourceNode
    ? resolveNodeOutputValue(
        sourceNode.type,
        sourceNode.data as FlowNodeData,
        sourceHandle,
      )
    : null
  const hasSample = sourceNode !== undefined && sample !== null && sample !== ""

  const commitIntent = () => {
    startTransition(() => {
      updateNodeData(id, (current) => ({
        ...(current as FormulaNodeData),
        intent: intentValue,
      }))
    })
    setEditing(false)
  }

  const handleStop = () => {
    abortRef.current?.abort()
    abortRef.current = null
    updateNodeData(id, (current) => {
      const formula = current as FormulaNodeData
      return {
        ...formula,
        buildStatus: formula.buildStatus === "building" ? "failed" : formula.buildStatus,
        runState: "idle",
        lastError: formula.buildStatus === "building" ? "Stopped by user" : formula.lastError,
      }
    })
  }

  const handleBuild = async () => {
    if (!intentValue.trim() || isBuilding || isRunning) return
    if (!hasSample) {
      updateNodeData(id, (current) => ({
        ...(current as FormulaNodeData),
        lastError: "Connect an upstream node and Play it so Formula has a sample.",
      }))
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    updateNodeData(id, (current) => ({
      ...(current as FormulaNodeData),
      intent: intentValue,
      buildStatus: "building",
      lastError: undefined,
      buildProgress: { step: "start", detail: "Starting factory…", history: [] },
    }))

    try {
      const response = await fetch("/api/formula/build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ intent: intentValue.trim(), sample }),
      })

      if (!response.ok) {
        const payload = await response.json().catch(() => null)
        throw new Error(payload?.error || `Build failed (${response.status})`)
      }

      let artifact: FormulaArtifact | null = null
      let streamError: string | null = null

      await consumeNdjsonStream<BuildStreamEvent<FormulaArtifact>>(
        response,
        (event) => {
          if (event.type === "progress") {
            const entry = {
              step: event.step,
              detail: event.detail,
              at: Date.now(),
            }
            updateNodeData(id, (current) => {
              const formula = current as FormulaNodeData
              const history = [
                ...(formula.buildProgress?.history ?? []),
                entry,
              ].slice(-32)
              return {
                ...formula,
                buildProgress: {
                  step: event.step,
                  detail: event.detail,
                  history,
                },
              }
            })
          } else if (event.type === "result") {
            artifact = event.artifact
          } else if (event.type === "error") {
            streamError = event.error
          }
        },
      )

      if (streamError) throw new Error(streamError)
      if (!artifact) throw new Error("Factory produced no transform")
      const built = artifact as FormulaArtifact

      updateNodeData(id, (current) => ({
        ...(current as FormulaNodeData),
        buildStatus: "approved",
        buildProgress: undefined,
        toolSource: built.source,
        lastTest: built.lastTest,
        lastOutput: built.lastOutput,
        lastError: undefined,
      }))
    } catch (error) {
      const stopped = controller.signal.aborted
      updateNodeData(id, (current) => ({
        ...(current as FormulaNodeData),
        buildStatus: "failed",
        lastError: stopped
          ? "Stopped by user"
          : error instanceof Error
            ? error.message
            : "Build failed",
      }))
    } finally {
      if (abortRef.current === controller) abortRef.current = null
    }
  }

  const handlePlay = async () => {
    if (!canPlay || !data.toolSource) return

    updateNodeData(id, (current) => ({
      ...(current as FormulaNodeData),
      runState: "running",
      lastError: undefined,
    }))

    try {
      const result = await executeTransformInWorker(data.toolSource, sample)
      if (result.error) {
        updateNodeData(id, (current) => ({
          ...(current as FormulaNodeData),
          runState: "error",
          lastError: result.error,
        }))
        return
      }
      updateNodeData(id, (current) => ({
        ...(current as FormulaNodeData),
        runState: "done",
        lastOutput: result.output,
        lastError: undefined,
      }))
    } catch (error) {
      updateNodeData(id, (current) => ({
        ...(current as FormulaNodeData),
        runState: "error",
        lastError: error instanceof Error ? error.message : String(error),
      }))
    }
  }

  const outputSnippet = previewSnippet(data.lastOutput)

  return (
    <div
      ref={shellRef}
      className={flowNodeShell(selected, {
        borderDefault: flowBorderVioletDefault,
        borderSelected: flowBorderVioletSelected,
        clipContent: false,
        extra: "bg-violet-50/40 dark:bg-[#161620]",
      })}
      style={{
        width: "100%",
        minHeight: DEFAULT_H,
        ...(userSized ? { height: "100%" } : {}),
      }}
    >
      <BlenderInputSocket label="in" color={VIOLET} />
      <BlenderOutputRail
        formats={[{ id: "out", label: "out", color: VIOLET, formatKey: "out" }]}
      />

      <NodeResizer
        isVisible={selected}
        minWidth={260}
        minHeight={DEFAULT_H}
        lineStyle={{ border: "1px solid rgba(139,92,246,0.35)" }}
        handleStyle={flowResizerHandle(VIOLET)}
        onResizeStart={handleResizeStart}
      />

      <div className={flowHeaderViolet}>
        <FunctionSquare className={flowHeaderVioletIcon} aria-hidden />
        <span className={flowHeaderVioletTitle}>Formula</span>
        {isBuilding || isRunning ? (
          <Loader2
            className="size-3 animate-spin text-violet-500"
            aria-hidden
          />
        ) : null}

        <div className="ml-auto flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => openFormulaInspect(id)}
            className={cn(
              flowHeaderVioletControl,
              isInspecting && "bg-violet-500/20 text-violet-800 dark:text-violet-200",
            )}
            title="Inspect generated script"
            aria-label="Inspect formula script"
            aria-pressed={isInspecting}
          >
            <Code2 className="size-3" />
          </button>
          {isBuilding ? (
            <button
              type="button"
              onClick={handleStop}
              className={flowHeaderVioletControl}
              title="Stop factory"
              aria-label="Stop factory"
            >
              <Square className="size-3 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleBuild()}
              className={flowHeaderVioletControl}
              title={
                !intentValue.trim()
                  ? "Describe the transform first"
                  : !hasSample
                    ? "Connect and Play an upstream node for a sample"
                    : "Build transform with the factory"
              }
              aria-label="Build formula"
              disabled={!intentValue.trim()}
            >
              <Sparkles className="size-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void handlePlay()}
            className={flowHeaderVioletControl}
            title={
              canPlay
                ? "Play in this browser — 0 server calls"
                : "Play is disabled until the factory freezes a transform"
            }
            aria-label="Play formula"
            disabled={!canPlay}
          >
            <Play className="size-3" />
          </button>
        </div>
      </div>

      <div
        className={cn(
          userSized ? flowNodeScrollArea : "",
          "flex w-full flex-col gap-1.5 p-2.5 pl-3",
        )}
      >
        {data.buildStatus === "approved" ? (
          <span
            className="w-fit rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 font-mono text-[9px] text-violet-700 dark:border-violet-800/50 dark:bg-violet-950/50 dark:text-violet-300"
            title="After freeze, Play runs in a Web Worker"
          >
            Factory-born — 0 server calls on Play
          </span>
        ) : (
          <span className={flowNodeBadge}>
            {data.buildStatus === "building"
              ? "building"
              : data.buildStatus === "failed"
                ? "failed"
                : "unbuilt"}
          </span>
        )}

        {editing ? (
          <textarea
            ref={textareaRef}
            value={intentValue}
            onChange={(event) => setIntentValue(event.target.value)}
            onBlur={commitIntent}
            onKeyDown={(event) => {
              if (event.key === "Escape") commitIntent()
            }}
            className="nodrag nowheel min-h-16 w-full resize-none rounded border border-input bg-background px-1.5 py-1 font-mono text-[11px] leading-relaxed text-violet-900 outline-none dark:text-violet-200"
            placeholder="e.g. uppercase each line and drop empties"
            aria-label="Formula intent"
          />
        ) : (
          <div
            className="nodrag min-h-12 cursor-text rounded border border-transparent px-0.5 py-0.5"
            onDoubleClick={() => setEditing(true)}
            role="button"
            tabIndex={0}
            aria-label="Edit formula intent"
            onKeyDown={(event) => {
              if (event.key === "Enter") setEditing(true)
            }}
          >
            {intentValue ? (
              <p className="font-mono text-[11px] leading-relaxed text-violet-800 dark:text-violet-300">
                {intentValue}
              </p>
            ) : (
              <span className={flowNodeHint}>
                double-click to describe the transform
              </span>
            )}
          </div>
        )}

        {isBuilding ? (
          <p className={cn(flowNodeDivider, "pt-1.5 font-mono text-[9px] text-violet-600 dark:text-violet-400")}>
            {data.buildProgress?.detail ?? "Agent writing & testing transform…"}
          </p>
        ) : null}

        {data.lastError ? (
          <p className={cn(flowNodeBody, "text-destructive")}>{data.lastError}</p>
        ) : null}

        {outputSnippet ? (
          <pre className={cn(flowNodeDivider, "max-h-20 overflow-hidden pt-1.5 font-mono text-[10px] leading-relaxed text-foreground/75")}>
            {outputSnippet}
          </pre>
        ) : null}
      </div>
    </div>
  )
})

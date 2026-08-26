"use client"

import { memo, useMemo, useState, startTransition } from "react"
import {
  NodeResizer,
  type NodeProps,
  useReactFlow,
  useStore,
} from "@xyflow/react"
import { ChevronDown, Loader2, Play, Workflow } from "lucide-react"

import { useCompileFlow } from "@/components/xyflow/canvas/compile-flow-context"
import {
  BlenderInputSocket,
  BlenderOutputRail,
} from "@/components/xyflow/canvas/blender-node-sockets"
import { useFlowNodeLayout } from "@/components/xyflow/canvas/use-flow-node-layout"
import { EngineNodePicker } from "@/components/xyflow/canvas/engine-node-picker"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  flowBorderEmeraldDefault,
  flowBorderEmeraldSelected,
  flowNodeHint,
  flowNodeIconButton,
  flowNodeInput,
  flowNodeScrollArea,
  flowNodeShell,
  flowResizerHandle,
} from "@/lib/flow/node-chrome"
import type { CommonNodeData } from "@/lib/flow/canvas-types"
import { ensureClientEngineBootstrapped } from "@/lib/engine/bootstrap-client"
import { getNodeDefinition } from "@/lib/engine/nodes/registry"
import { socketColor, socketLabel } from "@/lib/engine/types/sockets"
import { filterEdgesForCommonKind } from "@/lib/flow/connection-rules"
import { compileCommonSubgraph } from "@/lib/engine/adapters/canvas"
import { executeClientWorkflow } from "@/lib/engine/executor/run-client"
import { graphNeedsServer } from "@/lib/engine/nodes/server-only"
import { cn } from "@/lib/utils"
import { runCommonWorkflowAction } from "@/app/actions/workflow"

const DEFAULT_H = 200

ensureClientEngineBootstrapped()

export const CommonNode = memo(function CommonNode({
  id,
  data,
  selected,
}: NodeProps & { data: CommonNodeData }) {
  const { updateNodeData } = useCompileFlow()
  const { setEdges } = useReactFlow()
  const { shellRef, userSized, handleResizeStart } = useFlowNodeLayout(
    id,
    DEFAULT_H,
  )
  const [isRunning, setIsRunning] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const nodes = useStore((state) => state.nodes)
  const edges = useStore((state) => state.edges)

  const def = useMemo(() => {
    ensureClientEngineBootstrapped()
    return getNodeDefinition(data.engineKind)
  }, [data.engineKind])

  const handleKindChange = (engineKind: string) => {
    const next = getNodeDefinition(engineKind)
    setPickerOpen(false)
    startTransition(() => {
      updateNodeData(id, () => ({
        kind: "common",
        engineKind,
        config: { ...(next?.defaultConfig ?? {}) },
        runState: "idle",
        lastRunSummary: undefined,
        lastDiagnostics: undefined,
        lastOutputs: undefined,
      }))
      setEdges((current) => filterEdgesForCommonKind(current, id, engineKind))
    })
  }

  const handleConfigTextChange = (key: string, value: string) => {
    startTransition(() => {
      updateNodeData(id, (current) => {
        const common = current as CommonNodeData
        return {
          ...common,
          config: { ...common.config, [key]: value },
        }
      })
    })
  }

  const handleRun = async () => {
    setIsRunning(true)
    updateNodeData(id, (current) => ({
      ...(current as CommonNodeData),
      runState: "running",
    }))
    try {
      const graph = compileCommonSubgraph(nodes, edges, [id])
      const result = graphNeedsServer(graph)
        ? await runCommonWorkflowAction({
            graph,
            sinkNodeId: id,
          })
        : await executeClientWorkflow(graph, id)
      updateNodeData(id, (current) => ({
        ...(current as CommonNodeData),
        runState: result.ok ? "done" : "error",
        lastRunSummary: result.summary,
        lastDiagnostics: result.diagnostics,
        lastOutputs: result.outputs,
      }))
    } catch (err) {
      updateNodeData(id, (current) => ({
        ...(current as CommonNodeData),
        runState: "error",
        lastRunSummary: err instanceof Error ? err.message : String(err),
      }))
    } finally {
      setIsRunning(false)
    }
  }

  const inputPorts = def?.inputs ?? []
  const outputPorts = def?.outputs ?? []
  const accent = def?.color ?? "#94a3b8"
  const showTextConfig =
    data.engineKind === "text-input" ||
    Object.prototype.hasOwnProperty.call(data.config, "text")

  return (
    <div
      ref={shellRef}
      className={flowNodeShell(selected, {
        borderDefault: flowBorderEmeraldDefault,
        borderSelected: flowBorderEmeraldSelected,
        clipContent: false,
      })}
      style={{
        width: "100%",
        minHeight: DEFAULT_H,
        ...(userSized ? { height: "100%" } : {}),
      }}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={240}
        minHeight={DEFAULT_H}
        lineStyle={{ border: `1px solid ${accent}55` }}
        handleStyle={flowResizerHandle(accent)}
        onResizeStart={handleResizeStart}
      />

      <div
        className="flex shrink-0 items-center gap-1.5 border-b px-2 py-1.5"
        style={{
          borderColor: `${accent}33`,
          background: `${accent}14`,
        }}
      >
        <Workflow
          className="size-3.5 shrink-0"
          style={{ color: accent }}
          aria-hidden
        />

        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="nodrag nowheel flex min-w-0 flex-1 items-center gap-1 rounded px-1 py-0.5 text-left hover:bg-black/5 dark:hover:bg-white/5"
              aria-label="Change transform type"
              title="Change transform type"
            >
              <span className="truncate font-mono text-[10px] font-bold uppercase tracking-wide text-foreground">
                {def?.label ?? data.engineKind}
              </span>
              <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            side="bottom"
            sideOffset={6}
            className="z-200 w-auto border-0 bg-transparent p-0 shadow-none ring-0"
            onOpenAutoFocus={(event) => event.preventDefault()}
          >
            <EngineNodePicker
              value={data.engineKind}
              onSelect={handleKindChange}
              compact
            />
          </PopoverContent>
        </Popover>

        <div className="ml-auto flex items-center gap-1">
          {isRunning ? (
            <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
          ) : (
            <button
              type="button"
              onClick={handleRun}
              className={flowNodeIconButton}
              title="Run transform subgraph"
              aria-label="Run transform subgraph"
            >
              <Play className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <div
        className={cn(
          userSized ? flowNodeScrollArea : "",
          "flex w-full flex-col gap-2 p-2",
        )}
      >
          {showTextConfig ? (
            <textarea
              className={cn(flowNodeInput, "min-h-16")}
              value={String(data.config.text ?? "")}
              onChange={(event) =>
                handleConfigTextChange("text", event.target.value)
              }
              placeholder="Text / HTML / CSV…"
              aria-label="Node text config"
            />
          ) : null}

          {data.engineKind === "html-to-markdown" ? (
            <input
              className={flowNodeInput}
              value={String(data.config.baseUrl ?? "")}
              onChange={(event) =>
                handleConfigTextChange("baseUrl", event.target.value)
              }
              placeholder="baseUrl (optional)"
              aria-label="Base URL"
            />
          ) : null}

          {data.lastRunSummary ? (
            <div className="rounded border border-border/60 bg-muted/20 p-1.5 font-mono text-[9px] text-muted-foreground">
              {data.lastRunSummary}
            </div>
          ) : (
            <span className={flowNodeHint}>
              {def?.description ?? "Deterministic transform"}
            </span>
          )}

          {data.lastDiagnostics && data.lastDiagnostics.length > 0 ? (
            <ul className="max-h-16 space-y-0.5 overflow-y-auto font-mono text-[8px] text-amber-700 dark:text-amber-400">
              {data.lastDiagnostics.slice(0, 4).map((d, i) => (
                <li key={`${d.code}-${i}`}>
                  [{d.severity}] {d.message}
                </li>
              ))}
            </ul>
          ) : null}
      </div>

      <BlenderOutputRail
        formats={outputPorts.map((port) => ({
          id: port.id,
          label: port.label ?? socketLabel(port.type),
          color: socketColor(port.type),
          formatKey: port.id,
        }))}
      />

      {inputPorts.map((port, index) => (
        <BlenderInputSocket
          key={port.id}
          id={port.id}
          label={port.label ?? socketLabel(port.type)}
          color={socketColor(port.type)}
          top={48 + index * 22}
        />
      ))}
    </div>
  )
})

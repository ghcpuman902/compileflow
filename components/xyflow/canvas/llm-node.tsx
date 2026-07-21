"use client"

import { memo, useEffect, useRef, useState, startTransition } from "react"
import { Handle, NodeResizer, Position, type NodeProps, useNodeConnections, useStore } from "@xyflow/react"
import { Bot, Loader2, Play, Square } from "lucide-react"

import { useCompileFlow } from "@/components/xyflow/canvas/compile-flow-context"
import {
  flowBorderVioletDefault,
  flowBorderVioletSelected,
  flowHandleStyle,
  flowHeaderViolet,
  flowHeaderVioletIcon,
  flowHeaderVioletTitle,
  flowNodeHint,
  flowNodeShell,
  flowResizerHandle,
  flowNodeIconButton,
} from "@/lib/flow/node-chrome"
import type { FlowNodeData, LlmNodeData } from "@/lib/flow/canvas-types"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"

import { consumeTextStream } from "@/lib/flow/consume-text-stream"
import { resolveNodeOutputText } from "@/lib/flow/node-output-text"

const DEFAULT_H = 240
const PREVIEW_SNIPPET_LINES = 6

export const LlmNode = memo(function LlmNode({
  id,
  data,
  selected,
}: NodeProps & { data: LlmNodeData }) {
  const { updateNodeData, getNodeData, getNodeType } = useCompileFlow()
  const [editing, setEditing] = useState(false)
  const [promptValue, setPromptValue] = useState(data.prompt || "")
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
    setPromptValue(data.prompt || "")
  }, [data.prompt])

  useEffect(() => {
    if (editing) textareaRef.current?.focus()
  }, [editing])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const commitPrompt = () => {
    startTransition(() => {
      updateNodeData(id, (current) => ({ ...(current as LlmNodeData), prompt: promptValue }))
    })
    setEditing(false)
  }

  const [isRunning, setIsRunning] = useState(false)

  const handleStop = () => {
    abortRef.current?.abort()
    abortRef.current = null
    setIsRunning(false)
    updateNodeData(id, (current) => ({
      ...(current as LlmNodeData),
      streaming: false,
    }))
  }
  
  const handleRun = async () => {
    if (!promptValue.trim() || isRunning) return

    abortRef.current?.abort()
    const abortController = new AbortController()
    abortRef.current = abortController

    setIsRunning(true)
    updateNodeData(id, (current) => ({
      ...(current as LlmNodeData),
      preview: "",
      streaming: true,
    }))
    
    let inputText = ""
    if (sourceId) {
      const sourceType = getNodeType(sourceId) ?? sourceNode?.type ?? null
      const nodeData = getNodeData(sourceId)
      inputText = resolveNodeOutputText(sourceType, nodeData, sourceHandle)
      if (!inputText.trim() && sourceNode?.data) {
        inputText = resolveNodeOutputText(
          sourceType,
          sourceNode.data as FlowNodeData,
          sourceHandle,
        )
      }
    }

    try {
      const response = await fetch("/api/llm/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: promptValue,
          inputText: inputText || "No input provided.",
          reasoningLevel: data.reasoningLevel,
          outputMethod: data.outputMethod,
        }),
        signal: abortController.signal,
      })

      const result = await consumeTextStream(response, {
        signal: abortController.signal,
        onChunk: (text) => {
          updateNodeData(id, (current) => ({
            ...(current as LlmNodeData),
            preview: text,
            streaming: true,
          }))
        },
      })

      if (result.ok) {
        updateNodeData(id, (current) => ({
          ...(current as LlmNodeData),
          preview: result.text,
          streaming: false,
        }))
      } else if (result.error !== "Aborted") {
        updateNodeData(id, (current) => ({
          ...(current as LlmNodeData),
          preview: `Error: ${result.error}`,
          streaming: false,
        }))
      } else {
        updateNodeData(id, (current) => ({
          ...(current as LlmNodeData),
          streaming: false,
        }))
      }
    } catch (error) {
      if (abortController.signal.aborted) {
        updateNodeData(id, (current) => ({
          ...(current as LlmNodeData),
          streaming: false,
        }))
      } else {
        updateNodeData(id, (current) => ({
          ...(current as LlmNodeData),
          preview: `Error: ${String(error)}`,
          streaming: false,
        }))
      }
    } finally {
      if (abortRef.current === abortController) {
        abortRef.current = null
      }
      setIsRunning(false)
    }
  }

  const previewSnippet = data.preview
    ? data.preview.split("\n").slice(0, PREVIEW_SNIPPET_LINES).join("\n")
    : ""

  return (
    <div
      className={flowNodeShell(selected, {
        borderDefault: flowBorderVioletDefault,
        borderSelected: flowBorderVioletSelected,
        clipContent: false,
      })}
      style={{ width: "100%", height: "100%", minHeight: DEFAULT_H }}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={240}
        minHeight={DEFAULT_H}
        lineStyle={{ border: "1px solid rgba(139,92,246,0.35)" }}
        handleStyle={flowResizerHandle("#8b5cf6")}
      />

      <div className={flowHeaderViolet}>
        <Bot className={flowHeaderVioletIcon} aria-hidden />
        <span className={flowHeaderVioletTitle}>LLM (Gemini)</span>
        
        <div className="ml-auto flex items-center gap-1">
          {isRunning ? (
            <>
              <Loader2 className="size-3.5 animate-spin text-violet-500" aria-hidden />
              <button
                type="button"
                onClick={handleStop}
                className={flowNodeIconButton}
                title="Stop streaming"
                aria-label="Stop streaming"
              >
                <Square className="size-3 fill-current" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleRun}
              className={flowNodeIconButton}
              title="Run Prompt"
              aria-label="Run prompt"
            >
              <Play className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 p-2 border-b border-border/50 bg-muted/10">
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-[9px] text-muted-foreground uppercase">Reasoning</span>
            <Select 
              value={data.reasoningLevel || "none"} 
              onValueChange={(val) => updateNodeData(id, (current) => ({ ...(current as LlmNodeData), reasoningLevel: val as LlmNodeData["reasoningLevel"] }))}
            >
              <SelectTrigger className="h-6 nodrag nowheel bg-background text-[10px] font-mono px-2">
                <SelectValue placeholder="Reasoning" />
              </SelectTrigger>
              <SelectContent className="font-mono text-[10px]">
                <SelectItem value="none">None</SelectItem>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="high">High</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-mono text-[9px] text-muted-foreground uppercase">Output</span>
            <Select 
              value={data.outputMethod || "text"} 
              onValueChange={(val) => updateNodeData(id, (current) => ({ ...(current as LlmNodeData), outputMethod: val as LlmNodeData["outputMethod"] }))}
            >
              <SelectTrigger className="h-6 nodrag nowheel bg-background text-[10px] font-mono px-2">
                <SelectValue placeholder="Method" />
              </SelectTrigger>
              <SelectContent className="font-mono text-[10px]">
                <SelectItem value="text">Text</SelectItem>
                <SelectItem value="json">JSON</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="nodrag nowheel min-h-0 flex-1 overflow-y-auto">
        {editing ? (
          <textarea
            ref={textareaRef}
            value={promptValue}
            onChange={(event) => setPromptValue(event.target.value)}
            onBlur={commitPrompt}
            onKeyDown={(event) => {
              if (event.key === "Escape") commitPrompt()
            }}
            className="h-full w-full resize-none bg-transparent px-2.5 py-2 font-mono text-[11px] leading-relaxed text-violet-900 outline-none dark:text-violet-200"
            placeholder={"Enter your prompt here..."}
            aria-label="Prompt text"
          />
        ) : (
          <div
            className="group h-full cursor-text px-2.5 py-2"
            onDoubleClick={() => setEditing(true)}
            role="button"
            tabIndex={0}
            aria-label="Edit prompt text"
            onKeyDown={(event) => {
              if (event.key === "Enter") setEditing(true)
            }}
          >
            {promptValue ? (
              <div className="space-y-0.5">
                {promptValue.split("\n").map((line, index) => (
                  <div
                    key={index}
                    className="font-mono text-[11px] leading-relaxed text-violet-700 transition-colors group-hover:text-violet-900 dark:text-violet-400/80 dark:group-hover:text-violet-300"
                  >
                    {line || "\u00A0"}
                  </div>
                ))}
              </div>
            ) : (
              <span className={flowNodeHint}>double-click to edit prompt</span>
            )}
          </div>
        )}
      </div>

      {(data.streaming || data.preview) ? (
        <div
          className={cn(
            "border-t border-border/50 p-2",
            data.streaming
              ? "bg-violet-50/60 dark:bg-violet-950/20"
              : "bg-emerald-50/50 dark:bg-emerald-950/20",
          )}
        >
          <span
            className={cn(
              "font-mono text-[9px] uppercase block mb-1",
              data.streaming
                ? "text-violet-600/80 dark:text-violet-400/80"
                : "text-emerald-600/80",
            )}
          >
            {data.streaming ? "Streaming output" : "Preview output ready"}
          </span>
          {previewSnippet ? (
            <pre className="max-h-24 overflow-hidden whitespace-pre-wrap font-mono text-[10px] leading-relaxed text-foreground/75">
              {previewSnippet}
            </pre>
          ) : null}
        </div>
      ) : null}

      <Handle
        type="target"
        position={Position.Left}
        id="in"
        isConnectableStart
        title="Connect input text"
        style={flowHandleStyle("#8b5cf6", "left")}
      />
      <Handle
        type="source"
        position={Position.Right}
        id="out"
        style={flowHandleStyle("#8b5cf6", "right")}
      />
    </div>
  )
})

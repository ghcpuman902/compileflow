"use client"

import {
  CheckCircle2,
  Circle,
  Loader2,
  Terminal,
  XCircle,
} from "lucide-react"
import type { BundledLanguage } from "shiki"

import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
} from "@/components/ai-elements/chain-of-thought"
import { CodeBlock } from "@/components/ai-elements/code-block"
import {
  Reasoning,
  ReasoningContent,
  ReasoningTrigger,
} from "@/components/ai-elements/reasoning"
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
} from "@/components/ai-elements/tool"
import { cn } from "@/lib/utils"
import type { BuildAction, BuildActionStatus } from "@/lib/flow/canvas-types"
import type { ProgressPart } from "@/lib/workflow/pipeline-events"

type BuildAgentTimelineProps = {
  actions: BuildAction[]
  isBuilding?: boolean
  className?: string
}

const actionIcon = (status: BuildActionStatus, isLatestRunning: boolean) => {
  if (status === "error") return XCircle
  if (status === "complete") return CheckCircle2
  if (status === "running" || isLatestRunning) return Loader2
  return Circle
}

const cotStatus = (
  status: BuildActionStatus
): "complete" | "active" | "pending" => {
  if (status === "running") return "active"
  if (status === "complete" || status === "error") return "complete"
  return "pending"
}

const toolState = (
  status: ProgressPart["status"]
): "input-streaming" | "input-available" | "output-available" | "output-error" => {
  if (status === "error") return "output-error"
  if (status === "complete") return "output-available"
  if (status === "running") return "input-available"
  return "input-streaming"
}

const asLanguage = (language?: string): BundledLanguage => {
  if (language === "javascript" || language === "js") return "javascript"
  if (language === "typescript" || language === "ts") return "typescript"
  if (language === "json") return "json"
  if (language === "bash" || language === "shell") return "bash"
  return "javascript"
}

const PartView = ({ part }: { part: ProgressPart }) => {
  if (part.kind === "reasoning" && part.text) {
    return (
      <Reasoning
        className="mb-2 rounded-md border border-border px-2"
        defaultOpen={part.status === "running"}
        isStreaming={part.status === "running"}
      >
        <ReasoningTrigger
          className="py-2 font-mono text-[11px]"
          getThinkingMessage={(streaming) =>
            streaming ? (
              <span>Thinking…</span>
            ) : (
              <span>{part.title || "Thinking"}</span>
            )
          }
        />
        <ReasoningContent className="pb-2 font-mono text-[10px]">
          {part.text}
        </ReasoningContent>
      </Reasoning>
    )
  }

  if (part.kind === "code" && part.text) {
    return (
      <div className="mb-2 space-y-1">
        <p className="font-mono text-[10px] text-muted-foreground">{part.title}</p>
        <CodeBlock
          code={part.text}
          language={asLanguage(part.language)}
          className="max-h-56 overflow-auto text-[10px]"
        />
      </div>
    )
  }

  if (part.kind === "log" && part.text) {
    return (
      <div className="mb-2 space-y-1">
        <p className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
          <Terminal className="size-3" aria-hidden />
          {part.title}
        </p>
        <pre
          className={cn(
            "max-h-48 overflow-auto rounded-md border border-border bg-muted/40 p-2 font-mono text-[10px] leading-relaxed whitespace-pre-wrap break-all",
            part.status === "error" && "border-destructive/40 text-destructive",
          )}
        >
          {part.text}
        </pre>
      </div>
    )
  }

  if (part.kind === "tool") {
    return (
      <Tool
        className="mb-2"
        defaultOpen={part.status === "running" || part.status === "error"}
      >
        <ToolHeader
          type="dynamic-tool"
          toolName={part.title}
          title={part.title}
          state={toolState(part.status)}
          className="p-2 font-mono text-[11px]"
        />
        <ToolContent className="space-y-2 p-2">
          {part.input !== undefined ? <ToolInput input={part.input} /> : null}
          {part.output !== undefined || part.errorText ? (
            <ToolOutput output={part.output} errorText={part.errorText} />
          ) : null}
          {part.text ? (
            <pre className="max-h-40 overflow-auto rounded-md bg-muted/40 p-2 font-mono text-[10px] whitespace-pre-wrap break-all">
              {part.text}
            </pre>
          ) : null}
        </ToolContent>
      </Tool>
    )
  }

  return null
}

export const BuildAgentTimeline = ({
  actions,
  isBuilding = false,
  className,
}: BuildAgentTimelineProps) => {
  if (actions.length === 0) {
    return (
      <p className={cn("font-mono text-[11px] text-muted-foreground", className)}>
        Waiting for agent events…
      </p>
    )
  }

  const latestRunningId = [...actions]
    .reverse()
    .find((action) => action.status === "running")?.id
  const latestErrorId = [...actions]
    .reverse()
    .find((action) => action.status === "error")?.id

  return (
    <div
      className={cn("space-y-3", className)}
      role="log"
      aria-live="polite"
      aria-label="Build agent timeline"
    >
      {actions.map((action) => {
        const isLatestRunning = action.id === latestRunningId
        const defaultOpen =
          action.id === latestRunningId ||
          action.id === latestErrorId ||
          (isBuilding && isLatestRunning)
        const Icon = actionIcon(action.status, isLatestRunning)
        const status = cotStatus(action.status)

        return (
          <ChainOfThought
            key={action.id}
            defaultOpen={defaultOpen}
            className="rounded-md border border-border bg-muted/20 px-2 py-1.5"
          >
            <ChainOfThoughtHeader className="gap-1.5 py-1 font-mono text-[11px] text-foreground">
              <span className="flex min-w-0 items-center gap-1.5">
                <Icon
                  className={cn(
                    "size-3.5 shrink-0",
                    action.status === "running" && "animate-spin text-violet-500",
                    action.status === "complete" && "text-emerald-600",
                    action.status === "error" && "text-destructive",
                    action.status === "pending" && "text-muted-foreground/50",
                  )}
                  aria-hidden
                />
                <span className="truncate">{action.label}</span>
              </span>
            </ChainOfThoughtHeader>
            <ChainOfThoughtContent className="mt-1 space-y-1 border-t border-border/60 pt-2">
              {action.detail ? (
                <p
                  className={cn(
                    "font-mono text-[10px]",
                    status === "active"
                      ? "text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {action.detail}
                </p>
              ) : null}
              {action.parts.length === 0 ? (
                <p className="font-mono text-[10px] text-muted-foreground">
                  No nested work yet.
                </p>
              ) : (
                action.parts.map((part) => (
                  <PartView key={part.id} part={part} />
                ))
              )}
            </ChainOfThoughtContent>
          </ChainOfThought>
        )
      })}
    </div>
  )
}

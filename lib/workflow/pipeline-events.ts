/**
 * Shared progress event types for the streamed discover/build pipeline.
 * Servers emit these as NDJSON lines; the canvas consumes them to drive the
 * live activity log / agentic build timeline.
 */

export type ProgressPartStatus = "running" | "complete" | "error"

/** Nested work inside a progress step (tool I/O, reasoning, logs, code). */
export type ProgressPart = {
  id: string
  kind: "tool" | "reasoning" | "log" | "code"
  title: string
  status?: ProgressPartStatus
  /** Tool parameters / prompt excerpt. */
  input?: unknown
  /** Tool result / schema / structured report. */
  output?: unknown
  /** Reasoning text or command-line log body. */
  text?: string
  /** Language hint for code parts. */
  language?: string
  errorText?: string
}

export type PipelineProgressEvent = {
  type: "progress"
  /**
   * Machine-readable step id, e.g. "probe", "probe-result", "schema",
   * "codegen", "test", "repair", "freeze", "run".
   */
  step: string
  detail?: string
  /** 1-based counter for multi-item steps. */
  index?: number
  total?: number
  /** Groups flat steps into a major action, e.g. "test-repair". */
  action?: string
  /** Nested expandable work for the agentic Progress UI. */
  parts?: ProgressPart[]
}

export type PipelineErrorEvent = {
  type: "error"
  error: string
}

/** Terminal event for /api/discover streams. */
export type DiscoverResultEvent<TResult = unknown> = {
  type: "result"
  result: TResult
  traceSummary?: unknown
}

/** Terminal event for /api/build streams. */
export type BuildResultEvent<TArtifact = unknown> = {
  type: "result"
  artifact: TArtifact
  traceSummary?: unknown
}

export type DiscoverStreamEvent<TResult = unknown> =
  | PipelineProgressEvent
  | DiscoverResultEvent<TResult>
  | PipelineErrorEvent

export type BuildStreamEvent<TArtifact = unknown> =
  | PipelineProgressEvent
  | BuildResultEvent<TArtifact>
  | PipelineErrorEvent

export type PipelineEventHandler = (event: PipelineProgressEvent) => void

/** Truncate large strings before streaming into the canvas. */
export const truncateForProgress = (
  value: string,
  maxChars = 12_000
): string => {
  if (value.length <= maxChars) return value
  return `${value.slice(0, maxChars)}\n\n… [truncated ${value.length - maxChars} chars]`
}

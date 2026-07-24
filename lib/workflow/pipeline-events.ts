/**
 * Shared progress event types for the streamed discover/build pipeline.
 * Servers emit these as NDJSON lines; the canvas consumes them to drive the
 * live activity log.
 */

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

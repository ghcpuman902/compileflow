/**
 * Fold NDJSON build progress events into hierarchical BuildAction trees
 * for the agentic Progress UI.
 */
import type {
  BuildAction,
  BuildActionStatus,
  SpiderBuildProgress,
} from "@/lib/flow/canvas-types"
import type {
  PipelineProgressEvent,
  ProgressPart,
} from "@/lib/workflow/pipeline-events"

const MAX_ACTIONS = 12
const MAX_PARTS_PER_ACTION = 20

const ACTION_LABELS: Record<string, string> = {
  start: "Starting",
  schema: "Infer schema",
  codegen: "Generate script",
  "test-repair": "Test & repair",
  test: "Test & repair",
  "test-result": "Test & repair",
  repair: "Test & repair",
  freeze: "Freeze tool",
  run: "Deterministic run",
}

/** Steps that share one expandable action group. */
export const resolveBuildActionKey = (event: PipelineProgressEvent): string => {
  if (event.action) return event.action
  if (
    event.step === "test" ||
    event.step === "test-result" ||
    event.step === "repair"
  ) {
    return "test-repair"
  }
  return event.step
}

export const labelForBuildAction = (actionKey: string): string =>
  ACTION_LABELS[actionKey] ?? actionKey

const mergeParts = (
  existing: ProgressPart[],
  incoming: ProgressPart[] | undefined
): ProgressPart[] => {
  if (!incoming?.length) return existing
  const byId = new Map(existing.map((part) => [part.id, part]))
  for (const part of incoming) {
    const prev = byId.get(part.id)
    byId.set(part.id, prev ? { ...prev, ...part } : part)
  }
  return [...byId.values()].slice(-MAX_PARTS_PER_ACTION)
}

const statusForStep = (
  step: string,
  detail: string | undefined,
  parts: ProgressPart[]
): BuildActionStatus => {
  if (parts.some((part) => part.status === "error")) return "error"
  if (step === "test-result" && detail?.includes("0/") && detail.includes("passed")) {
    // Stay running until repair finishes or build fails — caller marks complete.
    return "running"
  }
  if (parts.every((part) => part.status === "complete") && parts.length > 0) {
    if (step === "test" || step === "repair") return "running"
    return "complete"
  }
  return "running"
}

export const foldBuildProgressEvent = (
  previous: SpiderBuildProgress | undefined,
  event: PipelineProgressEvent,
  at: number = Date.now()
): SpiderBuildProgress => {
  const actionKey = resolveBuildActionKey(event)
  const actions = [...(previous?.actions ?? [])]
  const last = actions[actions.length - 1]
  const label = labelForBuildAction(actionKey)

  if (last && last.action === actionKey) {
    const parts = mergeParts(last.parts, event.parts)
    const status = statusForStep(event.step, event.detail, parts)
    actions[actions.length - 1] = {
      ...last,
      detail: event.detail ?? last.detail,
      at,
      parts,
      status,
    }
  } else {
    // Complete the previous running action when a new group starts.
    if (last && last.status === "running") {
      actions[actions.length - 1] = {
        ...last,
        status: last.parts.some((p) => p.status === "error")
          ? "error"
          : "complete",
      }
    }
    const parts = mergeParts([], event.parts)
    actions.push({
      id: `${actionKey}-${at}`,
      action: actionKey,
      label,
      status: statusForStep(event.step, event.detail, parts),
      detail: event.detail,
      at,
      parts,
    })
  }

  return {
    step: event.step,
    detail: event.detail,
    actions: actions.slice(-MAX_ACTIONS),
  }
}

/** Mark all running actions complete (successful build end). */
export const completeBuildProgress = (
  progress: SpiderBuildProgress | undefined
): SpiderBuildProgress | undefined => {
  if (!progress) return progress
  return {
    ...progress,
    actions: progress.actions.map((action) =>
      action.status === "running"
        ? { ...action, status: "complete" as const }
        : action
    ),
  }
}

/** Mark the latest running action as error. */
export const failBuildProgress = (
  progress: SpiderBuildProgress | undefined,
  error: string
): SpiderBuildProgress | undefined => {
  if (!progress) {
    return {
      step: "error",
      detail: error,
      actions: [
        {
          id: `error-${Date.now()}`,
          action: "error",
          label: "Build failed",
          status: "error",
          detail: error,
          at: Date.now(),
          parts: [
            {
              id: "build-error",
              kind: "log",
              title: "Error",
              status: "error",
              text: error,
              errorText: error,
            },
          ],
        },
      ],
    }
  }
  const actions = [...progress.actions]
  const lastIdx = actions.length - 1
  if (lastIdx >= 0) {
    actions[lastIdx] = {
      ...actions[lastIdx],
      status: "error",
      detail: error,
      parts: mergeParts(actions[lastIdx].parts, [
        {
          id: `error-${Date.now()}`,
          kind: "log",
          title: "Error",
          status: "error",
          text: error,
          errorText: error,
        },
      ]),
    }
  }
  return { ...progress, detail: error, actions }
}

export type { BuildAction }

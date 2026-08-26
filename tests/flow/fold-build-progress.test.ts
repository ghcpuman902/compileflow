import { describe, expect, it } from "vitest"

import {
  completeBuildProgress,
  failBuildProgress,
  foldBuildProgressEvent,
  resolveBuildActionKey,
} from "@/lib/workflow/fold-build-progress"
import type { PipelineProgressEvent } from "@/lib/workflow/pipeline-events"

const progress = (
  step: string,
  detail?: string,
  parts?: PipelineProgressEvent["parts"],
  action?: string
): PipelineProgressEvent => ({
  type: "progress",
  step,
  detail,
  action,
  parts,
})

describe("foldBuildProgressEvent", () => {
  it("groups test / repair / test-result into one test-repair action", () => {
    let state = foldBuildProgressEvent(
      undefined,
      progress("schema", "Inferring…", [
        {
          id: "infer_schema",
          kind: "tool",
          title: "infer_schema",
          status: "running",
        },
      ], "schema"),
      1
    )
    expect(state.actions).toHaveLength(1)
    expect(state.actions[0].action).toBe("schema")

    state = foldBuildProgressEvent(
      state,
      progress("schema", "Done", [
        {
          id: "infer_schema",
          kind: "tool",
          title: "infer_schema",
          status: "complete",
          output: { fields: 3 },
        },
      ], "schema"),
      2
    )
    expect(state.actions).toHaveLength(1)
    expect(state.actions[0].parts[0].status).toBe("complete")

    state = foldBuildProgressEvent(
      state,
      progress("codegen", "Writing…", undefined, "codegen"),
      3
    )
    expect(state.actions).toHaveLength(2)
    expect(state.actions[0].status).toBe("complete")

    state = foldBuildProgressEvent(
      state,
      progress("test", "Testing…", [
        {
          id: "run_golden_tests-0",
          kind: "tool",
          title: "run_golden_tests",
          status: "running",
        },
      ]),
      4
    )
    expect(resolveBuildActionKey(progress("test"))).toBe("test-repair")
    expect(state.actions.at(-1)?.action).toBe("test-repair")

    state = foldBuildProgressEvent(
      state,
      progress("repair", "Repair 1/3", [
        {
          id: "repair_extractor-1",
          kind: "tool",
          title: "repair_extractor",
          status: "running",
        },
      ]),
      5
    )
    expect(state.actions.filter((a) => a.action === "test-repair")).toHaveLength(
      1
    )
    expect(state.actions.at(-1)?.parts.map((p) => p.id)).toEqual([
      "run_golden_tests-0",
      "repair_extractor-1",
    ])

    state = foldBuildProgressEvent(
      state,
      progress("test-result", "2/5 passed", [
        {
          id: "run_golden_tests-1",
          kind: "tool",
          title: "run_golden_tests",
          status: "error",
        },
        {
          id: "run_golden_tests-1-log",
          kind: "log",
          title: "Test runner output",
          status: "error",
          text: "FAIL case-a",
        },
      ]),
      6
    )
    const repair = state.actions.find((a) => a.action === "test-repair")
    expect(repair?.parts.map((p) => p.id)).toEqual([
      "run_golden_tests-0",
      "repair_extractor-1",
      "run_golden_tests-1",
      "run_golden_tests-1-log",
    ])
    expect(repair?.parts.some((p) => p.kind === "log")).toBe(true)
  })

  it("completeBuildProgress marks running actions complete", () => {
    const progressState = foldBuildProgressEvent(
      undefined,
      progress("run", "Running…", [
        {
          id: "deterministic_run",
          kind: "tool",
          title: "deterministic_run",
          status: "running",
        },
      ], "run")
    )
    const done = completeBuildProgress(progressState)
    expect(done?.actions.every((a) => a.status === "complete")).toBe(true)
  })

  it("failBuildProgress attaches an error log part", () => {
    const progressState = foldBuildProgressEvent(
      undefined,
      progress("codegen", "Writing…", undefined, "codegen")
    )
    const failed = failBuildProgress(progressState, "Sandbox timeout")
    expect(failed?.actions.at(-1)?.status).toBe("error")
    expect(failed?.actions.at(-1)?.parts.some((p) => p.errorText)).toBe(true)
  })
})

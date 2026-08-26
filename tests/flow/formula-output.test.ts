import { describe, expect, it } from "vitest"

import { sanitizeNodeDataForCopy } from "@/lib/flow/canvas-clipboard"
import { makeFormulaNodeData, type FormulaNodeData } from "@/lib/flow/canvas-types"
import { resolveNodeOutputText, resolveNodeOutputValue } from "@/lib/flow/node-output-text"
import { resolvePreviewContent } from "@/lib/flow/preview-content"

const approved: FormulaNodeData = {
  ...makeFormulaNodeData(),
  intent: "uppercase",
  buildStatus: "approved",
  toolSource: "function transform(input) { return input }",
  lastOutput: ["A", "B"],
}

describe("formula output projection", () => {
  it("exposes lastOutput as structured value and text", () => {
    expect(resolveNodeOutputValue("formula", approved)).toEqual(["A", "B"])
    expect(resolveNodeOutputText("formula", approved)).toBe(
      JSON.stringify(["A", "B"], null, 2),
    )
  })

  it("previews lastOutput as a list", () => {
    const content = resolvePreviewContent("formula", approved)
    expect(content.items?.length).toBe(2)
  })

  it("clears transient play state on copy", () => {
    const sanitized = sanitizeNodeDataForCopy({
      ...approved,
      runState: "done",
      lastError: "old",
      buildProgress: { step: "test", history: [] },
    }) as FormulaNodeData
    expect(sanitized.runState).toBe("idle")
    expect(sanitized.lastOutput).toBeUndefined()
    expect(sanitized.lastError).toBeUndefined()
    expect(sanitized.toolSource).toBe(approved.toolSource)
  })
})

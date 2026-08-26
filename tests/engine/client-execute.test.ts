import { describe, expect, it, beforeAll } from "vitest"

import { ensureClientEngineBootstrapped } from "@/lib/engine/bootstrap-client"
import { executeClientWorkflow } from "@/lib/engine/executor/run-client"
import { graphNeedsServer } from "@/lib/engine/nodes/server-only"
import type { WorkflowGraph } from "@/lib/engine/graph/ir"

beforeAll(() => {
  ensureClientEngineBootstrapped()
})

describe("client-safe common transforms", () => {
  it("runs normalize-text in the browser executor", async () => {
    const graph: WorkflowGraph = {
      nodes: [
        {
          id: "src",
          kind: "text-input",
          config: { text: "hello   \n\n\n  world  " },
        },
        { id: "norm", kind: "normalize-text", config: {} },
      ],
      edges: [
        {
          id: "e1",
          source: "src",
          sourceHandle: "text",
          target: "norm",
          targetHandle: "text",
        },
      ],
    }

    expect(graphNeedsServer(graph)).toBe(false)
    const result = await executeClientWorkflow(graph, "norm")
    expect(result.ok).toBe(true)
    expect(result.outputs?.text).toBe("hello\n\n  world")
  })

  it("flags html-to-markdown as server-only", () => {
    expect(
      graphNeedsServer({
        nodes: [{ id: "h", kind: "html-to-markdown", config: {} }],
        edges: [],
      }),
    ).toBe(true)
  })
})

import { describe, expect, it, beforeAll } from "vitest"
import type { Node } from "@xyflow/react"

import { ensureClientEngineBootstrapped } from "@/lib/engine/bootstrap-client"
import {
  getCompatibleSourceCandidates,
  getCompatibleTargetCandidates,
  isAllowedConnection,
  filterEdgesForCommonKind,
} from "@/lib/flow/connection-rules"
import { compileCommonSubgraph } from "@/lib/engine/adapters/canvas"
import { resolvePreviewFromCommon } from "@/lib/flow/preview-content"
import type { CommonNodeData } from "@/lib/flow/canvas-types"
import { socketType } from "@/lib/engine/types/sockets"
import { canConnectSockets } from "@/lib/engine/conversions/registry"

beforeAll(() => {
  ensureClientEngineBootstrapped()
})

const makeUrlNode = (id = "url-1"): Node => ({
  id,
  type: "url",
  position: { x: 0, y: 0 },
  data: { kind: "url", url: "https://a.com\nhttps://b.com" },
})

const makeCommonNode = (
  id: string,
  engineKind: string,
  extras: Partial<CommonNodeData> = {},
): Node => ({
  id,
  type: "common",
  position: { x: 100, y: 0 },
  data: {
    kind: "common",
    engineKind,
    config: {},
    runState: "idle",
    ...extras,
  } satisfies CommonNodeData,
})

const makePreviewNode = (id = "preview-1"): Node => ({
  id,
  type: "preview",
  position: { x: 300, y: 0 },
  data: { kind: "preview", itemIndex: 0, mode: "auto" },
})

describe("connection candidates", () => {
  it("lists concrete transforms for text output release", () => {
    const nodes = [makeUrlNode()]
    const candidates = getCompatibleTargetCandidates("url-1", "out", nodes)
    const kinds = candidates.map((c) => c.engineKind ?? c.canvasKind)

    expect(kinds).toContain("split-lines")
    expect(kinds).toContain("normalize-text")
    expect(kinds).toContain("preview")
    expect(kinds).toContain("formula")
    expect(kinds).not.toContain("text-input")

    const split = candidates.find((c) => c.engineKind === "split-lines")
    expect(split?.newNodeHandle).toBe("text")
    expect(split?.wireDirection).toBe("into-new")
  })

  it("rejects unsupported sockets for boolean targets", () => {
    expect(
      canConnectSockets(socketType("url", "list"), socketType("boolean")),
    ).toBe(false)
  })

  it("allows common → preview for record lists (universal sink)", () => {
    const nodes = [
      makeCommonNode("common-1", "csv-to-records", {
        lastOutputs: {
          records: [{ a: 1 }, { a: 2 }],
        },
      }),
      makePreviewNode(),
    ]
    expect(
      isAllowedConnection(
        {
          source: "common-1",
          sourceHandle: "records",
          target: "preview-1",
          targetHandle: "in",
        },
        nodes,
      ),
    ).toBe(true)
  })

  it("offers Text Input when releasing from an input socket", () => {
    const nodes = [makeCommonNode("common-1", "split-lines")]
    const candidates = getCompatibleSourceCandidates("common-1", "text", nodes)
    const textInput = candidates.find((c) => c.engineKind === "text-input")
    const legacyText = candidates.find((c) => c.canvasKind === "url")

    expect(textInput?.wireDirection).toBe("from-new")
    expect(textInput?.newNodeHandle).toBe("text")
    expect(legacyText?.newNodeHandle).toBe("out")
  })

  it("filters stale edges after kind change", () => {
    const edges = [
      {
        id: "e1",
        source: "a",
        sourceHandle: "text",
        target: "common-1",
        targetHandle: "text",
      },
      {
        id: "e2",
        source: "common-1",
        sourceHandle: "lines",
        target: "b",
        targetHandle: "in",
      },
    ]
    const next = filterEdgesForCommonKind(edges, "common-1", "parse-json")
    // parse-json has input "text" and output "json" — e1 stays, e2 (lines) drops
    expect(next.map((e) => e.id)).toEqual(["e1"])
  })
})

describe("legacy bridge compile", () => {
  it("injects synthetic text-input for url → common edges", () => {
    const nodes = [
      makeUrlNode(),
      makeCommonNode("split-1", "split-lines"),
    ]
    const edges = [
      {
        id: "e1",
        source: "url-1",
        sourceHandle: "out",
        target: "split-1",
        targetHandle: "text",
      },
    ]
    const graph = compileCommonSubgraph(nodes, edges as never, ["split-1"])
    expect(graph.nodes.some((n) => n.kind === "text-input")).toBe(true)
    expect(graph.nodes.some((n) => n.id === "split-1")).toBe(true)
    expect(graph.edges.some((e) => e.target === "split-1")).toBe(true)
    const bridge = graph.nodes.find((n) => n.kind === "text-input")
    expect(String(bridge?.config?.text ?? "")).toContain("https://a.com")
  })
})

describe("preview from common", () => {
  it("renders record lists as tables", () => {
    const content = resolvePreviewFromCommon(
      {
        kind: "common",
        engineKind: "csv-to-records",
        config: {},
        lastOutputs: {
          records: [
            { name: "Ada", age: "36" },
            { name: "Bob", age: "41" },
          ],
        },
      },
      "records",
    )
    expect(content.slice?.kind).toBe("table")
    expect(content.slice?.columns).toEqual(expect.arrayContaining(["name", "age"]))
  })

  it("prompts to run when outputs are missing", () => {
    const content = resolvePreviewFromCommon(
      {
        kind: "common",
        engineKind: "split-lines",
        config: {},
      },
      "lines",
    )
    expect(content.slice?.body).toMatch(/Run the transform/i)
  })
})

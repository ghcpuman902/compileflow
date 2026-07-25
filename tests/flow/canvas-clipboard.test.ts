import { describe, expect, it } from "vitest"
import type { Edge, Node } from "@xyflow/react"

import {
  clipboardBounds,
  collectClipboardPayload,
  materializeClipboardPayload,
  sanitizeNodeDataForCopy,
} from "@/lib/flow/canvas-clipboard"
import type { SpiderNodeData } from "@/lib/flow/canvas-types"

const makeNode = (
  id: string,
  overrides: Partial<Node> = {},
): Node => ({
  id,
  type: "text",
  position: { x: 10, y: 20 },
  data: { kind: "text", text: "hello" },
  ...overrides,
})

describe("collectClipboardPayload", () => {
  it("returns null when nothing is selected", () => {
    expect(collectClipboardPayload([makeNode("a")], [])).toBeNull()
  })

  it("keeps only edges fully inside the selection", () => {
    const nodes = [
      makeNode("a", { selected: true }),
      makeNode("b", { selected: true }),
      makeNode("c"),
    ]
    const edges: Edge[] = [
      { id: "e-ab", source: "a", target: "b" },
      { id: "e-bc", source: "b", target: "c" },
    ]
    const payload = collectClipboardPayload(nodes, edges)!
    expect(payload.nodes.map((n) => n.id)).toEqual(["a", "b"])
    expect(payload.edges.map((e) => e.id)).toEqual(["e-ab"])
  })

  it("converts children of unselected parents to absolute positions", () => {
    const parent = makeNode("factory", {
      type: "discover-factory",
      position: { x: 100, y: 200 },
    })
    const child = makeNode("spider", {
      selected: true,
      parentId: "factory",
      position: { x: 5, y: 6 },
    })
    const payload = collectClipboardPayload([parent, child], [])!
    expect(payload.nodes[0].parentId).toBeUndefined()
    expect(payload.nodes[0].position).toEqual({ x: 105, y: 206 })
  })
})

describe("sanitizeNodeDataForCopy", () => {
  it("resets spider run state", () => {
    const data: SpiderNodeData = {
      kind: "spider",
      detached: true,
      factoryId: "factory-1",
      label: "Spider",
      itemType: "record",
      cardinality: "many",
      confidence: 0.9,
      entity: "record",
      runConcurrency: 4,
      suggestion: null,
      discovery: null,
      runId: "run-1",
      buildStatus: "approved",
      runState: "done",
      run: { preview: "x", recordCount: 3, urlsRun: 2 },
      runError: "boom",
    } as unknown as SpiderNodeData

    const sanitized = sanitizeNodeDataForCopy(data) as SpiderNodeData
    expect(sanitized.runState).toBe("idle")
    expect(sanitized.run).toBeUndefined()
    expect(sanitized.runError).toBeUndefined()
    // Build output is intentionally preserved so pasted spiders can run.
    expect(sanitized.buildStatus).toBe("approved")
    expect(sanitized.runId).toBe("run-1")
  })
})

describe("materializeClipboardPayload", () => {
  it("assigns fresh ids, remaps edges, and offsets top-level nodes", () => {
    const payload = {
      nodes: [makeNode("a"), makeNode("b", { position: { x: 50, y: 60 } })],
      edges: [{ id: "e-ab", source: "a", target: "b" } satisfies Edge],
    }
    let counter = 0
    const { nodes, edges } = materializeClipboardPayload(
      payload,
      { x: 32, y: 32 },
      (prefix) => `${prefix}-new-${++counter}`,
    )

    expect(nodes.map((n) => n.id)).toEqual(["text-new-1", "text-new-2"])
    expect(nodes[0].position).toEqual({ x: 42, y: 52 })
    expect(nodes.every((n) => n.selected)).toBe(true)
    expect(edges).toHaveLength(1)
    expect(edges[0].source).toBe("text-new-1")
    expect(edges[0].target).toBe("text-new-2")
  })

  it("remaps parentId and keeps child positions relative", () => {
    const payload = {
      nodes: [
        makeNode("factory", {
          type: "discover-factory",
          position: { x: 0, y: 0 },
          data: {
            kind: "discover-factory",
            confidenceThreshold: 0.5,
            maxDiscoverPages: 3,
            extraContext: "",
            phase: "idle",
            settingsLocked: false,
            activitySteps: [],
            pendingDiscovery: null,
            selectedSuggestionIndex: 0,
            spiderNodeId: null,
            embeddedSpider: null,
            discovery: null,
          },
        }),
        makeNode("child", {
          parentId: "factory",
          position: { x: 7, y: 8 },
        }),
      ],
      edges: [],
    }
    const { nodes } = materializeClipboardPayload(payload, { x: 100, y: 100 })
    const factory = nodes[0]
    const child = nodes[1]
    expect(child.parentId).toBe(factory.id)
    expect(child.position).toEqual({ x: 7, y: 8 })
    expect(factory.position).toEqual({ x: 100, y: 100 })
  })

  it("drops edges whose endpoints are not in the payload", () => {
    const payload = {
      nodes: [makeNode("a")],
      edges: [{ id: "e", source: "a", target: "missing" } satisfies Edge],
    }
    const { edges } = materializeClipboardPayload(payload, { x: 0, y: 0 })
    expect(edges).toHaveLength(0)
  })
})

describe("clipboardBounds", () => {
  it("returns the top-left corner of top-level nodes", () => {
    const nodes = [
      makeNode("a", { position: { x: 40, y: 10 } }),
      makeNode("b", { position: { x: 5, y: 90 } }),
      makeNode("c", { parentId: "a", position: { x: -100, y: -100 } }),
    ]
    expect(clipboardBounds(nodes)).toEqual({ x: 5, y: 10 })
  })

  it("returns null when every node has a parent", () => {
    expect(clipboardBounds([makeNode("a", { parentId: "p" })])).toBeNull()
  })
})

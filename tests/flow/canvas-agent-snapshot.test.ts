import { describe, expect, it } from "vitest"

import {
  buildCanvasAgentSnapshot,
  canvasAgentSnapshotToYaml,
} from "@/lib/flow/canvas-agent-snapshot"
import { makeDiscoverFactoryData } from "@/lib/flow/discover-factory-data"

describe("canvas agent snapshot", () => {
  it("compacts discover + url graph into YAML an agent can grep", () => {
    const snapshot = buildCanvasAgentSnapshot({
      workspace: { id: "starter-discover", title: "Discover pages" },
      nodes: [
        {
          id: "text-1",
          type: "url",
          position: { x: 10.123, y: 20.987 },
          data: {
            kind: "url",
            url: "https://www.ianvisits.co.uk/calendar/",
          },
        },
        {
          id: "discover-1",
          type: "discover-factory",
          position: { x: 300, y: 40 },
          selected: true,
          data: {
            ...makeDiscoverFactoryData(),
            phase: "error",
            error: "INSPECT_BACKEND=sandbox needs credentials",
          },
        },
      ],
      edges: [
        {
          id: "e-1",
          source: "text-1",
          target: "discover-1",
          sourceHandle: "out",
          targetHandle: "in",
        },
      ],
    })

    expect(snapshot.kind).toBe("compileflow-canvas")
    expect(snapshot.nodes[0]?.data).toEqual({
      kind: "url",
      url: "https://www.ianvisits.co.uk/calendar/",
    })
    expect(snapshot.nodes[1]?.data.phase).toBe("error")
    expect(snapshot.nodes[0]?.position).toEqual({ x: 10.12, y: 20.99 })

    const yaml = canvasAgentSnapshotToYaml(snapshot)
    expect(yaml).toContain("kind: compileflow-canvas")
    expect(yaml).toContain("title: Discover pages")
    expect(yaml).toContain("https://www.ianvisits.co.uk/calendar/")
    expect(yaml).toContain("phase: error")
    expect(yaml).toContain("source: text-1")
    expect(yaml).toContain("target: discover-1")
  })

  it("omits bulky discovery page bodies from the dump", () => {
    const snapshot = buildCanvasAgentSnapshot({
      workspace: { id: "ws", title: "Test" },
      nodes: [
        {
          id: "discover-1",
          type: "discover-factory",
          position: { x: 0, y: 0 },
          data: {
            ...makeDiscoverFactoryData(),
            phase: "select-output",
            discovery: {
              runId: "run-1",
              probedUrls: ["https://www.ianvisits.co.uk/calendar/"],
              pendingUrls: [],
              confidenceMet: true,
              topConfidence: 0.9,
              confidenceThreshold: 0.55,
              maxProbeUrls: 5,
              inputIntent: "ambiguous",
              totalInputUrls: 1,
              suggestions: [
                {
                  family: "collection",
                  label: "London events",
                  entity: "event",
                  confidence: 0.9,
                },
              ],
              pages: [{ html: "<huge>" }],
            } as never,
          },
        },
      ],
      edges: [],
    })

    const yaml = canvasAgentSnapshotToYaml(snapshot)
    expect(yaml).toContain("label: London events")
    expect(yaml).not.toContain("<huge>")
    expect(yaml).not.toContain("pages:")
  })
})

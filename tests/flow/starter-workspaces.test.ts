import { describe, expect, it } from "vitest"

import { buildFlowPreset, FLOW_PRESETS } from "@/lib/flow/flow-presets"
import { STARTER_SAMPLE_CONTENT } from "@/lib/flow/starter-samples"
import { STARTER_WORKSPACE_IDS } from "@/lib/flow/starter-templates"
import { migrateLegacyDiscoverSample } from "@/lib/flow/workspace-store"

const textNodeContent = (nodes: ReturnType<typeof buildFlowPreset>["nodes"]) => {
  const text = nodes.find((node) => node.type === "url")
  return (text?.data as { url?: string } | undefined)?.url ?? ""
}

describe("starter workspace graphs", () => {
  it("builds wired graphs for every starter template", () => {
    for (const preset of FLOW_PRESETS) {
      const center = preset.seedCenter ?? { x: 400, y: 300 }
      const graph = buildFlowPreset(preset.id, center)

      expect(graph.nodes.length).toBeGreaterThanOrEqual(2)
      expect(graph.edges.length).toBe(graph.nodes.length - 1)
      expect(STARTER_WORKSPACE_IDS[preset.id]).toMatch(/^starter-/)
    }
  })

  it("prefills realistic sample content per starter", () => {
    for (const preset of FLOW_PRESETS) {
      const graph = buildFlowPreset(preset.id, { x: 0, y: 0 })
      const sample = STARTER_SAMPLE_CONTENT[preset.id]
      expect(textNodeContent(graph.nodes)).toBe(sample.text)
    }

    const discover = buildFlowPreset("discover", { x: 0, y: 0 })
    const urls = textNodeContent(discover.nodes).split("\n")
    expect(urls).toEqual(["https://www.ianvisits.co.uk/calendar/"])

    const askLlm = buildFlowPreset("ask-llm", { x: 0, y: 0 })
    const llm = askLlm.nodes.find((node) => node.type === "llm")
    expect((llm?.data as { prompt?: string }).prompt).toContain("Open House")

    const textPreview = buildFlowPreset("text-preview", { x: 0, y: 0 })
    expect(textNodeContent(textPreview.nodes).trim().startsWith("[")).toBe(true)
  })
})

describe("migrateLegacyDiscoverSample", () => {
  it("rewrites Open House listing URLs on the Discover starter", () => {
    const graph = buildFlowPreset("discover", { x: 0, y: 0 })
    const record = {
      id: "starter-discover",
      title: "Discover pages",
      updatedAt: "2026-01-01T00:00:00.000Z",
      starterTemplateId: "discover" as const,
      nodes: graph.nodes.map((node) =>
        node.type === "url"
          ? {
              ...node,
              data: {
                kind: "url" as const,
                url: "https://programme.openhouse.org.uk/listings/13867",
              },
            }
          : node,
      ),
      edges: graph.edges,
    }
    const migrated = migrateLegacyDiscoverSample(record)
    expect(textNodeContent(migrated.nodes)).toBe(
      "https://www.ianvisits.co.uk/calendar/",
    )
  })
})

import { describe, it, expect, beforeAll } from "vitest"

import { ensureEngineBootstrapped } from "@/lib/engine/bootstrap"
import { executeWorkflow } from "@/lib/engine"
import {
  makePuffyHtml,
  makePuffyRecords,
  makePuffyUrlLines,
} from "@/fixtures/workflows/puffy/generate"

beforeAll(() => {
  ensureEngineBootstrapped()
})

describe("@puffy stress workflows", () => {
  it("@puffy parses many URL lines under bound", async () => {
    const text = makePuffyUrlLines(600)
    const started = performance.now()
    const result = await executeWorkflow({
      nodes: [
        { id: "src", kind: "text-input", config: { text } },
        { id: "split", kind: "split-lines" },
        { id: "parse", kind: "parse-urls", config: { mode: "filter" } },
      ],
      edges: [
        {
          id: "e1",
          source: "src",
          sourceHandle: "text",
          target: "split",
          targetHandle: "text",
        },
        {
          id: "e2",
          source: "split",
          sourceHandle: "lines",
          target: "parse",
          targetHandle: "lines",
        },
      ],
    })
    expect(result.ok).toBe(true)
    const urls = result.nodes.find((n) => n.nodeId === "parse")?.outputs.urls
      .value as string[]
    expect(urls.length).toBeGreaterThan(500)
    expect(performance.now() - started).toBeLessThan(5_000)
  })

  it("@puffy serializes wide record set to CSV", async () => {
    const records = makePuffyRecords(800, 48)
    const started = performance.now()
    const result = await executeWorkflow({
      nodes: [
        {
          id: "ser",
          kind: "records-to-csv",
          constants: { records },
        },
      ],
      edges: [],
    })
    expect(result.ok).toBe(true)
    const csv = String(
      result.nodes.find((n) => n.nodeId === "ser")?.outputs.csv.value ?? "",
    )
    // Quoted embedded newlines inflate physical line count; assert content size.
    expect(csv.startsWith("id,")).toBe(true)
    expect(csv.includes("Item 0")).toBe(true)
    expect(csv.includes("Item 799")).toBe(true)
    expect(csv.length).toBeGreaterThan(50_000)
    expect(performance.now() - started).toBeLessThan(5_000)
  })

  it("@puffy converts large HTML to markdown", async () => {
    const html = makePuffyHtml(40)
    const started = performance.now()
    const result = await executeWorkflow({
      nodes: [
        {
          id: "convert",
          kind: "html-to-markdown",
          config: { baseUrl: "https://example.com" },
          constants: { html },
        },
      ],
      edges: [],
    })
    expect(result.ok).toBe(true)
    const md = String(
      result.nodes.find((n) => n.nodeId === "convert")?.outputs.markdown
        .value ?? "",
    )
    expect(md.length).toBeGreaterThan(100)
    expect(md).toContain("Section")
    expect(performance.now() - started).toBeLessThan(10_000)
  })
})

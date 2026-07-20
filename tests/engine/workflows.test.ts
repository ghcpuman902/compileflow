import { describe, it, expect, beforeAll } from "vitest"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { ensureEngineBootstrapped } from "@/lib/engine/bootstrap"
import {
  canConnectSockets,
  convertValue,
  executeWorkflow,
  listConversions,
  listNodeDefinitions,
  socketType,
  typedValue,
  validateWorkflow,
} from "@/lib/engine"
import type { WorkflowGraph } from "@/lib/engine"

const samples = JSON.parse(
  readFileSync(
    resolve(process.cwd(), "fixtures/workflows/normal/samples.json"),
    "utf8",
  ),
) as {
  text_multiline: string
  text_unicode: string
  html_basic: string
  records_small: Record<string, unknown>[]
  csv_hostile: string
  json_array: string
}

beforeAll(() => {
  ensureEngineBootstrapped()
})

describe("engine registries", () => {
  it("registers conversions and common nodes", () => {
    expect(listConversions().length).toBeGreaterThan(10)
    const kinds = listNodeDefinitions().map((n) => n.kind)
    expect(kinds).toContain("split-lines")
    expect(kinds).toContain("parse-urls")
    expect(kinds).toContain("html-to-markdown")
    expect(kinds).toContain("csv-to-records")
  })

  it("allows exact and convertible sockets; rejects unsupported", () => {
    expect(
      canConnectSockets(socketType("url"), socketType("text")),
    ).toBe(true)
    expect(
      canConnectSockets(socketType("html"), socketType("markdown")),
    ).toBe(true)
    expect(
      canConnectSockets(socketType("url"), socketType("boolean")),
    ).toBe(false)
    expect(
      canConnectSockets(socketType("record", "list"), socketType("csv")),
    ).toBe(true)
  })
})

describe("conversions", () => {
  it("converts URL to text", async () => {
    const result = await convertValue(
      typedValue(socketType("url"), "https://example.com"),
      socketType("text"),
    )
    expect(result.value.value).toBe("https://example.com")
  })

  it("list-lifts text→url with filtering diagnostics path via convert", async () => {
    const result = await convertValue(
      typedValue(socketType("text", "list"), [
        "https://ok.com",
        "nope",
        "https://ok2.com",
      ]),
      socketType("url", "list"),
    )
    expect(result.diagnostics.some((d) => d.code === "conversion.list_lift")).toBe(
      true,
    )
    const urls = result.value.value as string[]
    // invalid items still produce a placeholder URL with warning — morph not reject
    expect(urls.length).toBe(3)
  })

  it("records → csv", async () => {
    const result = await convertValue(
      typedValue(socketType("record", "list"), samples.records_small),
      socketType("csv"),
    )
    const csv = String(result.value.value)
    expect(csv).toContain("id,")
    expect(csv.split("\n").length).toBe(4)
  })
})

describe("workflows: text → urls", () => {
  it("splits, parses URLs, filters invalids", async () => {
    const graph: WorkflowGraph = {
      nodes: [
        {
          id: "src",
          kind: "text-input",
          config: { text: samples.text_multiline },
        },
        { id: "split", kind: "split-lines", config: {} },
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
    }

    const validation = validateWorkflow(graph)
    expect(validation.ok).toBe(true)

    const result = await executeWorkflow(graph)
    expect(result.ok).toBe(true)
    const parseNode = result.nodes.find((n) => n.nodeId === "parse")
    expect(parseNode?.ok).toBe(true)
    const urls = parseNode?.outputs.urls.value as string[]
    expect(urls).toEqual([
      "https://example.com/a",
      "https://example.com/b",
      "https://example.com/c",
    ])
    const invalid = parseNode?.outputs.invalid.value as string[]
    expect(invalid).toContain("not-a-url")
  })
})

describe("workflows: html → markdown → clean", () => {
  it("converts HTML and cleans markdown", async () => {
    const graph: WorkflowGraph = {
      nodes: [
        {
          id: "html",
          kind: "text-input",
          config: { text: samples.html_basic },
        },
        // Use html-to-markdown with conversion text→html via wrapping as constant html input
        {
          id: "convert",
          kind: "html-to-markdown",
          config: { baseUrl: "https://example.com" },
          constants: { html: samples.html_basic },
        },
        { id: "clean", kind: "clean-markdown", config: {} },
      ],
      edges: [
        {
          id: "e1",
          source: "convert",
          sourceHandle: "markdown",
          target: "clean",
          targetHandle: "markdown",
        },
      ],
    }

    // Fix: html-to-markdown needs html input — wire via constant on convert only
    const result = await executeWorkflow({
      nodes: [
        {
          id: "convert",
          kind: "html-to-markdown",
          config: { baseUrl: "https://example.com" },
          constants: { html: samples.html_basic },
        },
        { id: "clean", kind: "clean-markdown" },
      ],
      edges: [
        {
          id: "e1",
          source: "convert",
          sourceHandle: "markdown",
          target: "clean",
          targetHandle: "markdown",
        },
      ],
    })
    expect(result.ok).toBe(true)
    const clean = result.nodes.find((n) => n.nodeId === "clean")
    const md = String(clean?.outputs.markdown.value ?? "")
    expect(md).toContain("Hello")
    expect(md).toMatch(/docs/)
    expect(md).toMatch(/\|/)
  })
})

describe("workflows: records ↔ csv", () => {
  it("round-trips hostile CSV", async () => {
    const result = await executeWorkflow({
      nodes: [
        {
          id: "parse",
          kind: "csv-to-records",
          constants: { csv: samples.csv_hostile },
        },
        { id: "serialize", kind: "records-to-csv" },
      ],
      edges: [
        {
          id: "e1",
          source: "parse",
          sourceHandle: "records",
          target: "serialize",
          targetHandle: "records",
        },
      ],
    })
    expect(result.ok).toBe(true)
    const parse = result.nodes.find((n) => n.nodeId === "parse")
    const records = parse?.outputs.records.value as Record<string, unknown>[]
    expect(records.length).toBe(3)
    expect(String(records[0].note)).toContain("hello, world")
  })
})

describe("workflows: json → records → validate → select", () => {
  it("parses JSON array and validates/selects fields", async () => {
    const result = await executeWorkflow({
      nodes: [
        {
          id: "parse",
          kind: "parse-json",
          constants: { text: samples.json_array },
        },
        { id: "toRecords", kind: "json-to-records" },
        {
          id: "validate",
          kind: "validate-records",
          config: { requiredFields: ["id", "name"] },
        },
        {
          id: "select",
          kind: "select-fields",
          config: { mapping: { identifier: "id", label: "name" } },
        },
      ],
      edges: [
        {
          id: "e1",
          source: "parse",
          sourceHandle: "json",
          target: "toRecords",
          targetHandle: "json",
        },
        {
          id: "e2",
          source: "toRecords",
          sourceHandle: "records",
          target: "validate",
          targetHandle: "records",
        },
        {
          id: "e3",
          source: "validate",
          sourceHandle: "records",
          target: "select",
          targetHandle: "records",
        },
      ],
    })
    expect(result.ok).toBe(true)
    const select = result.nodes.find((n) => n.nodeId === "select")
    const records = select?.outputs.records.value as Record<string, unknown>[]
    expect(records).toEqual([
      { identifier: 1, label: "a" },
      { identifier: 2, label: "b" },
    ])
  })
})

describe("validation rejects incompatible edges", () => {
  it("fails when connecting url to boolean with no conversion", () => {
    // Build a graph that would require url→boolean (unsupported)
    // Use parse-urls output into a fake path: we validate via canConnectSockets
    expect(
      canConnectSockets(socketType("url", "list"), socketType("boolean")),
    ).toBe(false)
  })

  it("detects cycles", () => {
    const graph: WorkflowGraph = {
      nodes: [
        { id: "a", kind: "normalize-text" },
        { id: "b", kind: "normalize-text" },
      ],
      edges: [
        {
          id: "e1",
          source: "a",
          sourceHandle: "text",
          target: "b",
          targetHandle: "text",
        },
        {
          id: "e2",
          source: "b",
          sourceHandle: "text",
          target: "a",
          targetHandle: "text",
        },
      ],
    }
    const validation = validateWorkflow(graph)
    expect(validation.ok).toBe(false)
    expect(validation.diagnostics.some((d) => d.code === "graph.cycle")).toBe(
      true,
    )
  })
})

/**
 * Foundation + web deterministic common nodes.
 */
import { z } from "zod"
import { registerNode } from "@/lib/engine/nodes/registry"
import { PURE_EXECUTORS } from "@/lib/engine/nodes/pure-executors"
import { socketType } from "@/lib/engine/types/sockets"
import { typedValue } from "@/lib/engine/types/typed-value"

export const registerBuiltinNodes = (): void => {
  registerNode({
    kind: "text-input",
    label: "Text Input",
    description: "Constant text source",
    category: "text",
    color: "#0ea5e9",
    deterministic: true,
    inputs: [],
    outputs: [{ id: "text", type: socketType("text"), label: "Text" }],
    configSchema: z.object({ text: z.string().default("") }),
    defaultConfig: { text: "" },
    execute: PURE_EXECUTORS["text-input"],
  })

  registerNode({
    kind: "normalize-text",
    label: "Normalize Text",
    description: "Trim, collapse whitespace, normalize newlines",
    category: "text",
    color: "#0ea5e9",
    deterministic: true,
    inputs: [{ id: "text", type: socketType("text"), label: "Text" }],
    outputs: [{ id: "text", type: socketType("text"), label: "Text" }],
    execute: PURE_EXECUTORS["normalize-text"],
  })

  registerNode({
    kind: "split-lines",
    label: "Split Lines",
    description: "Split text into lines, trim, drop empties",
    category: "text",
    color: "#0ea5e9",
    deterministic: true,
    inputs: [{ id: "text", type: socketType("text"), label: "Text" }],
    outputs: [
      { id: "lines", type: socketType("text", "list"), label: "Lines" },
    ],
    configSchema: z.object({
      dropEmpty: z.boolean().default(true),
      trim: z.boolean().default(true),
    }),
    defaultConfig: { dropEmpty: true, trim: true },
    execute: PURE_EXECUTORS["split-lines"],
  })

  registerNode({
    kind: "join-lines",
    label: "Join Lines",
    description: "Join a list of text lines",
    category: "text",
    color: "#0ea5e9",
    deterministic: true,
    inputs: [
      { id: "lines", type: socketType("text", "list"), label: "Lines" },
    ],
    outputs: [{ id: "text", type: socketType("text"), label: "Text" }],
    configSchema: z.object({ separator: z.string().default("\n") }),
    defaultConfig: { separator: "\n" },
    execute: PURE_EXECUTORS["join-lines"],
  })

  registerNode({
    kind: "dedupe-list",
    label: "Deduplicate List",
    description: "Remove duplicate text items (stable order)",
    category: "util",
    color: "#94a3b8",
    deterministic: true,
    inputs: [
      { id: "items", type: socketType("text", "list"), label: "Items" },
    ],
    outputs: [
      { id: "items", type: socketType("text", "list"), label: "Items" },
    ],
    execute: PURE_EXECUTORS["dedupe-list"],
  })

  registerNode({
    kind: "parse-urls",
    label: "Parse URLs",
    description:
      "Validate lines as http(s) URLs; morph by filtering invalids with diagnostics",
    category: "web",
    color: "#38bdf8",
    deterministic: true,
    inputs: [
      { id: "lines", type: socketType("text", "list"), label: "Lines" },
    ],
    outputs: [
      { id: "urls", type: socketType("url", "list"), label: "URLs" },
      {
        id: "invalid",
        type: socketType("text", "list"),
        label: "Invalid",
        optional: true,
      },
    ],
    configSchema: z.object({
      mode: z.enum(["filter", "strict"]).default("filter"),
    }),
    defaultConfig: { mode: "filter" },
    execute: PURE_EXECUTORS["parse-urls"],
  })

  registerNode({
    kind: "parse-json",
    label: "Parse JSON",
    description: "Parse text into JSON",
    category: "data",
    color: "#f59e0b",
    deterministic: true,
    inputs: [{ id: "text", type: socketType("text"), label: "Text" }],
    outputs: [{ id: "json", type: socketType("json"), label: "JSON" }],
    execute: PURE_EXECUTORS["parse-json"],
  })

  registerNode({
    kind: "stringify-json",
    label: "Stringify JSON",
    description: "Serialize JSON to text",
    category: "data",
    color: "#f59e0b",
    deterministic: true,
    inputs: [{ id: "json", type: socketType("json"), label: "JSON" }],
    outputs: [{ id: "text", type: socketType("text"), label: "Text" }],
    configSchema: z.object({ pretty: z.boolean().default(true) }),
    defaultConfig: { pretty: true },
    execute: PURE_EXECUTORS["stringify-json"],
  })

  registerNode({
    kind: "records-to-csv",
    label: "Records → CSV",
    description: "Serialize record list to CSV text",
    category: "data",
    color: "#84cc16",
    deterministic: true,
    inputs: [
      {
        id: "records",
        type: socketType("record", "list"),
        label: "Records",
      },
    ],
    outputs: [{ id: "csv", type: socketType("csv"), label: "CSV" }],
    execute: PURE_EXECUTORS["records-to-csv"],
  })

  registerNode({
    kind: "csv-to-records",
    label: "CSV → Records",
    description: "Parse CSV text into a list of records",
    category: "data",
    color: "#84cc16",
    deterministic: true,
    inputs: [{ id: "csv", type: socketType("csv"), label: "CSV" }],
    outputs: [
      {
        id: "records",
        type: socketType("record", "list"),
        label: "Records",
      },
    ],
    execute: PURE_EXECUTORS["csv-to-records"],
  })

  registerNode({
    kind: "html-to-markdown",
    label: "HTML → Markdown",
    description:
      "Convert HTML fragment to Markdown (clipboardToMarkdown pipeline)",
    category: "web",
    color: "#22c55e",
    deterministic: true,
    inputs: [
      { id: "html", type: socketType("html"), label: "HTML" },
      {
        id: "baseUrl",
        type: socketType("url"),
        label: "Base URL",
        optional: true,
      },
    ],
    outputs: [
      { id: "markdown", type: socketType("markdown"), label: "Markdown" },
    ],
    configSchema: z.object({ baseUrl: z.string().optional() }),
    defaultConfig: {},
    execute: async (ctx, inputs) => {
      const html = String(inputs.html?.value ?? "")
      const baseUrl =
        (inputs.baseUrl?.value as string | undefined) ||
        (typeof ctx.config.baseUrl === "string" ? ctx.config.baseUrl : undefined)
      const { convertHtmlToMarkdown } = await import(
        "@/lib/engine/transforms/html-to-markdown"
      )
      const result = convertHtmlToMarkdown(html, baseUrl)
      return {
        outputs: {
          markdown: typedValue(socketType("markdown"), result.markdown),
        },
        diagnostics: result.diagnostics,
      }
    },
  })

  registerNode({
    kind: "clean-markdown",
    label: "Clean Markdown",
    description: "Strip nav-like noise and collapse blank lines",
    category: "web",
    color: "#22c55e",
    deterministic: true,
    inputs: [
      { id: "markdown", type: socketType("markdown"), label: "Markdown" },
    ],
    outputs: [
      { id: "markdown", type: socketType("markdown"), label: "Markdown" },
    ],
    execute: PURE_EXECUTORS["clean-markdown"],
  })

  registerNode({
    kind: "validate-records",
    label: "Validate Records",
    description: "Require fields; morph by dropping invalid rows with diagnostics",
    category: "data",
    color: "#fb923c",
    deterministic: true,
    inputs: [
      {
        id: "records",
        type: socketType("record", "list"),
        label: "Records",
      },
    ],
    outputs: [
      {
        id: "records",
        type: socketType("record", "list"),
        label: "Valid",
      },
      {
        id: "invalid",
        type: socketType("record", "list"),
        label: "Invalid",
        optional: true,
      },
    ],
    configSchema: z.object({
      requiredFields: z.array(z.string()).default([]),
    }),
    defaultConfig: { requiredFields: [] },
    execute: PURE_EXECUTORS["validate-records"],
  })

  registerNode({
    kind: "select-fields",
    label: "Select / Rename Fields",
    description: "Pick and optionally rename record fields",
    category: "data",
    color: "#fb923c",
    deterministic: true,
    inputs: [
      {
        id: "records",
        type: socketType("record", "list"),
        label: "Records",
      },
    ],
    outputs: [
      {
        id: "records",
        type: socketType("record", "list"),
        label: "Records",
      },
    ],
    configSchema: z.object({
      mapping: z.record(z.string(), z.string()).default({}),
    }),
    defaultConfig: { mapping: {} },
    execute: PURE_EXECUTORS["select-fields"],
  })

  registerNode({
    kind: "json-to-records",
    label: "JSON → Records",
    description: "Coerce a JSON array of objects into List<Record>",
    category: "data",
    color: "#f59e0b",
    deterministic: true,
    inputs: [{ id: "json", type: socketType("json"), label: "JSON" }],
    outputs: [
      {
        id: "records",
        type: socketType("record", "list"),
        label: "Records",
      },
    ],
    execute: PURE_EXECUTORS["json-to-records"],
  })
}

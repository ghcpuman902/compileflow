/**
 * Client-safe node catalog — metadata + isomorphic executors.
 * html-to-markdown stays stubbed (linkedom / server-only).
 */
import { registerNode, type NodeDefinition } from "@/lib/engine/nodes/registry"
import { PURE_EXECUTORS } from "@/lib/engine/nodes/pure-executors"
import { socketType } from "@/lib/engine/types/sockets"

type ClientNodeMeta = Omit<NodeDefinition, "execute" | "configSchema">

const stubExecute =
  (kind: string): NodeDefinition["execute"] =>
  () => {
    throw new Error(
      `Node "${kind}" cannot execute in the browser — use the server workflow action.`,
    )
  }

const CLIENT_NODES: ClientNodeMeta[] = [
  {
    kind: "text-input",
    label: "Text Input",
    description: "Constant text source",
    category: "text",
    color: "#0ea5e9",
    deterministic: true,
    inputs: [],
    outputs: [{ id: "text", type: socketType("text"), label: "Text" }],
    defaultConfig: { text: "" },
  },
  {
    kind: "normalize-text",
    label: "Normalize Text",
    description: "Trim, collapse whitespace, normalize newlines",
    category: "text",
    color: "#0ea5e9",
    deterministic: true,
    inputs: [{ id: "text", type: socketType("text"), label: "Text" }],
    outputs: [{ id: "text", type: socketType("text"), label: "Text" }],
  },
  {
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
    defaultConfig: { dropEmpty: true, trim: true },
  },
  {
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
    defaultConfig: { separator: "\n" },
  },
  {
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
  },
  {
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
    defaultConfig: { mode: "filter" },
  },
  {
    kind: "parse-json",
    label: "Parse JSON",
    description: "Parse text into JSON",
    category: "data",
    color: "#f59e0b",
    deterministic: true,
    inputs: [{ id: "text", type: socketType("text"), label: "Text" }],
    outputs: [{ id: "json", type: socketType("json"), label: "JSON" }],
  },
  {
    kind: "stringify-json",
    label: "Stringify JSON",
    description: "Serialize JSON to text",
    category: "data",
    color: "#f59e0b",
    deterministic: true,
    inputs: [{ id: "json", type: socketType("json"), label: "JSON" }],
    outputs: [{ id: "text", type: socketType("text"), label: "Text" }],
    defaultConfig: { pretty: true },
  },
  {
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
  },
  {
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
  },
  {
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
    defaultConfig: {},
  },
  {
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
  },
  {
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
    defaultConfig: { requiredFields: [] },
  },
  {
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
    defaultConfig: { mapping: {} },
  },
  {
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
  },
]

let registered = false

export const registerClientNodes = (): void => {
  if (registered) return
  registered = true
  for (const meta of CLIENT_NODES) {
    registerNode({
      ...meta,
      execute: PURE_EXECUTORS[meta.kind] ?? stubExecute(meta.kind),
    })
  }
}

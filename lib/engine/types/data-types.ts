/**
 * Semantic data types for the Blender-style typed workflow engine.
 * Cardinality (scalar vs list) is orthogonal — see SocketType.
 */
import { z } from "zod"

export const SEMANTIC_TYPES = [
  "text",
  "url",
  "boolean",
  "number",
  "json",
  "record",
  "csv",
  "html",
  "markdown",
] as const

export type SemanticTypeId = (typeof SEMANTIC_TYPES)[number]

export const SOCKET_COLORS: Record<SemanticTypeId, string> = {
  text: "#0ea5e9",
  url: "#38bdf8",
  boolean: "#f472b6",
  number: "#a3e635",
  json: "#f59e0b",
  record: "#fb923c",
  csv: "#84cc16",
  html: "#c084fc",
  markdown: "#22c55e",
}

export const SEMANTIC_TYPE_LABELS: Record<SemanticTypeId, string> = {
  text: "Text",
  url: "URL",
  boolean: "Boolean",
  number: "Number",
  json: "JSON",
  record: "Record",
  csv: "CSV",
  html: "HTML",
  markdown: "Markdown",
}

/** Zod schemas for scalar values of each semantic type. */
export const scalarSchemas = {
  text: z.string(),
  url: z.string().url(),
  boolean: z.boolean(),
  number: z.number(),
  json: z.unknown(),
  record: z.record(z.string(), z.unknown()),
  csv: z.string(),
  html: z.string(),
  markdown: z.string(),
} as const satisfies Record<SemanticTypeId, z.ZodType>

export type ScalarValueOf<T extends SemanticTypeId> = z.infer<
  (typeof scalarSchemas)[T]
>

export const isSemanticTypeId = (value: string): value is SemanticTypeId =>
  (SEMANTIC_TYPES as readonly string[]).includes(value)

/**
 * Browser-safe node executors shared by server builtins and the client catalog.
 * html-to-markdown is intentionally absent (linkedom / server-only).
 */
import { csvEscape } from "@/lib/workflow/serialize-records"
import { warning, info } from "@/lib/engine/types/diagnostics"
import { socketType } from "@/lib/engine/types/sockets"
import { typedValue } from "@/lib/engine/types/typed-value"
import type { NodeDefinition } from "@/lib/engine/nodes/registry"

const NAV_PATTERNS = [
  /^(\s*[-*]\s+\[.*?\]\(.*?\)\s*)+$/gm,
  /^(Home|About|Contact|Privacy|Terms|Cookie)\s*$/gim,
  /^(Skip to content|Menu|Search)\s*$/gim,
]

const isValidHttpUrl = (value: string): boolean => {
  try {
    const u = new URL(value)
    return u.protocol === "http:" || u.protocol === "https:"
  } catch {
    return false
  }
}

const parseCsv = (text: string): string[][] => {
  const rows: string[][] = []
  let row: string[] = []
  let current = ""
  let inQuotes = false
  const input = text.replace(/^\uFEFF/, "")
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          current += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        current += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
      continue
    }
    if (ch === ",") {
      row.push(current)
      current = ""
      continue
    }
    if (ch === "\n") {
      row.push(current)
      current = ""
      if (row.some((cell) => cell.length > 0) || row.length > 1) {
        rows.push(row)
      }
      row = []
      continue
    }
    if (ch === "\r") continue
    current += ch
  }
  row.push(current)
  if (row.some((cell) => cell.length > 0) || row.length > 1) {
    rows.push(row)
  }
  return rows
}

export const executeTextInput: NodeDefinition["execute"] = (_ctx) => {
  const text = String(_ctx.config.text ?? "")
  return {
    outputs: { text: typedValue(socketType("text"), text) },
  }
}

export const executeNormalizeText: NodeDefinition["execute"] = (_ctx, inputs) => {
  const raw = String(inputs.text?.value ?? "")
  const normalized = raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  return {
    outputs: { text: typedValue(socketType("text"), normalized) },
    diagnostics: [
      info("normalize.ok", `Normalized ${raw.length} → ${normalized.length} chars`),
    ],
  }
}

export const executeSplitLines: NodeDefinition["execute"] = (ctx, inputs) => {
  const raw = String(inputs.text?.value ?? "")
  const dropEmpty = ctx.config.dropEmpty !== false
  const trim = ctx.config.trim !== false
  let lines = raw.split(/\r?\n/)
  if (trim) lines = lines.map((l) => l.trim())
  if (dropEmpty) lines = lines.filter((l) => l.length > 0)
  return {
    outputs: {
      lines: typedValue(socketType("text", "list"), lines),
    },
    diagnostics: [info("split_lines.ok", `Produced ${lines.length} lines`)],
  }
}

export const executeJoinLines: NodeDefinition["execute"] = (ctx, inputs) => {
  const lines = Array.isArray(inputs.lines?.value)
    ? (inputs.lines.value as string[])
    : []
  const sep = String(ctx.config.separator ?? "\n")
  return {
    outputs: {
      text: typedValue(socketType("text"), lines.join(sep)),
    },
  }
}

export const executeDedupeList: NodeDefinition["execute"] = (_ctx, inputs) => {
  const items = Array.isArray(inputs.items?.value)
    ? (inputs.items.value as string[])
    : []
  const seen = new Set<string>()
  const out: string[] = []
  let dropped = 0
  for (const item of items) {
    if (seen.has(item)) {
      dropped++
      continue
    }
    seen.add(item)
    out.push(item)
  }
  return {
    outputs: {
      items: typedValue(socketType("text", "list"), out),
    },
    diagnostics:
      dropped > 0
        ? [warning("dedupe.dropped", `Removed ${dropped} duplicates`)]
        : [],
  }
}

export const executeParseUrls: NodeDefinition["execute"] = (ctx, inputs) => {
  const lines = Array.isArray(inputs.lines?.value)
    ? (inputs.lines.value as string[]).map((l) => String(l).trim())
    : []
  const urls: string[] = []
  const invalid: string[] = []
  for (const line of lines) {
    if (!line) continue
    if (isValidHttpUrl(line)) urls.push(line)
    else invalid.push(line)
  }
  const mode = ctx.config.mode === "strict" ? "strict" : "filter"
  if (mode === "strict" && invalid.length > 0) {
    return {
      outputs: {
        urls: typedValue(socketType("url", "list"), []),
        invalid: typedValue(socketType("text", "list"), invalid),
      },
      diagnostics: [
        warning(
          "parse_urls.strict_fail",
          `${invalid.length} invalid URL(s); strict mode returns empty urls`,
          { detail: invalid.slice(0, 5) },
        ),
      ],
    }
  }
  return {
    outputs: {
      urls: typedValue(socketType("url", "list"), urls),
      invalid: typedValue(socketType("text", "list"), invalid),
    },
    diagnostics:
      invalid.length > 0
        ? [
            warning(
              "parse_urls.filtered",
              `Filtered ${invalid.length} invalid URL(s)`,
              { detail: invalid.slice(0, 5) },
            ),
          ]
        : [info("parse_urls.ok", `Parsed ${urls.length} URLs`)],
  }
}

export const executeParseJson: NodeDefinition["execute"] = (_ctx, inputs) => {
  const raw = String(inputs.text?.value ?? "").trim()
  try {
    return {
      outputs: {
        json: typedValue(socketType("json"), JSON.parse(raw)),
      },
    }
  } catch (err) {
    return {
      outputs: {
        json: typedValue(socketType("json"), null),
      },
      diagnostics: [
        warning(
          "parse_json.failed",
          err instanceof Error ? err.message : String(err),
        ),
      ],
    }
  }
}

export const executeStringifyJson: NodeDefinition["execute"] = (ctx, inputs) => {
  const pretty = ctx.config.pretty !== false
  const text = pretty
    ? JSON.stringify(inputs.json?.value ?? null, null, 2)
    : JSON.stringify(inputs.json?.value ?? null)
  return {
    outputs: { text: typedValue(socketType("text"), text) },
  }
}

export const executeRecordsToCsv: NodeDefinition["execute"] = (_ctx, inputs) => {
  const records = Array.isArray(inputs.records?.value)
    ? inputs.records.value
    : []
  const objects = records.filter(
    (r): r is Record<string, unknown> =>
      typeof r === "object" && r !== null && !Array.isArray(r),
  )
  const headerSet = new Set<string>()
  for (const object of objects) {
    for (const key of Object.keys(object)) headerSet.add(key)
  }
  const headers = [...headerSet]
  const lines = [headers.map(csvEscape).join(",")]
  for (const object of objects) {
    lines.push(headers.map((h) => csvEscape(object[h])).join(","))
  }
  return {
    outputs: {
      csv: typedValue(socketType("csv"), lines.join("\n")),
    },
  }
}

export const executeCsvToRecords: NodeDefinition["execute"] = (_ctx, inputs) => {
  const raw = String(inputs.csv?.value ?? "")
  const rows = parseCsv(raw)
  if (rows.length === 0) {
    return {
      outputs: {
        records: typedValue(socketType("record", "list"), []),
      },
    }
  }
  const headers = rows[0]
  const records: Record<string, unknown>[] = []
  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i]
    const row: Record<string, unknown> = {}
    for (let c = 0; c < headers.length; c++) {
      row[headers[c]] = cells[c] ?? ""
    }
    records.push(row)
  }
  return {
    outputs: {
      records: typedValue(socketType("record", "list"), records),
    },
    diagnostics: [info("csv_to_records.ok", `Parsed ${records.length} rows`)],
  }
}

export const executeCleanMarkdown: NodeDefinition["execute"] = (_ctx, inputs) => {
  let out = String(inputs.markdown?.value ?? "")
  for (const pattern of NAV_PATTERNS) {
    out = out.replace(pattern, "")
  }
  out = out.replace(/\n{3,}/g, "\n\n").trim()
  return {
    outputs: {
      markdown: typedValue(socketType("markdown"), out),
    },
  }
}

export const executeValidateRecords: NodeDefinition["execute"] = (ctx, inputs) => {
  const required = Array.isArray(ctx.config.requiredFields)
    ? (ctx.config.requiredFields as string[])
    : []
  const records = Array.isArray(inputs.records?.value)
    ? (inputs.records.value as Record<string, unknown>[])
    : []
  const valid: Record<string, unknown>[] = []
  const invalid: Record<string, unknown>[] = []
  for (const record of records) {
    const missing = required.filter((field) => {
      const v = record[field]
      return v == null || (typeof v === "string" && v.trim() === "")
    })
    if (missing.length > 0) invalid.push({ ...record, __missing: missing })
    else valid.push(record)
  }
  return {
    outputs: {
      records: typedValue(socketType("record", "list"), valid),
      invalid: typedValue(socketType("record", "list"), invalid),
    },
    diagnostics:
      invalid.length > 0
        ? [
            warning(
              "validate_records.dropped",
              `Dropped ${invalid.length} invalid of ${records.length}`,
            ),
          ]
        : [info("validate_records.ok", `${valid.length} records valid`)],
  }
}

export const executeSelectFields: NodeDefinition["execute"] = (ctx, inputs) => {
  const mapping =
    ctx.config.mapping &&
    typeof ctx.config.mapping === "object" &&
    !Array.isArray(ctx.config.mapping)
      ? (ctx.config.mapping as Record<string, string>)
      : {}
  const records = Array.isArray(inputs.records?.value)
    ? (inputs.records.value as Record<string, unknown>[])
    : []
  const entries = Object.entries(mapping)
  if (entries.length === 0) {
    return {
      outputs: {
        records: typedValue(socketType("record", "list"), records),
      },
      diagnostics: [
        warning(
          "select_fields.empty_mapping",
          "No field mapping configured; records passed through",
        ),
      ],
    }
  }
  const out = records.map((record) => {
    const next: Record<string, unknown> = {}
    for (const [outField, srcField] of entries) {
      next[outField] = record[srcField]
    }
    return next
  })
  return {
    outputs: {
      records: typedValue(socketType("record", "list"), out),
    },
  }
}

export const executeJsonToRecords: NodeDefinition["execute"] = (_ctx, inputs) => {
  const value = inputs.json?.value
  if (!Array.isArray(value)) {
    if (value && typeof value === "object") {
      return {
        outputs: {
          records: typedValue(socketType("record", "list"), [
            value as Record<string, unknown>,
          ]),
        },
        diagnostics: [
          warning(
            "json_to_records.wrapped",
            "Wrapped single object as one-record list",
          ),
        ],
      }
    }
    return {
      outputs: {
        records: typedValue(socketType("record", "list"), []),
      },
      diagnostics: [
        warning(
          "json_to_records.not_array",
          "JSON was not an array/object; returned empty list",
        ),
      ],
    }
  }
  const records = value.filter(
    (r): r is Record<string, unknown> =>
      typeof r === "object" && r !== null && !Array.isArray(r),
  )
  const dropped = value.length - records.length
  return {
    outputs: {
      records: typedValue(socketType("record", "list"), records),
    },
    diagnostics:
      dropped > 0
        ? [
            warning(
              "json_to_records.non_objects",
              `Dropped ${dropped} non-object items`,
            ),
          ]
        : [],
  }
}

export const PURE_EXECUTORS: Record<string, NodeDefinition["execute"]> = {
  "text-input": executeTextInput,
  "normalize-text": executeNormalizeText,
  "split-lines": executeSplitLines,
  "join-lines": executeJoinLines,
  "dedupe-list": executeDedupeList,
  "parse-urls": executeParseUrls,
  "parse-json": executeParseJson,
  "stringify-json": executeStringifyJson,
  "records-to-csv": executeRecordsToCsv,
  "csv-to-records": executeCsvToRecords,
  "clean-markdown": executeCleanMarkdown,
  "validate-records": executeValidateRecords,
  "select-fields": executeSelectFields,
  "json-to-records": executeJsonToRecords,
}

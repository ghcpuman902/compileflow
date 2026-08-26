/**
 * Stage 2 - Collection build path.
 *
 * Flow: select a collection suggestion -> Gemini infers a typed field schema ->
 * Gemini generates a PLAIN JS `run(input)` extractor -> test it across the
 * discovered pages via `runExtractor` (QuickJS `run`, local vm, or Sandbox) -> repair
 * on failure (max 3) -> freeze the tool and run it deterministically across
 * all pages with ZERO model calls -> serialize to jsonl / csv / ts.
 *
 * Build-phase steps make Gemini calls (traced as model-call/build). The run
 * phase makes none (traced as node-exec/cache-hit/run).
 *
 * Canonical spec: docs/pipeline.md
 */
import { promises as fs } from "fs"
import path from "path"
import { generateJson } from "@/lib/integrations/llm"
import { createCodeGen, runExtractor } from "@/lib/runtime"
import { EXTRACTOR_TIMEOUT_MS } from "@/lib/runtime/limits"
import {
  cacheGet,
  cacheSet,
  resolveWritableDataDir,
} from "@/lib/cache/fs-cache"
import { traceEvent } from "@/lib/trace/trace"
import { serializeCollection } from "@/lib/workflow/serialize-records"
import { NODE_RUN_CONTRACT } from "@/lib/factory/node-contract"
import type {
  BuildArtifact,
  CollectionFormat,
  CompiledTool,
  DiscoveryResult,
  PageInspection,
  RawPage,
  Suggestion,
} from "@/lib/workflow/content-types"
import {
  truncateForProgress,
  type PipelineEventHandler,
  type ProgressPart,
} from "@/lib/workflow/pipeline-events"

const MAX_REPAIRS = 3
const PROMPT_CONTENT_LIMIT = 6000
const PREVIEW_LINES = 15

type SchemaField = {
  name: string
  type: string
  required: boolean
  description?: string
}

type InferredSchema = {
  entity: string
  fields: SchemaField[]
}

type ExtractorInput = { html?: string; markdown?: string; url?: string }

type CollectionMode = "listing" | "per-url"

type TestCase = {
  name: string
  passed: boolean
  message?: string
}

type TestReport = {
  passed: boolean
  total: number
  passedCount: number
  cases: TestCase[]
  records: unknown[]
  /** A failing input + error pair to feed the repair prompt. */
  sampleFailure?: { input: ExtractorInput; error: string; detail: string }
}

export type BuildCollectionParams = {
  runId: string
  discovery: DiscoveryResult
  entity?: string
  format: CollectionFormat
  /** Optional free-text hint from the discover node, fed to the build agent. */
  extraContext?: string
  /** Live progress events (streamed to the canvas activity log). */
  onEvent?: PipelineEventHandler
  /** Cooperative cancellation — checked between build stages. */
  signal?: AbortSignal
}

/** Listing pages have in-page card grids; per-url means each URL is one detail record. */
function resolveCollectionMode(
  suggestion: Suggestion,
  pages: PageInspection[],
): CollectionMode {
  const detailHeavy =
    pages.filter((p) => p.pageRole === "detail").length >=
    Math.ceil(pages.length / 2)
  const hasListingGroups = pages.some((p) =>
    p.repeatedGroups.some((g) => g.count >= 3 && g.sampleFields.length >= 2),
  )
  if (detailHeavy && !hasListingGroups) return "per-url"
  if (
    !hasListingGroups &&
    (suggestion.estimatedRecords ?? 0) >= Math.max(pages.length, 2)
  ) {
    return "per-url"
  }
  return hasListingGroups ? "listing" : "per-url"
}

// ---------------------------------------------------------------------------
// a. Suggestion selection
// ---------------------------------------------------------------------------

function selectSuggestion(
  discovery: DiscoveryResult,
  entity?: string
): Suggestion {
  const collections = discovery.suggestions.filter(
    (s) => s.family === "collection"
  )
  if (collections.length === 0) {
    throw new Error("No collection suggestion available in discovery result")
  }

  if (entity) {
    const wanted = entity.trim().toLowerCase()
    const match = collections.find(
      (s) =>
        s.entity?.toLowerCase() === wanted ||
        s.label.toLowerCase().includes(wanted)
    )
    if (match) return match
  }

  return [...collections].sort((a, b) => b.confidence - a.confidence)[0]
}

// ---------------------------------------------------------------------------
// Page input resolution (cached raw body -> snapshot / markdown)
// ---------------------------------------------------------------------------

async function getPageInput(
  page: PageInspection,
  opts: { trace?: { runId: string } } = {}
): Promise<ExtractorInput> {
  const raw = await cacheGet<RawPage>("raw", page.url)
  if (raw && opts.trace) {
    await traceEvent({
      runId: opts.trace.runId,
      stage: "stage2",
      phase: "run",
      kind: "cache-hit",
      payload: { ns: "raw", url: page.url },
    })
  }
  const html = raw?.body ?? page.snapshot
  const markdown = page.markdown ?? page.outline
  return { html, markdown, url: page.url }
}

function truncate(text: string | undefined, limit = PROMPT_CONTENT_LIMIT): string {
  if (!text) return ""
  return text.length > limit ? text.slice(0, limit) + "\n...[truncated]" : text
}

/**
 * Prefer cleaner markdown for listing grids; for per-URL detail pages prefer
 * the agent-browser a11y/HTML snapshot (richer labeled structure).
 */
function pickPromptContent(
  input: ExtractorInput,
  mode: CollectionMode = "listing",
): {
  text: string
  source: "Markdown" | "HTML"
} {
  const md = input.markdown?.trim()
  const html = input.html?.trim()
  if (mode === "per-url") {
    if (html) return { text: html, source: "HTML" }
    if (md) return { text: md, source: "Markdown" }
    return { text: "", source: "HTML" }
  }
  if (md) return { text: md, source: "Markdown" }
  if (html) return { text: html, source: "HTML" }
  return { text: "", source: "Markdown" }
}

function summarizePageContext(page: PageInspection): string {
  const lines = [`URL: ${page.url}`, `Page role: ${page.pageRole}`]
  if (page.structuredDataTypes.length > 0) {
    lines.push(
      `Structured data: ${page.structuredDataTypes.slice(0, 5).join(", ")}`,
    )
  }
  const doc = page.documentSignals
  if (doc.title) lines.push(`Document title: ${doc.title}`)
  lines.push(
    `Content signals: ${doc.headingCount} headings, ${doc.paragraphCount} paragraphs, ${doc.textLength} chars`,
  )
  return lines.join("\n")
}

function summarizeRepeatedGroups(page: PageInspection): string {
  if (page.repeatedGroups.length === 0) return "(none detected)"
  const sorted = [...page.repeatedGroups].sort(
    (a, b) => b.confidence - a.confidence,
  )
  return sorted
    .map((g, i) => {
      const fields = g.sampleFields
        .slice(0, 6)
        .map((f) => {
          const ex = f.examples
            ?.slice(0, 2)
            .map((e) => JSON.stringify(e))
            .join(", ")
          return `${f.name} (${f.inferredType}): e.g. ${ex ?? "—"}`
        })
        .join("; ")
      const marker = i === 0 ? " ← TARGET (highest confidence)" : ""
      return `- ${g.candidateName}: count≈${g.count}, confidence=${g.confidence.toFixed(2)}${marker}\n  Fields: ${fields || "(none)"}`
    })
    .join("\n")
}

const NOISE_EXTRACTION_RULES_LISTING = `
Content targeting (critical — listing / card-grid pages):
- Extract ONLY records from the dominant repeated group listed below — the main listing content.
- IGNORE navigation, footers, cookie banners, advertisements, "related/suggested/similar" sections, sidebar widgets, and social-share blocks.
- Do NOT treat ad headlines, promo cards, or link-list items as data records even if they repeat structurally.
- If both html and markdown are present on input, prefer parsing markdown (it is usually cleaner); fall back to html only when markdown is absent.
- Match record boundaries to the discovered repeated group count — avoid inflating results with peripheral items.
`

const NOISE_EXTRACTION_RULES_PER_URL = `
Content targeting (critical — one detail page per URL):
- Each run(input) call receives ONE page. Return typically 0–1 records describing THAT page's body content.
- Extract rich fields from the page content (title, category, address, what3words, description, images, etc.).
- FORBIDDEN: emitting records whose only meaningful fields are title + url/link derived from the input URL list.
- The page URL may be copied into an optional "url" field, but it must NEVER be the primary extracted data.
- Prefer the agent-browser a11y/HTML snapshot (input.html) when present — it preserves labels like address, category, what3words.
- IGNORE navigation, footers, cookie banners, ads, and related/suggested cards on the same page.
`

function noiseRulesFor(mode: CollectionMode): string {
  return mode === "per-url"
    ? NOISE_EXTRACTION_RULES_PER_URL
    : NOISE_EXTRACTION_RULES_LISTING
}

// ---------------------------------------------------------------------------
// b. Schema inference (model-call / build)
// ---------------------------------------------------------------------------

async function inferSchema(
  runId: string,
  suggestion: Suggestion,
  samplePage: PageInspection,
  sampleInput: ExtractorInput,
  mode: CollectionMode,
  extraContext?: string,
): Promise<InferredSchema> {
  const sampleValues = samplePage.repeatedGroups
    .flatMap((g) => g.sampleFields)
    .slice(0, 24)
    .map((f) => `${f.name} (${f.inferredType}): ${JSON.stringify(f.examples?.slice(0, 3) ?? [])}`)
    .join("\n")

  const declaredFields = (suggestion.fields ?? [])
    .map((f) => `${f.name}: ${f.type} (coverage ${Math.round(f.coverage * 100)}%)`)
    .join("\n")

  const { text: content, source } = pickPromptContent(sampleInput, mode)
  const truncated = truncate(content, 3500)
  const contextLine = extraContext?.trim()
    ? `\nUser context (prioritise these fields/goals):\n${extraContext.trim()}\n`
    : ""

  const modeBlock =
    mode === "per-url"
      ? `
Collection mode: ONE RECORD PER URL (detail pages).
- Each pasted URL is a separate detail page; the schema must describe fields ON the page body.
- Prefer fields like title, category, address, what3words, description, images (string[]), architect, format — NOT a shallow title+link pair.
- Do NOT design a schema whose only distinctive fields are title and url/link.
- The input URL is known separately; url/link may be optional at most.
`
      : `
Collection mode: IN-PAGE LISTING (repeated cards on one page).
- Schema fields describe each card/row in the dominant repeated group.
`

  const prompt = `You are designing a typed field schema for a data Collection extracted from web pages.
${contextLine}
Entity: ${suggestion.entity ?? suggestion.label}
Suggestion label: ${suggestion.label}
Estimated records: ${suggestion.estimatedRecords ?? "unknown"}
Page role: ${samplePage.pageRole}
Structured data types: ${samplePage.structuredDataTypes.join(", ") || "(none)"}
${modeBlock}
Declared candidate fields:
${declaredFields || "(none)"}

Observed sample field values from repeated groups:
${sampleValues || "(none — detail pages often have no in-page repeats; infer from page body)"}

Sample ${source} content from agent-browser / page study (truncated):
${truncated || "(none)"}

Return ONLY a JSON object with this exact shape:
{
  "entity": "<singular entity name>",
  "fields": [
    { "name": "<camelCase field>", "type": "string|number|boolean|string[]", "required": true|false, "description": "<short>" }
  ]
}
Prefer 4-10 meaningful body fields for per-url detail collections. Mark a field required only if it should appear on every record (e.g. a title/name).`

  const schema = await generateJson<InferredSchema>(prompt, {
    runId,
    purpose: "infer-schema",
  })

  if (!schema.fields || schema.fields.length === 0) {
    throw new Error("Inferred schema has no fields")
  }
  return schema
}

// ---------------------------------------------------------------------------
// c. Extractor generation (model-call / build)
// ---------------------------------------------------------------------------

function schemaSummary(schema: InferredSchema): string {
  return schema.fields
    .map(
      (f) =>
        `- ${f.name}: ${f.type}${f.required ? " (required)" : ""}${f.description ? ` - ${f.description}` : ""}`
    )
    .join("\n")
}

function extractorPrompt(
  schema: InferredSchema,
  samplePage: PageInspection,
  sampleInput: ExtractorInput,
  mode: CollectionMode,
  cleanMarkdownReference?: string,
  extraContext?: string,
): string {
  const { text, source } = pickPromptContent(sampleInput, mode)
  const content = truncate(text)
  const contextLine = extraContext?.trim()
    ? `\nUser context (prioritise these fields/goals when extracting):\n${extraContext.trim()}\n`
    : ""
  const pageContext = summarizePageContext(samplePage)
  const repeatedGroups = summarizeRepeatedGroups(samplePage)
  const referenceBlock = cleanMarkdownReference
    ? `\nClean markdown reference (from agent-browser discovery — use to identify core content, NOT as regex target; parse Sample Input below):\n"""\n${truncate(cleanMarkdownReference, 2500)}\n"""\n`
    : ""
  const modeLine =
    mode === "per-url"
      ? `
Mode: ONE RECORD PER DETAIL PAGE
- run(input) is called once per URL with that page's html/markdown (agent-browser a11y snapshot preferred in html).
- Return usually a single record for THIS page's body fields.
- NEVER invent a collection by pairing titles with URLs from a list — you only see one page.
`
      : `
Mode: IN-PAGE LISTING
- Extract every card/row from the TARGET repeated group on this page.
`

  return `Write a PLAIN JavaScript (ES2020) extractor. Output ONLY code, no explanation, no markdown fences.

${NODE_RUN_CONTRACT}
${contextLine}
${modeLine}
- input is an object: { html?: string, markdown?: string, url?: string }
- run MUST return an array of record objects matching this schema for entity "${schema.entity}":
${schemaSummary(schema)}

Hard requirements:
- Pure and deterministic. NO network, NO fetch, NO require, NO imports, NO process, NO DOM/document.
- Parse the provided strings using ONLY string methods and RegExp (there is no DOM in the sandbox).
- Every required string field MUST be present, trimmed, and non-empty on every returned record.
- Skip partial/garbage records rather than emitting empty required fields.
- Numbers should be parsed to JS numbers; arrays to JS arrays.
${noiseRulesFor(mode)}

Sample page inspection (from Stage 1 discovery — trust this over raw noise in the content):
${pageContext}

Discovered repeated groups (listing mode: extract from TARGET; per-url mode: often none):
${repeatedGroups}
${referenceBlock}
Sample ${source} input the extractor will receive (truncated) - YOU MUST PARSE THIS:
"""
${content}
"""
Sample page URL (available as input.url at runtime): ${samplePage.url}`
}

// ---------------------------------------------------------------------------
// d. Testing across pages (node-exec / build)
// ---------------------------------------------------------------------------

function isPlainRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
}

async function runToolOnPages(
  source: string,
  pages: PageInspection[],
  inputs: ExtractorInput[],
  trace: { runId: string; phase: "build" | "run" },
  abortSignal?: AbortSignal
): Promise<{ records: unknown[]; perPage: { url: string; records: unknown[]; error?: string }[] }> {
  const perPage: { url: string; records: unknown[]; error?: string }[] = []
  for (let i = 0; i < pages.length; i++) {
    abortSignal?.throwIfAborted()
    const result = await runExtractor(
      source,
      inputs[i],
      EXTRACTOR_TIMEOUT_MS,
      abortSignal
    )
    await traceEvent({
      runId: trace.runId,
      stage: "stage2",
      phase: trace.phase,
      kind: "node-exec",
      payload: {
        url: pages[i].url,
        ok: !result.error,
        error: result.error,
        errorCode: result.errorCode,
        count: Array.isArray(result.output) ? result.output.length : 0,
      },
    })
    const records = Array.isArray(result.output) ? result.output : []
    perPage.push({ url: pages[i].url, records, error: result.error })
  }
  return { records: perPage.flatMap((p) => p.records), perPage }
}

/**
 * Evaluate the extractor against the pages. Includes a deliberately STRICT
 * assertion (required string fields must be trimmed & non-empty) that the first
 * generation usually fails, forcing a demoable repair.
 */
async function testTool(
  source: string,
  pages: PageInspection[],
  inputs: ExtractorInput[],
  schema: InferredSchema,
  suggestion: Suggestion,
  mode: CollectionMode,
  trace: { runId: string; phase: "build" | "run" },
  abortSignal?: AbortSignal
): Promise<TestReport> {
  const { records, perPage } = await runToolOnPages(
    source,
    pages,
    inputs,
    trace,
    abortSignal
  )
  const cases: TestCase[] = []
  const requiredFields = schema.fields.filter((f) => f.required)
  const requiredStringFields = requiredFields.filter(
    (f) => f.type === "string" || f.type === "string[]"
  )

  let sampleFailure: TestReport["sampleFailure"]
  const firstNonEmpty = perPage.find((p) => p.records.length > 0) ?? perPage[0]
  const failingInput =
    inputs[perPage.indexOf(firstNonEmpty)] ?? inputs[0] ?? {}

  // Test 1 (STRICT, runs first): every required string field is trimmed & non-empty.
  let strictPassed = true
  let strictDetail = ""
  for (const rec of records) {
    if (!isPlainRecord(rec)) {
      strictPassed = false
      strictDetail = "A returned item is not an object record"
      break
    }
    for (const f of requiredStringFields) {
      const value = rec[f.name]
      const asString = Array.isArray(value) ? value.join("") : value
      if (typeof asString !== "string" || asString.length === 0) {
        strictPassed = false
        strictDetail = `Required field "${f.name}" is missing or empty`
        break
      }
      if (asString !== asString.trim()) {
        strictPassed = false
        strictDetail = `Required field "${f.name}" has untrimmed whitespace: ${JSON.stringify(asString)}`
        break
      }
    }
    if (!strictPassed) break
  }
  cases.push({
    name: "strict:required-string-fields-trimmed-nonempty",
    passed: strictPassed,
    message: strictPassed ? undefined : strictDetail,
  })
  if (!strictPassed) {
    sampleFailure = {
      input: failingInput,
      error: "Strict assertion failed",
      detail: strictDetail,
    }
  }

  // Test 2: produced at least one record.
  const hasRecords = records.length > 0
  cases.push({
    name: "produced-records",
    passed: hasRecords,
    message: hasRecords ? undefined : "Extractor returned no records",
  })
  if (!hasRecords && !sampleFailure) {
    sampleFailure = {
      input: failingInput,
      error: "No records",
      detail: "Extractor returned an empty array on all pages",
    }
  }

  // Test 3: field coverage - every record contains all required fields.
  const missingCoverage = records.some(
    (rec) =>
      !isPlainRecord(rec) ||
      requiredFields.some((f) => !(f.name in rec) || rec[f.name] == null)
  )
  cases.push({
    name: "field-coverage",
    passed: !missingCoverage,
    message: missingCoverage
      ? "Some records are missing required fields"
      : undefined,
  })
  if (missingCoverage && !sampleFailure) {
    sampleFailure = {
      input: failingInput,
      error: "Field coverage failed",
      detail: "Records are missing one or more required fields",
    }
  }

  // Test 4: record-count sanity vs estimatedRecords (loose).
  let countSane = true
  let countDetail = ""
  if (suggestion.estimatedRecords && suggestion.estimatedRecords > 0) {
    const lo = Math.max(1, Math.floor(suggestion.estimatedRecords * 0.25))
    const hi = Math.ceil(suggestion.estimatedRecords * 4)
    countSane = records.length >= lo && records.length <= hi
    countDetail = `Got ${records.length} records, expected roughly ${suggestion.estimatedRecords} (range ${lo}-${hi})`
  } else {
    countSane = records.length > 0
    countDetail = `Got ${records.length} records`
  }
  cases.push({
    name: "record-count-sanity",
    passed: countSane,
    message: countSane ? undefined : countDetail,
  })

  // Test 5 (per-url): reject shallow title+url-only extractions when schema asks for body fields.
  if (mode === "per-url") {
    const bodyFields = schema.fields.filter(
      (f) => !["url", "link", "href", "sourceUrl", "pageUrl"].includes(f.name),
    )
    const shallowNames = new Set(["title", "name", "label", "url", "link", "href"])
    let depthOk = true
    let depthDetail = ""
    if (bodyFields.length >= 3 && records.length > 0) {
      const richEnough = records.some((rec) => {
        if (!isPlainRecord(rec)) return false
        const filled = Object.entries(rec).filter(([key, value]) => {
          if (shallowNames.has(key)) return false
          if (typeof value === "string") return value.trim().length > 0
          if (Array.isArray(value)) return value.length > 0
          return value != null
        })
        return filled.length >= 2
      })
      depthOk = richEnough
      depthDetail =
        "Records look like title+url only — extract body fields (category, address, description, images, …) from each page's a11y/HTML"
    }
    cases.push({
      name: "per-url:body-field-depth",
      passed: depthOk,
      message: depthOk ? undefined : depthDetail,
    })
    if (!depthOk && !sampleFailure) {
      sampleFailure = {
        input: failingInput,
        error: "Shallow extraction",
        detail: depthDetail,
      }
    }
  }

  const passedCount = cases.filter((c) => c.passed).length
  return {
    passed: cases.every((c) => c.passed),
    total: cases.length,
    passedCount,
    cases,
    records,
    sampleFailure,
  }
}

// ---------------------------------------------------------------------------
// e. Repair loop (model-call / build)
// ---------------------------------------------------------------------------

function repairPrompt(
  current: string,
  schema: InferredSchema,
  report: TestReport,
  samplePage: PageInspection,
  mode: CollectionMode,
  cleanMarkdownReference?: string,
): string {
  const failing = report.cases.filter((c) => !c.passed)
  const failureList = failing
    .map((c) => `- ${c.name}: ${c.message ?? "failed"}`)
    .join("\n")
  const sample = report.sampleFailure
  const { text } = pickPromptContent(sample?.input ?? {}, mode)
  const sampleInputText = truncate(text, 3000)
  const repeatedGroups = summarizeRepeatedGroups(samplePage)
  const referenceBlock = cleanMarkdownReference
    ? `\nClean markdown reference (from agent-browser discovery — use to identify core content, NOT as regex target; parse Sample Input below):\n"""\n${truncate(cleanMarkdownReference, 2500)}\n"""\n`
    : ""

  return `The following PLAIN JavaScript extractor failed its tests. Fix it. Output ONLY corrected code, no explanation, no markdown fences.

${NODE_RUN_CONTRACT}

Schema (entity "${schema.entity}"):
${schemaSummary(schema)}

Collection mode: ${mode === "per-url" ? "ONE RECORD PER DETAIL PAGE" : "IN-PAGE LISTING"}

Failing tests:
${failureList}

Failure detail: ${sample?.detail ?? "see tests"}

Key fixes likely needed: trim() every string field, drop records with empty required fields, ensure required fields always present.
${mode === "per-url"
  ? "If records are only title+url: parse the page body/a11y tree for category, address, what3words, description, images, etc."
  : "If extracting noise (ads, nav, related links): narrow to the TARGET repeated group and filter peripheral content."}
${noiseRulesFor(mode)}

Discovered repeated groups:
${repeatedGroups}
${referenceBlock}
Current extractor:
${current}

Sample input that failed (truncated) - YOU MUST PARSE THIS:
"""
${sampleInputText}
"""`
}

// ---------------------------------------------------------------------------
// g. Serialization
// ---------------------------------------------------------------------------

const EXT: Record<CollectionFormat, string> = {
  jsonl: "jsonl",
  csv: "csv",
  ts: "ts",
}

function serialize(records: unknown[], format: CollectionFormat): string {
  return serializeCollection(records, format)
}

function preview(serialized: string): string {
  return serialized.split("\n").slice(0, PREVIEW_LINES).join("\n")
}

// ---------------------------------------------------------------------------
// Progress helpers (agentic timeline parts)
// ---------------------------------------------------------------------------

const formatTestReportLog = (report: TestReport): string => {
  const lines = report.cases.map(
    (c) => `${c.passed ? "PASS" : "FAIL"}  ${c.name}${c.message ? ` — ${c.message}` : ""}`
  )
  if (report.sampleFailure) {
    lines.push("")
    lines.push(`sampleFailure: ${report.sampleFailure.error}`)
    lines.push(report.sampleFailure.detail)
    if (report.sampleFailure.input.url) {
      lines.push(`url: ${report.sampleFailure.input.url}`)
    }
  }
  lines.push("")
  lines.push(
    `${report.passedCount}/${report.total} golden tests passed · ${report.records.length} records`
  )
  return lines.join("\n")
}

const testResultParts = (
  report: TestReport,
  round: number
): ProgressPart[] => {
  const id = `run_golden_tests-${round}`
  return [
    {
      id,
      kind: "tool",
      title: round === 0 ? "run_golden_tests" : `run_golden_tests (round ${round})`,
      status: report.passed ? "complete" : "error",
      input: { total: report.total, records: report.records.length },
      output: {
        passed: report.passed,
        passedCount: report.passedCount,
        total: report.total,
        cases: report.cases,
      },
      errorText: report.passed
        ? undefined
        : report.sampleFailure?.detail ?? "Golden tests failed",
    },
    {
      id: `${id}-log`,
      kind: "log",
      title: "Test runner output",
      status: report.passed ? "complete" : "error",
      text: formatTestReportLog(report),
    },
  ]
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

export async function buildCollection(
  params: BuildCollectionParams
): Promise<BuildArtifact> {
  const { runId, discovery, entity, format, extraContext, onEvent, signal } =
    params
  let buildModelCalls = 0
  let repairCount = 0

  // a. Select target suggestion.
  const suggestion = selectSuggestion(discovery, entity)

  const pages = discovery.pages
  if (pages.length === 0) {
    throw new Error("Discovery result contains no pages")
  }

  // Resolve inputs once (build phase: no run-phase cache-hit traces here).
  const buildInputs = await Promise.all(pages.map((p) => getPageInput(p)))
  const samplePageIdx =
    buildInputs.findIndex((i) => i.html || i.markdown) >= 0
      ? buildInputs.findIndex((i) => i.html || i.markdown)
      : 0
  const samplePage = pages[samplePageIdx]
  const sampleInput = buildInputs[samplePageIdx]
  const mode = resolveCollectionMode(suggestion, pages)

  // Optional clean markdown from Stage 1 discovery (agent-browser)
  const cleanMarkdownReference =
    samplePage.markdown?.trim() ||
    sampleInput.markdown?.trim() ||
    samplePage.outline?.trim()

  // b. Infer schema (model-call build).
  signal?.throwIfAborted()
  onEvent?.({
    type: "progress",
    step: "schema",
    action: "schema",
    detail: `Inferring schema for "${suggestion.entity ?? suggestion.label}" (${mode})`,
    parts: [
      {
        id: "infer_schema",
        kind: "tool",
        title: "infer_schema",
        status: "running",
        input: {
          entity: suggestion.entity ?? suggestion.label,
          mode,
          fields: suggestion.fields?.map((f) => f.name) ?? [],
        },
      },
    ],
  })
  const schema = await inferSchema(
    runId,
    suggestion,
    samplePage,
    sampleInput,
    mode,
    extraContext,
  )
  buildModelCalls++
  onEvent?.({
    type: "progress",
    step: "schema",
    action: "schema",
    detail: `Inferred ${schema.fields.length} fields for "${schema.entity}"`,
    parts: [
      {
        id: "infer_schema",
        kind: "tool",
        title: "infer_schema",
        status: "complete",
        input: {
          entity: suggestion.entity ?? suggestion.label,
          mode,
          fields: suggestion.fields?.map((f) => f.name) ?? [],
        },
        output: schema,
      },
    ],
  })

  // The build loop is agentic: a Cursor agent (or Gemini fallback) writes the
  // extractor, then patches it via follow-up sends until the golden tests pass.
  const codegen = await createCodeGen(runId)
  let source: string
  let report: TestReport
  try {
    // c. Generate extractor (model-call build).
    signal?.throwIfAborted()
    const generatePrompt = extractorPrompt(
      schema,
      samplePage,
      sampleInput,
      mode,
      cleanMarkdownReference,
      extraContext,
    )
    onEvent?.({
      type: "progress",
      step: "codegen",
      action: "codegen",
      detail: `Writing extractor (${codegen.agent})`,
      parts: [
        {
          id: "write_extractor",
          kind: "tool",
          title: "write_extractor",
          status: "running",
          input: {
            agent: codegen.agent,
            prompt: truncateForProgress(generatePrompt, 4_000),
          },
        },
      ],
    })
    source = await codegen.send(generatePrompt, "generate-extractor")
    buildModelCalls++
    onEvent?.({
      type: "progress",
      step: "codegen",
      action: "codegen",
      detail: `Wrote extractor (${codegen.agent}, ${source.length} chars)`,
      parts: [
        {
          id: "write_extractor",
          kind: "tool",
          title: "write_extractor",
          status: "complete",
          input: {
            agent: codegen.agent,
            prompt: truncateForProgress(generatePrompt, 4_000),
          },
          output: { chars: source.length, agent: codegen.agent },
        },
        {
          id: "write_extractor-code",
          kind: "code",
          title: "Generated extractor",
          status: "complete",
          language: "javascript",
          text: truncateForProgress(source),
        },
      ],
    })

    // d. Test across the golden pages.
    signal?.throwIfAborted()
    onEvent?.({
      type: "progress",
      step: "test",
      action: "test-repair",
      detail: `Testing on ${pages.length} golden page${pages.length === 1 ? "" : "s"}`,
      parts: [
        {
          id: "run_golden_tests-0",
          kind: "tool",
          title: "run_golden_tests",
          status: "running",
          input: { pages: pages.length },
        },
      ],
    })
    report = await testTool(
      source,
      pages,
      buildInputs,
      schema,
      suggestion,
      mode,
      {
        runId,
        phase: "build",
      },
      signal,
    )
    onEvent?.({
      type: "progress",
      step: "test-result",
      action: "test-repair",
      detail: `${report.passedCount}/${report.total} golden tests passed`,
      parts: testResultParts(report, 0),
    })

    // e. Repair loop (each patch is a model-call build).
    while (!report.passed && repairCount < MAX_REPAIRS) {
      signal?.throwIfAborted()
      const round = repairCount + 1
      const fixPrompt = repairPrompt(
        source,
        schema,
        report,
        samplePage,
        mode,
        cleanMarkdownReference,
      )
      onEvent?.({
        type: "progress",
        step: "repair",
        action: "test-repair",
        detail: `Repair round ${round}/${MAX_REPAIRS}`,
        index: round,
        total: MAX_REPAIRS,
        parts: [
          {
            id: `repair_extractor-${round}`,
            kind: "tool",
            title: `repair_extractor (${round}/${MAX_REPAIRS})`,
            status: "running",
            input: {
              prompt: truncateForProgress(fixPrompt, 4_000),
              failures: report.cases.filter((c) => !c.passed).map((c) => c.name),
            },
          },
        ],
      })
      source = await codegen.send(fixPrompt, `repair-extractor-${round}`)
      buildModelCalls++
      repairCount++
      onEvent?.({
        type: "progress",
        step: "repair",
        action: "test-repair",
        detail: `Repair round ${round}/${MAX_REPAIRS} applied`,
        index: round,
        total: MAX_REPAIRS,
        parts: [
          {
            id: `repair_extractor-${round}`,
            kind: "tool",
            title: `repair_extractor (${round}/${MAX_REPAIRS})`,
            status: "complete",
            input: {
              prompt: truncateForProgress(fixPrompt, 4_000),
              failures: report.cases
                .filter((c) => !c.passed)
                .map((c) => c.name),
            },
            output: { chars: source.length },
          },
          {
            id: `repair_extractor-${round}-code`,
            kind: "code",
            title: `Repaired extractor (round ${round})`,
            status: "complete",
            language: "javascript",
            text: truncateForProgress(source),
          },
        ],
      })
      report = await testTool(
        source,
        pages,
        buildInputs,
        schema,
        suggestion,
        mode,
        {
          runId,
          phase: "build",
        },
        signal,
      )
      onEvent?.({
        type: "progress",
        step: "test-result",
        action: "test-repair",
        detail: `${report.passedCount}/${report.total} golden tests passed`,
        parts: testResultParts(report, round),
      })
    }
  } finally {
    await codegen.dispose()
  }

  // Freeze the compiled tool.
  signal?.throwIfAborted()
  onEvent?.({
    type: "progress",
    step: "freeze",
    action: "freeze",
    detail: "Freezing spider tool",
    parts: [
      {
        id: "freeze_tool",
        kind: "tool",
        title: "freeze_tool",
        status: "running",
      },
    ],
  })
  const tool: CompiledTool = {
    id: `tool_${runId}`,
    schema: schema as unknown as Record<string, unknown>,
    source,
    version: repairCount + 1,
    family: "collection",
    createdAt: new Date().toISOString(),
  }
  await cacheSet("tools", tool.id, tool)
  onEvent?.({
    type: "progress",
    step: "freeze",
    action: "freeze",
    detail: `Frozen ${tool.id} v${tool.version}`,
    parts: [
      {
        id: "freeze_tool",
        kind: "tool",
        title: "freeze_tool",
        status: "complete",
        output: { id: tool.id, version: tool.version, chars: source.length },
      },
    ],
  })

  // f. RUN phase: deterministic, ZERO model calls.
  onEvent?.({
    type: "progress",
    step: "run",
    action: "run",
    detail: "Deterministic run across golden pages (0 model calls)",
    parts: [
      {
        id: "deterministic_run",
        kind: "tool",
        title: "deterministic_run",
        status: "running",
        input: { pages: pages.length },
      },
    ],
  })
  const runInputs = await Promise.all(
    pages.map((p) => getPageInput(p, { trace: { runId } }))
  )
  const { records } = await runToolOnPages(
    tool.source,
    pages,
    runInputs,
    {
      runId,
      phase: "run",
    },
    signal
  )
  onEvent?.({
    type: "progress",
    step: "run",
    action: "run",
    detail: `Extracted ${records.length} records (0 model calls)`,
    parts: [
      {
        id: "deterministic_run",
        kind: "tool",
        title: "deterministic_run",
        status: "complete",
        input: { pages: pages.length },
        output: { records: records.length },
      },
      {
        id: "deterministic_run-log",
        kind: "log",
        title: "Run output",
        status: "complete",
        text: [
          `$ runExtractor × ${pages.length} pages`,
          `records: ${records.length}`,
          `model calls: 0`,
          `repairs used: ${repairCount}`,
        ].join("\n"),
      },
    ],
  })

  // g. Serialize + persist.
  const serialized = serialize(records, format)
  const ext = EXT[format]
  await cacheSet("output", `${runId}:${format}`, { format, serialized, records })

  const outputDir = resolveWritableDataDir("output")
  await fs.mkdir(outputDir, { recursive: true })
  const outputPath = path.join(outputDir, `${runId}.${ext}`)
  await fs.writeFile(outputPath, serialized, "utf-8")

  await traceEvent({
    runId,
    stage: "stage2",
    phase: "run",
    kind: "output-written",
    payload: { outputPath, format, records: records.length },
  })

  // h. Build artefact.
  return {
    family: "collection",
    format,
    outputPath,
    preview: preview(serialized),
    records,
    tool,
    buildModelCalls,
    runModelCalls: 0,
    repairCount,
    testsPassed: report.passedCount,
    testsTotal: report.total,
    agent: codegen.agent,
  }
}

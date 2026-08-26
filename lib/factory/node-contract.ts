/**
 * Frozen node contract — what the factory emits and the Spider re-runs.
 *
 * The generated artefact is plain JS (ES2020) defining `run(input)`.
 * It must be self-contained and stateless so QuickJS `run` (default),
 * local Node vm, or Vercel Sandbox can execute it without app imports or network.
 */
export const NODE_RUN_CONTRACT = `
TOOL DEFINITION — generated extractor node

Signature:
  function run(input: { html?: string; markdown?: string; url?: string }): Array<Record<string, unknown>>
  // or: const run = (input) => ...
  // or: module.exports = run / module.exports = { run }

Rules:
  1. Self-contained: no import/require of project modules; no npm packages.
  2. Stateless: no globals that persist across calls; no filesystem; no env.
  3. No network: no fetch, XHR, WebSocket, or dynamic import.
  4. Deterministic given the same input.
  5. Return an array of plain JSON-serialisable records (use [] if none).
  6. Prefer resilient selectors (itemprop, role, semantic patterns) over brittle class soup.
  7. Tolerate missing optional fields; do not throw on partial rows when possible.
  8. input.html is rendered page HTML (tags like <h3>, <a href>). It is NEVER an
     accessibility tree. input.markdown is a markdown extraction of the same page.
     Prefer html when it contains markup; fall back to markdown.
`.trim()

export type NodeRunInput = {
  html?: string
  markdown?: string
  url?: string
}

export type TestCriterion =
  | {
      kind: "min_records"
      value: number
      description?: string
    }
  | {
      kind: "max_records"
      value: number
      description?: string
    }
  | {
      kind: "required_fields"
      fields: string[]
      description?: string
    }
  | {
      kind: "field_type"
      field: string
      type: "string" | "number" | "boolean" | "url" | "date_like"
      description?: string
    }
  | {
      kind: "sample_contains"
      /** Soft check: at least one record should mention this substring in any string field. */
      needle: string
      description?: string
    }

export type PageCriteria = {
  url: string
  role: "golden" | "holdout"
  criteria: TestCriterion[]
}

export type FactoryPlan = {
  entityLabel: string
  summary: string
  goldenUrls: string[]
  holdoutUrls: string[]
  pages: PageCriteria[]
}

/**
 * Typed tools for the Node Factory ToolLoopAgent.
 * Tools mutate a shared FactorySession closed over at create time.
 */
import { tool } from "ai"
import { z } from "zod"
import { cacheGet, cacheSet } from "@/lib/cache/fs-cache"
import { runExtractor } from "@/lib/runtime"
import { EXTRACTOR_TIMEOUT_MS } from "@/lib/runtime/limits"
import { studyPage } from "./browser"
import {
  allCriteriaPassed,
  evaluateCriteria,
} from "./evaluate-criteria"
import { NODE_RUN_CONTRACT, type TestCriterion } from "./node-contract"
import {
  pageInputFromStudied,
  type FactorySession,
} from "./session"
import type { CompiledTool } from "@/lib/workflow/content-types"

const criterionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("min_records"),
    value: z.number().int().nonnegative(),
    description: z.string().optional(),
  }),
  z.object({
    kind: z.literal("max_records"),
    value: z.number().int().nonnegative(),
    description: z.string().optional(),
  }),
  z.object({
    kind: z.literal("required_fields"),
    fields: z.array(z.string()).min(1),
    description: z.string().optional(),
  }),
  z.object({
    kind: z.literal("field_type"),
    field: z.string(),
    type: z.enum(["string", "number", "boolean", "url", "date_like"]),
    description: z.string().optional(),
  }),
  z.object({
    kind: z.literal("sample_contains"),
    needle: z.string(),
    description: z.string().optional(),
  }),
])

export const createFactoryTools = (session: FactorySession) => ({
  list_urls: tool({
    description: "List input URLs for this factory compile job.",
    inputSchema: z.object({}),
    execute: async () => ({
      urls: session.urls,
      extraContext: session.extraContext ?? null,
      contract: NODE_RUN_CONTRACT,
    }),
  }),

  study_page: tool({
    description:
      "Study a page BEFORE writing a scraper: HTTP markdown/outline plus optional deep accessibility snapshot via agent-browser. Call this on golden sample URLs first.",
    inputSchema: z.object({
      url: z.string().url(),
      deep: z
        .boolean()
        .optional()
        .describe("If true (default), open Chrome and take an a11y snapshot."),
    }),
    execute: async ({ url, deep }) => {
      if (!session.urls.includes(url)) {
        return { ok: false as const, error: "URL is not in the input set" }
      }
      const studied = await studyPage({ url, deep: deep ?? true })
      session.studied.set(url, {
        url,
        title: studied.title,
        outline: studied.outline,
        snapshot: studied.snapshot,
        markdown: studied.markdown,
      })
      return {
        ok: true as const,
        backend: studied.backend,
        title: studied.title,
        outline: studied.outline?.slice(0, 4000),
        snapshot: studied.snapshot?.slice(0, 12_000),
        markdown: studied.markdown?.slice(0, 6000),
      }
    },
  }),

  set_plan: tool({
    description:
      "Lock discovery plan: entity label, golden sample URLs, holdout URLs, and per-page test criteria. Prefer a few golden pages when many URLs exist.",
    inputSchema: z.object({
      entityLabel: z.string(),
      summary: z.string(),
      goldenUrls: z.array(z.string().url()).min(1),
      holdoutUrls: z.array(z.string().url()).default([]),
      pages: z
        .array(
          z.object({
            url: z.string().url(),
            role: z.enum(["golden", "holdout"]),
            criteria: z.array(criterionSchema).min(1),
          })
        )
        .min(1),
    }),
    execute: async (plan) => {
      const unknown = [...plan.goldenUrls, ...plan.holdoutUrls].filter(
        (u) => !session.urls.includes(u)
      )
      if (unknown.length) {
        return { ok: false as const, error: `Unknown URLs: ${unknown.join(", ")}` }
      }
      session.plan = plan
      return { ok: true as const, plan }
    },
  }),

  write_extractor: tool({
    description:
      "Submit or replace the TypeScript/JS extractor source that implements run(input). Must follow the node contract. Does not run tests by itself.",
    inputSchema: z.object({
      source: z
        .string()
        .min(20)
        .describe("Full source defining run(input). Prefer plain JS function run."),
    }),
    execute: async ({ source }) => {
      session.source = stripFences(source)
      session.frozen = false
      session.goldenPassed = false
      return {
        ok: true as const,
        bytes: session.source.length,
        hint: "Call run_extractor_tests next on golden pages.",
      }
    },
  }),

  run_extractor_tests: tool({
    description:
      "Execute the current extractor in the configured sandbox against golden pages and evaluate test criteria.",
    inputSchema: z.object({
      urls: z
        .array(z.string().url())
        .optional()
        .describe("Defaults to all golden URLs from the plan."),
    }),
    execute: async ({ urls }) => {
      if (!session.source) {
        return { ok: false as const, error: "No extractor source — call write_extractor first." }
      }
      if (!session.plan) {
        return { ok: false as const, error: "No plan — call set_plan first." }
      }
      const targets =
        urls && urls.length > 0
          ? urls
          : session.plan.pages.filter((p) => p.role === "golden").map((p) => p.url)

      const perUrl: Array<{
        url: string
        ok: boolean
        recordCount: number
        error?: string
        criteria: ReturnType<typeof evaluateCriteria>
      }> = []

      for (const url of targets) {
        const studied = session.studied.get(url)
        if (!studied) {
          perUrl.push({
            url,
            ok: false,
            recordCount: 0,
            error: "Page not studied — call study_page first",
            criteria: [],
          })
          continue
        }
        const pageCriteria =
          session.plan.pages.find((p) => p.url === url)?.criteria ??
          ([] as TestCriterion[])
        const result = await runExtractor(
          session.source,
          pageInputFromStudied(studied),
          EXTRACTOR_TIMEOUT_MS
        )
        const records = Array.isArray(result.output) ? result.output : []
        const criteria = evaluateCriteria(records, pageCriteria)
        const ok = !result.error && allCriteriaPassed(criteria)
        perUrl.push({
          url,
          ok,
          recordCount: records.length,
          error: result.error,
          criteria,
        })
      }

      const passed = perUrl.every((p) => p.ok)
      session.lastTestSummary = JSON.stringify({ passed, perUrl })
      session.goldenPassed = passed
      return { ok: passed, perUrl }
    },
  }),

  judge_holdout: tool({
    description:
      "Run the extractor on holdout URLs and return raw counts + criteria results so you can decide if structure still matches. You (the model) decide pass/fail semantically.",
    inputSchema: z.object({}),
    execute: async () => {
      if (!session.source || !session.plan) {
        return {
          ok: false as const,
          error: "Need write_extractor + set_plan first",
        }
      }
      const holdouts = session.plan.pages.filter((p) => p.role === "holdout")
      if (holdouts.length === 0) {
        return { ok: true as const, message: "No holdout URLs", results: [] }
      }

      const results = []
      for (const page of holdouts) {
        let studied = session.studied.get(page.url)
        if (!studied) {
          const fresh = await studyPage({ url: page.url, deep: false })
          studied = {
            url: page.url,
            title: fresh.title,
            outline: fresh.outline,
            markdown: fresh.markdown,
            snapshot: fresh.snapshot,
          }
          session.studied.set(page.url, studied)
        }
        const result = await runExtractor(
          session.source,
          pageInputFromStudied(studied),
          EXTRACTOR_TIMEOUT_MS
        )
        const records = Array.isArray(result.output) ? result.output : []
        const criteria = evaluateCriteria(records, page.criteria)
        results.push({
          url: page.url,
          recordCount: records.length,
          error: result.error,
          criteria,
          sample: records.slice(0, 3),
        })
      }
      return { ok: true as const, results }
    },
  }),

  freeze_node: tool({
    description:
      "Freeze the current extractor as a CompiledTool node after golden tests pass. This is the factory output the user will re-run deterministically.",
    inputSchema: z.object({
      name: z.string().optional(),
    }),
    execute: async ({ name }) => {
      if (!session.source || !session.plan) {
        return { ok: false as const, error: "Missing source or plan" }
      }
      if (!session.goldenPassed) {
        return {
          ok: false as const,
          error: "Golden tests have not passed — fix via write_extractor + run_extractor_tests",
        }
      }

      const label = name?.trim() || session.plan.entityLabel
      const toolArtifact: CompiledTool = {
        id: `tool_${session.runId}`,
        schema: {
          entity: label,
          summary: session.plan.summary,
          goldenUrls: session.plan.goldenUrls,
          holdoutUrls: session.plan.holdoutUrls,
        },
        source: session.source,
        version: 1,
        family: "collection",
        createdAt: new Date().toISOString(),
      }

      await cacheSet("tools", toolArtifact.id, toolArtifact)
      session.frozen = true
      return {
        ok: true as const,
        toolId: toolArtifact.id,
        name: label,
        sourceBytes: session.source.length,
      }
    },
  }),

  get_cached_raw: tool({
    description: "Fetch a previously cached raw page body for a URL if present.",
    inputSchema: z.object({ url: z.string().url() }),
    execute: async ({ url }) => {
      const raw = await cacheGet<{ body?: string; markdown?: string }>("raw", url)
      if (!raw) return { ok: false as const, error: "No cache entry" }
      return {
        ok: true as const,
        bodyPreview: raw.body?.slice(0, 4000),
        markdownPreview: raw.markdown?.slice(0, 4000),
      }
    },
  }),
})

export type FactoryTools = ReturnType<typeof createFactoryTools>

function stripFences(raw: string): string {
  const trimmed = raw.trim()
  const fence = trimmed.match(/^```[a-zA-Z0-9]*\s*\n([\s\S]*?)\n?```$/)
  return fence ? fence[1].trim() : trimmed
}

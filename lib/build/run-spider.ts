/**
 * Deterministic spider RUN phase.
 *
 * The discover node's play button builds + freezes a `CompiledTool` against the
 * golden pages. The spider node's own play button then runs that frozen tool
 * across ALL supplied URLs with ZERO model calls — the workflow-compiler
 * thesis: agentic at build time, deterministic at run.
 *
 * URL inspection is LLM-free (heuristic browser reads), so this stays within
 * the "no model calls during run" guarantee. See docs/pipeline.md.
 */
import { cacheGet } from "@/lib/cache/fs-cache"
import { quickRead } from "@/lib/discovery/agent-browser"
import { runExtractor } from "@/lib/runtime"
import { EXTRACTOR_TIMEOUT_MS } from "@/lib/runtime/limits"
import { inspectUrl } from "@/lib/discovery/inspect"
import { traceEvent } from "@/lib/trace/trace"
import type {
  CompiledTool,
  PageInspection,
  RawPage,
} from "@/lib/workflow/content-types"

const PREVIEW_LINES = 15
export const DEFAULT_RUN_CONCURRENCY = 4

async function getPageInput(
  page: PageInspection,
): Promise<{ html?: string; markdown?: string; url?: string }> {
  const raw = await cacheGet<RawPage>("raw", page.url)
  return {
    html: raw?.body ?? page.snapshot,
    markdown: page.markdown ?? page.outline,
    url: page.url,
  }
}

export type RunSpiderParams = {
  runId: string
  urls: string[]
  /** Parallel inspect+extract workers (not a URL cap). */
  concurrency?: number
  abortSignal?: AbortSignal
}

export type SpiderRunFailure = {
  url: string
  error: string
}

export type RunSpiderResult = {
  records: unknown[]
  preview: string
  urlsRun: number
  /** All URLs attempted (no silent drop). */
  urlsRequested: number
  /** Per-URL failures (inspection or extractor errors), no longer silent. */
  failures: SpiderRunFailure[]
}

const shortError = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error)
  return message.slice(0, 200)
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  const limit = Math.max(1, Math.min(concurrency, items.length || 1))
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (true) {
        const index = next++
        if (index >= items.length) return
        results[index] = await worker(items[index]!, index)
      }
    }),
  )
  return results
}

type UrlOutcome =
  | { ok: true; url: string; records: unknown[] }
  | { ok: false; url: string; error: string }

/** Inspect each URL (LLM-free) and run the frozen extractor in QuickJS `run`. */
export async function runSpiderAcrossUrls(
  params: RunSpiderParams,
): Promise<RunSpiderResult> {
  const urls = params.urls
  const concurrency = Math.max(
    1,
    Math.min(16, params.concurrency ?? DEFAULT_RUN_CONCURRENCY),
  )
  const abortSignal = params.abortSignal

  const tool = await cacheGet<CompiledTool>("tools", `tool_${params.runId}`)
  if (!tool) {
    throw new Error("No frozen extractor for this spider — build it first")
  }

  const outcomes = await mapPool(urls, concurrency, async (url) => {
    abortSignal?.throwIfAborted()
    let page: PageInspection
    try {
      await Promise.allSettled([quickRead(url)])
      page = await inspectUrl(url, params.runId)
    } catch (error) {
      await traceEvent({
        runId: params.runId,
        stage: "stage2",
        phase: "run",
        kind: "inspect-error",
        payload: { url, error: String(error) },
      })
      return {
        ok: false,
        url,
        error: `Inspection failed: ${shortError(error)}`,
      } satisfies UrlOutcome
    }

    const result = await runExtractor(
      tool.source,
      await getPageInput(page),
      EXTRACTOR_TIMEOUT_MS,
      abortSignal,
    )
    await traceEvent({
      runId: params.runId,
      stage: "stage2",
      phase: "run",
      kind: "node-exec",
      payload: {
        url,
        ok: !result.error,
        error: result.error,
        errorCode: result.errorCode,
        count: Array.isArray(result.output) ? result.output.length : 0,
      },
    })
    if (result.error) {
      return {
        ok: false,
        url,
        error: `Extractor failed: ${shortError(result.error)}`,
      } satisfies UrlOutcome
    }
    return {
      ok: true,
      url,
      records: Array.isArray(result.output) ? result.output : [],
    } satisfies UrlOutcome
  })

  const records: unknown[] = []
  const failures: SpiderRunFailure[] = []
  let urlsRun = 0
  for (const outcome of outcomes) {
    if (outcome.ok) {
      urlsRun++
      records.push(...outcome.records)
    } else {
      failures.push({ url: outcome.url, error: outcome.error })
    }
  }

  const preview = records
    .slice(0, PREVIEW_LINES)
    .map((record) => JSON.stringify(record))
    .join("\n")

  return { records, preview, urlsRun, urlsRequested: urls.length, failures }
}

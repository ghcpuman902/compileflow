/**
 * Thin wrapper around agent-browser (Vercel Labs).
 *
 * Two speeds:
 *   - quickRead(url): host CLI `read <url> --json` — HTTP + markdown, NO Chrome.
 *   - deepInspect(url): one InspectBrowser session (local CLI or remote-agent-browser)
 *     for open → wait → snapshot → eval → close.
 *
 * Observed JSON shapes (agent-browser --json / RAB output: 'json'):
 *   read/open/eval/snapshot:  { success, data, error }
 *     - read.data:     { content, contentType, finalUrl, source, status, truncated, url }
 *     - open.data:     { title, url }
 *     - eval.data:     { origin, result }
 *     - snapshot.data: { origin, refs, snapshot }
 */
import { hashKey } from "@/lib/cache/fs-cache"
import {
  runLocalAgentBrowser,
  withInspectBrowser,
} from "./browser-runtime"
import { fetchPageHtml } from "./page-html"
import { markdownFromHtml } from "./html-markdown"

const QUICK_TIMEOUT_MS = 30_000
const DEEP_TIMEOUT_MS = 60_000

type AbEnvelope = { success: boolean; data: unknown; error: string | null }

/** Host CLI agent-browser (quickRead / legacy callers). */
export async function runAB(
  args: string[],
  timeoutMs = QUICK_TIMEOUT_MS
): Promise<unknown> {
  return runLocalAgentBrowser(args, timeoutMs)
}

function asEnvelope(value: unknown): AbEnvelope {
  if (value && typeof value === "object" && "success" in value) {
    return value as AbEnvelope
  }
  return {
    success: false,
    data: null,
    error: "unexpected agent-browser output shape",
  }
}

// ---------------------------------------------------------------------------
// Quick-check: HTTP fetch + markdown, no Chrome. Always host CLI.
// ---------------------------------------------------------------------------

export type QuickReadResult = {
  markdown?: string
  outline?: string
  title?: string
  textLength: number
}

/** Derive a human title from the first markdown heading, else first non-empty line. */
function titleFromMarkdown(markdown: string | undefined): string | undefined {
  if (!markdown) return undefined
  for (const line of markdown.split("\n")) {
    const heading = line.match(/^#{1,6}\s+(.*\S)\s*$/)
    if (heading) return heading[1].trim()
  }
  const firstLine = markdown.split("\n").find((l) => l.trim().length > 0)
  return firstLine?.trim()
}

export async function quickRead(url: string): Promise<QuickReadResult> {
  const fromCli = await quickReadFromCli(url)
  if ((fromCli.markdown?.trim().length ?? 0) > 0) return fromCli

  // Vercel Functions cannot shell the host agent-browser binary. HTTP fetch
  // still yields a document we can convert, so Discover/document don't freeze
  // on empty markdown when the CLI is missing.
  const html = await fetchPageHtml(url)
  if (!html) return fromCli
  return markdownFromHtml(html, url)
}

const quickReadFromCli = async (url: string): Promise<QuickReadResult> => {
  const [readRes, outlineRes] = await Promise.allSettled([
    runAB(["read", url], QUICK_TIMEOUT_MS),
    runAB(["read", url, "--outline"], QUICK_TIMEOUT_MS),
  ])

  let markdown: string | undefined
  if (readRes.status === "fulfilled") {
    const env = asEnvelope(readRes.value)
    const data = env.data as { content?: string } | null
    if (env.success && data?.content) markdown = data.content
  }

  let outline: string | undefined
  if (outlineRes.status === "fulfilled") {
    const env = asEnvelope(outlineRes.value)
    const data = env.data as { content?: string } | null
    if (env.success && data?.content) outline = data.content
  }

  return {
    markdown,
    outline,
    title: titleFromMarkdown(markdown),
    textLength: markdown?.length ?? 0,
  }
}

// ---------------------------------------------------------------------------
// Deep inspect: JS-rendered DOM via Chrome. Resilient — returns nulls on failure.
// ---------------------------------------------------------------------------

export type DeepInspectResult = {
  snapshot?: string
  /** Rendered `documentElement.outerHTML` when Chrome can provide it. */
  html?: string
  evalResult?: unknown
  /** True when Chrome could not be driven; caller should fall back to quickRead. */
  unavailable: boolean
}

/** Stable per-URL session name so parallel inspections stay isolated. */
function sessionFor(url: string): string {
  return `disc-${hashKey(url).slice(0, 16)}`
}

export async function deepInspect(
  url: string,
  extractorJs: string
): Promise<DeepInspectResult> {
  const session = sessionFor(url)
  try {
    return await withInspectBrowser(session, async (browser) => {
      const openRes = await browser.exec<{ title?: string; url?: string }>(
        "open",
        {
          args: [url],
          output: "json",
          timeoutMs: DEEP_TIMEOUT_MS,
        }
      )
      if (!openRes.ok) return { unavailable: true }

      await browser
        .exec("wait", {
          args: ["--load", "networkidle"],
          timeoutMs: DEEP_TIMEOUT_MS,
        })
        .catch(() => undefined)

      const snapRes = await browser.exec<{ snapshot?: string }>("snapshot", {
        args: ["-i"],
        output: "json",
        timeoutMs: DEEP_TIMEOUT_MS,
      })
      const snapshot = snapRes.ok ? snapRes.data?.snapshot : undefined

      // Separate eval so large JS is a single argv (no batch tokenization).
      const evalRes = await browser.exec<{ result?: unknown }>("eval", {
        args: [extractorJs],
        output: "json",
        timeoutMs: DEEP_TIMEOUT_MS,
      })
      const evalResult = evalRes.ok ? evalRes.data?.result : undefined

      const htmlRes = await browser
        .exec<{ result?: unknown }>("eval", {
          args: [
            "document.documentElement ? document.documentElement.outerHTML : (document.body ? document.body.outerHTML : '')",
          ],
          output: "json",
          timeoutMs: DEEP_TIMEOUT_MS,
        })
        .catch(() => null)
      const htmlRaw = htmlRes?.ok ? htmlRes.data?.result : undefined
      const html = typeof htmlRaw === "string" && htmlRaw.length > 0 ? htmlRaw : undefined

      return { snapshot, html, evalResult, unavailable: false }
    })
  } catch {
    // Chrome unavailable / timeout / crash — degrade gracefully to quickRead only.
    return { unavailable: true }
  }
}

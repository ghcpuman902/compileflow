/**
 * Shared helpers to study pages via agent-browser (local) or remote-agent-browser
 * (Sandbox). Quick reads always use the host CLI; deep Chrome uses one session.
 */
import { quickRead } from "@/lib/discovery/agent-browser"
import {
  withInspectBrowser,
  type InspectBrowser,
} from "@/lib/discovery/browser-runtime"
import {
  getInspectBackend,
  sandboxCredentialsConfigured,
} from "@/lib/runtime/backends"
import { hashKey } from "@/lib/cache/fs-cache"

const DEEP_TIMEOUT_MS = 60_000

export type BrowserBackend = "local" | "sandbox"

export const resolveBrowserBackend = (): BrowserBackend => {
  const configured = getInspectBackend()
  if (configured === "sandbox") {
    if (!sandboxCredentialsConfigured() && !process.env.VERCEL) {
      throw new Error(
        "INSPECT_BACKEND=sandbox needs VERCEL_OIDC_TOKEN (vercel env pull) " +
          "or VERCEL_TOKEN + TEAM/PROJECT, or deploy with OIDC."
      )
    }
    return "sandbox"
  }
  return "local"
}

/**
 * @deprecated Prefer withInspectBrowser from @/lib/discovery/browser-runtime.
 * Alias for callers that expected a Sandbox session helper.
 */
export const withBrowserSandbox = <T,>(
  fn: (browser: InspectBrowser) => Promise<T>
): Promise<T> => {
  const session = `factory-${Date.now().toString(36)}`
  return withInspectBrowser(session, fn)
}

export type StudyPageResult = {
  url: string
  title?: string
  outline?: string
  snapshot?: string
  markdown?: string
  backend: BrowserBackend
}

/** Quick HTTP read + optional deep a11y snapshot. */
export async function studyPage(params: {
  url: string
  deep?: boolean
}): Promise<StudyPageResult> {
  const backend = resolveBrowserBackend()
  const { url, deep = true } = params

  const read = await quickRead(url)
  let snapshot: string | undefined
  let title = read.title

  if (deep) {
    const session = `study-${hashKey(url).slice(0, 16)}`
    try {
      const deepResult = await withInspectBrowser(session, async (browser) => {
        const openRes = await browser.exec("open", {
          args: [url],
          output: "json",
          timeoutMs: DEEP_TIMEOUT_MS,
        })
        if (!openRes.ok) return { snapshot: undefined as string | undefined, title: undefined as string | undefined }

        await browser
          .exec("wait", {
            args: ["--load", "networkidle"],
            timeoutMs: DEEP_TIMEOUT_MS,
          })
          .catch(() => undefined)

        const snap = await browser.exec<{ snapshot?: string }>("snapshot", {
          args: ["-i", "-c"],
          output: "json",
          timeoutMs: DEEP_TIMEOUT_MS,
        })
        const titleRes = await browser
          .exec<{ title?: string }>("get", {
            args: ["title"],
            output: "json",
            timeoutMs: DEEP_TIMEOUT_MS,
          })
          .catch(() => null)

        return {
          snapshot: snap.ok ? snap.data?.snapshot : undefined,
          title: titleRes?.ok ? titleRes.data?.title : undefined,
        }
      })
      snapshot = deepResult.snapshot
      if (deepResult.title) title = deepResult.title
    } catch {
      /* degrade to quick-read-only */
    }
  }

  return {
    url,
    title,
    markdown: read.markdown,
    outline: read.outline,
    snapshot,
    backend,
  }
}

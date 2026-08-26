/**
 * Resolve { html, markdown, url } for generated extractors.
 *
 * `html` must be real markup. A11y snapshots stay on the inspection record
 * and are never passed as `input.html`.
 */
import { cacheGet, cacheSet, hashKey } from "@/lib/cache/fs-cache"
import {
  fetchPageHtml,
  looksLikeA11ySnapshot,
  looksLikeHtmlMarkup,
} from "@/lib/discovery/page-html"
import type { PageInspection, RawPage } from "@/lib/workflow/content-types"

export type ExtractorPageInput = {
  html?: string
  markdown?: string
  url?: string
}

const pickHtml = (
  rawBody: string | undefined,
  snapshot: string | undefined,
): string | undefined => {
  if (looksLikeHtmlMarkup(rawBody)) return rawBody
  if (looksLikeHtmlMarkup(snapshot)) return snapshot
  return undefined
}

export const resolveExtractorPageInput = async (
  page: PageInspection,
): Promise<ExtractorPageInput> => {
  const raw = await cacheGet<RawPage>("raw", page.url)
  const markdown = page.markdown ?? page.outline
  let html = pickHtml(raw?.body, page.snapshot)

  if (!html) {
    html = await fetchPageHtml(page.url)
    if (html) {
      await cacheSet<RawPage>("raw", page.url, {
        url: page.url,
        hash: hashKey(page.url),
        contentType: "text/html",
        body: html,
        fetchedAt: new Date().toISOString(),
      })
    }
  }

  if (looksLikeA11ySnapshot(html)) html = undefined

  return { html, markdown, url: page.url }
}

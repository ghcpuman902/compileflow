/**
 * Deterministic HTML → Markdown transform matching clipboardToMarkdown.
 * Accepts an HTML string + optional baseUrl for relative link resolution.
 * Server-only — uses linkedom.
 */
import "server-only"

import { parseHTML } from "linkedom"

import type { Diagnostic } from "@/lib/engine/types/diagnostics"
import { warning, info } from "@/lib/engine/types/diagnostics"
import type { ConversionOptions } from "./conversion-options"
import { convertHtmlDomToMarkdown } from "./html-to-prosemirror"
import type { SanitizeReport } from "./selection-sanitizer"

export type { ConversionOptions } from "./conversion-options"
export type { SanitizeReport } from "./selection-sanitizer"
export type { ConversionResult } from "./html-to-prosemirror"

export type HtmlToMarkdownResult = {
  markdown: string
  diagnostics: Diagnostic[]
  report?: SanitizeReport
}

export type ConvertHtmlToMarkdownOptions = ConversionOptions & {
  pageTitle?: string
}

const stripTagsFallback = (html: string): string => {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

const LOOKS_LIKE_DOCUMENT = /^\s*(?:<!doctype html|<html[\s>])/i

const parseHtmlDocument = (html: string) => {
  if (LOOKS_LIKE_DOCUMENT.test(html)) {
    return parseHTML(html)
  }

  const parsed = parseHTML("<html><body></body></html>")
  parsed.document.body.innerHTML = html
  return parsed
}

export const convertHtmlToMarkdown = (
  html: string,
  baseUrl?: string,
  options?: ConvertHtmlToMarkdownOptions,
): HtmlToMarkdownResult => {
  const diagnostics: Diagnostic[] = []

  try {
    const { document } = parseHtmlDocument(html)
    const body = (document.body ?? document.documentElement) as unknown as HTMLElement

    const pageTitle =
      options?.pageTitle ||
      document.title ||
      document.querySelector("title")?.textContent?.trim() ||
      (baseUrl ? new URL(baseUrl).hostname : "")

    const converted = convertHtmlDomToMarkdown(body, {
      pageUrl: baseUrl || "about:blank",
      pageTitle,
      options,
    })

    if (!converted) {
      diagnostics.push(
        warning(
          "html_to_md.empty",
          "HTML had no convertible content; returned empty markdown",
        ),
      )
      return { markdown: "", diagnostics }
    }

    if (converted.report.linksCleaned) {
      diagnostics.push(
        info(
          "html_to_md.links_cleaned",
          "Cleaned or resolved links against baseUrl",
        ),
      )
    }
    if (converted.report.imagesSummarized) {
      diagnostics.push(
        info(
          "html_to_md.images_summarized",
          `Summarized ${converted.report.summarizedImageCount} image(s) to stay within budget`,
        ),
      )
    }
    if (converted.report.hiddenRemoved) {
      diagnostics.push(
        info("html_to_md.hidden_removed", "Removed explicitly hidden elements"),
      )
    }

    diagnostics.push(
      info(
        "html_to_md.ok",
        `Converted HTML (${html.length} chars) to Markdown`,
      ),
    )

    return {
      markdown: converted.markdown,
      diagnostics,
      report: converted.report,
    }
  } catch (err) {
    diagnostics.push(
      warning(
        "html_to_md.failed",
        err instanceof Error ? err.message : String(err),
      ),
    )
    return { markdown: stripTagsFallback(html), diagnostics }
  }
}

import { convertHtmlToMarkdown } from "@/lib/engine/transforms/html-to-markdown"

export type HtmlMarkdownRead = {
  markdown: string
  outline?: string
  title?: string
  textLength: number
}

const titleFromMarkdown = (markdown: string | undefined): string | undefined => {
  if (!markdown) return undefined
  for (const line of markdown.split("\n")) {
    const heading = line.match(/^#{1,6}\s+(.*\S)\s*$/)
    if (heading) return heading[1].trim()
  }
  const firstLine = markdown.split("\n").find((l) => l.trim().length > 0)
  return firstLine?.trim()
}

/** Convert fetched HTML into the same markdown shape `quickRead` returns. */
export const markdownFromHtml = (
  html: string,
  baseUrl?: string,
): HtmlMarkdownRead => {
  const { markdown } = convertHtmlToMarkdown(html, baseUrl)
  const trimmed = markdown.trim()
  return {
    markdown: trimmed,
    title: titleFromMarkdown(trimmed),
    textLength: trimmed.length,
  }
}

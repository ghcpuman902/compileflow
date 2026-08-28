import { describe, expect, it } from "vitest"

import { convertHtmlToMarkdown } from "@/lib/engine/transforms/html-to-markdown"

describe("convertHtmlToMarkdown", () => {
  it("converts headings, links, and lists", () => {
    const { markdown, diagnostics } = convertHtmlToMarkdown(
      `<article><h1>Hello</h1><p>See <a href="/docs">docs</a>.</p><ul><li>One</li></ul></article>`,
      "https://example.com",
    )

    expect(markdown).toContain("Hello")
    expect(markdown).toMatch(/docs/)
    expect(markdown).toContain("One")
    expect(diagnostics.some((d) => d.code === "html_to_md.ok")).toBe(true)
  })

  it("resolves relative links against baseUrl", () => {
    const { markdown } = convertHtmlToMarkdown(
      `<p><a href="/guide">Guide</a></p>`,
      "https://example.com/app",
    )

    expect(markdown).toContain("https://example.com/guide")
  })

  it("reads page title from a full document", () => {
    const { markdown } = convertHtmlToMarkdown(
      `<!doctype html><html><head><title>London listings</title></head><body><p>Hi</p></body></html>`,
      "https://example.com",
      { sourceNoteMode: "always" },
    )

    expect(markdown).toContain("Hi")
    expect(markdown).toContain("London listings")
  })
})

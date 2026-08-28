import { describe, expect, it } from "vitest"

import { aggregate } from "@/lib/discovery/aggregate"
import { markdownFromHtml } from "@/lib/discovery/html-markdown"
import type { PageInspection } from "@/lib/workflow/content-types"

const emptyPage = (url: string): PageInspection => ({
  url,
  pageRole: "unknown",
  structuredDataTypes: [],
  repeatedGroups: [],
  documentSignals: { headingCount: 0, paragraphCount: 0, textLength: 0 },
  fetchedAt: new Date().toISOString(),
})

describe("empty inspect fallback", () => {
  it("offers the document fallback when inspect found no structure", () => {
    const { suggestions } = aggregate([emptyPage("https://www.ianvisits.co.uk/")])
    expect(suggestions).toHaveLength(1)
    expect(suggestions[0]?.family).toBe("document")
    expect(suggestions[0]?.label).toBe("Extract page content as a document")
    expect(suggestions[0]?.confidence).toBe(0.25)
  })
})

describe("markdownFromHtml", () => {
  it("turns fetched HTML into markdown when the agent-browser CLI is missing", () => {
    const result = markdownFromHtml(
      "<html><body><h1>IanVisits</h1><p>What's on in London today.</p></body></html>",
      "https://www.ianvisits.co.uk/",
    )
    expect(result.textLength).toBeGreaterThan(0)
    expect(result.markdown).toMatch(/IanVisits|London/)
  })
})

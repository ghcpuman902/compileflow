import { describe, expect, it } from "vitest"

import {
  looksLikeA11ySnapshot,
  looksLikeHtmlMarkup,
} from "@/lib/discovery/page-html"

const IANVISITS_A11Y = `- link "↓ Skip to Main Content" [ref=e1]
- checkbox "Toggle mobile navigation menu" [checked=false, ref=e2]
- heading "What's on in London today" [level=1, ref=e20]
`

const IANVISITS_HTML = `<!doctype html><html><body><h3><a href="/calendar/foo">Tube train</a></h3></body></html>`

describe("page html vs a11y snapshot", () => {
  it("detects agent-browser a11y trees", () => {
    expect(looksLikeA11ySnapshot(IANVISITS_A11Y)).toBe(true)
    expect(looksLikeHtmlMarkup(IANVISITS_A11Y)).toBe(false)
  })

  it("detects real HTML markup", () => {
    expect(looksLikeHtmlMarkup(IANVISITS_HTML)).toBe(true)
    expect(looksLikeA11ySnapshot(IANVISITS_HTML)).toBe(false)
  })
})

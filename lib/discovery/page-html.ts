/**
 * Distinguishes real page HTML from agent-browser a11y snapshots.
 *
 * Stage 1 used to stash `snapshot -i` output in `raw.body` and label it
 * `text/html`. Generated extractors then regex'd for `<h3>` against a YAML-like
 * tree and returned zero records (Ian Visits Discover, etc.).
 */

const A11Y_REF = /\[ref=e\d+\]/
const A11Y_ROLE_LINE =
  /^-\s+(?:link|button|heading|listitem|checkbox|textbox|generic|image|combobox|tab)\b/m

export const looksLikeA11ySnapshot = (text: string | undefined): boolean => {
  if (!text) return false
  const head = text.slice(0, 1200)
  return A11Y_REF.test(head) || A11Y_ROLE_LINE.test(head)
}

export const looksLikeHtmlMarkup = (text: string | undefined): boolean => {
  if (!text || looksLikeA11ySnapshot(text)) return false
  return /<[a-z][\s\S]{8,}>/i.test(text)
}

const FETCH_TIMEOUT_MS = 20_000
const MAX_HTML_CHARS = 1_500_000

export const fetchPageHtml = async (
  url: string,
): Promise<string | undefined> => {
  try {
    const response = await fetch(url, {
      redirect: "follow",
      headers: {
        accept: "text/html,application/xhtml+xml",
        "user-agent":
          "Mozilla/5.0 (compatible; CompileFlow/1.0; +https://compileflow.dev)",
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
    if (!response.ok) return undefined
    const text = await response.text()
    if (!looksLikeHtmlMarkup(text)) return undefined
    return text.length > MAX_HTML_CHARS
      ? text.slice(0, MAX_HTML_CHARS)
      : text
  } catch {
    return undefined
  }
}

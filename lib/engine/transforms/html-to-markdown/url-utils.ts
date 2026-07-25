const UNSAFE_SCHEMES = new Set([
  "javascript:",
  "data:",
  "vbscript:",
  "blob:",
])

const TRACKING_PARAM_PREFIXES = ["utm_", "mc_", "pk_", "ref_"]

const TRACKING_PARAMS = new Set([
  "aref",
  "crid",
  "dib",
  "dib_tag",
  "fbclid",
  "gclid",
  "gclsrc",
  "keywords",
  "mc_cid",
  "mc_eid",
  "msclkid",
  "psc",
  "qid",
  "ref",
  "sr",
  "sprefix",
  "sp_cr",
  "sp_csd",
  "spc",
  "tag",
  "yclid",
])

const REDIRECT_PARAM_KEYS = [
  "url",
  "u",
  "q",
  "dest",
  "destination",
  "target",
  "redirect",
  "redir",
]

const LONG_QUERY_THRESHOLD = 180
const DISPLAY_URL_MAX = 96
const TRACKING_PATH_SEGMENT = /^ref=/i

const stripTrackingPathSegments = (url: URL): boolean => {
  const parts = url.pathname.split("/").filter(Boolean)
  const filtered = parts.filter((part) => !TRACKING_PATH_SEGMENT.test(part))
  if (filtered.length === parts.length) {
    return false
  }
  url.pathname = `/${filtered.join("/")}`
  return true
}

export type UrlSanitizeResult = {
  href: string | null
  changed: boolean
  reason?:
    | "unsafe"
    | "empty-hash"
    | "resolved"
    | "unwrapped"
    | "tracking-stripped"
    | "query-truncated"
}

const isUnsafeScheme = (value: string): boolean => {
  const lower = value.trim().toLowerCase()
  return [...UNSAFE_SCHEMES].some((scheme) => lower.startsWith(scheme))
}

export const isNavigableHttpUrl = (
  value: string | null | undefined,
): boolean => {
  if (!value) {
    return false
  }

  try {
    const parsed = new URL(value)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
  } catch {
    return false
  }
}

export const resolveUrl = (value: string, baseUrl: string): string | null => {
  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }

  if (isUnsafeScheme(trimmed)) {
    return null
  }

  try {
    return new URL(trimmed, baseUrl).toString()
  } catch {
    return null
  }
}

const stripTrackingParams = (url: URL): boolean => {
  let changed = false
  const keys = [...url.searchParams.keys()]

  for (const key of keys) {
    const lower = key.toLowerCase()
    const isTracking =
      TRACKING_PARAMS.has(lower) ||
      TRACKING_PARAM_PREFIXES.some((prefix) => lower.startsWith(prefix))

    if (!isTracking) {
      continue
    }

    url.searchParams.delete(key)
    changed = true
  }

  return changed
}

const unwrapRedirectTarget = (url: URL, baseUrl: string): string | null => {
  for (const key of REDIRECT_PARAM_KEYS) {
    const candidate = url.searchParams.get(key)
    if (!candidate) {
      continue
    }

    const decoded = (() => {
      try {
        return decodeURIComponent(candidate)
      } catch {
        return candidate
      }
    })()

    const resolved = resolveUrl(decoded, baseUrl)
    if (resolved && isNavigableHttpUrl(resolved)) {
      return resolved
    }
  }

  return null
}

export type SanitizeHrefMode = "clean" | "preserve-safe"

export const sanitizeHref = (
  rawHref: string,
  baseUrl: string,
  mode: SanitizeHrefMode = "clean",
): UrlSanitizeResult => {
  const trimmed = rawHref.trim()

  if (!trimmed || trimmed === "#" || /^#+$/.test(trimmed)) {
    return { href: null, changed: true, reason: "empty-hash" }
  }

  if (trimmed.startsWith("#") && trimmed.length > 1 && mode === "preserve-safe") {
    return { href: trimmed, changed: false }
  }

  if (isUnsafeScheme(trimmed)) {
    return { href: null, changed: true, reason: "unsafe" }
  }

  const resolved = resolveUrl(trimmed, baseUrl)
  if (!resolved) {
    return { href: null, changed: true, reason: "unsafe" }
  }

  let changed = resolved !== trimmed
  let reason: UrlSanitizeResult["reason"] = changed ? "resolved" : undefined

  try {
    const parsed = new URL(resolved)

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      if (parsed.protocol === "mailto:" || parsed.protocol === "tel:") {
        return { href: resolved, changed, reason }
      }
      return { href: null, changed: true, reason: "unsafe" }
    }

    if (mode === "preserve-safe") {
      const href = parsed.toString()
      const stripTrailingSlash = (value: string): string =>
        value.replace(/\/$/, "")
      const onlyTrailingSlash =
        stripTrailingSlash(href) === stripTrailingSlash(trimmed) &&
        href !== trimmed

      return {
        href,
        changed: changed && !onlyTrailingSlash,
        reason,
      }
    }

    const unwrapped = unwrapRedirectTarget(parsed, baseUrl)
    if (unwrapped) {
      const cleaned = sanitizeHref(unwrapped, baseUrl, mode)
      return {
        href: cleaned.href,
        changed: true,
        reason: "unwrapped",
      }
    }

    if (stripTrackingParams(parsed)) {
      changed = true
      reason = "tracking-stripped"
    }

    if (stripTrackingPathSegments(parsed)) {
      changed = true
      reason = reason || "tracking-stripped"
    }

    if (parsed.search.length > LONG_QUERY_THRESHOLD) {
      parsed.search = ""
      parsed.hash = ""
      changed = true
      reason = "query-truncated"
    }

    return {
      href: parsed.toString(),
      changed,
      reason,
    }
  } catch {
    return { href: null, changed: true, reason: "unsafe" }
  }
}

export const truncateUrlForDisplay = (
  url: string,
  maxLength = DISPLAY_URL_MAX,
): string => {
  if (url.length <= maxLength) {
    return url
  }

  try {
    const parsed = new URL(url)
    const base = `${parsed.origin}${parsed.pathname}`
    if (base.length <= maxLength) {
      return `${base}…`
    }
    return `${base.slice(0, Math.max(0, maxLength - 1))}…`
  } catch {
    return `${url.slice(0, Math.max(0, maxLength - 1))}…`
  }
}

export const estimateImageMarkdownCost = (src: string, alt = ""): number => {
  return alt.length + src.length + 5
}

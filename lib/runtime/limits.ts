/**
 * Shared extractor execution limits.
 *
 * Callers (build tests, spider run, factory tools) should use these instead of
 * hardcoding timeouts so QuickJS / vm / Sandbox stay in sync.
 */

const DEFAULT_EXTRACTOR_TIMEOUT_MS = 4000

const parsePositiveInt = (value: string | undefined, fallback: number): number => {
  if (!value) return fallback
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

/** Per-extractor timeout. Override with EXTRACTOR_TIMEOUT_MS. */
export const EXTRACTOR_TIMEOUT_MS = parsePositiveInt(
  process.env.EXTRACTOR_TIMEOUT_MS,
  DEFAULT_EXTRACTOR_TIMEOUT_MS
)

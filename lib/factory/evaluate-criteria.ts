/**
 * Evaluate frozen-node output against factory test criteria.
 */
import type { TestCriterion } from "./node-contract"

export type CriterionResult = {
  criterion: TestCriterion
  ok: boolean
  detail: string
}

export const evaluateCriteria = (
  records: unknown,
  criteria: TestCriterion[]
): CriterionResult[] => {
  const rows = Array.isArray(records) ? records : []
  return criteria.map((criterion) => evaluateOne(rows, criterion))
}

const evaluateOne = (
  rows: unknown[],
  criterion: TestCriterion
): CriterionResult => {
  switch (criterion.kind) {
    case "min_records": {
      const ok = rows.length >= criterion.value
      return {
        criterion,
        ok,
        detail: `got ${rows.length} records, need ≥ ${criterion.value}`,
      }
    }
    case "max_records": {
      const ok = rows.length <= criterion.value
      return {
        criterion,
        ok,
        detail: `got ${rows.length} records, need ≤ ${criterion.value}`,
      }
    }
    case "required_fields": {
      if (rows.length === 0) {
        return {
          criterion,
          ok: false,
          detail: "no records to check required fields",
        }
      }
      const missing: string[] = []
      for (const field of criterion.fields) {
        const coverage =
          rows.filter(
            (row) =>
              row &&
              typeof row === "object" &&
              field in (row as Record<string, unknown>) &&
              (row as Record<string, unknown>)[field] != null &&
              (row as Record<string, unknown>)[field] !== ""
          ).length / rows.length
        if (coverage < 0.5) missing.push(`${field}(${Math.round(coverage * 100)}%)`)
      }
      return {
        criterion,
        ok: missing.length === 0,
        detail:
          missing.length === 0
            ? `all required fields present on ≥50% of rows`
            : `weak fields: ${missing.join(", ")}`,
      }
    }
    case "field_type": {
      const typed = rows.filter((row) => {
        if (!row || typeof row !== "object") return false
        const value = (row as Record<string, unknown>)[criterion.field]
        return matchesType(value, criterion.type)
      })
      const ok = rows.length > 0 && typed.length / rows.length >= 0.5
      return {
        criterion,
        ok,
        detail: `${typed.length}/${rows.length} rows match type ${criterion.type} for ${criterion.field}`,
      }
    }
    case "sample_contains": {
      const needle = criterion.needle.toLowerCase()
      const ok = rows.some((row) => JSON.stringify(row).toLowerCase().includes(needle))
      return {
        criterion,
        ok,
        detail: ok
          ? `found needle "${criterion.needle}"`
          : `needle "${criterion.needle}" not found in any record`,
      }
    }
  }
}

const matchesType = (
  value: unknown,
  type: "string" | "number" | "boolean" | "url" | "date_like"
): boolean => {
  if (value == null) return false
  switch (type) {
    case "string":
      return typeof value === "string"
    case "number":
      return typeof value === "number" && Number.isFinite(value)
    case "boolean":
      return typeof value === "boolean"
    case "url":
      return typeof value === "string" && /^https?:\/\//i.test(value)
    case "date_like":
      return (
        typeof value === "string" &&
        (/\d{4}-\d{2}-\d{2}/.test(value) || !Number.isNaN(Date.parse(value)))
      )
  }
}

export const allCriteriaPassed = (results: CriterionResult[]): boolean =>
  results.every((r) => r.ok)

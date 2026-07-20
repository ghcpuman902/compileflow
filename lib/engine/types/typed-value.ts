/**
 * Typed runtime values flowing between sockets.
 */
import type { SemanticTypeId, ScalarValueOf } from "@/lib/engine/types/data-types"
import type { Cardinality, SocketType } from "@/lib/engine/types/sockets"
import { scalarSchemas } from "@/lib/engine/types/data-types"
import type { Diagnostic } from "@/lib/engine/types/diagnostics"
import { error as diagError } from "@/lib/engine/types/diagnostics"

export type TypedValue<T extends SemanticTypeId = SemanticTypeId> = {
  type: SocketType
  value: T extends SemanticTypeId
    ? SocketType["cardinality"] extends "list"
      ? ScalarValueOf<T>[]
      : ScalarValueOf<T>
    : unknown
}

export const typedValue = (
  type: SocketType,
  value: unknown,
): TypedValue => ({ type, value: value as TypedValue["value"] })

export const validateTypedValue = (
  type: SocketType,
  value: unknown,
): { ok: true; value: TypedValue } | { ok: false; diagnostics: Diagnostic[] } => {
  const schema = scalarSchemas[type.semantic]
  if (type.cardinality === "list") {
    if (!Array.isArray(value)) {
      return {
        ok: false,
        diagnostics: [
          diagError(
            "type.list_expected",
            `Expected List<${type.semantic}>, got ${typeof value}`,
          ),
        ],
      }
    }
    const items: unknown[] = []
    const diagnostics: Diagnostic[] = []
    for (let i = 0; i < value.length; i++) {
      const parsed = schema.safeParse(value[i])
      if (!parsed.success) {
        diagnostics.push(
          diagError(
            "type.item_invalid",
            `Item ${i} failed ${type.semantic} validation`,
            { path: `[${i}]`, detail: parsed.error.flatten() },
          ),
        )
      } else {
        items.push(parsed.data)
      }
    }
    if (diagnostics.length > 0 && items.length === 0) {
      return { ok: false, diagnostics }
    }
    return {
      ok: true,
      value: typedValue(type, items),
    }
  }

  const parsed = schema.safeParse(value)
  if (!parsed.success) {
    return {
      ok: false,
      diagnostics: [
        diagError(
          "type.scalar_invalid",
          `Value failed ${type.semantic} validation`,
          { detail: parsed.error.flatten() },
        ),
      ],
    }
  }
  return { ok: true, value: typedValue(type, parsed.data) }
}

export type ConversionResult = {
  value: TypedValue
  diagnostics: Diagnostic[]
}

export type ConversionFn = (
  input: TypedValue,
) => ConversionResult | Promise<ConversionResult>

export type ConversionDefinition = {
  from: SocketType
  to: SocketType
  /** Prefer lower numbers when multiple paths exist (we only allow direct). */
  priority?: number
  convert: ConversionFn
  label?: string
  /** When true, may drop or coerce items (diagnostics expected). */
  lossy?: boolean
}

export type CardinalityKind = Cardinality

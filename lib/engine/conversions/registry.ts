/**
 * Blender-style direct conversion registry.
 * Connections are allowed when types match exactly OR a registered direct
 * conversion exists. No universal stringify fallback.
 */
import type { SocketType } from "@/lib/engine/types/sockets"
import { socketTypeKey, socketTypesEqual } from "@/lib/engine/types/sockets"
import type {
  ConversionDefinition,
  ConversionResult,
  TypedValue,
} from "@/lib/engine/types/typed-value"
import { typedValue } from "@/lib/engine/types/typed-value"
import { warning, error as diagError } from "@/lib/engine/types/diagnostics"

const conversions = new Map<string, ConversionDefinition>()

const pairKey = (from: SocketType, to: SocketType): string =>
  `${socketTypeKey(from)}→${socketTypeKey(to)}`

export const registerConversion = (def: ConversionDefinition): void => {
  const key = pairKey(def.from, def.to)
  const existing = conversions.get(key)
  if (existing) {
    const existingPriority = existing.priority ?? 100
    const nextPriority = def.priority ?? 100
    if (nextPriority >= existingPriority) return
  }
  conversions.set(key, def)
}

export const clearConversions = (): void => {
  conversions.clear()
}

export const getConversion = (
  from: SocketType,
  to: SocketType,
): ConversionDefinition | null => {
  if (socketTypesEqual(from, to)) return null
  return conversions.get(pairKey(from, to)) ?? null
}

export const canConnectSockets = (
  from: SocketType,
  to: SocketType,
): boolean => {
  if (socketTypesEqual(from, to)) return true
  return getConversion(from, to) !== null
}

export const listConversions = (): ConversionDefinition[] => [
  ...conversions.values(),
]

/**
 * Convert a typed value to a target socket type.
 * Supports list lifting: scalar converter applied per-item when both sides are lists.
 */
export const convertValue = async (
  input: TypedValue,
  to: SocketType,
): Promise<ConversionResult> => {
  if (socketTypesEqual(input.type, to)) {
    return { value: input, diagnostics: [] }
  }

  const direct = getConversion(input.type, to)
  if (direct) {
    return direct.convert(input)
  }

  // List lifting: List<A> → List<B> via A → B converter
  if (
    input.type.cardinality === "list" &&
    to.cardinality === "list" &&
    input.type.semantic !== to.semantic
  ) {
    const itemConversion = getConversion(
      { semantic: input.type.semantic, cardinality: "scalar" },
      { semantic: to.semantic, cardinality: "scalar" },
    )
    if (itemConversion) {
      const items = Array.isArray(input.value) ? input.value : []
      const out: unknown[] = []
      const diagnostics = [
        warning(
          "conversion.list_lift",
          `Lifted ${itemConversion.label ?? `${input.type.semantic}→${to.semantic}`} across ${items.length} items`,
        ),
      ]
      for (let i = 0; i < items.length; i++) {
        const itemValue = typedValue(
          { semantic: input.type.semantic, cardinality: "scalar" },
          items[i],
        )
        const result = await itemConversion.convert(itemValue)
        diagnostics.push(
          ...result.diagnostics.map((d) => ({
            ...d,
            path: d.path ? `[${i}].${d.path}` : `[${i}]`,
          })),
        )
        if (result.diagnostics.some((d) => d.severity === "error")) {
          continue
        }
        out.push(result.value.value)
      }
      return {
        value: typedValue(to, out),
        diagnostics,
      }
    }
  }

  // Scalar → List wrap of same semantic (identity wrap)
  if (
    input.type.cardinality === "scalar" &&
    to.cardinality === "list" &&
    input.type.semantic === to.semantic
  ) {
    return {
      value: typedValue(to, [input.value]),
      diagnostics: [
        warning(
          "conversion.wrap_list",
          `Wrapped scalar ${to.semantic} as List<${to.semantic}>`,
        ),
      ],
    }
  }

  return {
    value: input,
    diagnostics: [
      diagError(
        "conversion.unsupported",
        `No conversion from ${socketTypeKey(input.type)} to ${socketTypeKey(to)}`,
      ),
    ],
  }
}

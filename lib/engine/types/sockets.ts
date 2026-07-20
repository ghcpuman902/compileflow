/**
 * Socket types: semantic type × cardinality (Blender Single vs List).
 */
import {
  type SemanticTypeId,
  SOCKET_COLORS,
  SEMANTIC_TYPE_LABELS,
  isSemanticTypeId,
} from "@/lib/engine/types/data-types"

export type Cardinality = "scalar" | "list"

export type SocketType = {
  semantic: SemanticTypeId
  cardinality: Cardinality
}

export const socketType = (
  semantic: SemanticTypeId,
  cardinality: Cardinality = "scalar",
): SocketType => ({ semantic, cardinality })

export const socketTypeKey = (type: SocketType): string =>
  type.cardinality === "list" ? `List<${type.semantic}>` : type.semantic

export const socketTypesEqual = (a: SocketType, b: SocketType): boolean =>
  a.semantic === b.semantic && a.cardinality === b.cardinality

export const socketLabel = (type: SocketType): string => {
  const base = SEMANTIC_TYPE_LABELS[type.semantic]
  return type.cardinality === "list" ? `${base}[]` : base
}

export const socketColor = (type: SocketType): string =>
  SOCKET_COLORS[type.semantic]

export const parseSocketTypeKey = (key: string): SocketType | null => {
  const listMatch = key.match(/^List<(\w+)>$/)
  if (listMatch) {
    const semantic = listMatch[1]
    if (isSemanticTypeId(semantic)) {
      return { semantic, cardinality: "list" }
    }
    return null
  }
  if (isSemanticTypeId(key)) {
    return { semantic: key, cardinality: "scalar" }
  }
  return null
}

export type PortSpec = {
  id: string
  label?: string
  type: SocketType
  optional?: boolean
}

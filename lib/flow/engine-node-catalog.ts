/**
 * Grouped catalog of addable common (deterministic) engine nodes.
 */
import { ensureClientEngineBootstrapped } from "@/lib/engine/bootstrap-client"
import type { NodeDefinition } from "@/lib/engine/nodes/registry"
import {
  ADDABLE_COMMON_KINDS,
  listAddableCommonDefinitions,
} from "@/lib/flow/connection-rules"

export type EngineNodeCategoryId = "text" | "web" | "data" | "util"

export const ENGINE_NODE_CATEGORY_ORDER: EngineNodeCategoryId[] = [
  "text",
  "web",
  "data",
  "util",
]

export const ENGINE_NODE_CATEGORY_LABELS: Record<EngineNodeCategoryId, string> =
  {
    text: "Text",
    web: "Web",
    data: "Data",
    util: "Utility",
  }

export type GroupedEngineNodes = {
  category: EngineNodeCategoryId
  label: string
  nodes: NodeDefinition[]
}

export const getGroupedAddableEngineNodes = (
  filter?: (def: NodeDefinition) => boolean,
): GroupedEngineNodes[] => {
  ensureClientEngineBootstrapped()
  const defs = listAddableCommonDefinitions().filter((d) =>
    filter ? filter(d) : true,
  )

  const byCategory = new Map<EngineNodeCategoryId, NodeDefinition[]>()
  for (const category of ENGINE_NODE_CATEGORY_ORDER) {
    byCategory.set(category, [])
  }

  for (const def of defs) {
    const category = (def.category ?? "util") as EngineNodeCategoryId
    const bucket = byCategory.get(category) ?? byCategory.get("util")!
    bucket.push(def)
  }

  return ENGINE_NODE_CATEGORY_ORDER.flatMap((category) => {
    const nodes = byCategory.get(category) ?? []
    if (nodes.length === 0) return []
    return [
      {
        category,
        label: ENGINE_NODE_CATEGORY_LABELS[category],
        nodes,
      },
    ]
  })
}

export const matchesEngineNodeQuery = (
  def: NodeDefinition,
  query: string,
): boolean => {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return (
    def.label.toLowerCase().includes(q) ||
    def.kind.toLowerCase().includes(q) ||
    (def.description?.toLowerCase().includes(q) ?? false) ||
    (def.category?.toLowerCase().includes(q) ?? false)
  )
}

export { ADDABLE_COMMON_KINDS }

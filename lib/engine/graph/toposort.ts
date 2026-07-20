/**
 * Topological sort for workflow graphs (Kahn's algorithm).
 */
import type { WorkflowGraph } from "@/lib/engine/graph/ir"

export type ToposortResult =
  | { ok: true; order: string[] }
  | { ok: false; error: string; cycleHint?: string[] }

export const toposort = (graph: WorkflowGraph): ToposortResult => {
  const ids = graph.nodes.map((n) => n.id)
  const idSet = new Set(ids)
  const indegree = new Map<string, number>()
  const adj = new Map<string, string[]>()

  for (const id of ids) {
    indegree.set(id, 0)
    adj.set(id, [])
  }

  for (const edge of graph.edges) {
    if (!idSet.has(edge.source) || !idSet.has(edge.target)) continue
    adj.get(edge.source)!.push(edge.target)
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1)
  }

  const queue: string[] = []
  for (const [id, deg] of indegree) {
    if (deg === 0) queue.push(id)
  }

  const order: string[] = []
  while (queue.length > 0) {
    const id = queue.shift()!
    order.push(id)
    for (const next of adj.get(id) ?? []) {
      const nextDeg = (indegree.get(next) ?? 1) - 1
      indegree.set(next, nextDeg)
      if (nextDeg === 0) queue.push(next)
    }
  }

  if (order.length !== ids.length) {
    const remaining = ids.filter((id) => !order.includes(id))
    return {
      ok: false,
      error: "Graph contains a cycle",
      cycleHint: remaining,
    }
  }

  return { ok: true, order }
}

/**
 * Validate workflow graph: node kinds, port compatibility, cycles.
 */
import type { WorkflowGraph } from "@/lib/engine/graph/ir"
import { toposort } from "@/lib/engine/graph/toposort"
import { getNodeDefinition } from "@/lib/engine/nodes/registry"
import { canConnectSockets } from "@/lib/engine/conversions/registry"
import type { Diagnostic } from "@/lib/engine/types/diagnostics"
import { error as diagError, warning } from "@/lib/engine/types/diagnostics"

export type ValidateResult = {
  ok: boolean
  diagnostics: Diagnostic[]
}

export const validateWorkflow = (graph: WorkflowGraph): ValidateResult => {
  const diagnostics: Diagnostic[] = []
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]))

  for (const node of graph.nodes) {
    const def = getNodeDefinition(node.kind)
    if (!def) {
      diagnostics.push(
        diagError("graph.unknown_kind", `Unknown node kind: ${node.kind}`, {
          path: node.id,
        }),
      )
    }
  }

  for (const edge of graph.edges) {
    const source = nodeById.get(edge.source)
    const target = nodeById.get(edge.target)
    if (!source) {
      diagnostics.push(
        diagError(
          "graph.missing_source",
          `Edge ${edge.id} source ${edge.source} not found`,
        ),
      )
      continue
    }
    if (!target) {
      diagnostics.push(
        diagError(
          "graph.missing_target",
          `Edge ${edge.id} target ${edge.target} not found`,
        ),
      )
      continue
    }

    const sourceDef = getNodeDefinition(source.kind)
    const targetDef = getNodeDefinition(target.kind)
    if (!sourceDef || !targetDef) continue

    const outPort = sourceDef.outputs.find((p) => p.id === edge.sourceHandle)
    const inPort = targetDef.inputs.find((p) => p.id === edge.targetHandle)

    if (!outPort) {
      diagnostics.push(
        diagError(
          "graph.unknown_source_handle",
          `Node ${source.kind} has no output "${edge.sourceHandle}"`,
          { path: edge.id },
        ),
      )
      continue
    }
    if (!inPort) {
      diagnostics.push(
        diagError(
          "graph.unknown_target_handle",
          `Node ${target.kind} has no input "${edge.targetHandle}"`,
          { path: edge.id },
        ),
      )
      continue
    }

    if (!canConnectSockets(outPort.type, inPort.type)) {
      diagnostics.push(
        diagError(
          "graph.incompatible_sockets",
          `Cannot connect ${outPort.type.semantic}${outPort.type.cardinality === "list" ? "[]" : ""} → ${inPort.type.semantic}${inPort.type.cardinality === "list" ? "[]" : ""}`,
          { path: edge.id },
        ),
      )
    }
  }

  const sorted = toposort(graph)
  if (!sorted.ok) {
    diagnostics.push(
      diagError("graph.cycle", sorted.error, {
        detail: sorted.cycleHint,
      }),
    )
  }

  // Warn on unused optional inputs left disconnected — informational only
  for (const node of graph.nodes) {
    const def = getNodeDefinition(node.kind)
    if (!def) continue
    for (const input of def.inputs) {
      if (input.optional) continue
      const connected = graph.edges.some(
        (e) => e.target === node.id && e.targetHandle === input.id,
      )
      const hasConstant =
        node.constants != null &&
        Object.prototype.hasOwnProperty.call(node.constants, input.id)
      if (!connected && !hasConstant) {
        diagnostics.push(
          warning(
            "graph.missing_input",
            `Node ${node.id} (${node.kind}) missing required input "${input.id}"`,
            { path: node.id },
          ),
        )
      }
    }
  }

  const ok = !diagnostics.some((d) => d.severity === "error")
  return { ok, diagnostics }
}

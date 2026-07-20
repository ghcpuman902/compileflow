/**
 * Headless workflow executor — no React, browser, network, or AI.
 */
import type { WorkflowGraph } from "@/lib/engine/graph/ir"
import { toposort } from "@/lib/engine/graph/toposort"
import { validateWorkflow } from "@/lib/engine/graph/validate"
import { getNodeDefinition } from "@/lib/engine/nodes/registry"
import { convertValue } from "@/lib/engine/conversions/registry"
import { typedValue, validateTypedValue } from "@/lib/engine/types/typed-value"
import type { TypedValue } from "@/lib/engine/types/typed-value"
import type { Diagnostic } from "@/lib/engine/types/diagnostics"
import { error as diagError } from "@/lib/engine/types/diagnostics"
import { ensureEngineBootstrapped } from "@/lib/engine/bootstrap"

export type NodeRunRecord = {
  nodeId: string
  kind: string
  ok: boolean
  durationMs: number
  outputs: Record<string, TypedValue>
  diagnostics: Diagnostic[]
}

export type WorkflowRunResult = {
  ok: boolean
  order: string[]
  nodes: NodeRunRecord[]
  diagnostics: Diagnostic[]
  durationMs: number
}

export type ExecuteOptions = {
  /** Stop after these node ids (inclusive). */
  stopAt?: string[]
  /** Only run these entry nodes and their dependents. */
  entryNodeIds?: string[]
}

export const executeWorkflow = async (
  graph: WorkflowGraph,
  options: ExecuteOptions = {},
): Promise<WorkflowRunResult> => {
  ensureEngineBootstrapped()
  const started = performance.now()
  const diagnostics: Diagnostic[] = []

  const validation = validateWorkflow(graph)
  diagnostics.push(...validation.diagnostics)
  if (!validation.ok) {
    return {
      ok: false,
      order: [],
      nodes: [],
      diagnostics,
      durationMs: performance.now() - started,
    }
  }

  const sorted = toposort(graph)
  if (!sorted.ok) {
    diagnostics.push(
      diagError("execute.cycle", sorted.error, { detail: sorted.cycleHint }),
    )
    return {
      ok: false,
      order: [],
      nodes: [],
      diagnostics,
      durationMs: performance.now() - started,
    }
  }

  let order = sorted.order
  if (options.stopAt?.length) {
    const stopSet = new Set(options.stopAt)
    const cut: string[] = []
    for (const id of order) {
      cut.push(id)
      if (stopSet.has(id)) break
    }
    order = cut
  }

  const valueStore = new Map<string, TypedValue>()
  const keyOf = (nodeId: string, handle: string) => `${nodeId}::${handle}`
  const nodeRecords: NodeRunRecord[] = []
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]))

  for (const nodeId of order) {
    const node = nodeById.get(nodeId)
    if (!node) continue
    const def = getNodeDefinition(node.kind)
    if (!def) continue

    const nodeStarted = performance.now()
    const nodeDiagnostics: Diagnostic[] = []
    const inputs: Record<string, TypedValue> = {}

    // Constants as outputs for source-style ports
    if (node.constants) {
      for (const [handle, raw] of Object.entries(node.constants)) {
        const outPort = def.outputs.find((p) => p.id === handle)
        const inPort = def.inputs.find((p) => p.id === handle)
        const port = outPort ?? inPort
        if (!port) continue
        const validated = validateTypedValue(port.type, raw)
        if (validated.ok) {
          if (outPort) {
            valueStore.set(keyOf(nodeId, handle), validated.value)
          }
          if (inPort) {
            inputs[handle] = validated.value
          }
        } else {
          nodeDiagnostics.push(...validated.diagnostics)
        }
      }
    }

    // Gather upstream edges
    const incoming = graph.edges.filter((e) => e.target === nodeId)
    for (const edge of incoming) {
      const inPort = def.inputs.find((p) => p.id === edge.targetHandle)
      if (!inPort) continue
      const upstream = valueStore.get(keyOf(edge.source, edge.sourceHandle))
      if (!upstream) {
        nodeDiagnostics.push(
          diagError(
            "execute.missing_upstream",
            `No value on ${edge.source}.${edge.sourceHandle}`,
            { path: edge.id },
          ),
        )
        continue
      }
      const converted = await convertValue(upstream, inPort.type)
      nodeDiagnostics.push(...converted.diagnostics)
      if (converted.diagnostics.some((d) => d.severity === "error")) {
        continue
      }
      inputs[edge.targetHandle] = converted.value
    }

    // Config-driven value for text-input style nodes that store text in config
    if (
      def.kind === "text-input" &&
      !inputs.text &&
      typeof node.config?.text === "string"
    ) {
      inputs.text = typedValue(
        { semantic: "text", cardinality: "scalar" },
        node.config.text,
      )
    }

    let outputs: Record<string, TypedValue> = {}
    let ok = true
    try {
      const result = await def.execute(
        { nodeId, config: node.config ?? {} },
        inputs,
      )
      outputs = result.outputs
      if (result.diagnostics) nodeDiagnostics.push(...result.diagnostics)

      for (const [handle, value] of Object.entries(outputs)) {
        const port = def.outputs.find((p) => p.id === handle)
        if (!port) continue
        const validated = validateTypedValue(port.type, value.value)
        if (!validated.ok) {
          ok = false
          nodeDiagnostics.push(...validated.diagnostics)
          continue
        }
        // Prefer declared port type
        const stored = typedValue(port.type, validated.value.value)
        valueStore.set(keyOf(nodeId, handle), stored)
        outputs[handle] = stored
      }
    } catch (err) {
      ok = false
      nodeDiagnostics.push(
        diagError(
          "execute.node_threw",
          err instanceof Error ? err.message : String(err),
          { path: nodeId },
        ),
      )
    }

    if (nodeDiagnostics.some((d) => d.severity === "error")) ok = false

    nodeRecords.push({
      nodeId,
      kind: node.kind,
      ok,
      durationMs: performance.now() - nodeStarted,
      outputs,
      diagnostics: nodeDiagnostics,
    })
  }

  const allOk =
    nodeRecords.every((n) => n.ok) &&
    !diagnostics.some((d) => d.severity === "error")

  return {
    ok: allOk,
    order,
    nodes: nodeRecords,
    diagnostics,
    durationMs: performance.now() - started,
  }
}

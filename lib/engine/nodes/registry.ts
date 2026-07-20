/**
 * Node definition contract — Zod-typed, deterministic by default.
 */
import type { z } from "zod"
import type { PortSpec } from "@/lib/engine/types/sockets"
import type { TypedValue } from "@/lib/engine/types/typed-value"
import type { Diagnostic } from "@/lib/engine/types/diagnostics"

export type NodeExecuteContext = {
  nodeId: string
  config: Record<string, unknown>
}

export type NodeExecuteResult = {
  outputs: Record<string, TypedValue>
  diagnostics?: Diagnostic[]
}

export type NodeDefinition = {
  kind: string
  label: string
  description?: string
  category?: "text" | "web" | "data" | "util"
  /** Color accent for canvas chrome */
  color?: string
  inputs: PortSpec[]
  outputs: PortSpec[]
  /** Zod schema for node config (UI fields). */
  configSchema?: z.ZodType
  defaultConfig?: Record<string, unknown>
  deterministic: boolean
  execute: (
    ctx: NodeExecuteContext,
    inputs: Record<string, TypedValue>,
  ) => NodeExecuteResult | Promise<NodeExecuteResult>
}

const nodeDefs = new Map<string, NodeDefinition>()

export const registerNode = (def: NodeDefinition): void => {
  nodeDefs.set(def.kind, def)
}

export const getNodeDefinition = (kind: string): NodeDefinition | undefined =>
  nodeDefs.get(kind)

export const listNodeDefinitions = (): NodeDefinition[] => [...nodeDefs.values()]

export const clearNodes = (): void => {
  nodeDefs.clear()
}

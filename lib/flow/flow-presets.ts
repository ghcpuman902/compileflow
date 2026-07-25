/**
 * Wired mini-graph builders (input → … → preview).
 * Used when seeding starter workspaces for new users.
 */
import type { Edge, Node } from "@xyflow/react"

import { ensureClientEngineBootstrapped } from "@/lib/engine/bootstrap-client"
import { getNodeDefinition } from "@/lib/engine/nodes/registry"
import { makeCanvasNodeId } from "@/lib/flow/canvas-id"
import { makeDiscoverFactoryData } from "@/lib/flow/discover-factory-data"
import { getStarterSampleContent } from "@/lib/flow/starter-samples"
import {
  NODE_DEFAULT_SIZE,
  type CommonNodeData,
  type FlowNodeKind,
  type LlmNodeData,
  type UrlNodeData,
} from "@/lib/flow/canvas-types"

export type FlowPresetId =
  | "text-preview"
  | "ask-llm"
  | "discover"
  | "clean-text"

export type FlowPresetMeta = {
  id: FlowPresetId
  label: string
  hint: string
  /** Default viewport center when seeding as a starter workspace. */
  seedCenter?: { x: number; y: number }
}

export const FLOW_PRESETS: FlowPresetMeta[] = [
  {
    id: "text-preview",
    label: "Text → Preview",
    hint: "Paste text or URLs and inspect in Preview",
    seedCenter: { x: 320, y: 280 },
  },
  {
    id: "ask-llm",
    label: "Ask LLM",
    hint: "Text → Gemini → Preview",
    seedCenter: { x: 420, y: 300 },
  },
  {
    id: "discover",
    label: "Discover pages",
    hint: "Text → Discover → spider + preview",
    seedCenter: { x: 360, y: 260 },
  },
  {
    id: "clean-text",
    label: "Clean text",
    hint: "Text → normalize → Preview",
    seedCenter: { x: 480, y: 300 },
  },
]

/** Default canvas center when inserting a preset graph at runtime. */
export const DEFAULT_PRESET_CENTER = { x: 400, y: 300 }

const GAP_X = 72

type SizedNode = {
  kind: FlowNodeKind
  engineKind?: string
  width: number
  height: number
}

const sizeFor = (kind: FlowNodeKind): { width: number; height: number } =>
  NODE_DEFAULT_SIZE[kind]

const makeUrlNode = (
  position: { x: number; y: number },
  content = "",
): Node => {
  const { width, height } = sizeFor("url")
  return {
    id: makeCanvasNodeId("text"),
    type: "url",
    position,
    data: { kind: "url", url: content } satisfies UrlNodeData,
    style: { width, height },
    selected: true,
  }
}

const makePreviewNode = (position: { x: number; y: number }): Node => {
  const { width, height } = sizeFor("preview")
  return {
    id: makeCanvasNodeId("preview"),
    type: "preview",
    position,
    data: { kind: "preview", itemIndex: 0, mode: "auto" },
    style: { width, height },
  }
}

const makeLlmNode = (
  position: { x: number; y: number },
  prompt = "",
): Node => {
  const { width, height } = sizeFor("llm")
  return {
    id: makeCanvasNodeId("llm"),
    type: "llm",
    position,
    data: {
      kind: "llm",
      prompt,
      modelType: "gemini",
      reasoningLevel: "none",
      outputMethod: "text",
    } satisfies LlmNodeData,
    style: { width, height },
  }
}

const makeDiscoverNode = (position: { x: number; y: number }): Node => {
  const { width, height } = sizeFor("discover-factory")
  return {
    id: makeCanvasNodeId("discover"),
    type: "discover-factory",
    position,
    data: makeDiscoverFactoryData(),
    style: { width, height },
  }
}

const makeCommonNode = (
  position: { x: number; y: number },
  engineKind: string,
): Node => {
  ensureClientEngineBootstrapped()
  const def = getNodeDefinition(engineKind)
  const { width, height } = sizeFor("common")
  return {
    id: makeCanvasNodeId("common"),
    type: "common",
    position,
    data: {
      kind: "common",
      engineKind,
      config: { ...(def?.defaultConfig ?? {}) },
      runState: "idle",
    } satisfies CommonNodeData,
    style: { width, height },
  }
}

const layoutChain = (
  sizes: SizedNode[],
  center: { x: number; y: number },
): { x: number; y: number }[] => {
  const totalWidth =
    sizes.reduce((sum, item) => sum + item.width, 0) +
    GAP_X * Math.max(sizes.length - 1, 0)
  let x = center.x - totalWidth / 2
  return sizes.map((item) => {
    const position = { x, y: center.y - item.height / 2 }
    x += item.width + GAP_X
    return position
  })
}

const wire = (
  source: Node,
  target: Node,
  sourceHandle = "out",
  targetHandle = "in",
): Edge => ({
  id: `e-${source.id}-${target.id}`,
  source: source.id,
  target: target.id,
  sourceHandle,
  targetHandle,
  reconnectable: true,
})

const commonOutHandle = (engineKind: string): string => {
  ensureClientEngineBootstrapped()
  const def = getNodeDefinition(engineKind)
  return def?.outputs[0]?.id ?? "out"
}

const commonInHandle = (engineKind: string): string => {
  ensureClientEngineBootstrapped()
  const def = getNodeDefinition(engineKind)
  return def?.inputs[0]?.id ?? "in"
}

export type FlowPresetGraph = {
  nodes: Node[]
  edges: Edge[]
}

export const buildFlowPreset = (
  presetId: FlowPresetId,
  center: { x: number; y: number },
): FlowPresetGraph => {
  const sample = getStarterSampleContent(presetId)

  switch (presetId) {
    case "text-preview": {
      const positions = layoutChain(
        [
          { kind: "url", ...sizeFor("url") },
          { kind: "preview", ...sizeFor("preview") },
        ],
        center,
      )
      const text = makeUrlNode(positions[0]!, sample.text)
      const preview = makePreviewNode(positions[1]!)
      return { nodes: [text, preview], edges: [wire(text, preview)] }
    }
    case "ask-llm": {
      const positions = layoutChain(
        [
          { kind: "url", ...sizeFor("url") },
          { kind: "llm", ...sizeFor("llm") },
          { kind: "preview", ...sizeFor("preview") },
        ],
        center,
      )
      const text = makeUrlNode(positions[0]!, sample.text)
      const llm = makeLlmNode(positions[1]!, sample.llmPrompt ?? "")
      const preview = makePreviewNode(positions[2]!)
      return {
        nodes: [text, llm, preview],
        edges: [wire(text, llm), wire(llm, preview)],
      }
    }
    case "discover": {
      const positions = layoutChain(
        [
          { kind: "url", ...sizeFor("url") },
          { kind: "discover-factory", ...sizeFor("discover-factory") },
        ],
        center,
      )
      const text = makeUrlNode(positions[0]!, sample.text)
      const factory = makeDiscoverNode(positions[1]!)
      return { nodes: [text, factory], edges: [wire(text, factory)] }
    }
    case "clean-text": {
      const engineKind = "normalize-text"
      const positions = layoutChain(
        [
          { kind: "url", ...sizeFor("url") },
          { kind: "common", engineKind, ...sizeFor("common") },
          { kind: "preview", ...sizeFor("preview") },
        ],
        center,
      )
      const text = makeUrlNode(positions[0]!, sample.text)
      const transform = makeCommonNode(positions[1]!, engineKind)
      const preview = makePreviewNode(positions[2]!)
      return {
        nodes: [text, transform, preview],
        edges: [
          wire(text, transform, "out", commonInHandle(engineKind)),
          wire(
            transform,
            preview,
            commonOutHandle(engineKind),
            "in",
          ),
        ],
      }
    }
  }
}

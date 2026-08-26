import { DiscoverFactoryNode } from "@/components/xyflow/canvas/discover-factory-node"
import { PreviewNode } from "@/components/xyflow/canvas/preview-node"
import { SpiderNode } from "@/components/xyflow/canvas/spider-node"
import { UrlNode } from "@/components/xyflow/canvas/url-node"
import { LlmNode } from "@/components/xyflow/canvas/llm-node"
import { CommonNode } from "@/components/xyflow/canvas/common-node"
import { FormulaNode } from "@/components/xyflow/canvas/formula-node"

export const canvasNodeTypes = {
  url: UrlNode,
  "discover-factory": DiscoverFactoryNode,
  spider: SpiderNode,
  preview: PreviewNode,
  llm: LlmNode,
  common: CommonNode,
  formula: FormulaNode,
}

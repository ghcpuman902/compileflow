/**
 * Stage 2 codegen facade.
 *
 * - auto/cursor/gemini: existing Cursor SDK + Gemini paths
 * - factory: Node Factory ToolLoopAgent (see docs/infra/node-factory.md)
 *
 * Full /api/build cutover to factory is a follow-up; this facade exposes it.
 */
import {
  createCodeGen as createCursorOrGeminiCodeGen,
  geminiCodeGen,
  type CodeGen,
} from "@/lib/build/cursor-agent"
import { getCodegenBackend } from "./backends"

export type { CodeGen }

export async function createCodeGen(runId: string): Promise<CodeGen> {
  const backend = getCodegenBackend()

  if (backend === "factory") {
    throw new Error(
      "CODEGEN_BACKEND=factory is the Node Factory agent (ToolLoopAgent), " +
        "not the legacy CodeGen send() API. Call createNodeFactoryAgent() " +
        "from @/lib/factory instead. See docs/infra/node-factory.md."
    )
  }

  if (backend === "gemini") {
    return geminiCodeGen(runId)
  }

  if (backend === "cursor" && !process.env.CURSOR_API_KEY) {
    throw new Error(
      "CODEGEN_BACKEND=cursor requires CURSOR_API_KEY. Use auto/gemini, or set the key."
    )
  }

  return createCursorOrGeminiCodeGen(runId)
}

/**
 * LLM integration via Vercel AI Gateway (plain provider/model strings).
 */
import { generateText } from "ai"
import { DEFAULT_CHAT_MODEL } from "@/lib/integrations/models"
import { traceEvent } from "@/lib/trace/trace"
import { withRetry } from "@/lib/workflow/retry"

export { DEFAULT_CHAT_MODEL as DEFAULT_GEMINI_MODEL }

const MODEL = DEFAULT_CHAT_MODEL

export type BuildCallOptions = {
  runId?: string
  purpose?: string
}

async function generateBuildText(
  prompt: string,
  opts: BuildCallOptions = {}
): Promise<string> {
  if (opts.runId) {
    await traceEvent({
      runId: opts.runId,
      stage: "stage2",
      phase: "build",
      kind: "model-call",
      payload: { purpose: opts.purpose ?? "generate", model: MODEL },
    })
  }

  const { text } = await withRetry(
    () =>
      generateText({
        model: MODEL,
        messages: [{ role: "user", content: prompt }],
      }),
    {
      attempts: 2,
      baseDelayMs: 1000,
      onRetry: (error) => {
        if (!opts.runId) return
        void traceEvent({
          runId: opts.runId,
          stage: "stage2",
          phase: "build",
          kind: "model-retry",
          payload: {
            purpose: opts.purpose ?? "generate",
            error: String(error).slice(0, 200),
          },
        })
      },
    },
  )

  return text
}

export async function askLLM(prompt: string): Promise<string> {
  return generateBuildText(prompt, { purpose: "ask" })
}

function stripFences(raw: string): string {
  const trimmed = raw.trim()
  const fenceMatch = trimmed.match(/^```[a-zA-Z0-9]*\s*\n([\s\S]*?)\n?```$/)
  if (fenceMatch) return fenceMatch[1].trim()
  return trimmed
}

function extractJsonText(raw: string): string {
  const unfenced = stripFences(raw)
  try {
    JSON.parse(unfenced)
    return unfenced
  } catch {
    // fall through
  }

  const firstObj = unfenced.indexOf("{")
  const firstArr = unfenced.indexOf("[")
  const candidates = [firstObj, firstArr].filter((i) => i >= 0)
  if (candidates.length === 0) return unfenced
  const start = Math.min(...candidates)
  const open = unfenced[start]
  const close = open === "{" ? "}" : "]"

  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < unfenced.length; i++) {
    const ch = unfenced[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === "\\") escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === open) depth++
    else if (ch === close) {
      depth--
      if (depth === 0) return unfenced.slice(start, i + 1)
    }
  }
  return unfenced.slice(start)
}

export async function generateJson<T>(
  prompt: string,
  opts: BuildCallOptions = {}
): Promise<T> {
  const text = await generateBuildText(prompt, {
    ...opts,
    purpose: opts.purpose ?? "generate-json",
  })
  const jsonText = extractJsonText(text)
  try {
    return JSON.parse(jsonText) as T
  } catch (err) {
    throw new Error(
      `Failed to parse model JSON output: ${(err as Error).message}\n--- raw ---\n${text}`
    )
  }
}

export async function generateCode(
  prompt: string,
  opts: BuildCallOptions = {}
): Promise<string> {
  const text = await generateBuildText(prompt, {
    ...opts,
    purpose: opts.purpose ?? "generate-code",
  })
  return stripFences(text)
}

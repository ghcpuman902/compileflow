export type LlmReasoningLevel = "none" | "low" | "high"
export type LlmOutputMethod = "text" | "json"

export type LlmStreamRequest = {
  prompt: string
  inputText: string
  reasoningLevel: LlmReasoningLevel
  outputMethod: LlmOutputMethod
}

export const buildLlmSystemPrompt = ({
  prompt,
  reasoningLevel,
  outputMethod,
}: Pick<LlmStreamRequest, "prompt" | "reasoningLevel" | "outputMethod">) => {
  const reasoningHint =
    reasoningLevel !== "none"
      ? `You should think ${reasoningLevel}ly before answering.`
      : ""

  const jsonHint =
    outputMethod === "json" ? "\nRespond with valid JSON only." : ""

  return `You are a data processing node in a workflow.
${reasoningHint}
Your task is to process the user's input text according to the following instructions:
${prompt}${jsonHint}`
}

export const buildLlmUserPrompt = (inputText: string) =>
  `Input text to process:\n\n${inputText}`

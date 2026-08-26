/**
 * Client-safe engine bootstrap — conversions + isomorphic executors.
 * Does not import jsdom / clipboardToMarkdown HTML transforms.
 */
import { registerBuiltinConversions } from "@/lib/engine/conversions/builtins"
import { registerClientNodes } from "@/lib/engine/nodes/client-catalog"

let bootstrapped = false

export const ensureClientEngineBootstrapped = (): void => {
  if (bootstrapped) return
  registerBuiltinConversions()
  registerClientNodes()
  bootstrapped = true
}

/** Alias used by shared client modules that historically called ensureEngineBootstrapped. */
export const ensureEngineBootstrapped = ensureClientEngineBootstrapped

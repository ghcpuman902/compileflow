/**
 * Ensure conversions + nodes are registered once per process.
 */
import { registerBuiltinConversions } from "@/lib/engine/conversions/builtins"
import { registerBuiltinNodes } from "@/lib/engine/nodes/builtins"

let bootstrapped = false

export const ensureEngineBootstrapped = (): void => {
  if (bootstrapped) return
  registerBuiltinConversions()
  registerBuiltinNodes()
  bootstrapped = true
}

/** Test helper — allow re-registration after clear. */
export const resetEngineBootstrap = (): void => {
  bootstrapped = false
}

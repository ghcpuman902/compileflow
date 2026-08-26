/**
 * Frozen transform contract — what the Formula factory emits and Play re-runs.
 *
 * The generated artefact is plain JS (ES2020) defining `transform(input)`.
 * It must be self-contained and stateless so a Web Worker can execute it
 * without app imports or network.
 */
export const TRANSFORM_CONTRACT = `
TOOL DEFINITION — generated formula node

Signature:
  function transform(input: unknown): unknown
  // or: const transform = (input) => ...
  // or: module.exports = transform / module.exports = { transform }

Rules:
  1. Self-contained: no import/require of project modules; no npm packages.
  2. Stateless: no globals that persist across calls; no filesystem; no env.
  3. No network: no fetch, XHR, WebSocket, importScripts, or dynamic import.
  4. Deterministic given the same input.
  5. Return a JSON-serialisable value (object, array, string, number, boolean, or null).
  6. Do not throw on empty or partial input when a sensible default exists — return [] / {} / "" instead.
  7. Prefer simple, readable JS. No comments that mention the factory or the model.
`.trim()

export const TRANSFORM_TIMEOUT_MS = 4000

export type TransformRunResult = {
  output: unknown
  logs: string[]
  error?: string
}

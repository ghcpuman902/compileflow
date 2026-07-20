/**
 * Conversion / execution diagnostics (Blender-style warnings).
 */
export type DiagnosticSeverity = "info" | "warning" | "error"

export type Diagnostic = {
  severity: DiagnosticSeverity
  code: string
  message: string
  path?: string
  detail?: unknown
}

export const info = (
  code: string,
  message: string,
  extra?: Partial<Diagnostic>,
): Diagnostic => ({
  severity: "info",
  code,
  message,
  ...extra,
})

export const warning = (
  code: string,
  message: string,
  extra?: Partial<Diagnostic>,
): Diagnostic => ({
  severity: "warning",
  code,
  message,
  ...extra,
})

export const error = (
  code: string,
  message: string,
  extra?: Partial<Diagnostic>,
): Diagnostic => ({
  severity: "error",
  code,
  message,
  ...extra,
})

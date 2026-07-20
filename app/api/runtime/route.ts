import { listCapabilities, getCodegenBackend, getExecutionBackend, getInspectBackend } from "@/lib/runtime"

export const runtime = "nodejs"

/** Dev/ops: what this deployment can do (local CLI vs Sandbox vs Eve). */
export async function GET() {
  return Response.json({
    backends: {
      execution: getExecutionBackend(),
      codegen: getCodegenBackend(),
      inspect: getInspectBackend(),
    },
    capabilities: listCapabilities(),
  })
}

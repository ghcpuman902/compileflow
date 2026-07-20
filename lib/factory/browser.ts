/**
 * Shared helpers to run agent-browser either on the host or inside a Sandbox.
 */
import { Sandbox } from "@vercel/sandbox"
import { runAB } from "@/lib/discovery/agent-browser"
import {
  getInspectBackend,
  sandboxCredentialsConfigured,
} from "@/lib/runtime/backends"

const CHROMIUM_SYSTEM_DEPS = [
  "nss",
  "nspr",
  "libxkbcommon",
  "atk",
  "at-spi2-atk",
  "at-spi2-core",
  "libXcomposite",
  "libXdamage",
  "libXrandr",
  "libXfixes",
  "libXcursor",
  "libXi",
  "libXtst",
  "libXScrnSaver",
  "libXext",
  "mesa-libgbm",
  "libdrm",
  "mesa-libGL",
  "mesa-libEGL",
  "cups-libs",
  "alsa-lib",
  "pango",
  "cairo",
  "gtk3",
  "dbus-libs",
]

export type BrowserBackend = "local" | "sandbox"

export const resolveBrowserBackend = (): BrowserBackend => {
  const configured = getInspectBackend()
  if (configured === "sandbox") {
    if (!sandboxCredentialsConfigured() && !process.env.VERCEL) {
      throw new Error(
        "INSPECT_BACKEND=sandbox needs VERCEL_TOKEN + TEAM/PROJECT (or deploy with OIDC)."
      )
    }
    return "sandbox"
  }
  return "local"
}

function sandboxCredentials() {
  if (
    process.env.VERCEL_TOKEN &&
    process.env.VERCEL_TEAM_ID &&
    process.env.VERCEL_PROJECT_ID
  ) {
    return {
      token: process.env.VERCEL_TOKEN,
      teamId: process.env.VERCEL_TEAM_ID,
      projectId: process.env.VERCEL_PROJECT_ID,
    }
  }
  return {}
}

/**
 * Run a short-lived sandbox with agent-browser available.
 * Prefer AGENT_BROWSER_SNAPSHOT_ID for sub-second boots.
 */
export async function withBrowserSandbox<T>(
  fn: (sandbox: Sandbox) => Promise<T>
): Promise<T> {
  const snapshotId = process.env.AGENT_BROWSER_SNAPSHOT_ID
  const credentials = sandboxCredentials()

  const sandbox = snapshotId
    ? await Sandbox.create({
        ...credentials,
        source: { type: "snapshot", snapshotId },
        timeout: 180_000,
      })
    : await Sandbox.create({
        ...credentials,
        runtime: "node24",
        timeout: 300_000,
      })

  try {
    if (!snapshotId) {
      await sandbox.runCommand("sh", [
        "-c",
        `sudo dnf clean all 2>&1 && sudo dnf install -y --skip-broken ${CHROMIUM_SYSTEM_DEPS.join(" ")} 2>&1 && sudo ldconfig 2>&1`,
      ])
      await sandbox.runCommand("npm", ["install", "-g", "agent-browser"])
      await sandbox.runCommand("npx", ["agent-browser", "install"])
    }
    return await fn(sandbox)
  } finally {
    await sandbox.stop()
  }
}

async function runAbInSandbox(
  sandbox: Sandbox,
  args: string[]
): Promise<unknown> {
  const result = await sandbox.runCommand("agent-browser", [...args, "--json"])
  const stdout = (await result.stdout()).trim()
  const stderr = (await result.stderr()).trim()
  if (result.exitCode !== 0) {
    throw new Error(
      stderr || stdout || `agent-browser exited ${result.exitCode}`
    )
  }
  const startObj = stdout.indexOf("{")
  const startArr = stdout.indexOf("[")
  const start =
    startObj < 0
      ? startArr
      : startArr < 0
        ? startObj
        : Math.min(startObj, startArr)
  if (start < 0) {
    throw new Error(`agent-browser: no JSON in output: ${stdout.slice(0, 200)}`)
  }
  return JSON.parse(stdout.slice(start))
}

export type StudyPageResult = {
  url: string
  title?: string
  outline?: string
  snapshot?: string
  markdown?: string
  backend: BrowserBackend
}

/** Quick HTTP read + optional deep a11y snapshot. */
export async function studyPage(params: {
  url: string
  deep?: boolean
}): Promise<StudyPageResult> {
  const backend = resolveBrowserBackend()
  const { url, deep = true } = params

  if (backend === "local") {
    const read = await runAB(["read", url])
    const outline = await runAB(["read", url, "--outline"]).catch(() => null)
    let snapshot: string | undefined
    let title: string | undefined
    if (deep) {
      await runAB(["open", url])
      await runAB(["wait", "--load", "networkidle"]).catch(() => undefined)
      const snap = await runAB(["snapshot", "-i", "-c"])
      const titleRes = await runAB(["get", "title"]).catch(() => null)
      snapshot = extractSnapshotText(snap)
      title = extractTitle(titleRes)
      await runAB(["close"]).catch(() => undefined)
    }
    return {
      url,
      title,
      markdown: extractReadContent(read),
      outline: extractReadContent(outline),
      snapshot,
      backend,
    }
  }

  return withBrowserSandbox(async (sandbox) => {
    const read = await runAbInSandbox(sandbox, ["read", url])
    const outline = await runAbInSandbox(sandbox, [
      "read",
      url,
      "--outline",
    ]).catch(() => null)
    let snapshot: string | undefined
    let title: string | undefined
    if (deep) {
      await runAbInSandbox(sandbox, ["open", url])
      await runAbInSandbox(sandbox, ["wait", "--load", "networkidle"]).catch(
        () => undefined
      )
      const snap = await runAbInSandbox(sandbox, ["snapshot", "-i", "-c"])
      const titleRes = await runAbInSandbox(sandbox, ["get", "title"]).catch(
        () => null
      )
      snapshot = extractSnapshotText(snap)
      title = extractTitle(titleRes)
      await runAbInSandbox(sandbox, ["close"]).catch(() => undefined)
    }
    return {
      url,
      title,
      markdown: extractReadContent(read),
      outline: extractReadContent(outline),
      snapshot,
      backend,
    }
  })
}

function extractReadContent(raw: unknown): string | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const data = (raw as { data?: { content?: string; outline?: string } }).data
  return data?.content ?? data?.outline
}

function extractSnapshotText(raw: unknown): string | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const data = (raw as { data?: { snapshot?: string } }).data
  if (typeof data?.snapshot === "string") return data.snapshot
  if (typeof (raw as { snapshot?: string }).snapshot === "string") {
    return (raw as { snapshot: string }).snapshot
  }
  return JSON.stringify(raw).slice(0, 80_000)
}

function extractTitle(raw: unknown): string | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const data = (raw as { data?: { title?: string } }).data
  return data?.title
}

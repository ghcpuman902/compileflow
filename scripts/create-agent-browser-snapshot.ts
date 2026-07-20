/**
 * One-shot: create a Vercel Sandbox snapshot with Chromium + agent-browser.
 *
 * Usage (with Vercel credentials in env):
 *   pnpm exec tsx scripts/create-agent-browser-snapshot.ts
 *
 * Then set AGENT_BROWSER_SNAPSHOT_ID=snap_... in .env.local / Vercel env.
 */
import { Sandbox } from "@vercel/sandbox"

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

async function main() {
  const credentials =
    process.env.VERCEL_TOKEN &&
    process.env.VERCEL_TEAM_ID &&
    process.env.VERCEL_PROJECT_ID
      ? {
          token: process.env.VERCEL_TOKEN,
          teamId: process.env.VERCEL_TEAM_ID,
          projectId: process.env.VERCEL_PROJECT_ID,
        }
      : {}

  if (!credentials.token && !process.env.VERCEL_OIDC_TOKEN) {
    console.error(
      "Set VERCEL_TOKEN, VERCEL_TEAM_ID, VERCEL_PROJECT_ID (or run via vercel with OIDC)."
    )
    process.exit(1)
  }

  console.log("Creating node24 sandbox (this installs Chromium deps — ~1–3 min)...")
  const sandbox = await Sandbox.create({
    ...credentials,
    runtime: "node24",
    timeout: 600_000,
  })

  try {
    console.log("Installing system packages...")
    const dnf = await sandbox.runCommand("sh", [
      "-c",
      `sudo dnf clean all 2>&1 && sudo dnf install -y --skip-broken ${CHROMIUM_SYSTEM_DEPS.join(" ")} 2>&1 && sudo ldconfig 2>&1`,
    ])
    if (dnf.exitCode !== 0) {
      console.error(await dnf.stderr())
      throw new Error("dnf install failed")
    }

    console.log("Installing agent-browser + Chrome...")
    const npm = await sandbox.runCommand("npm", ["install", "-g", "agent-browser"])
    if (npm.exitCode !== 0) {
      console.error(await npm.stderr())
      throw new Error("npm install agent-browser failed")
    }
    const chrome = await sandbox.runCommand("npx", ["agent-browser", "install"])
    if (chrome.exitCode !== 0) {
      console.error(await chrome.stderr())
      throw new Error("agent-browser install failed")
    }

    console.log("Snapshotting...")
    const snap = await sandbox.snapshot()
    console.log("\nSuccess. Add to env:\n")
    console.log(`AGENT_BROWSER_SNAPSHOT_ID=${snap.snapshotId}\n`)
  } finally {
    await sandbox.stop()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

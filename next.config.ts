import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  outputFileTracingExcludes: {
    "*": [".pnpm-store/**", "**/.pnpm-store/**"],
  },
  // Node-only packages used in server route handlers. Opt out of bundling so
  // Turbopack uses native require instead of trying to bundle their assets.
  serverExternalPackages: [
    "@cursor/sdk",
    "@vercel/sandbox",
    "remote-agent-browser",
  ],
}

export default nextConfig

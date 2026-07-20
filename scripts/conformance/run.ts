/**
 * Headless CLI for workflow conformance (no UI).
 * Usage: pnpm exec tsx scripts/conformance/run.ts [--tier normal|puffy|all]
 */
import { ensureEngineBootstrapped } from "@/lib/engine/bootstrap"
import { executeWorkflow, canConnectSockets, socketType } from "@/lib/engine"
import { makePuffyUrlLines } from "../../fixtures/workflows/puffy/generate"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

const tier = process.argv.includes("--tier")
  ? process.argv[process.argv.indexOf("--tier") + 1]
  : "normal"

ensureEngineBootstrapped()

const samples = JSON.parse(
  readFileSync(
    resolve(process.cwd(), "fixtures/workflows/normal/samples.json"),
    "utf8",
  ),
)

let failed = 0

const assert = (cond: boolean, msg: string) => {
  if (!cond) {
    console.error(`FAIL: ${msg}`)
    failed++
  } else {
    console.log(`ok: ${msg}`)
  }
}

const runNormal = async () => {
  assert(
    canConnectSockets(socketType("html"), socketType("markdown")),
    "html→markdown convertible",
  )
  assert(
    !canConnectSockets(socketType("url"), socketType("boolean")),
    "url→boolean rejected",
  )

  const result = await executeWorkflow({
    nodes: [
      {
        id: "src",
        kind: "text-input",
        config: { text: samples.text_multiline },
      },
      { id: "split", kind: "split-lines" },
      { id: "parse", kind: "parse-urls", config: { mode: "filter" } },
    ],
    edges: [
      {
        id: "e1",
        source: "src",
        sourceHandle: "text",
        target: "split",
        targetHandle: "text",
      },
      {
        id: "e2",
        source: "split",
        sourceHandle: "lines",
        target: "parse",
        targetHandle: "lines",
      },
    ],
  })
  assert(result.ok, "text→urls workflow ok")
  const urls = result.nodes.find((n) => n.nodeId === "parse")?.outputs.urls
    .value as string[]
  assert(urls?.length === 3, "parsed 3 urls")
}

const runPuffy = async () => {
  const result = await executeWorkflow({
    nodes: [
      {
        id: "src",
        kind: "text-input",
        config: { text: makePuffyUrlLines(400) },
      },
      { id: "split", kind: "split-lines" },
      { id: "parse", kind: "parse-urls", config: { mode: "filter" } },
    ],
    edges: [
      {
        id: "e1",
        source: "src",
        sourceHandle: "text",
        target: "split",
        targetHandle: "text",
      },
      {
        id: "e2",
        source: "split",
        sourceHandle: "lines",
        target: "parse",
        targetHandle: "lines",
      },
    ],
  })
  assert(result.ok, "puffy url workflow ok")
}

const main = async () => {
  if (tier === "normal" || tier === "all") await runNormal()
  if (tier === "puffy" || tier === "all") await runPuffy()
  if (failed > 0) {
    console.error(`${failed} failure(s)`)
    process.exit(1)
  }
  console.log("All conformance checks passed")
}

void main()

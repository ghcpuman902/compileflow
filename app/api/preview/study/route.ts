import { NextResponse } from "next/server"

import { quickRead } from "@/lib/discovery/agent-browser"
import { getInspectBackend } from "@/lib/runtime/backends"

const URL_LINE = /^https?:\/\/.+/i

function parseUrls(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => URL_LINE.test(line))
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const text = typeof body.text === "string" ? body.text : ""
    const urls = parseUrls(text)

    if (urls.length === 0) {
      return NextResponse.json(
        { error: "No http(s) URLs found in connected text" },
        { status: 400 }
      )
    }

    const docs = []
    for (const url of urls.slice(0, 5)) {
      const read = await quickRead(url)
      docs.push({
        url,
        title: read.title ?? url,
        content: read.markdown ?? read.outline ?? "",
        backend: getInspectBackend(),
      })
    }

    return NextResponse.json({ ok: true, docs })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Study failed"
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}

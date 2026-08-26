import { NextResponse } from "next/server";

import { buildDocument } from "@/lib/build/document";
import {
  DEFAULT_RUN_CONCURRENCY,
  runSpiderAcrossUrls,
} from "@/lib/build/run-spider";
import { quickRead } from "@/lib/discovery/agent-browser";
import { inspectUrl } from "@/lib/discovery/inspect";
import { enableClickHouseTrace } from "@/lib/trace/clickhouse-sink";
import { summarizeTrace } from "@/lib/trace/trace";
import type { DocFormat, PageInspection } from "@/lib/workflow/content-types";

enableClickHouseTrace();

export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const runId = typeof body.runId === "string" ? body.runId.trim() : "";
    const family = body.family === "document" ? "document" : "collection";
    const urls: string[] = Array.isArray(body.urls)
      ? body.urls.filter((u: unknown) => typeof u === "string" && u.trim())
      : [];
    const concurrency =
      typeof body.concurrency === "number" && body.concurrency > 0
        ? Math.floor(body.concurrency)
        : typeof body.maxInputUrls === "number" && body.maxInputUrls > 0
          ? // Legacy clients sent maxInputUrls as a cap — ignore as a cap and
            // treat a reasonable value as concurrency hint at most.
            Math.min(DEFAULT_RUN_CONCURRENCY, Math.floor(body.maxInputUrls))
          : DEFAULT_RUN_CONCURRENCY;

    if (!runId) {
      return NextResponse.json({ error: "runId is required" }, { status: 400 });
    }
    if (urls.length === 0) {
      return NextResponse.json(
        { error: "At least one URL is required" },
        { status: 400 },
      );
    }

    if (family === "document") {
      const format: DocFormat = body.format === "json" ? "json" : "md";
      const inspections: PageInspection[] = [];
      const failures: { url: string; error: string }[] = [];
      for (const url of urls) {
        try {
          await Promise.allSettled([quickRead(url)]);
          inspections.push(await inspectUrl(url, runId));
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          failures.push({
            url,
            error: `Inspection failed: ${message.slice(0, 200)}`,
          });
        }
      }
      const artifact = await buildDocument({ runId, format, inspections });
      const traceSummary = await summarizeTrace(runId);
      return NextResponse.json({
        ok: true,
        result: {
          preview: artifact.preview,
          recordCount: artifact.records?.length ?? 0,
          urlsRun: inspections.length,
          urlsRequested: urls.length,
          failures,
        },
        traceSummary,
      });
    }

    const result = await runSpiderAcrossUrls({
      runId,
      urls,
      concurrency,
      abortSignal: request.signal,
    });
    const traceSummary = await summarizeTrace(runId);

    return NextResponse.json({
      ok: true,
      result: {
        preview: result.preview,
        recordCount: result.records.length,
        urlsRun: result.urlsRun,
        urlsRequested: result.urlsRequested,
        failures: result.failures,
        records: result.records,
      },
      traceSummary,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

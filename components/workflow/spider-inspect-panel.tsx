"use client"

import { useEffect, useState } from "react"
import {
  Bug,
  CheckCircle2,
  Code2,
  Loader2,
  Play,
  TriangleAlert,
  X,
} from "lucide-react"

import { useCompileFlow } from "@/components/xyflow/canvas/compile-flow-context"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import type { SpiderNodeData } from "@/lib/flow/canvas-types"
import {
  getInterchangeFormats,
  getSpiderOutputFamily,
} from "@/lib/workflow/spider-output"

type SpiderInspectPanelProps = {
  spiderId: string
  spider: SpiderNodeData | null
  onClose: () => void
}

const stepLabel = (step: string) => {
  switch (step) {
    case "schema":
      return "Infer schema"
    case "codegen":
      return "Generate script"
    case "test":
    case "test-result":
      return "Golden tests"
    case "repair":
      return "Repair"
    case "freeze":
      return "Freeze tool"
    case "run":
      return "Deterministic run"
    case "start":
      return "Starting"
    default:
      return step
  }
}

export const SpiderInspectPanel = ({
  spiderId,
  spider,
  onClose,
}: SpiderInspectPanelProps) => {
  const { runSpider } = useCompileFlow()
  const [fetchedSource, setFetchedSource] = useState<string | null>(null)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [fetching, setFetching] = useState(false)

  const isBuilding = spider?.buildStatus === "building"
  const isRunning = spider?.runState === "running"
  const canRun = spider?.buildStatus === "approved" && !isRunning
  const outputFamily = spider ? getSpiderOutputFamily(spider) : null
  const fields = spider?.suggestion?.fields ?? []
  const history = spider?.buildProgress?.history ?? []
  const toolSource = spider?.toolSource ?? fetchedSource
  const schema = spider?.toolSchema

  useEffect(() => {
    setFetchedSource(null)
    setFetchError(null)
  }, [spiderId])

  useEffect(() => {
    if (!spider?.runId) return
    if (spider.toolSource) return
    if (spider.buildStatus !== "approved") return
    if (outputFamily !== "collection") return

    let cancelled = false
    setFetching(true)
    setFetchError(null)

    void fetch(`/api/spider/tool?runId=${encodeURIComponent(spider.runId)}`)
      .then(async (response) => {
        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          throw new Error(payload?.error || `Tool fetch failed (${response.status})`)
        }
        return response.json() as Promise<{ tool?: { source?: string } }>
      })
      .then((payload) => {
        if (cancelled) return
        const source = payload.tool?.source
        if (typeof source === "string" && source.length > 0) {
          setFetchedSource(source)
        } else {
          setFetchError("No extractor source in frozen tool")
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setFetchError(error instanceof Error ? error.message : "Failed to load tool")
      })
      .finally(() => {
        if (!cancelled) setFetching(false)
      })

    return () => {
      cancelled = true
    }
  }, [
    spider?.runId,
    spider?.toolSource,
    spider?.buildStatus,
    outputFamily,
  ])

  // Mobile: full-bleed overlay above the canvas/toolbar so headers stay readable.
  // Desktop: docked right column beside the canvas.
  const panelClassName = cn(
    "flex flex-col border-l border-border bg-background",
    "absolute inset-0 z-40 w-full",
    "md:relative md:inset-auto md:z-auto md:w-[min(28rem,100%)] md:shrink-0",
  )

  if (!spider) {
    return (
      <aside className={panelClassName} aria-label="Spider inspect">
        <header className="relative z-10 flex shrink-0 items-center gap-2 border-b border-border bg-background px-3 py-2">
          <Bug className="size-3.5 shrink-0 text-emerald-600" aria-hidden />
          <span className="min-w-0 flex-1 truncate font-mono text-xs">
            Spider missing
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            onClick={onClose}
            aria-label="Close inspect panel"
          >
            <X className="size-3.5" />
          </Button>
        </header>
        <p className="p-3 font-mono text-[11px] text-muted-foreground">
          This spider is no longer on the canvas.
        </p>
      </aside>
    )
  }

  return (
    <aside
      className={panelClassName}
      aria-label={`Inspect spider ${spider.label}`}
    >
      <header className="relative z-10 flex shrink-0 items-center gap-2 border-b border-border bg-background px-3 py-2">
        <Bug className="size-3.5 shrink-0 text-emerald-600" aria-hidden />
        <div className="min-w-0 flex-1 overflow-hidden">
          <p className="truncate font-mono text-xs text-foreground">
            {spider.label}
          </p>
          <p className="truncate font-mono text-[10px] text-muted-foreground">
            {outputFamily}
            {spider.entity ? ` · ${spider.entity}` : ""}
            {isBuilding
              ? " · building"
              : spider.buildStatus === "approved"
                ? " · ready"
                : spider.buildStatus === "failed"
                  ? " · failed"
                  : ""}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {isBuilding ? (
            <Loader2
              className="size-3.5 animate-spin text-violet-500"
              aria-hidden
            />
          ) : spider.buildStatus === "approved" ? (
            <CheckCircle2 className="size-3.5 text-emerald-600" aria-hidden />
          ) : null}
          {canRun ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="shrink-0"
              onClick={() => runSpider(spiderId)}
              aria-label="Run spider"
              title="Run spider on connected URLs"
            >
              <Play className="size-3.5" />
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            onClick={onClose}
            aria-label="Close inspect panel"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      </header>

      <Tabs defaultValue="progress" className="flex min-h-0 flex-1 flex-col gap-0">
        <TabsList
          variant="line"
          className="w-full shrink-0 justify-start rounded-none border-b border-border px-2"
        >
          <TabsTrigger value="progress" className="font-mono text-[10px]">
            Progress
          </TabsTrigger>
          <TabsTrigger value="schema" className="font-mono text-[10px]">
            Schema
          </TabsTrigger>
          <TabsTrigger value="script" className="font-mono text-[10px]">
            Script
          </TabsTrigger>
          <TabsTrigger value="tests" className="font-mono text-[10px]">
            Tests
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="progress"
          className="m-0 min-h-0 flex-1 overflow-y-auto p-3"
        >
          {isBuilding || history.length > 0 ? (
            <ol className="space-y-2">
              {history.length === 0 ? (
                <li className="font-mono text-[11px] text-muted-foreground">
                  Waiting for agent events…
                </li>
              ) : (
                history.map((entry, index) => {
                  const isLatest = index === history.length - 1
                  return (
                    <li
                      key={`${entry.at}-${entry.step}-${index}`}
                      className={cn(
                        "rounded border px-2 py-1.5 font-mono text-[11px]",
                        isLatest && isBuilding
                          ? "border-violet-300 bg-violet-50/80 dark:border-violet-800/50 dark:bg-violet-950/30"
                          : "border-border bg-muted/30",
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        {isLatest && isBuilding ? (
                          <Loader2
                            className="size-3 shrink-0 animate-spin text-violet-500"
                            aria-hidden
                          />
                        ) : (
                          <CheckCircle2
                            className="size-3 shrink-0 text-emerald-600"
                            aria-hidden
                          />
                        )}
                        <span className="text-foreground">
                          {stepLabel(entry.step)}
                        </span>
                      </div>
                      {entry.detail ? (
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          {entry.detail}
                        </p>
                      ) : null}
                    </li>
                  )
                })
              )}
            </ol>
          ) : spider.buildError ? (
            <p className="flex items-start gap-1.5 font-mono text-[11px] text-destructive">
              <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
              {spider.buildError}
            </p>
          ) : (
            <p className="font-mono text-[11px] text-muted-foreground">
              Build progress will stream here while the agent writes and tests
              the extractor.
            </p>
          )}
        </TabsContent>

        <TabsContent
          value="schema"
          className="m-0 min-h-0 flex-1 overflow-y-auto p-3"
        >
          {fields.length > 0 ? (
            <div className="space-y-3">
              <p className="font-mono text-[10px] text-muted-foreground">
                Header types from discovery
                {outputFamily
                  ? ` · outputs ${getInterchangeFormats(outputFamily).join(", ")}`
                  : ""}
              </p>
              <ul className="space-y-1">
                {fields.map((field) => (
                  <li
                    key={field.name}
                    className="flex items-baseline justify-between gap-2 rounded border border-border bg-muted/30 px-2 py-1 font-mono text-[11px]"
                  >
                    <span className="text-foreground">{field.name}</span>
                    <span className="text-muted-foreground">
                      {field.type}
                      {typeof field.coverage === "number"
                        ? ` · ${(field.coverage * 100).toFixed(0)}%`
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="font-mono text-[11px] text-muted-foreground">
              No field headers yet.
            </p>
          )}

          {schema ? (
            <div className="mt-4 space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                Frozen schema
              </p>
              <pre className="max-h-64 overflow-auto rounded border border-border bg-muted/40 p-2 font-mono text-[10px] leading-relaxed whitespace-pre-wrap break-all">
                {JSON.stringify(schema, null, 2)}
              </pre>
            </div>
          ) : null}
        </TabsContent>

        <TabsContent
          value="script"
          className="m-0 flex min-h-0 flex-1 flex-col overflow-hidden p-3"
        >
          {outputFamily === "document" ? (
            <p className="font-mono text-[11px] text-muted-foreground">
              Document spiders assemble markdown/JSON from page study — there is
              no TypeScript extractor script.
            </p>
          ) : isBuilding ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
              <Code2 className="size-5 text-violet-500" aria-hidden />
              <p className="font-mono text-[11px] text-muted-foreground">
                Agent is generating the extractor…
              </p>
              {spider.buildProgress?.detail ? (
                <p className="max-w-xs font-mono text-[10px] text-violet-700 dark:text-violet-300">
                  {spider.buildProgress.detail}
                </p>
              ) : null}
            </div>
          ) : fetching ? (
            <div className="flex flex-1 items-center justify-center gap-2 font-mono text-[11px] text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              Loading frozen script…
            </div>
          ) : toolSource ? (
            <pre className="min-h-0 flex-1 overflow-auto rounded border border-border bg-muted/40 p-2 font-mono text-[10px] leading-relaxed whitespace-pre">
              {toolSource}
            </pre>
          ) : fetchError ? (
            <p className="font-mono text-[11px] text-destructive">{fetchError}</p>
          ) : spider.buildError ? (
            <p className="font-mono text-[11px] text-destructive">
              {spider.buildError}
            </p>
          ) : (
            <p className="font-mono text-[11px] text-muted-foreground">
              Script appears here after the agent freezes the extractor.
            </p>
          )}
        </TabsContent>

        <TabsContent
          value="tests"
          className="m-0 min-h-0 flex-1 overflow-y-auto p-3"
        >
          {spider.build ? (
            <div className="space-y-3 font-mono text-[11px]">
              <p className="text-emerald-700 dark:text-emerald-400">
                {spider.build.testsPassed}/{spider.build.testsTotal} golden tests
                · {spider.build.repairCount} repair
                {spider.build.repairCount === 1 ? "" : "s"}
              </p>
              <p className="text-muted-foreground">
                {spider.build.agent === "cursor" ? "Cursor agent" : "Gemini"} ·{" "}
                {spider.build.recordCount} golden records ·{" "}
                {spider.build.buildModelCalls} model calls
              </p>
              {spider.run ? (
                <div className="rounded border border-border bg-muted/30 px-2 py-1.5">
                  <p>
                    Last run: {spider.run.urlsRun}
                    {typeof spider.run.urlsRequested === "number"
                      ? `/${spider.run.urlsRequested}`
                      : ""}{" "}
                    URLs → {spider.run.recordCount} records
                  </p>
                  {(spider.run.failures?.length ?? 0) > 0 ? (
                    <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-[10px] text-amber-700 dark:text-amber-400">
                      {spider.run.failures?.map((failure) => (
                        <li key={failure.url} className="break-all">
                          {failure.url}: {failure.error}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
              {spider.runError ? (
                <p className="text-destructive">{spider.runError}</p>
              ) : null}
            </div>
          ) : isBuilding ? (
            <p className="font-mono text-[11px] text-muted-foreground">
              Tests run after codegen — results stream into Progress.
            </p>
          ) : (
            <p className="font-mono text-[11px] text-muted-foreground">
              No test results yet.
            </p>
          )}
        </TabsContent>
      </Tabs>
    </aside>
  )
}

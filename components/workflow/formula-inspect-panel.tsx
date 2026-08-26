"use client"

import { CheckCircle2, Code2, FunctionSquare, Loader2, TriangleAlert, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { FormulaNodeData } from "@/lib/flow/canvas-types"
import { cn } from "@/lib/utils"

type FormulaInspectPanelProps = {
  formulaId: string
  formula: FormulaNodeData | null
  onClose: () => void
}

const stepLabel = (step: string) => {
  switch (step) {
    case "start":
      return "Starting"
    case "sample":
      return "Read sample"
    case "write":
      return "Generate script"
    case "test":
      return "Run on sample"
    case "freeze":
      return "Freeze transform"
    default:
      return step
  }
}

export const FormulaInspectPanel = ({
  formulaId,
  formula,
  onClose,
}: FormulaInspectPanelProps) => {
  void formulaId

  const isBuilding = formula?.buildStatus === "building"
  const history = formula?.buildProgress?.history ?? []
  const toolSource = formula?.toolSource

  if (!formula) {
    return (
      <aside
        className="flex w-[min(28rem,100%)] shrink-0 flex-col border-l border-border bg-background"
        aria-label="Formula inspect"
      >
        <header className="flex items-center gap-2 border-b border-border px-3 py-2">
          <FunctionSquare className="size-3.5 text-violet-600" aria-hidden />
          <span className="min-w-0 flex-1 truncate font-mono text-xs">
            Formula missing
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close inspect panel"
          >
            <X className="size-3.5" />
          </Button>
        </header>
        <p className="p-3 font-mono text-[11px] text-muted-foreground">
          This formula is no longer on the canvas.
        </p>
      </aside>
    )
  }

  return (
    <aside
      className="flex w-[min(28rem,100%)] shrink-0 flex-col border-l border-border bg-background"
      aria-label="Inspect formula"
    >
      <header className="flex items-center gap-2 border-b border-border px-3 py-2">
        <FunctionSquare className="size-3.5 shrink-0 text-violet-600" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="truncate font-mono text-xs text-foreground">Formula</p>
          <p className="truncate font-mono text-[10px] text-muted-foreground">
            {isBuilding
              ? "building"
              : formula.buildStatus === "approved"
                ? "ready"
                : formula.buildStatus === "failed"
                  ? "failed"
                  : "unbuilt"}
          </p>
        </div>
        {isBuilding ? (
          <Loader2 className="size-3.5 shrink-0 animate-spin text-violet-500" aria-hidden />
        ) : formula.buildStatus === "approved" ? (
          <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" aria-hidden />
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label="Close inspect panel"
        >
          <X className="size-3.5" />
        </Button>
      </header>

      <div className="border-b border-border px-3 py-2">
        <span className="rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 font-mono text-[9px] text-violet-700 dark:border-violet-800/50 dark:bg-violet-950/50 dark:text-violet-300">
          Factory-born — 0 server calls on Play
        </span>
      </div>

      <Tabs defaultValue="progress" className="flex min-h-0 flex-1 flex-col gap-0">
        <TabsList
          variant="line"
          className="w-full justify-start rounded-none border-b border-border px-2"
        >
          <TabsTrigger value="progress" className="font-mono text-[10px]">
            Progress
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
          ) : formula.lastError ? (
            <p className="flex items-start gap-1.5 font-mono text-[11px] text-destructive">
              <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
              {formula.lastError}
            </p>
          ) : (
            <p className="font-mono text-[11px] text-muted-foreground">
              Build progress streams here while the agent writes and tests the
              transform.
            </p>
          )}
        </TabsContent>

        <TabsContent
          value="script"
          className="m-0 flex min-h-0 flex-1 flex-col overflow-hidden p-3"
        >
          {isBuilding ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
              <Code2 className="size-5 text-violet-500" aria-hidden />
              <p className="font-mono text-[11px] text-muted-foreground">
                Agent is generating transform(input)…
              </p>
            </div>
          ) : toolSource ? (
            <pre className="min-h-0 flex-1 overflow-auto rounded border border-border bg-muted/40 p-2 font-mono text-[10px] leading-relaxed whitespace-pre">
              {toolSource}
            </pre>
          ) : (
            <p className="font-mono text-[11px] text-muted-foreground">
              Script appears here after the agent freezes the transform.
            </p>
          )}
        </TabsContent>

        <TabsContent
          value="tests"
          className="m-0 min-h-0 flex-1 overflow-y-auto p-3"
        >
          {formula.lastTest ? (
            <div className="space-y-3 font-mono text-[11px]">
              <p
                className={
                  formula.lastTest.ok
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-destructive"
                }
              >
                {formula.lastTest.ok ? "Sample run passed" : "Sample run failed"}
              </p>
              {formula.lastTest.error ? (
                <p className="text-destructive">{formula.lastTest.error}</p>
              ) : null}
              {formula.lastTest.outputPreview ? (
                <pre className="max-h-48 overflow-auto rounded border border-border bg-muted/40 p-2 text-[10px] leading-relaxed whitespace-pre-wrap">
                  {formula.lastTest.outputPreview}
                </pre>
              ) : null}
              {formula.lastTest.logs.length > 0 ? (
                <ul className="space-y-0.5 text-[10px] text-muted-foreground">
                  {formula.lastTest.logs.map((log, index) => (
                    <li key={`${index}-${log}`}>{log}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : isBuilding ? (
            <p className="font-mono text-[11px] text-muted-foreground">
              Tests run after codegen — results stream into Progress.
            </p>
          ) : (
            <p className="font-mono text-[11px] text-muted-foreground">
              No sample-run results yet.
            </p>
          )}
        </TabsContent>
      </Tabs>
    </aside>
  )
}

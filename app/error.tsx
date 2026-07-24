"use client"

import { useEffect } from "react"
import { RotateCcw, TriangleAlert } from "lucide-react"

import { Button } from "@/components/ui/button"

type ErrorPageProps = {
  error: Error & { digest?: string }
  reset: () => void
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error("CompileFlow route error:", error)
  }, [error])

  return (
    <div className="flex h-svh w-svw items-center justify-center bg-background px-6">
      <div className="w-full max-w-md rounded-lg border border-destructive/40 bg-card p-6 text-center shadow-sm">
        <TriangleAlert
          className="mx-auto size-8 text-destructive"
          aria-hidden
        />
        <h1 className="mt-3 text-base font-semibold text-foreground">
          Something went wrong
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          The editor hit an unexpected error. Your workspaces are saved in this
          browser and will still be there after a reload.
        </p>
        {error.message ? (
          <p className="mt-3 max-h-24 overflow-y-auto break-words rounded border border-border bg-muted px-3 py-2 text-left font-mono text-xs text-muted-foreground">
            {error.message}
          </p>
        ) : null}
        {error.digest ? (
          <p className="mt-2 font-mono text-[10px] text-muted-foreground/70">
            Digest: {error.digest}
          </p>
        ) : null}
        <div className="mt-4 flex items-center justify-center gap-2">
          <Button onClick={reset} size="sm">
            <RotateCcw className="size-3.5" aria-hidden />
            Try again
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.location.reload()}
          >
            Reload page
          </Button>
        </div>
      </div>
    </div>
  )
}

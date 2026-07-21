"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useReactFlow, useUpdateNodeInternals } from "@xyflow/react"

/** Sync node height to content until the user manually resizes. */
export const useFlowNodeLayout = (nodeId: string, minHeight: number) => {
  const shellRef = useRef<HTMLDivElement>(null)
  const userSizedRef = useRef(false)
  const [userSized, setUserSized] = useState(false)
  const { setNodes } = useReactFlow()
  const updateNodeInternals = useUpdateNodeInternals()

  const syncHeight = useCallback(() => {
    if (userSizedRef.current || !shellRef.current) return

    const height = Math.max(
      minHeight,
      Math.ceil(shellRef.current.getBoundingClientRect().height),
    )

    setNodes((nodes) =>
      nodes.map((node) => {
        if (node.id !== nodeId) return node
        const current = Number(node.style?.height ?? 0)
        if (Math.abs(current - height) < 1) return node
        return { ...node, style: { ...node.style, height } }
      }),
    )
    updateNodeInternals(nodeId)
  }, [minHeight, nodeId, setNodes, updateNodeInternals])

  useEffect(() => {
    const el = shellRef.current
    if (!el) return

    const observer = new ResizeObserver(() => syncHeight())
    observer.observe(el)
    syncHeight()

    return () => observer.disconnect()
  }, [syncHeight])

  const handleResizeStart = useCallback(() => {
    userSizedRef.current = true
    setUserSized(true)
  }, [])

  return { shellRef, userSized, handleResizeStart }
}

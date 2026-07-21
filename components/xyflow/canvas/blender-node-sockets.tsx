"use client"

import type { CSSProperties } from "react"
import { Handle, Position } from "@xyflow/react"

import { cn } from "@/lib/utils"

const SOCKET_SIZE = 12
const SOCKET_BORDER = 2

const blenderSocketStyle = (
  color: string,
  side: "left" | "right",
): CSSProperties => ({
  width: SOCKET_SIZE,
  height: SOCKET_SIZE,
  background: color,
  border: `${SOCKET_BORDER}px solid var(--flow-node-bg, var(--card))`,
  borderRadius: "9999px",
  ["--flow-socket-color" as string]: color,
})

type BlenderInputSocketProps = {
  id?: string
  label: string
  color?: string
  top?: string | number
}

export const BlenderInputSocket = ({
  id = "in",
  label,
  color = "#a8a29e",
  top = "50%",
}: BlenderInputSocketProps) => (
  <div
    className="pointer-events-none absolute z-30 flex -translate-y-1/2 items-center"
    style={{ left: 0, top }}
  >
    <Handle
      type="target"
      position={Position.Left}
      id={id}
      isConnectableStart
      title={label}
      className="flow-blender-socket pointer-events-auto !absolute !left-0 !top-1/2 !-translate-x-1/2 !-translate-y-1/2"
      style={blenderSocketStyle(color, "left")}
    />
    <span className="pointer-events-none ml-2 select-none font-mono text-[8px] uppercase tracking-wide text-muted-foreground">
      {label}
    </span>
  </div>
)

type BlenderOutputSocketProps = {
  id: string
  label: string
  color: string
  active?: boolean
  disabled?: boolean
  onSelect?: () => void
}

export const BlenderOutputSocket = ({
  id,
  label,
  color,
  active = false,
  disabled = false,
  onSelect,
}: BlenderOutputSocketProps) => (
  <div className="relative flex h-[1.625rem] w-0 shrink-0 items-center">
    <Handle
      type="source"
      position={Position.Right}
      id={id}
      title={`${label} output`}
      className="flow-blender-socket pointer-events-auto !absolute !right-0 !top-1/2 !translate-x-1/2 !-translate-y-1/2"
      style={blenderSocketStyle(color, "right")}
    />
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      onPointerDown={(event) => event.stopPropagation()}
      className={cn(
        "nodrag nowheel pointer-events-auto absolute left-2 top-1/2 max-w-[4.5rem] -translate-y-1/2 truncate whitespace-nowrap text-left font-mono text-[9px] leading-none transition-colors",
        active
          ? "font-semibold text-foreground"
          : "text-muted-foreground hover:text-foreground",
        disabled && "opacity-40",
      )}
      aria-pressed={active}
      aria-label={`${label} output`}
    >
      {label}
    </button>
  </div>
)

type BlenderOutputRailProps = {
  formats: Array<{
    id: string
    label: string
    color: string
    formatKey: string
  }>
  activeFormatKey?: string
  disabled?: boolean
  onSelectFormat?: (formatKey: string) => void
}

export const BlenderOutputRail = ({
  formats,
  activeFormatKey,
  disabled = false,
  onSelectFormat,
}: BlenderOutputRailProps) => (
  <div
    className="pointer-events-none absolute right-0 top-1/2 z-30 flex -translate-y-1/2 flex-col"
    aria-label="Output sockets"
  >
    {formats.map((item) => (
      <BlenderOutputSocket
        key={item.id}
        id={item.id}
        label={item.label}
        color={item.color}
        active={activeFormatKey === item.formatKey}
        disabled={disabled}
        onSelect={onSelectFormat ? () => onSelectFormat(item.formatKey) : undefined}
      />
    ))}
  </div>
)

"use client"

import type { CSSProperties } from "react"
import { Handle, Position } from "@xyflow/react"

import { cn } from "@/lib/utils"

const SOCKET_SIZE = 12
const SOCKET_BORDER = 2
const SOCKET_RADIUS = SOCKET_SIZE / 2
const SOCKET_LABEL_GAP = 6

const blenderSocketStyle = (color: string): CSSProperties => ({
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
    className="pointer-events-none absolute left-0 z-30 h-0 w-0"
    style={{ top, transform: "translateY(-50%)" }}
  >
    <Handle
      type="target"
      position={Position.Left}
      id={id}
      isConnectableStart
      title={label}
      className="flow-blender-socket flow-blender-socket-left pointer-events-auto"
      style={blenderSocketStyle(color)}
    />
    <span
      className="pointer-events-none absolute top-1/2 -translate-y-1/2 select-none text-right font-mono text-[8px] uppercase leading-none tracking-wide text-muted-foreground"
      style={{ right: SOCKET_RADIUS + SOCKET_LABEL_GAP }}
    >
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
  <div className="relative h-6.5 w-0 shrink-0">
    <Handle
      type="source"
      position={Position.Right}
      id={id}
      title={`${label} output`}
      className="flow-blender-socket flow-blender-socket-right pointer-events-auto"
      style={blenderSocketStyle(color)}
    />
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      onPointerDown={(event) => event.stopPropagation()}
      className={cn(
        "nodrag nowheel pointer-events-auto absolute top-1/2 max-w-18 -translate-y-1/2 truncate whitespace-nowrap text-left font-mono text-[9px] leading-none transition-colors",
        active
          ? "font-semibold text-foreground"
          : "text-muted-foreground hover:text-foreground",
        disabled && "opacity-40",
      )}
      style={{ left: SOCKET_RADIUS + SOCKET_LABEL_GAP }}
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

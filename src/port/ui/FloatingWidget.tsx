import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { Card, CardActions, CardContent, IconButton, Menu, MenuItem, Stack, Typography } from '@mui/material'
import { GripVertical, Minus, MoveDiagonal2, Plus, X } from 'lucide-react'
import { widgetPortalContainer } from './widgetOverlay'

export type WidgetPosition = { x: number; y: number }

type Props = {
  id: string
  label: string
  className?: string
  startOffset?: number
  visible: boolean
  layer: number
  placing: boolean
  position?: WidgetPosition
  onMove: (position: WidgetPosition) => void
  onRaise: () => void
  onTogglePlacement: () => void
  onCancelPlacement: () => void
  onClose: () => void
  footerAction?: ReactNode
  children: ReactNode
}

type WidgetSize = { width: number; panelHeight: number }
type DragMode = 'move' | 'resize'
type Drag = {
  mode: DragMode
  pointerId: number
  origin: WidgetPosition
  start: WidgetPosition
  last?: WidgetPosition
}

const arrowOffsets = new Map<string, WidgetPosition>([
  ['ArrowLeft', { x: -1, y: 0 }],
  ['ArrowRight', { x: 1, y: 0 }],
  ['ArrowUp', { x: 0, y: -1 }],
  ['ArrowDown', { x: 0, y: 1 }],
])

const positionKey = (id: string) => `port.widget-position.${id}`
const sizeKey = (id: string) => `port.widget-size.${id}`

function readWidgetSize(id: string): WidgetSize | undefined {
  try {
    const stored = localStorage.getItem(sizeKey(id))
    if (!stored) return
    const { width, panelHeight } = JSON.parse(stored)
    if (Number.isFinite(width) && width > 0 && Number.isFinite(panelHeight) && panelHeight > 0) return { width, panelHeight }
  } catch {
    // The widget falls back to its default dimensions.
  }
}

export function readWidgetPosition(id: string): WidgetPosition | undefined {
  try {
    const stored = localStorage.getItem(positionKey(id))
    if (!stored) return
    const { x, y } = JSON.parse(stored)
    if (Number.isFinite(x) && Number.isFinite(y)) return { x, y }
  } catch {
    // The widget is still movable when storage is unavailable or invalid.
  }
}

export function saveWidgetPosition(id: string, position: WidgetPosition) {
  try {
    localStorage.setItem(positionKey(id), JSON.stringify(position))
  } catch {
    // The current position remains in memory.
  }
}

export function FloatingWidget({ id, label, className = '', startOffset = 0, visible, layer, placing, position, onMove, onRaise,
  onTogglePlacement, onCancelPlacement, onClose, footerAction, children }: Props) {
  const [collapsed, setCollapsed] = useState<{ savedPosition: WidgetPosition | undefined; anchor: WidgetPosition } | null>(null)
  const [size, setSize] = useState(() => readWidgetSize(id))
  const [sizeMenu, setSizeMenu] = useState<HTMLButtonElement | null>(null)
  const [preview, setPreview] = useState<{ mode: DragMode; value: WidgetPosition }>()
  const card = useRef<HTMLElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const suppressClick = useRef(false)
  const minimized = collapsed !== null
  const restingPosition = collapsed && collapsed.savedPosition === position ? collapsed.anchor : position
  const displayed = preview?.mode === 'move' ? preview.value : restingPosition
  const displayedSize = preview?.mode === 'resize' ? resizeDimensions(preview.value) : size
  const style = {
    zIndex: layer,
    '--widget-x': displayed ? `${displayed.x}px` : undefined,
    '--widget-y': displayed ? `${displayed.y}px` : undefined,
    '--widget-custom-width': displayedSize ? `${displayedSize.width}px` : undefined,
    '--widget-custom-panel-height': displayedSize ? `${displayedSize.panelHeight}px` : undefined,
    '--widget-stack-offset': `${startOffset}px`,
  } satisfies CSSProperties & Record<string, string | number | undefined>

  function currentPosition() {
    return { x: card.current?.offsetLeft ?? 0, y: card.current?.offsetTop ?? 0 }
  }

  function currentSize() {
    return { x: card.current?.offsetWidth ?? 0, y: panel.current?.offsetHeight ?? 0 }
  }

  function commitSize(next: WidgetSize | undefined) {
    setSize(next)
    setSizeMenu(null)
    try {
      if (next) localStorage.setItem(sizeKey(id), JSON.stringify(next))
      else localStorage.removeItem(sizeKey(id))
    } catch {
      // The current size remains in memory.
    }
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, mode: DragMode) {
    if (event.button !== 0 || !event.isPrimary) return
    suppressClick.current = false
    drag.current = {
      mode,
      pointerId: event.pointerId,
      origin: mode === 'move' ? currentPosition() : currentSize(),
      start: { x: event.clientX, y: event.clientY },
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function updateDrag(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (!active || active.pointerId !== event.pointerId) return
    const dx = event.clientX - active.start.x
    const dy = event.clientY - active.start.y
    if (!active.last && Math.hypot(dx, dy) < 4) return
    if (!active.last) onCancelPlacement()
    active.last = { x: active.origin.x + dx, y: active.origin.y + dy }
    setPreview({ mode: active.mode, value: active.last })
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>, commit: boolean) {
    const active = drag.current
    if (!active || active.pointerId !== event.pointerId) return
    drag.current = null
    if (!active.last) return
    suppressClick.current = true
    setPreview(undefined)
    if (!commit) return
    if (active.mode === 'move') onMove(active.last)
    else commitSize(resizeDimensions(active.last))
  }

  return <Card component="section" elevation={0} ref={card} className={`operations-widget ${className || `${id}-widget`}`} id={`panel-${id}`}
    aria-labelledby={`title-${id}`} data-minimized={minimized} hidden={!visible} style={style}
    onFocus={onRaise} onPointerDown={onRaise}>
    <Stack direction="row" className="widget-heading">
      <IconButton type="button" disableRipple className="widget-grip" id={`move-${id}`} title="Drag or click to move"
        aria-label={`Move widget: ${label}. Use arrow keys or activate to pick a spot on the map.`} aria-pressed={placing}
        data-dragging={preview?.mode === 'move'} onPointerDown={(event) => startDrag(event, 'move')} onPointerMove={updateDrag}
        onPointerUp={(event) => finishDrag(event, true)} onLostPointerCapture={(event) => finishDrag(event, false)}
        onPointerCancel={(event) => finishDrag(event, false)}
        onClick={(event) => {
          if (event.detail === 0 || !suppressClick.current) onTogglePlacement()
        }} onKeyDown={(event) => {
          const direction = arrowOffsets.get(event.key)
          if (!direction) return
          event.preventDefault()
          event.stopPropagation()
          const { x, y } = currentPosition()
          const step = event.shiftKey ? 64 : 16
          onMove({ x: x + step * direction.x, y: y + step * direction.y })
        }}>
        <GripVertical size={17} aria-hidden="true"/>
      </IconButton>
      <Typography component="h2" variant="inherit" id={`title-${id}`}>{label}</Typography>
      <IconButton size="small" aria-label={`${minimized ? 'Expand' : 'Minimize'} widget: ${label}`}
        aria-expanded={!minimized} aria-controls={`data-${id}`}
        onClick={() => setCollapsed(minimized ? null : { savedPosition: position, anchor: currentPosition() })}>
        {minimized ? <Plus size={16}/> : <Minus size={16}/>}
      </IconButton>
      <IconButton size="small" aria-label={`Close widget: ${label}`} onClick={onClose}><X size={16}/></IconButton>
    </Stack>
    <CardContent ref={panel} className="operations-panel" id={`data-${id}`} tabIndex={0} role="group" aria-label={`Data: ${label}`} hidden={minimized}>
      {children}
    </CardContent>
    {!minimized && <CardActions disableSpacing className="widget-footer">
      {footerAction}
      <IconButton type="button" disableRipple className="widget-resize" aria-label={`Resize widget: ${label}`}
        aria-description="Use arrow keys to resize or open the menu for preset dimensions."
        title="Drag to resize or click for sizes" aria-haspopup="menu" aria-expanded={Boolean(sizeMenu)}
        onPointerDown={(event) => startDrag(event, 'resize')} onPointerMove={updateDrag}
        onPointerUp={(event) => finishDrag(event, true)} onLostPointerCapture={(event) => finishDrag(event, false)}
        onPointerCancel={(event) => finishDrag(event, false)}
        onClick={(event) => {
          if (event.detail === 0 || !suppressClick.current) setSizeMenu(event.currentTarget)
        }} onKeyDown={(event) => {
          const direction = arrowOffsets.get(event.key)
          if (!direction) return
          event.preventDefault()
          const { x, y } = currentSize()
          const step = event.shiftKey ? 64 : 16
          commitSize(resizeDimensions({ x: x + step * direction.x, y: y + step * direction.y }))
        }}><MoveDiagonal2 size={15} aria-hidden="true"/></IconButton>
      <Menu className="widget-size-menu-layer" container={widgetPortalContainer} anchorEl={sizeMenu}
        open={Boolean(sizeMenu)} onClose={() => setSizeMenu(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { className: 'widget-size-menu' }, list: { 'aria-label': `Widget size: ${label}` } }}>
        <MenuItem onClick={() => commitSize(undefined)}>Default size</MenuItem>
        <MenuItem onClick={() => commitSize({ width: 300, panelHeight: 200 })}>Compact</MenuItem>
        <MenuItem onClick={() => commitSize({ width: 620, panelHeight: 450 })}>Large</MenuItem>
      </Menu>
    </CardActions>}
  </Card>
}

function resizeDimensions({ x, y }: WidgetPosition): WidgetSize {
  return { width: Math.max(240, x), panelHeight: Math.max(72, y) }
}

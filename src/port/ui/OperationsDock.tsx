import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Avatar, Box, Button, ButtonBase, Chip, IconButton, LinearProgress, List, ListItem, Paper, Stack, ToggleButton, Tooltip, Typography } from '@mui/material'
import { Activity, Anchor, ArrowRight, ChartNoAxesCombined, ChevronDown, Eye, EyeOff, LocateFixed, Plug, Server, Ship, Zap } from 'lucide-react'
import { sectionLink } from '../../app/navigation'
import { chargerTelemetryFor, currentMonthPowerPeaksByIpc } from '../domain/operations'
import { chargingInfrastructure, type Port, type Selection } from '../domain/port'
import { FloatingWidget, readWidgetPosition, saveWidgetPosition, type WidgetPosition } from './FloatingWidget'
import { ChargerPreview, ChargerReadings, chargerPreviewId } from './ChargerTelemetry'
import { portDateTime, reading, readingNumber, time } from './operationsFormat'
import { portCallRows } from './portCallRows'
import { widgetOverlayId, widgetVisibilityButtonId } from './widgetOverlay'

const PowerForecast = lazy(() => import('./PowerForecast'))

const widgets = [
  { id: 'charging', label: 'Charging infrastructure', icon: Zap },
  { id: 'calls', label: 'Port calls', icon: Anchor },
  { id: 'forecast', label: 'Power forecast', icon: ChartNoAxesCombined },
] as const

type Widget = typeof widgets[number]['id']
type Operations = NonNullable<Port['operations']>
type Locate = (selection: Selection, centerOnSelection?: boolean) => void

const chargerWidgetId = (id: string) => `charger-${encodeURIComponent(id)}`
const chargerTriggerId = (id: string) => `preview-${chargerWidgetId(id)}`
const pinsKey = (portId: string) => `port.charger-pins.${portId}`

function readChargerPins(port: Port): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(pinsKey(port.id)) ?? '[]')
    if (Array.isArray(stored)) {
      return port.chargers.filter(({ id }) => stored.includes(id)).map(({ id }) => chargerWidgetId(id))
    }
  } catch {
    // The dashboard can still pin widgets while storage is unavailable.
  }
  return []
}

export function OperationsDock({ port, onLocate, active, mapControls }: {
  port: Port; onLocate: Locate; active: boolean; mapControls: ReactNode
}) {
  const [visibleWidgets, setVisibleWidgets] = useState(() => readChargerPins(port))
  const overlay = useRef<HTMLDivElement>(null)
  const [widgetsHidden, setWidgetsHidden] = useState(false)
  const [moveTarget, setMoveTarget] = useState<string | null>(null)
  const [positions, setPositions] = useState<Record<string, WidgetPosition | undefined>>(() => Object.fromEntries([
    ...widgets.map(({ id }) => id), ...port.chargers.map(({ id }) => chargerWidgetId(id)),
  ].map((id) => [id, readWidgetPosition(id)])))
  const operations = port.operations
  const pinnedChargers = port.chargers.filter(({ id }) => visibleWidgets.includes(chargerWidgetId(id)))
  const serializedPins = JSON.stringify(pinnedChargers.map(({ id }) => id))

  useEffect(() => {
    try {
      localStorage.setItem(pinsKey(port.id), serializedPins)
    } catch {
      // Pinned widgets remain available for the current page.
    }
  }, [port.id, serializedPins])

  function toggleWidget(widget: Widget) {
    setMoveTarget(null)
    setVisibleWidgets((visible) => visible.includes(widget)
      ? visible.filter((id) => id !== widget)
      : [...visible, widget])
  }

  function locateFromChargingWidget(selection: Selection) {
    if (selection.kind === 'session') {
      onLocate(selection)
      return
    }
    const panel = overlay.current
    const bounds = panel?.parentElement?.getBoundingClientRect()
    if (panel && bounds) {
      const x = bounds.left + bounds.width / 2
      const y = bounds.top + bounds.height / 2
      const coversTarget = Array.from(panel.querySelectorAll('.operations-widget:not([hidden])')).some((widget) => {
        const { left, right, top, bottom } = widget.getBoundingClientRect()
        return x + 24 > left && x - 24 < right && y + 36 > top && y - 36 < bottom
      })
      if (coversTarget) {
        setMoveTarget(null)
        setWidgetsHidden(true)
      }
    }
    onLocate(selection, true)
  }

  function raiseWidget(widget: string) {
    setVisibleWidgets((visible) => visible.at(-1) === widget || !visible.includes(widget)
      ? visible
      : [...visible.filter((id) => id !== widget), widget])
  }

  function moveWidget(widget: string, position: WidgetPosition) {
    setPositions((current) => ({ ...current, [widget]: position }))
    saveWidgetPosition(widget, position)
    setMoveTarget(null)
  }

  function pinCharger(chargerId: string) {
    const id = chargerWidgetId(chargerId)
    setMoveTarget(null)
    setVisibleWidgets((visible) => [...visible.filter((widget) => widget !== id), id])
    requestAnimationFrame(() => document.getElementById(`move-${id}`)?.focus({ preventScroll: true }))
  }

  function closeCharger(chargerId: string) {
    const id = chargerWidgetId(chargerId)
    setVisibleWidgets((visible) => visible.filter((widget) => widget !== id))
    if (moveTarget === id) setMoveTarget(null)
    const trigger = document.getElementById(chargerTriggerId(chargerId))
    const destination = trigger?.getClientRects().length ? trigger : document.getElementById('widget-charging')
    destination?.focus({ preventScroll: true })
  }

  return <>
    <Box className="operations-menu" role="group" aria-label="Map toolbar" hidden={!active}>
      <Box className="operations-menu-group" role="group" aria-label="Map widgets">
        {widgets.map(({ id, label, icon: Icon }) => <Tooltip key={id} title={label} placement="top" enterDelay={250} describeChild>
          <ToggleButton id={`widget-${id}`} value={id} aria-label={label}
            aria-controls={`panel-${id}`} selected={visibleWidgets.includes(id)} onClick={() => {
              if (!widgetsHidden || !visibleWidgets.includes(id)) toggleWidget(id)
              setWidgetsHidden(false)
            }}>
            <Icon size={18} aria-hidden="true" strokeWidth={1.7}/>
          </ToggleButton>
        </Tooltip>)}
        <Tooltip title={widgetsHidden ? 'Show widgets' : 'Hide widgets'} placement="top" enterDelay={250}>
          <ToggleButton id={widgetVisibilityButtonId} value="map-only"
            aria-label="Hide widgets" aria-controls={widgetOverlayId} selected={widgetsHidden}
            onClick={() => {
              setMoveTarget(null)
              setWidgetsHidden((hidden) => !hidden)
            }}>
            {widgetsHidden ? <EyeOff size={18} aria-hidden="true"/> : <Eye size={18} aria-hidden="true"/>}
          </ToggleButton>
        </Tooltip>
      </Box>
      <Box className="operations-menu-group map-controls" role="group" aria-label="Map controls">
        {mapControls}
      </Box>
    </Box>
    <Box ref={overlay} id={widgetOverlayId} className="operations-overlay" hidden={widgetsHidden || !active} onKeyDown={(event) => {
      if (event.key === 'Escape' && moveTarget) {
        event.stopPropagation()
        setMoveTarget(null)
      }
    }}>
      {widgets.map(({ id, label }) => {
        const visible = visibleWidgets.includes(id)
        return <FloatingWidget key={id} id={id} label={label} visible={visible} layer={visibleWidgets.indexOf(id) + 1}
          placing={moveTarget === id} position={positions[id]} onMove={(position) => moveWidget(id, position)}
          footerAction={id === 'calls' && <WidgetPageLink href={sectionLink('port-calls')}>Open port calls</WidgetPageLink>}
          onRaise={() => raiseWidget(id)}
          onTogglePlacement={() => setMoveTarget((target) => target === id ? null : id)}
          onCancelPlacement={() => setMoveTarget(null)}
          onClose={() => {
            document.getElementById(`widget-${id}`)?.focus()
            toggleWidget(id)
          }}>
          {visible && (operations
              ? id === 'calls' ? <PortCalls operations={operations} port={port} onLocate={onLocate}/>
                : id === 'forecast' ? <Suspense fallback={<LinearProgress aria-label="Loading power forecast"/>}>
                  <PowerForecast operations={operations} port={port}/>
                </Suspense>
                : <ChargingInfrastructure operations={operations} port={port} onLocate={locateFromChargingWidget} onPin={pinCharger}
                  pinnedIds={pinnedChargers.map(({ id }) => id)} widgetsHidden={widgetsHidden || !active}/>
              : <Typography variant="inherit" className="operations-empty">Operational data is unavailable.</Typography>)}
        </FloatingWidget>
      })}
      {pinnedChargers.map(({ id: chargerId }, index) => {
        const id = chargerWidgetId(chargerId)
        return <FloatingWidget key={id} id={id} label={`${chargerId} · Electrical data`} className="charger-widget"
          footerAction={<WidgetPageLink href={sectionLink('electrical', chargerId)}>Open electrical data</WidgetPageLink>}
          startOffset={index * 34} visible layer={visibleWidgets.indexOf(id) + 1} position={positions[id]} placing={moveTarget === id}
          onMove={(position) => moveWidget(id, position)} onRaise={() => raiseWidget(id)}
          onTogglePlacement={() => setMoveTarget((target) => target === id ? null : id)}
          onCancelPlacement={() => setMoveTarget(null)} onClose={() => closeCharger(chargerId)}>
          <ChargerReadings chargerId={chargerId} telemetry={chargerTelemetryFor(operations, chargerId)}/>
        </FloatingWidget>
      })}
      {moveTarget && <>
        <Box className="widget-placement-surface" aria-hidden="true" onClick={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect()
          moveWidget(moveTarget, { x: event.clientX - bounds.left, y: event.clientY - bounds.top })
          document.getElementById(`move-${moveTarget}`)?.focus({ preventScroll: true })
        }}/>
        <Typography variant="inherit" className="widget-placement-hint" role="status">Choose a spot on the map or use the arrow keys.</Typography>
      </>}
    </Box>
  </>
}

function ChargingInfrastructure({ operations, port, onLocate, onPin, pinnedIds, widgetsHidden }: {
  operations: Operations; port: Port; onLocate: Locate; onPin: (id: string) => void; pinnedIds: string[]; widgetsHidden: boolean
}) {
  const { boards, unassigned } = chargingInfrastructure(port)
  const peaksByIpc = currentMonthPowerPeaksByIpc(operations)
  const [preview, setPreview] = useState<{ id: string; anchor: HTMLButtonElement } | null>(null)
  const closePreview = useCallback(() => setPreview(null), [])
  const openPreview = (id: string, anchor: HTMLButtonElement) => setPreview((current) => current?.id === id ? null : { id, anchor })
  return <>
    <Stack direction="row" className="operations-summary">
      <span className="charging-active-count"><strong>{operations.sessions.length}</strong> active {operations.sessions.length === 1 ? 'session' : 'sessions'}</span>
      <span>Updated at {time(operations.observedAt)} · port local time</span>
    </Stack>
    {!boards.length && !unassigned.length && <Typography variant="inherit" className="operations-empty">No charging infrastructure configured.</Typography>}
    <List disablePadding className="power-boards">
      {boards.map(({ id, position, capacityKw, loadKw, chargers }) => {
        const sessions = chargers.reduce((total, charger) => total + charger.sessions.length, 0)
        const peak = peaksByIpc.get(id)
        return <PowerBoard key={id} label={id} onLocate={position ? () => onLocate({ kind: 'ipc', id }) : undefined}
          heading={<>
            <span className="power-board-primary">
              <span className="power-board-name" translate="no"><span className="power-board-icon"><Server size={16} aria-hidden="true"/></span>{id}</span>
              <PowerRatio loadKw={loadKw} capacityKw={capacityKw}/>
              {position && <LocateFixed className="power-board-locate-icon" size={16} aria-hidden="true"/>}
            </span>
            <span className="power-board-meta">
              <span>{sessions} {sessions === 1 ? 'session' : 'sessions'}</span>
              <span className="power-board-peak">
                <span>Peak this month</span> <strong>{peak ? reading(peak.powerKw, 'kW') : 'Unavailable'}</strong>
                {peak && <time dateTime={new Date(peak.recordedAt).toISOString()}>{portDateTime.format(peak.recordedAt)}</time>}
              </span>
            </span>
          </>}>
          {chargers.length > 0 ? <ChargerRows chargers={chargers} onLocate={onLocate} previewId={preview?.id} onPreview={openPreview}/>
            : <Typography variant="inherit" className="operations-empty">No chargers assigned.</Typography>}
        </PowerBoard>
      })}
      {unassigned.length > 0 && <PowerBoard label="Unassigned chargers" heading={<span className="power-board-primary">Unassigned chargers</span>}>
        <ChargerRows chargers={unassigned} onLocate={onLocate} previewId={preview?.id} onPreview={openPreview}/>
      </PowerBoard>}
    </List>
    {preview && <ChargerPreview key={preview.id} chargerId={preview.id} anchor={preview.anchor} widgetsHidden={widgetsHidden}
      telemetry={chargerTelemetryFor(operations, preview.id)} pinned={pinnedIds.includes(preview.id)}
      onClose={closePreview} onPin={() => { onPin(preview.id); closePreview() }}/>}
  </>
}

function PowerBoard({ label, heading, children, onLocate }: {
  label: string; heading: ReactNode; children: ReactNode; onLocate?: () => void
}) {
  const detailsId = useId()
  const [expanded, setExpanded] = useState(false)
  const toggleLabel = `${expanded ? 'Collapse' : 'Expand'} charger list: ${label}`
  return <ListItem disablePadding className="power-board">
    <div className="power-board-header" data-expanded={expanded}>
      <Tooltip title={expanded ? 'Collapse charger list' : 'Expand charger list'}>
        <IconButton type="button" className="power-board-toggle" aria-label={toggleLabel}
          aria-expanded={expanded} aria-controls={detailsId} onClick={() => setExpanded((open) => !open)}>
          <ChevronDown size={18} aria-hidden="true"/>
        </IconButton>
      </Tooltip>
      <h3 className="power-board-heading" aria-label={label}>
        {onLocate
          ? <ButtonBase type="button" disableRipple className="power-board-summary" aria-label={`Show ${label} on map`} onClick={onLocate}>{heading}</ButtonBase>
          : <span className="power-board-summary">{heading}</span>}
      </h3>
    </div>
    <div id={detailsId} className="power-board-details" hidden={!expanded}>{children}</div>
  </ListItem>
}

type ChargerRow = ReturnType<typeof chargingInfrastructure>['unassigned'][number]

function ChargerRows({ chargers, onLocate, previewId, onPreview }: {
  chargers: ChargerRow[]; onLocate: Locate; previewId?: string; onPreview: (id: string, anchor: HTMLButtonElement) => void
}) {
  return <List disablePadding className="charger-rows">
    {chargers.map(({ id, capacityKw, loadKw, sessions }) => <ListItem disablePadding className="charger-row" key={id}>
      <Box className="charger-row-heading">
        <ButtonBase type="button" className="widget-locate charger-row-locate" disableRipple
          aria-label={`Show charger ${id} on map`} onClick={() => onLocate({ kind: 'charger', id })}>
          <span className="charger-row-name" translate="no"><Plug size={15} aria-hidden="true"/>{id}</span>
          <PowerRatio loadKw={loadKw} capacityKw={capacityKw} showBar/>
          <LocateFixed size={15} aria-hidden="true"/>
        </ButtonBase>
        <Tooltip title="Electrical data" describeChild>
          <IconButton type="button" size="small" className="charger-preview-trigger" id={chargerTriggerId(id)}
            aria-label={`Electrical preview for ${id}`} aria-haspopup="dialog" aria-expanded={previewId === id}
            aria-controls={previewId === id ? chargerPreviewId : undefined} onClick={(event) => onPreview(id, event.currentTarget)}>
            <Activity size={16} aria-hidden="true"/>
          </IconButton>
        </Tooltip>
      </Box>
      {sessions.length > 0 && <List disablePadding className="charger-sessions">
        {sessions.map(({ vessel, socketId, deliveredEnergyKwh, currentAmps, voltageVolts }) => <Paper component="li" elevation={0} className="charger-session" key={vessel.id}>
          <ButtonBase type="button" disableRipple className="widget-locate charger-session-locate"
            aria-label={`Show session on map: ${vessel.name}, IMO ${vessel.imo ?? 'unknown'}, ${id}, socket ${socketId ?? 'unknown'}`}
            onClick={() => onLocate({ kind: 'session', id: vessel.id })}>
            <span className="charger-session-vessel"><strong>{vessel.name}</strong><small>IMO {vessel.imo ?? '—'}</small></span>
            <span className="charger-socket"><Plug size={14} aria-hidden="true"/>Socket {socketId ?? '—'}</span>
            <LocateFixed size={16} aria-hidden="true"/>
          </ButtonBase>
          <Box component="dl" className="charger-session-metrics" aria-label={`${vessel.name} charging readings`}>
            <div><dt>Energy delivered</dt><dd>{reading(deliveredEnergyKwh, 'kWh')}</dd></div>
            <div><dt>Power</dt><dd>{reading(vessel.powerKw, 'kW')}</dd></div>
            <div><dt>Current</dt><dd>{reading(currentAmps, 'A')}</dd></div>
            <div><dt>Voltage</dt><dd>{reading(voltageVolts, 'V')}</dd></div>
          </Box>
        </Paper>)}
      </List>}
    </ListItem>)}
  </List>
}

function PowerRatio({ loadKw, capacityKw, showBar = false }: { loadKw: number; capacityKw: number; showBar?: boolean }) {
  const utilization = loadKw / capacityKw
  const loadLevel = loadKw === 0 ? 'idle' : utilization >= 0.7 ? 'high' : 'normal'
  return <span className="power-reading" data-load-level={loadLevel}>
    <span className="power-ratio"><strong>{readingNumber.format(loadKw)}</strong> / {reading(capacityKw, 'kW')}</span>
    {showBar && loadKw > 0 && <LinearProgress variant="determinate" value={Math.min(utilization, 1) * 100} aria-hidden="true"/>}
  </span>
}

function WidgetPageLink({ href, children }: { href: string; children: ReactNode }) {
  return <Button className="widget-page-link" href={href} size="small" endIcon={<ArrowRight size={14} aria-hidden="true"/>}>
    {children}
  </Button>
}

function PortCalls({ operations, port, onLocate }: { operations: Operations; port: Port; onLocate: Locate }) {
  const calls = portCallRows(port, operations)
  const inPort = calls.filter(({ arrived }) => arrived).length
  return <>
    <Stack direction="row" className="operations-summary">
      <span><strong>{inPort}</strong> in port</span>
      <span><strong>{calls.length - inPort}</strong> scheduled</span>
      <span className="operations-clock">Port local time</span>
    </Stack>
    {calls.length === 0 && <Typography variant="inherit" className="operations-empty">No current or scheduled port calls.</Typography>}
    <List disablePadding className="port-calls">
      {calls.map((call) => {
        const { photo, charger, arrived } = call
        return <Paper component="li" elevation={0} className="port-call" key={call.id}>
          <Stack direction="row" className="port-call-heading">
            <Avatar variant="rounded" className="port-call-photo" src={photo} alt="" slotProps={{ img: { loading: 'lazy' } }}>
              <Ship size={21} aria-hidden="true"/>
            </Avatar>
            <Box className="port-call-identity">
              <Typography component="h3" variant="inherit">{call.vesselName}</Typography>
              <span>IMO {call.imo ?? '—'}</span>
            </Box>
            <Chip size="small" className="port-call-status" data-in-port={arrived} label={arrived ? 'In port' : 'Scheduled'}/>
          </Stack>
          <ButtonBase type="button" disableRipple className="widget-locate port-call-berth" aria-label={`Show berth for: ${call.vesselName}`}
            onClick={() => onLocate({ kind: 'charger', id: call.chargerId })}>
            <LocateFixed size={15} aria-hidden="true"/>
            <Stack component="span" direction="row" className="port-call-location">
              <strong>{charger?.berth ?? call.chargerId}</strong>
              {charger && <small>{charger.powerConnectId && `${charger.powerConnectId} / `}{call.chargerId}</small>}
            </Stack>
          </ButtonBase>
          <Box component="dl" className="port-call-metrics">
            <div className="port-call-time"><dt>{arrived ? 'Arrival' : <abbr title="Estimated arrival">ETA</abbr>}</dt><dd><time dateTime={new Date(call.arrivalAt).toISOString()}>{portDateTime.format(call.arrivalAt)}</time></dd></div>
            <div className="port-call-time"><dt><abbr title="Estimated departure">ETD</abbr></dt><dd><time dateTime={new Date(call.departureAt).toISOString()}>{portDateTime.format(call.departureAt)}</time></dd></div>
            <div className="port-call-peak"><dt>Peak (kW)</dt><dd>{call.vesselPeakKw === undefined ? <abbr title="Unavailable">N/A</abbr> : readingNumber.format(call.vesselPeakKw)}</dd></div>
            <div><dt>Voltage</dt><dd>{reading(call.voltageVolts, 'V')}</dd></div>
            <div><dt>Frequency</dt><dd>{reading(call.frequencyHz, 'Hz')}</dd></div>
          </Box>
        </Paper>
      })}
    </List>
  </>
}

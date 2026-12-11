import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { FeatureCollection, LineString } from 'geojson'
import { createPortal } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { Anchor, Crosshair, Minus, Plug, Plus, Server } from 'lucide-react'
import { Alert, IconButton, Tooltip } from '@mui/material'
import 'mapbox-gl/dist/mapbox-gl.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import { palette } from '../../app/palette'
import { chargerIsVisible, chargingVesselsByCharger, selectionMarker, type MapFilter, type Port, type Selection } from '../domain/port'
import { landmarks, token } from '../utils/map-style'
import { loadMapEngine, type PortMapEngine } from '../utils/map-engine'
import { PortDetails } from './PortDetails'

type Props = {
  port: Port
  filter: MapFilter
  selection: Selection | null
  centerOnSelection: boolean
  onSelect: (selection: Selection | null) => void
  renderToolbar: (mapControls: ReactNode) => ReactNode
}

export function PortMap({ port, filter, selection, centerOnSelection, onSelect, renderToolbar }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const engineRef = useRef<PortMapEngine | null>(null)
  const [engine, setEngine] = useState<PortMapEngine | null>(null)
  const map = engine?.map
  const [error, setError] = useState('')
  const [popupContent] = useState(() => document.createElement('div'))
  const popupTrigger = useRef<HTMLElement | null>(null)
  const markers = useRef(new Map<string, HTMLButtonElement>())
  const selectRef = useRef(onSelect)
  const mapItems = useMemo(() => [
    ...(port.powerConnects ?? []).flatMap(({ id, position }) => position ? [{ kind: 'ipc' as const, id, position }] : []),
    ...port.chargers.map(({ id, position }) => ({ kind: 'charger' as const, id, position })),
    ...port.vessels.map((vessel) => ({ kind: 'vessel' as const, ...vessel })),
  ], [port])
  const marker = selection && selectionMarker(port, selection)
  const selectedPosition = marker && mapItems.find(({ kind, id }) => kind === marker.kind && id === marker.id)?.position

  useEffect(() => { selectRef.current = onSelect }, [onSelect])

  useEffect(() => {
    if (!engine || !selectedPosition || engineRef.current !== engine) return
    const map = engine.map
    const activeElement = document.activeElement
    const previousFocus = activeElement instanceof HTMLElement && activeElement !== document.body && activeElement.getClientRects().length
      ? activeElement
      : map.getCanvas()
    popupTrigger.current = previousFocus
    if (centerOnSelection) {
      map.resize()
      map.jumpTo({ center: selectedPosition, zoom: Math.max(map.getZoom(), 15) })
    }
    const popup = engine.addPopup(popupContent, selectedPosition)
    const frame = requestAnimationFrame(() => {
      const bounds = map.getContainer().getBoundingClientRect()
      const box = popup.getElement()?.getBoundingClientRect()
      if (!box) return
      const bottomInset = bounds.width < 600 ? 67 : 27
      const dx = Math.max(0, box.right - bounds.right + 10) - Math.max(0, bounds.left + 10 - box.left)
      const dy = Math.max(0, box.bottom - bounds.bottom + bottomInset) - Math.max(0, bounds.top + 65 - box.top)
      if (dx || dy) map.panBy([dx, dy], { duration: 0 })
      popupContent.querySelector('button')?.focus({ preventScroll: true })
    })
    return () => {
      cancelAnimationFrame(frame)
      if (popupContent.contains(document.activeElement) && previousFocus instanceof HTMLElement) {
        previousFocus.focus({ preventScroll: true })
      }
      popup.remove()
    }
  }, [engine, popupContent, selectedPosition, selection, centerOnSelection])

  function selectFromPopup(next: Selection | null) {
    if (!next) popupTrigger.current?.focus({ preventScroll: true })
    onSelect(next)
  }

  useEffect(() => {
    let cancelled = false
    let dispose: (() => void) | undefined
    async function start(hosted: boolean) {
      try {
        const create = await loadMapEngine(hosted)
        if (cancelled || !container.current) return
        const current = create(container.current, port.center)
        const instance = current.map
        engineRef.current = current
        instance.touchZoomRotate?.disableRotation()
        showPort(instance, port)
        setEngine(current)

        let loaded = false
        const observer = new ResizeObserver(() => instance.resize())
        observer.observe(container.current)
        dispose = () => {
          observer.disconnect()
          instance.remove()
          engineRef.current = null
        }
        const events: {
          once(type: 'load', listener: () => void): unknown
          on(type: 'error' | 'click', listener: () => void): unknown
        } = instance
        events.once('load', () => {
          loaded = true
          addChargingConnections(instance, port)
        })
        events.on('error', () => {
          if (cancelled || engineRef.current !== current) return
          if (hosted) {
            dispose?.()
            dispose = undefined
            setEngine(null)
            void start(false)
          } else if (!loaded) {
            setError('Could not load the basemap.')
          }
        })
        events.on('click', () => selectRef.current(null))
      } catch {
        if (cancelled) return
        if (hosted) void start(false)
        else setError('Could not initialise the map. Check that your browser supports WebGL 2.')
      }
    }
    void start(Boolean(token))

    return () => {
      cancelled = true
      dispose?.()
    }
  }, [port])

  useEffect(() => {
    if (!engine || engineRef.current !== engine) return
    const charging = chargingVesselsByCharger(port)
    const currentMarkers = markers.current
    const cleanup: (() => void)[] = []

    for (const landmark of landmarks) {
      const element = document.createElement('span')
      element.className = `map-landmark ${landmark.type ?? ''}`
      element.textContent = landmark.title
      element.setAttribute('aria-hidden', 'true')
      const marker = engine.addMarker(element, landmark.position)
      cleanup.push(() => marker.remove())
    }
    for (const item of mapItems) {
      const { kind, id, position } = item
      const occupied = kind === 'charger' && charging.has(id)
      const element = document.createElement('button')
      element.type = 'button'
      element.setAttribute('role', 'button')
      element.className = `map-marker ${kind}${occupied ? ' occupied' : ''}`
      const label = kind === 'vessel' ? item.name : kind === 'ipc' ? `Power distribution board ${id}`
        : `Charger ${id} – ${occupied ? 'charging' : 'available'}`
      element.setAttribute('aria-label', label)
      element.addEventListener('click', (event) => {
        event.stopPropagation()
        selectRef.current({ kind, id })
      })
      const root = createRoot(element)
      root.render(kind === 'vessel'
        ? <><span className="ship-hull" style={{ rotate: `${item.heading}deg` }}/><span className="ship-label">{item.name}</span></>
        : <>{kind === 'ipc' ? <Server size={16} aria-hidden="true"/> : <Plug size={16} aria-hidden="true"/>}
          <span className="equipment-label" translate="no">{id}</span></>)
      const marker = engine.addMarker(element, position)
      currentMarkers.set(`${kind}:${id}`, element)
      cleanup.push(() => {
        marker.remove()
        queueMicrotask(() => root.unmount())
      })
    }

    return () => {
      cleanup.forEach((remove) => remove())
      currentMarkers.clear()
    }
  }, [engine, mapItems, port])

  useEffect(() => {
    if (!engine || engineRef.current !== engine) return
    const charging = chargingVesselsByCharger(port)
    const selectedMarker = selection && selectionMarker(port, selection)
    const styleMap: {
      getLayer(id: string): unknown
      getLayoutProperty(id: string, key: 'visibility'): unknown
      setLayoutProperty(id: string, key: 'visibility', value: 'visible' | 'none'): unknown
      on(type: 'styledata', listener: () => void): unknown
      off(type: 'styledata', listener: () => void): unknown
    } = engine.map
    const updateConnections = () => {
      if (!styleMap.getLayer('charging-connections')) return
      const visibility = filter === 'all' || filter === 'charging' ? 'visible' : 'none'
      if ((styleMap.getLayoutProperty('charging-connections', 'visibility') ?? 'visible') !== visibility) {
        styleMap.setLayoutProperty('charging-connections', 'visibility', visibility)
      }
    }
    updateConnections()
    styleMap.on('styledata', updateConnections)
    for (const { kind, id } of mapItems) {
      const element = markers.current.get(`${kind}:${id}`)
      if (!element) continue
      const visible = kind === 'ipc' ? filter === 'all'
        : kind === 'vessel' ? filter !== 'available'
        : chargerIsVisible(filter, charging.has(id))
      element.hidden = !visible
      element.setAttribute('aria-pressed', String(selectedMarker?.kind === kind && selectedMarker.id === id))
    }
    return () => { styleMap.off('styledata', updateConnections) }
  }, [engine, mapItems, port, filter, selection])

  return <>
    <div ref={container} className="map-canvas" role="region" aria-label="Interactive map of the Port of Barcelona" />
    {engine && selection && selectedPosition && createPortal(
      <div onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          selectFromPopup(null)
        }
      }}>
        <PortDetails port={port} selection={selection} onSelect={selectFromPopup}/>
      </div>,
      popupContent,
    )}
    {error && <Alert severity="error" className="map-error">{error}</Alert>}
    {renderToolbar(<>
      <Tooltip title="Reset port view" placement="top"><span>
        <IconButton aria-label="Reset port view" disabled={!map} onClick={() => map && showPort(map, port)}><Crosshair size={19}/></IconButton>
      </span></Tooltip>
      <Tooltip title="Zoom in" placement="top"><span>
        <IconButton aria-label="Zoom in" disabled={!map} onClick={() => map?.zoomIn({ duration: 200 })}><Plus size={19}/></IconButton>
      </span></Tooltip>
      <Tooltip title="Zoom out" placement="top"><span>
        <IconButton aria-label="Zoom out" disabled={!map} onClick={() => map?.zoomOut({ duration: 200 })}><Minus size={19}/></IconButton>
      </span></Tooltip>
    </>)}
    {error && <Anchor className="map-error-icon" size={52} aria-hidden="true"/>}
  </>
}

function showPort(instance: PortMapEngine['map'], port: Port) {
  const points = [
    port.center,
    ...[...port.chargers, ...port.vessels].map((item) => item.position),
    ...(port.powerConnects ?? []).flatMap(({ position }) => position ? [position] : []),
  ]
  const longitudes = points.map(([longitude]) => longitude)
  const latitudes = points.map(([, latitude]) => latitude)
  const { clientWidth, clientHeight } = instance.getContainer()
  const compact = clientWidth < 600
  instance.fitBounds([
    [Math.min(...longitudes), Math.min(...latitudes)],
    [Math.max(...longitudes), Math.max(...latitudes)],
  ], {
    padding: {
      top: Math.min(87, Math.floor(clientHeight * 0.22)),
      bottom: Math.min(compact ? 112 : 75, Math.floor(clientHeight * 0.25)),
      left: compact ? 35 : 120,
      right: compact ? 45 : 110,
    },
    maxZoom: 14.45,
    duration: 0,
  })
}

function addChargingConnections(map: PortMapEngine['map'], port: Port) {
  const charging = chargingVesselsByCharger(port)
  const data: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] }
  for (const charger of port.chargers) {
    for (const vessel of charging.get(charger.id) ?? []) {
      data.features.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: [charger.position, vessel.position] },
      })
    }
  }
  map.addSource('charging-connections', { type: 'geojson', data })
  map.addLayer({
    id: 'charging-connections',
    type: 'line',
    source: 'charging-connections',
    paint: { 'line-color': palette.copperDark, 'line-width': 2, 'line-dasharray': [1.5, 1.5] },
  })
}

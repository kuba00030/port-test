import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { basemapColors, localStyle, portBounds, token } from './map-style'

const mapboxPaint = [
  ['land', 'background', basemapColors.land],
  ['landuse', 'fill', basemapColors.park],
  ['water', 'fill', basemapColors.water],
  ['waterway', 'line', basemapColors.waterway],
  ['building', 'fill', basemapColors.building],
] as const

const popupOptions = {
  className: 'port-popup',
  closeButton: false,
  closeOnClick: false,
  focusAfterOpen: false,
  maxWidth: 'min(285px, calc(100cqw - 24px))',
  offset: 19,
}

export const localBounds: [[number, number], [number, number]] = [
  [portBounds[0], portBounds[1]], [portBounds[2], portBounds[3]],
]

export async function loadMapEngine(hosted: boolean) {
  const options = {
    zoom: 14,
    minZoom: 12.5,
    maxZoom: 17,
    attributionControl: false as const,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
  }

  if (hosted) {
    const { default: mapbox } = await import('mapbox-gl')
    return (container: HTMLDivElement, center: [number, number]) => {
      const map = new mapbox.Map({
        ...options,
        container,
        center,
        accessToken: token,
        projection: 'mercator',
        style: 'mapbox://styles/mapbox/light-v11',
      })
      map.once('style.load', () => {
        for (const [layer, type, color] of mapboxPaint) {
          if (map.getLayer(layer)?.type === type) map.setPaintProperty(layer, `${type}-color`, color)
        }
      })
      map.addControl(new mapbox.AttributionControl({ compact: true }), 'bottom-right')
      return {
        map,
        addMarker: (element: HTMLElement, position: [number, number]) =>
          new mapbox.Marker({ element }).setLngLat(position).addTo(map),
        addPopup: (element: HTMLElement, position: [number, number]) =>
          new mapbox.Popup(popupOptions).setDOMContent(element).setLngLat(position).addTo(map),
      }
    }
  }

  const { Map, Marker, Popup, AttributionControl, setWorkerUrl } = await import('maplibre-gl')
  setWorkerUrl(workerUrl)
  return (container: HTMLDivElement, center: [number, number]) => {
    const map = new Map({ ...options, container, center, style: localStyle, maxBounds: localBounds })
    map.addControl(new AttributionControl({ compact: true }), 'bottom-right')
    return {
      map,
      addMarker: (element: HTMLElement, position: [number, number]) =>
        new Marker({ element }).setLngLat(position).addTo(map),
      addPopup: (element: HTMLElement, position: [number, number]) =>
        new Popup(popupOptions).setDOMContent(element).setLngLat(position).addTo(map),
    }
  }
}

export type PortMapEngine = ReturnType<Awaited<ReturnType<typeof loadMapEngine>>>

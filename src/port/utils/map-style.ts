import type { StyleSpecification } from 'maplibre-gl'
import { palette } from '../../app/palette'

const baseUrl = new URL(import.meta.env.BASE_URL, window.location.href).href

export const token = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN?.trim()
export const portBounds: [number, number, number, number] = [2.132, 41.336, 2.227, 41.402]

export const basemapColors = {
  land: '#eef1f5',
  park: '#dce9e7',
  portGround: '#dfe6ef',
  water: palette.water,
  waterway: '#9ed3e7',
  building: '#ccd7e4',
  buildingOutline: '#c4d0de',
  street: palette.surface,
  roadOutline: '#d3dce7',
  road: '#ffffff',
}

export const localStyle: StyleSpecification = {
  version: 8,
  sources: {
    barcelona: {
      type: 'vector',
      tiles: [`${baseUrl}maps/barcelona/{z}/{x}/{y}.pbf`],
      bounds: portBounds,
      minzoom: 12,
      maxzoom: 14,
      attribution: '<a href="https://openfreemap.org/">OpenFreeMap</a> · © <a href="https://openmaptiles.org/">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    },
  },
  layers: [
    { id: 'land', type: 'background', paint: { 'background-color': basemapColors.land } },
    { id: 'park', type: 'fill', source: 'barcelona', 'source-layer': 'park', paint: { 'fill-color': basemapColors.park } },
    { id: 'grass', type: 'fill', source: 'barcelona', 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['wood', 'grass'], true, false], paint: { 'fill-color': basemapColors.park } },
    { id: 'port-ground', type: 'fill', source: 'barcelona', 'source-layer': 'landuse', filter: ['match', ['get', 'class'], ['industrial', 'commercial'], true, false], paint: { 'fill-color': basemapColors.portGround } },
    { id: 'water', type: 'fill', source: 'barcelona', 'source-layer': 'water', paint: { 'fill-color': basemapColors.water, 'fill-antialias': false } },
    { id: 'waterways', type: 'line', source: 'barcelona', 'source-layer': 'waterway', paint: { 'line-color': basemapColors.waterway, 'line-width': 2 } },
    { id: 'buildings', type: 'fill', source: 'barcelona', 'source-layer': 'building', paint: { 'fill-color': basemapColors.building, 'fill-outline-color': basemapColors.buildingOutline } },
    { id: 'pier-areas', type: 'fill', source: 'barcelona', 'source-layer': 'transportation', filter: ['all', ['==', ['get', 'class'], 'pier'], ['==', ['geometry-type'], 'Polygon']], paint: { 'fill-color': basemapColors.portGround } },
    { id: 'piers', type: 'line', source: 'barcelona', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'pier'], paint: { 'line-color': basemapColors.portGround, 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1, 17, 4] } },
    { id: 'streets', type: 'line', source: 'barcelona', 'source-layer': 'transportation', filter: ['match', ['get', 'class'], ['minor', 'service', 'tertiary', 'path'], true, false], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': basemapColors.street, 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 0.8, 17, 5] } },
    { id: 'road-outline', type: 'line', source: 'barcelona', 'source-layer': 'transportation', filter: ['match', ['get', 'class'], ['primary', 'secondary', 'trunk', 'motorway'], true, false], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': basemapColors.roadOutline, 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 2.5, 17, 10] } },
    { id: 'roads', type: 'line', source: 'barcelona', 'source-layer': 'transportation', filter: ['match', ['get', 'class'], ['primary', 'secondary', 'trunk', 'motorway'], true, false], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': basemapColors.road, 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1.5, 17, 8] } },
  ],
}

export const landmarks = [
  { title: 'Barri Gòtic', position: [2.1753, 41.3813] },
  { title: 'La Barceloneta', position: [2.187, 41.3792] },
  { title: 'Montjuïc', position: [2.1551, 41.3648] },
  { title: 'Poble-sec', position: [2.1596, 41.3737] },
  { title: 'Port Vell', position: [2.1818, 41.3729], type: 'water' },
  { title: 'Port de Barcelona', position: [2.1775, 41.3594], type: 'water' },
  { title: 'Mar Mediterrània', position: [2.195, 41.362], type: 'sea' },
] satisfies { title: string; position: [number, number]; type?: string }[]

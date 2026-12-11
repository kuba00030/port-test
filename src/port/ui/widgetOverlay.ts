export const widgetOverlayId = 'map-widget-overlay'
export const widgetVisibilityButtonId = 'map-widget-visibility'

export function widgetPortalContainer() {
  return document.getElementById(widgetOverlayId) ?? document.body
}

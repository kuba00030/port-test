import { lazy, Suspense, useEffect, useId, useState } from 'react'
import { Box, Button, ClickAwayListener, IconButton, LinearProgress, Paper, Popper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material'
import { Pin, Plus, X } from 'lucide-react'
import type { ChargerTelemetry } from '../domain/operations'
import { portDateTime, readingNumber } from './operationsFormat'
import { widgetPortalContainer, widgetVisibilityButtonId } from './widgetOverlay'
import { sectionLink } from '../../app/navigation'

const ChargerTrends = lazy(() => import('./ChargerTrends'))

const columns = [
  { key: 'avg', label: 'Avg' },
  { key: 'l1l2', label: 'L1–L2' },
  { key: 'l2l3', label: 'L2–L3' },
  { key: 'l3l1', label: 'L3–L1' },
] as const

const metricGroups = [
  { label: 'Voltage & quality', rows: [
    { key: 'u', label: 'U', unit: 'V', description: 'Voltage' },
    { key: 'thdu', label: 'THDu', unit: '%', description: 'Voltage total harmonic distortion' },
    { key: 'uBalanced', label: 'Ubalanced', unit: '%', description: 'Voltage unbalance' },
  ] },
  { label: 'Current & frequency', rows: [
    { key: 'f', label: 'f', unit: 'Hz', description: 'Frequency' },
    { key: 'i', label: 'I', unit: 'A', description: 'Current' },
    { key: 'thdi', label: 'THDi', unit: '%', description: 'Current total harmonic distortion' },
  ] },
  { label: 'Power & power factor', rows: [
    { key: 'p', label: 'P', unit: 'kW', description: 'Active power' },
    { key: 'q', label: 'Q', unit: 'kVAr', description: 'Reactive power' },
    { key: 's', label: 'S', unit: 'kVA', description: 'Apparent power' },
    { key: 'pf', label: 'PF', description: 'Power factor' },
    { key: 'cos', label: 'cos', description: 'Displacement power factor' },
  ] },
] as const satisfies readonly { label: string; rows: readonly { key: keyof ChargerTelemetry['readings']; label: string; unit?: string; description: string }[] }[]

export const chargerPreviewId = 'charger-electrical-preview'
const focusPreviewAction = (button: HTMLButtonElement | null) => { button?.focus({ preventScroll: true }) }

type TelemetryProps = { chargerId: string; telemetry?: ChargerTelemetry }

export function ChargerReadings({ chargerId, telemetry, standalone = false }: TelemetryProps & { standalone?: boolean }) {
  const chartControlsId = useId()
  const [showCharts, setShowCharts] = useState(true)
  const hasReadings = telemetry && Object.keys(telemetry.readings).length > 0
  const history = telemetry?.history
  if (!telemetry || !hasReadings && !history?.length) {
    return <Typography variant="inherit" className="operations-empty">No electrical readings available.</Typography>
  }

  return <>
    <Stack direction="row" className="charger-readings-toolbar">
      <Typography variant="inherit" className="charger-readings-timestamp">
        Measured <time dateTime={new Date(telemetry.recordedAt).toISOString()}>{portDateTime.format(telemetry.recordedAt)}</time> · port local time
      </Typography>
      {Boolean(history?.length) && <Button size="small" className="charger-chart-toggle"
        startIcon={showCharts ? <X size={14} aria-hidden="true"/> : <Plus size={14} aria-hidden="true"/>}
        aria-expanded={showCharts} aria-controls={chartControlsId} onClick={() => setShowCharts((visible) => !visible)}>
        {showCharts ? 'Hide charts' : 'Show charts'}
      </Button>}
    </Stack>
    <Box className="charger-readings-layout">
      {hasReadings && <ChargerReadingTable chargerId={chargerId} telemetry={telemetry}/>}
      {history?.length ? <div id={chartControlsId} hidden={!showCharts}>
        {showCharts && <Suspense fallback={<LinearProgress aria-label="Loading electrical charts"/>}>
          <ChargerTrends history={history} tooltipContainer={standalone ? undefined : widgetPortalContainer}/>
        </Suspense>}
      </div> : <Typography variant="inherit" className="operations-empty">No chart history available.</Typography>}
    </Box>
  </>
}

function ChargerReadingTable({ chargerId, telemetry }: { chargerId: string; telemetry: ChargerTelemetry }) {
  return <TableContainer tabIndex={0} role="region" aria-label={`${chargerId} electrical readings`} className="charger-table-scroll">
      <Table size="small" className="charger-table" aria-label={`Avg and phase-pair readings for ${chargerId}`}>
        <TableHead>
          <TableRow>
            <TableCell scope="col">Metric</TableCell>
            {columns.map(({ key, label }) => <TableCell key={key} scope="col" align="right" data-channel={key}>{label}</TableCell>)}
          </TableRow>
        </TableHead>
        {metricGroups.map(({ label, rows }) => <TableBody key={label}>
          <TableRow className="charger-metric-group">
            <TableCell component="th" scope="rowgroup" colSpan={columns.length + 1}>{label}</TableCell>
          </TableRow>
          {rows.map((metric) => <TableRow key={metric.key}>
            <TableCell component="th" scope="row">
              <abbr title={metric.description}>{metric.label}</abbr>
              {'unit' in metric && <span className="charger-unit"> ({metric.unit})</span>}
            </TableCell>
            {columns.map(({ key }) => {
              const value = telemetry.readings[metric.key]?.[key]
              return <TableCell key={key} align="right" data-channel={key}>
                {value === undefined ? <abbr title="Unavailable">—</abbr> : readingNumber.format(value)}
              </TableCell>
            })}
          </TableRow>)}
        </TableBody>)}
      </Table>
    </TableContainer>
}

export function ChargerPreview({ chargerId, telemetry, anchor, pinned, widgetsHidden, onClose, onPin }: TelemetryProps & {
  anchor: HTMLButtonElement
  pinned: boolean
  widgetsHidden: boolean
  onClose: () => void
  onPin: () => void
}) {
  useEffect(() => {
    if (widgetsHidden) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) onClose()
    })
    observer.observe(anchor)
    return () => observer.disconnect()
  }, [anchor, onClose, widgetsHidden])

  function dismiss() {
    onClose()
    anchor.focus({ preventScroll: true })
  }

  return <Popper open={!widgetsHidden} keepMounted container={widgetPortalContainer} anchorEl={anchor}
    placement="right-start" className="charger-preview-popper" modifiers={[
    { name: 'offset', options: { offset: [0, 10] } },
    { name: 'flip', options: { fallbackPlacements: ['left-start', 'bottom-start', 'top-start'] } },
    { name: 'preventOverflow', options: { padding: 8, altAxis: true } },
  ]}>
    <ClickAwayListener onClickAway={(event) => {
      if (widgetsHidden) return
      const path = event.composedPath()
      if (path.includes(anchor) || path.some((target) => target instanceof Element && target.id === widgetVisibilityButtonId)) return
      onClose()
    }}>
      <Paper elevation={8} role="dialog" id={chargerPreviewId} aria-labelledby={`${chargerPreviewId}-title`} className="charger-preview"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            dismiss()
          }
        }}>
        <Stack direction="row" className="charger-preview-heading">
          <Typography component="h3" variant="inherit" id={`${chargerPreviewId}-title`}>{chargerId} · Electrical data</Typography>
          <IconButton size="small" aria-label="Close electrical preview" onClick={dismiss}><X size={16}/></IconButton>
        </Stack>
        <Box className="charger-preview-body"><ChargerReadings chargerId={chargerId} telemetry={telemetry}/></Box>
        <Box className="charger-preview-actions">
          <Button href={sectionLink('electrical', chargerId)} size="small" className="widget-page-link">Open electrical data</Button>
          <Button ref={focusPreviewAction} type="button" size="small" variant="contained" className="charger-pin" startIcon={<Pin size={14}/>} onClick={onPin}>
            {pinned ? 'Focus pinned widget' : 'Pin to dashboard'}
          </Button>
        </Box>
      </Paper>
    </ClickAwayListener>
  </Popper>
}

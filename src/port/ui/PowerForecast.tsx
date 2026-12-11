import { createContext, useContext, useMemo, useState } from 'react'
import { Box, Chip, Divider, Paper, Slider, Stack, Typography } from '@mui/material'
import { ChartsTooltipContainer, useAxesTooltip } from '@mui/x-charts/ChartsTooltip'
import { useChartsLayerContainerRef } from '@mui/x-charts/hooks'
import { LineChart, lineClasses, type LineSeries } from '@mui/x-charts/LineChart'
import { forecastPowerByIpc } from '../domain/operations'
import type { Port } from '../domain/port'
import { portDateTime, reading, time } from './operationsFormat'
import { widgetPortalContainer } from './widgetOverlay'

const minute = 60_000
const horizonMinutes = 24 * 60
const lineStyles = [
  { color: '#61d3e8', dash: '' },
  { color: '#b7c5ff', dash: '6 3' },
  { color: '#f5cb91', dash: '2 3' },
  { color: '#9de6c1', dash: '8 3 2 3' },
  { color: '#ebaac9', dash: '10 4' },
]

type Operations = NonNullable<Port['operations']>
type ForecastPoint = ReturnType<typeof forecastPowerByIpc>['series'][number]['points'][number]
type ForecastSeries = { id: string; readings: ForecastPoint[] }
const tooltipData = createContext<ForecastSeries[]>([])

function ContributorTooltip() {
  const series = useContext(tooltipData)
  const axis = useAxesTooltip<'line'>({ directions: ['x'] })?.[0]
  const mapStage = useChartsLayerContainerRef().current?.closest('.map-stage')
  const popperOptions = useMemo(() => ({ modifiers: [{
    name: 'preventOverflow', options: { boundary: mapStage, padding: 8, tether: false, altAxis: true },
  }] }), [mapStage])
  const active = axis ? series.map(({ id, readings }) => ({ id, point: readings[axis.dataIndex] }))
    .filter(({ point }) => point?.vessels.length)
    : []

  return <ChartsTooltipContainer trigger="axis" anchor="chart" position="top" container={widgetPortalContainer} popperOptions={popperOptions}>
    {axis && <Paper elevation={8} className="forecast-tooltip">
      <Stack spacing={0.75} divider={<Divider flexItem/>}>
        <Typography variant="caption" className="forecast-muted">{axis.axisFormattedValue} · port local time</Typography>
        {active.map(({ id, point }) => <Stack key={id} spacing={0.5}>
          <Stack direction="row" sx={{ justifyContent: 'space-between' }} spacing={2}>
            <Typography variant="subtitle2">{id}</Typography>
            <Typography variant="subtitle2">{reading(point.powerKw, 'kW')}</Typography>
          </Stack>
          {point.vessels.map((vessel) => <Stack key={vessel.id} direction="row" sx={{ justifyContent: 'space-between' }} spacing={2}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{vessel.vesselName}</Typography>
              <Typography variant="caption" className="forecast-muted">Charger {vessel.chargerId}</Typography>
            </Box>
            <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>{reading(vessel.powerKw, 'kW')}</Typography>
          </Stack>)}
        </Stack>)}
        {!active.length && <Typography variant="body2">No vessel demand forecast at this time.</Typography>}
      </Stack>
    </Paper>}
  </ChartsTooltipContainer>
}

export default function PowerForecast({ operations, port }: { operations: Operations; port: Port }) {
  const [offset, setOffset] = useState(0)
  const forecast = useMemo(() => {
    const { start, series } = forecastPowerByIpc(operations, port.chargers, port.powerConnects?.map(({ id }) => id) ?? [])
    const timestamps = [...new Set([
      ...Array.from({ length: horizonMinutes + 1 }, (_, index) => start + index * minute),
      ...series.flatMap(({ points }) => points.map(({ timestamp }) => timestamp)),
    ])].sort((a, b) => a - b)

    const data = series.map(({ id, points }) => {
      let point = 0
      return { id, readings: timestamps.map((stamp) => {
        while (point + 1 < points.length && points[point + 1].timestamp <= stamp) point++
        return points[point]
      }) }
    })
    const lines: LineSeries[] = data.map(({ id, readings }, index) => ({
      id: String(index), label: id, data: readings.map(({ powerKw }) => powerKw),
      color: lineStyles[index % lineStyles.length].color, curve: 'stepAfter', showMark: false,
    }))
    const lineStylesBySelector: Record<string, { strokeDasharray: string }> = Object.fromEntries(lines.map(({ id }, index) => [
      `& .${lineClasses.line}[data-series="${id}"]`, { strokeDasharray: lineStyles[index % lineStyles.length].dash },
    ]))
    return { start, data, lines, timestamps, lineStylesBySelector }
  }, [operations, port.chargers, port.powerConnects])

  if (!forecast.data.length) return <Typography className="operations-empty">No IPC configured for the forecast.</Typography>

  const selectedAt = forecast.start + offset * minute
  const selectedIndex = forecast.timestamps.indexOf(selectedAt)

  return <>
    <Stack direction="row" className="operations-summary forecast-summary">
      <Typography variant="inherit">Next 24 h · port local time</Typography><strong>kW</strong>
    </Stack>
    <Paper component="figure" elevation={0} className="power-forecast" aria-label="Forecast charging power by IPC">
      <Box className="forecast-chart">
        <tooltipData.Provider value={forecast.data}>
          <LineChart
            title="Forecast charging power by IPC"
            series={forecast.lines} hideLegend skipAnimation grid={{ horizontal: true }}
            xAxis={[{ scaleType: 'linear', data: forecast.timestamps, tickNumber: 5,
              tickInterval: [0, 360, 720, 1080, 1440].map((minutes) => forecast.start + minutes * minute),
              valueFormatter: (stamp, { location }) => location === 'tick' ? time(stamp) : portDateTime.format(stamp),
              tickLabelStyle: { fontSize: 10, fill: 'var(--nav-muted)' } }]}
            yAxis={[{ min: 0, tickNumber: 3, width: 35, tickLabelStyle: { fontSize: 10, fill: 'var(--nav-muted)' } }]}
            margin={{ top: 8, right: 18, bottom: 1, left: 0 }}
            slots={{ tooltip: ContributorTooltip }}
            slotProps={{ tooltip: { trigger: 'axis' } }}
            sx={forecast.lineStylesBySelector}
          />
        </tooltipData.Provider>
      </Box>
      <Stack direction="row" className="forecast-inspector">
        <Typography variant="inherit">Demand at <time dateTime={new Date(selectedAt).toISOString()}>{portDateTime.format(selectedAt)}</time></Typography>
        <Slider size="small" min={0} max={horizonMinutes} value={offset} aria-label="Forecast time"
          getAriaValueText={(value) => portDateTime.format(forecast.start + value * minute)}
          onChange={(_, value) => setOffset(value)}/>
      </Stack>
      <Stack direction="row" className="forecast-series" aria-label="Forecast demand at the selected time">
        {forecast.data.map(({ id, readings }, index) => {
          const style = lineStyles[index % lineStyles.length]
          return <Chip key={id} size="small" className="forecast-series-entry"
            icon={<Box component="span" sx={{ width: 16, borderTop: `2px ${style.dash ? 'dashed' : 'solid'} ${style.color}` }}/>}
            label={<>{id} <strong>{reading(readings[selectedIndex]?.powerKw, 'kW')}</strong></>}/>
        })}
      </Stack>
      <Typography component="figcaption" variant="caption">Estimated power assumes charging is spread evenly from arrival to departure.</Typography>
    </Paper>
  </>
}

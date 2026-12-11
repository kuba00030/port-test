import type { ReactNode } from 'react'
import { Box, Paper, Stack, Typography } from '@mui/material'
import { LineChart, lineClasses, type LineSeries } from '@mui/x-charts/LineChart'
import type { ChargerTelemetry } from '../domain/operations'
import { portDateTime, reading, time } from './operationsFormat'

const phaseStyles = [
  { color: '#61d3e8', dash: '' },
  { color: '#b7c5ff', dash: '6 3' },
  { color: '#f5cb91', dash: '2 3' },
]

type History = NonNullable<ChargerTelemetry['history']>
type Trace = { label: string; readings: Array<number | null> }

export default function ChargerTrends({ history, tooltipContainer }: {
  history: History
  tooltipContainer?: () => HTMLElement
}) {
  const samples = [...history].sort((a, b) => a.recordedAt - b.recordedAt)
  const timestamps = samples.map(({ recordedAt }) => new Date(recordedAt))
  const voltages = [
    { label: 'L1–L2', readings: samples.map(({ voltage }) => voltage?.l1l2 ?? null) },
    { label: 'L2–L3', readings: samples.map(({ voltage }) => voltage?.l2l3 ?? null) },
    { label: 'L3–L1', readings: samples.map(({ voltage }) => voltage?.l3l1 ?? null) },
  ]
  const currents = [
    { label: 'L1', readings: samples.map(({ current }) => current?.l1 ?? null) },
    { label: 'L2', readings: samples.map(({ current }) => current?.l2 ?? null) },
    { label: 'L3', readings: samples.map(({ current }) => current?.l3 ?? null) },
  ]
  const measuredVoltages = voltages.flatMap(({ readings }) => readings.filter((value) => value !== null))
  const voltageFloor = measuredVoltages.length ? Math.max(0, Math.floor(Math.min(...measuredVoltages) / 5) * 5 - 5) : 0

  return <Stack spacing={0.75}>
    <TrendSection title="Voltage (V)">
      <TrendChart label="Voltage by phase pair" unit="V" timestamps={timestamps} traces={voltages} min={voltageFloor}
        tooltipContainer={tooltipContainer}/>
    </TrendSection>
    <TrendSection title="Current (A)">
      <TrendChart label="Current by phase" unit="A" timestamps={timestamps} traces={currents} min={0} tooltipContainer={tooltipContainer}/>
    </TrendSection>
  </Stack>
}

function TrendSection({ title, children }: { title: string; children: ReactNode }) {
  return <Paper elevation={0} className="charger-trend">
    <Typography variant="inherit" className="charger-trend-heading">{title}</Typography>
    {children}
  </Paper>
}

function TrendChart({ label, unit, timestamps, traces, min, tooltipContainer }: {
  label: string; unit: string; timestamps: Date[]; traces: Trace[]; min: number; tooltipContainer?: () => HTMLElement
}) {
  if (!traces.some(({ readings }) => readings.filter((value) => value !== null).length >= 2)) {
    return <Typography variant="inherit" className="operations-empty">Not enough readings for this chart.</Typography>
  }

  const lines: LineSeries[] = traces.map(({ label: phase, readings }, index) => ({
    id: String(index), label: phase, data: readings, color: phaseStyles[index].color,
    curve: 'linear', showMark: true, valueFormatter: (value) => reading(value ?? undefined, unit),
  }))
  const lineSx: Record<string, { strokeDasharray: string }> = Object.fromEntries(phaseStyles.map(({ dash }, index) => [
    `& .${lineClasses.line}[data-series="${index}"]`, { strokeDasharray: dash },
  ]))

  return <Box className="charger-trend-chart">
    <LineChart title={label} height={138} series={lines} hideLegend skipAnimation grid={{ horizontal: true }}
      xAxis={[{ scaleType: 'time', data: timestamps, tickNumber: 3,
        valueFormatter: (stamp, { location }) => location === 'tick' ? time(+stamp) : portDateTime.format(stamp),
        tickLabelStyle: { fontSize: 10, fill: 'var(--nav-muted)' } }]}
      yAxis={[{ min, width: 40, tickNumber: 4, tickLabelStyle: { fontSize: 10, fill: 'var(--nav-muted)' } }]}
      margin={{ top: 8, right: 15, bottom: 1, left: 0 }} sx={lineSx}
      slotProps={{ tooltip: { trigger: 'axis', anchor: 'chart', container: tooltipContainer } }}/>
    <Stack direction="row" className="charger-trend-legend" aria-label={`${label} legend`}>
      {traces.map(({ label: phase }, index) => <Stack key={phase} direction="row" className="charger-trend-phase">
        <Box component="span" aria-hidden="true" sx={{ width: 14, borderTop: `2px ${phaseStyles[index].dash ? 'dashed' : 'solid'} ${phaseStyles[index].color}` }}/>
        {phase}
      </Stack>)}
    </Stack>
  </Box>
}

import { useState, type CSSProperties } from 'react'
import { Avatar, Button, ToggleButton, ToggleButtonGroup } from '@mui/material'
import { GanttChart, LocateFixed, Ship, Table2 } from 'lucide-react'
import type { Port, Selection } from '../domain/port'
import { portDateTime, reading, readingNumber } from './operationsFormat'
import { portCallRows } from './portCallRows'

type Row = ReturnType<typeof portCallRows>[number]
type View = 'table' | 'timeline'
type Locate = (selection: Selection, centerOnSelection?: boolean) => void
type CallsProps = { calls: Row[]; onLocate: Locate }

const minute = 60_000
const day = 24 * 60 * minute
const tickSteps = [1, 5, 15, 30, 60, 120, 240, 360, 720, 1440, 2880, 10080].map((minutes) => minutes * minute)

export function PortCallsPage({ port, onLocate }: { port: Port; onLocate: Locate }) {
  const [view, setView] = useState<View>('table')
  if (!port.operations) return <p className="port-calls-empty">Port calls are unavailable.</p>

  const { observedAt } = port.operations
  const calls = portCallRows(port, port.operations)
  const inPort = calls.filter(({ arrived }) => arrived).length

  return <>
    <div className="port-calls-toolbar">
      <div className="port-calls-summary">
        <span><strong>{inPort}</strong> in port</span>
        <span><strong>{calls.length - inPort}</strong> scheduled</span>
        <span className="port-calls-clock" data-timeline={view === 'timeline'}>
          {view === 'timeline' ? <>Observed <CallTime value={observedAt}/> · Port local time</> : 'Port local time'}
        </span>
      </div>
      <ToggleButtonGroup exclusive size="small" value={view} aria-label="Port calls view"
        onChange={(_, next: View | null) => { if (next) setView(next) }}>
        <ToggleButton value="table"><Table2 size={16} aria-hidden="true"/>Table</ToggleButton>
        <ToggleButton value="timeline"><GanttChart size={16} aria-hidden="true"/>Timeline</ToggleButton>
      </ToggleButtonGroup>
    </div>
    <div className="port-calls-content" key={view} role="region" aria-label={view === 'table' ? 'Port calls table' : 'Port calls timeline'} tabIndex={0}>
      {calls.length === 0 ? <p className="port-calls-empty">No current or scheduled port calls.</p>
        : view === 'table' ? <CallsTable calls={calls} onLocate={onLocate}/>
          : <CallsTimeline calls={calls} observedAt={observedAt} onLocate={onLocate}/>}
    </div>
  </>
}

function CallTime({ value }: { value: number }) {
  return <time dateTime={new Date(value).toISOString()}>{portDateTime.format(value)}</time>
}

function BerthLink({ call, onLocate }: { call: Row; onLocate: Locate }) {
  const berth = call.charger?.berth ?? call.chargerId
  return <Button size="small" className="port-calls-berth" startIcon={<LocateFixed size={15} aria-hidden="true"/>}
    aria-label={`Show berth for: ${call.vesselName} · ${berth}`} onClick={() => onLocate({ kind: 'charger', id: call.chargerId })}>
    {berth}
  </Button>
}

function CallsTable({ calls, onLocate }: CallsProps) {
  return <table className="port-calls-table" aria-label="Current and scheduled port calls">
    <thead>
      <tr>
        <th scope="col">Vessel</th>
        <th scope="col">Status</th>
        <th scope="col">Berth</th>
        <th scope="col" aria-sort="ascending">Arrival / <abbr title="Estimated arrival">ETA</abbr></th>
        <th scope="col"><abbr title="Estimated departure">ETD</abbr></th>
        <th scope="col">Peak (kW)</th>
        <th scope="col">Voltage</th>
        <th scope="col">Frequency</th>
      </tr>
    </thead>
    <tbody>
      {calls.map((call) => <tr key={call.id}>
        <th scope="row">
          <div className="port-calls-vessel">
            <Avatar variant="rounded" src={call.photo} alt="" slotProps={{ img: { loading: 'lazy' } }}>
              <Ship size={19} aria-hidden="true"/>
            </Avatar>
            <div><strong>{call.vesselName}</strong><small>IMO&nbsp;{call.imo ?? '—'}</small></div>
          </div>
        </th>
        <td><span className="port-calls-status" data-in-port={call.arrived}>{call.arrived ? 'In port' : 'Scheduled'}</span></td>
        <td>
          <BerthLink call={call} onLocate={onLocate}/>
          {call.charger && <small>{[call.charger.powerConnectId, call.chargerId].filter(Boolean).join(' / ')}</small>}
        </td>
        <td><CallTime value={call.arrivalAt}/></td>
        <td><CallTime value={call.departureAt}/></td>
        <td>{call.vesselPeakKw === undefined ? <abbr title="Unavailable">N/A</abbr> : readingNumber.format(call.vesselPeakKw)}</td>
        <td>{reading(call.voltageVolts, 'V')}</td>
        <td>{reading(call.frequencyHz, 'Hz')}</td>
      </tr>)}
    </tbody>
  </table>
}

function CallsTimeline({ calls, observedAt, onLocate }: CallsProps & { observedAt: number }) {
  const first = Math.min(observedAt, calls[0].arrivalAt)
  const last = calls.reduce((end, call) => Math.max(end, call.departureAt), observedAt)
  const targetStep = (last - first) / 5
  const step = tickSteps.find((interval) => interval >= targetStep) ?? Math.ceil(targetStep / day) * day
  const alignment = Math.max(minute, Math.floor(step / (6 * minute)) * minute)
  const start = Math.floor(first / alignment) * alignment
  const columns = Math.ceil((last - start) / step)
  const span = columns * step
  const position = (value: number) => `${(value - start) / span * 100}%`
  const ticks = Array.from({ length: columns }, (_, index) => start + index * step)

  return <div className="port-call-timeline" style={{
    '--timeline-step': `${100 / columns}%`,
    '--timeline-now': position(observedAt),
  } as CSSProperties}>
    <div className="timeline-row timeline-header">
      <div className="timeline-vessel">Vessel / berth</div>
      <div className="timeline-track timeline-ticks">
        {ticks.map((tick) => <CallTime key={tick} value={tick}/>)}
      </div>
    </div>
    <ul className="timeline-calls" role="list">
      {calls.map((call) => {
        const duration = Math.max(1, Math.round((call.departureAt - call.arrivalAt) / minute))
        const hours = Math.floor(duration / 60)
        const minutes = duration % 60
        const stay = [hours && `${hours}h`, minutes && `${minutes}m`].filter(Boolean).join(' ')
        return <li className="timeline-row" key={call.id}>
          <div className="timeline-vessel">
            <strong>{call.vesselName}</strong>
            <BerthLink call={call} onLocate={onLocate}/>
          </div>
          <div className="timeline-track" style={{
            '--call-start': position(call.arrivalAt),
            '--call-end': position(call.departureAt),
          } as CSSProperties}>
            <div className="timeline-caption">
              <span>{portDateTime.formatRange(call.arrivalAt, call.departureAt)}</span>
              <span> · {stay}</span>
            </div>
            <span className="timeline-bar" data-in-port={call.arrived} aria-hidden="true"/>
          </div>
        </li>
      })}
    </ul>
    <div className="timeline-row timeline-fill" aria-hidden="true">
      <div className="timeline-vessel"/>
      <div className="timeline-track"/>
    </div>
  </div>
}

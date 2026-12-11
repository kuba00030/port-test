import { Button, IconButton, LinearProgress } from '@mui/material'
import { Plug, Server, Ship, X } from 'lucide-react'
import { chargingInfrastructure, chargingLoadKw, chargingVesselsByCharger, type Charger, type Port, type Selection, type Vessel } from '../domain/port'

import { reading } from './operationsFormat'

const portDateTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Madrid', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
})

type Props = {
  port: Port
  selection: Selection
  onSelect: (selection: Selection | null) => void
}

export function PortDetails({ port, selection, onSelect }: Props) {
  if (selection.kind === 'ipc') {
    const board = chargingInfrastructure(port).boards.find(({ id }) => id === selection.id)
    if (!board) return null
    return <section className="popup-details" aria-label="Selected power distribution board">
      <div className="details-heading">
        <span className="details-icon"><Server size={21} aria-hidden="true"/></span>
        <div>
          <h2 translate="no">{board.id}</h2>
          <p>Power distribution board</p>
        </div>
        <IconButton size="small" aria-label="Close details" onClick={() => onSelect(null)}><X size={19} aria-hidden="true"/></IconButton>
      </div>
      <dl className="details-list">
        <div><dt>Current load</dt><dd>{reading(board.loadKw, 'kW')}</dd></div>
        <div><dt>Capacity</dt><dd>{reading(board.capacityKw, 'kW')}</dd></div>
        <div><dt>Connected chargers</dt><dd>{board.chargers.length}</dd></div>
      </dl>
    </section>
  }
  const selectedVessel = selection.kind === 'charger' ? undefined : port.vessels.find((item) => item.id === selection.id)
  const charger = port.chargers.find((item) => item.id === (selectedVessel?.chargerId ?? selection.id))
  if (!charger) return null
  const vessels = selectedVessel ? [selectedVessel] : chargingVesselsByCharger(port).get(charger.id) ?? []
  const occupied = vessels.length > 0

  const operations = port.operations
  const sessions = operations?.sessions.filter((session) => vessels.some(({ id }) => id === session.vesselId)) ?? []
  if (selection.kind === 'session') {
    if (!selectedVessel || !operations || !sessions[0]) return null
    return <SessionDetails vessel={selectedVessel} charger={charger} session={sessions[0]}
      observedAt={operations.observedAt} onClose={() => onSelect(null)}/>
  }
  return <section className="popup-details" aria-label="Selected item details">
    <div className="details-heading">
      <span className="details-icon">{selectedVessel ? <Ship size={21}/> : <Plug size={21} aria-hidden="true"/>}</span>
      <div>
        <h2>{selectedVessel?.name ?? charger.id}</h2>
        <p>{selectedVessel?.type ?? charger.berth}</p>
      </div>
      <IconButton size="small" aria-label="Close details" onClick={() => onSelect(null)}><X size={19}/></IconButton>
    </div>
    <div className={occupied ? 'status occupied' : 'status available'}>{occupied ? 'Charging' : 'Available'}</div>
    <dl className="details-list">
      <div><dt>Berth</dt><dd>{charger.berth}</dd></div>
      <div><dt>{occupied ? 'Charging power' : 'Maximum power'}</dt><dd>{occupied ? chargingLoadKw(vessels) : charger.capacityKw} kW</dd></div>
      {sessions.length > 0 && <div><dt>Energy delivered</dt><dd>{sessions.reduce((energy, session) => energy + session.deliveredEnergyKwh, 0)} kWh</dd></div>}
    </dl>
    {selectedVessel && <>
      <div className="battery-info"><span>Battery level</span><strong>{selectedVessel.batteryPercent}%</strong></div>
      <LinearProgress variant="determinate" value={selectedVessel.batteryPercent} aria-label="Battery level"/>
    </>}
    {selectedVessel
      ? <Button size="small" className="details-link" onClick={() => onSelect({ kind: 'charger', id: charger.id })}>Show charger {charger.id}</Button>
      : vessels.map((vessel) => <Button key={vessel.id} size="small" className="details-link"
        onClick={() => onSelect({ kind: 'vessel', id: vessel.id })}>Show vessel {vessel.name}</Button>)}
  </section>
}

type Session = NonNullable<Port['operations']>['sessions'][number]

function SessionDetails({ vessel, charger, session, observedAt, onClose }: {
  vessel: Vessel; charger: Charger; session: Session; observedAt: number; onClose: () => void
}) {
  const minutes = Math.floor((observedAt - session.startedAt) / 60_000)
  const duration = minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`
  return <section className="popup-details" aria-label={`Charging session: ${vessel.name}`}>
    <div className="details-heading">
      <span className="details-icon popup-vessel-photo">
        <Ship size={21} aria-hidden="true"/>
        {vessel.photoUrl && <img key={vessel.photoUrl} src={vessel.photoUrl} alt=""
          onError={(event) => { event.currentTarget.hidden = true }}/>}
      </span>
      <div>
        <h2>{vessel.name}</h2>
        <p>Charger {charger.id} · <span className="popup-session-socket">Socket {session.socketId ?? '—'}</span></p>
      </div>
      <IconButton size="small" aria-label="Close details" onClick={onClose}><X size={19}/></IconButton>
    </div>
    <dl className="details-list session-details-list">
      <div><dt>Flag</dt><dd className="popup-vessel-flag">
        {vessel.flag && <img key={vessel.flag.imageUrl} src={vessel.flag.imageUrl} alt=""
          onError={(event) => { event.currentTarget.hidden = true }}/>}
        {vessel.flag?.country ?? '—'}
      </dd></div>
      <div><dt>IMO</dt><dd>{vessel.imo ?? '—'}</dd></div>
      <div><dt>Duration</dt><dd>{duration}</dd></div>
      <div><dt>Estimated end<small>Port local time</small></dt><dd>
        <time dateTime={new Date(session.estimatedEndAt).toISOString()}>{portDateTime.format(session.estimatedEndAt)}</time>
      </dd></div>
    </dl>
  </section>
}

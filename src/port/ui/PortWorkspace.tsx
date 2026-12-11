import { useState } from 'react'
import { Alert, Button, IconButton, Menu, MenuItem, TextField, Tooltip } from '@mui/material'
import { ArrowLeft, ChevronRight, Layers3, Plug, Server, Ship } from 'lucide-react'
import { sectionLink, type Section } from '../../app/navigation'
import { chargerTelemetryFor } from '../domain/operations'
import { chargerIsVisible, chargingVesselsByCharger, selectionMarker, type MapFilter, type Port, type Selection } from '../domain/port'
import { usePort } from '../hooks/usePort'
import { PortMap } from './PortMap'
import { OperationsDock } from './OperationsDock'
import { PortCallsPage } from './PortCallsPage'
import { ChargerReadings } from './ChargerTelemetry'

const filters = [
  { value: 'all', label: 'All objects' },
  { value: 'vessels', label: 'Vessels only' },
  { value: 'available', label: 'Available chargers' },
  { value: 'charging', label: 'Charging in progress' },
] as const
const titles = { overview: 'Port overview', 'port-calls': 'Port calls', electrical: 'Electrical data' }

type Props = { section: Section; chargerId?: string; onNavigate: (section: Section, chargerId?: string) => void }

export function PortWorkspace({ section, chargerId, onNavigate }: Props) {
  const { data: port, isError, isPending, refetch } = usePort()
  const [filter, setFilter] = useState<MapFilter>('all')
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const [{ selection, centerOnSelection }, setMapSelection] = useState<{
    selection: Selection | null
    centerOnSelection: boolean
  }>({ selection: null, centerOnSelection: false })
  const filterLabel = filters.find((item) => item.value === filter)?.label
  const occupiedChargers = port ? chargingVesselsByCharger(port).size : 0
  const mappedIpcs = port?.powerConnects?.filter(({ position }) => position).length ?? 0
  const isOverview = section === 'overview'
  const isPortCalls = section === 'port-calls'

  function select(selection: Selection | null, centerOnSelection = false) {
    setMapSelection({ selection, centerOnSelection })
    if (!selection) return
    const marker = port && selectionMarker(port, selection)
    const hidden = marker?.kind === 'ipc' ? filter !== 'all'
      : marker?.kind === 'vessel' ? filter === 'available'
      : port && marker && !chargerIsVisible(filter, chargingVesselsByCharger(port).has(marker.id))
    if (hidden) setFilter('all')
    onNavigate('overview')
  }

  function locate(selection: Selection, centerOnSelection = false) {
    setFilter('all')
    select(selection, centerOnSelection)
  }

  return <main className="workspace">
    <header className="topbar">
      <div className="breadcrumbs">
        <span className="crumb-category">Operations</span>
        <ChevronRight size={14} className="crumb-category"/>
        <h1>{titles[section]}</h1>
      </div>
      <span className="demo-label"><span/>Simulated data</span>
    </header>
    <div hidden={!isOverview} className="map-stage">
      {port && <PortMap port={port} filter={filter} selection={isOverview ? selection : null}
        centerOnSelection={centerOnSelection} onSelect={select}
        renderToolbar={(mapControls) => <OperationsDock port={port} onLocate={locate} active={isOverview} mapControls={<>
          <Tooltip title={filter === 'all' ? 'Layers' : `Layers · ${filterLabel}`} placement="top">
            <IconButton className="toolbar-layers" aria-label="Layers" aria-description={filterLabel}
              aria-controls={menu ? 'map-layers' : undefined} aria-haspopup="menu" aria-expanded={Boolean(menu)}
              data-filtered={filter !== 'all'} onClick={(event) => setMenu(event.currentTarget)}>
              <Layers3 size={18} aria-hidden="true"/>
            </IconButton>
          </Tooltip>
          {mapControls}
        </>}/>}/>}
      {isError && <Alert severity="error" className="map-error" action={<Button onClick={() => refetch()}>Try again</Button>}>Could not load port data.</Alert>}
      <Menu id="map-layers" anchorEl={menu} open={isOverview && Boolean(menu)} onClose={() => setMenu(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }} transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        {filters.map((item) => <MenuItem key={item.value} selected={filter === item.value} onClick={() => {
          setFilter(item.value)
          select(null)
          setMenu(null)
        }}>{item.label}</MenuItem>)}
      </Menu>
      {port && <aside className="legend" aria-label="Map legend">
        <span><i className="legend-dot free"><Plug size={11} aria-hidden="true"/></i> Available <b>{port.chargers.length - occupiedChargers}</b></span>
        <span><i className="legend-dot charging"><Plug size={11} aria-hidden="true"/></i> Charging <b>{occupiedChargers}</b></span>
        <span><i className="legend-ship"><Ship size={15} aria-hidden="true"/></i> Vessels <b>{port.vessels.length}</b></span>
        {mappedIpcs > 0 && <span><i className="legend-ipc"><Server size={11} aria-hidden="true"/></i> IPC <b>{mappedIpcs}</b></span>}
      </aside>}
    </div>
    {!isOverview && <section className={isPortCalls ? 'port-calls-page' : 'operations-page'} aria-label={titles[section]}>
      {!isPortCalls && <Button href={sectionLink('overview')} startIcon={<ArrowLeft size={16}/>}>Back to overview</Button>}
      {isError && <Alert severity="error" action={<Button onClick={() => refetch()}>Try again</Button>}>Could not load port data.</Alert>}
      {isPortCalls && isPending && <p className="port-calls-empty" role="status">Loading port calls…</p>}
      {port && (isPortCalls ? <PortCallsPage port={port} onLocate={locate}/>
        : <ElectricalPage port={port} chargerId={chargerId} onSelect={(id) => onNavigate('electrical', id)}/>)}
    </section>}
  </main>
}

function ElectricalPage({ port, chargerId, onSelect }: { port: Port; chargerId?: string; onSelect: (id: string) => void }) {
  const charger = port.chargers.find(({ id }) => id === chargerId) ?? port.chargers[0]
  if (!charger) return <p>No chargers available.</p>

  return <>
    <TextField select label="Charger" size="small" className="operations-page-charger" value={charger.id}
      onChange={(event) => onSelect(event.target.value)}>
      {port.chargers.map(({ id, berth }) => <MenuItem key={id} value={id}>{id} · {berth}</MenuItem>)}
    </TextField>
    <div className="operations-page-data">
      <ChargerReadings key={charger.id} chargerId={charger.id} telemetry={chargerTelemetryFor(port.operations, charger.id)} standalone/>
    </div>
  </>
}


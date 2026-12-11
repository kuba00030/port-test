import { IconButton, ListItemButton, Tooltip } from '@mui/material'
import type { Section } from './navigation'
import {
  Anchor, Building2, CalendarDays, ChartNoAxesColumn, ChevronLeft, ChevronRight,
  ClipboardCheck, FileText, LayoutDashboard, Package, Settings,
} from 'lucide-react'

const groups = [
  { title: 'Operations', items: [
    { label: 'Overview', icon: LayoutDashboard, section: 'overview' },
    { label: 'Port calls', icon: Anchor, section: 'port-calls' },
    { label: 'Assets', icon: Package },
  ] },
  { title: 'Administration', items: [
    { label: 'Invoices', icon: FileText },
    { label: 'Tasks', icon: ClipboardCheck },
    { label: 'Reports', icon: ChartNoAxesColumn },
    { label: 'Organisations', icon: Building2 },
    { label: 'Customers', icon: CalendarDays },
  ] },
  { title: 'Configuration', items: [{ label: 'Settings', icon: Settings }] },
] as const

type Props = {
  section: Section
  collapsed: boolean
  onToggle: () => void
  onNavigate: (section: Section) => void
}

export function Sidebar({ section, collapsed, onToggle, onNavigate }: Props) {
  return <aside className="sidebar">
    <div className="brand-row">
      <button className="brand" aria-label="Port Vibe overview" onClick={() => onNavigate('overview')}>
        <span className="brand-icon"><Anchor size={20} strokeWidth={2.2}/></span>
        <span className="brand-name">Port Vibe</span>
      </button>
      <Tooltip title={collapsed ? 'Expand menu' : 'Collapse menu'}>
        <IconButton size="small" className="sidebar-toggle" aria-label={collapsed ? 'Expand menu' : 'Collapse menu'} onClick={onToggle}>
          {collapsed ? <ChevronRight size={17}/> : <ChevronLeft size={17}/>}
        </IconButton>
      </Tooltip>
    </div>
    <nav aria-label="Main navigation">
      {groups.map((group) => <div className="nav-group" key={group.title}>
        <p className="nav-group-title">{group.title}</p>
        {group.items.map((item) => {
          const destination = 'section' in item ? item.section : undefined
          const active = destination === section
          const Icon = item.icon
          return <Tooltip key={item.label} placement="right" title={destination ? item.label : `${item.label} · Unavailable in demo`}>
            <span className="nav-hit">
              <ListItemButton component="button" className="nav-item" selected={active} disabled={!destination}
                aria-label={item.label} aria-current={active ? 'page' : undefined}
                onClick={destination ? () => onNavigate(destination) : undefined}>
                <Icon size={17} strokeWidth={1.8}/><span className="nav-label">{item.label}</span>
              </ListItemButton>
            </span>
          </Tooltip>
        })}
      </div>)}
    </nav>
    <div className="sidebar-footer"><span></span><span className="nav-label">Demo environment</span></div>
  </aside>
}

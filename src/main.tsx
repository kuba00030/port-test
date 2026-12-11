import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '@fontsource-variable/dm-sans'
import { Sidebar } from './app/Sidebar'
import { readDestination, sectionLink } from './app/navigation'
import { palette } from './app/palette'
import { PortWorkspace } from './port/ui/PortWorkspace'
import './app/styles.css'

const queryClient = new QueryClient()
const theme = createTheme({
  typography: {
    fontFamily: '"DM Sans Variable", system-ui, sans-serif',
    fontWeightRegular: 450,
    fontWeightMedium: 600,
    button: { textTransform: 'none', fontWeight: 700 },
  },
  palette: {
    primary: { main: palette.iceDark },
    text: { primary: palette.navy, secondary: palette.muted },
    background: { default: palette.iceLight, paper: palette.surface },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        ':root': {
          '--navy': palette.navy,
          '--nav-text': palette.navyText,
          '--neon-green': palette.neonGreen,
          '--neon-pink': palette.neonPink,
          '--surface': palette.surface,
          '--muted': palette.muted,
          '--ice': palette.ice,
          '--ice-light': palette.iceLight,
          '--ice-dark': palette.iceDark,
          '--copper-dark': palette.copperDark,
          '--copper-light': palette.copperLight,
          '--map-water': palette.water,
        },
      },
    },
  },
  shape: { borderRadius: 9 },
})

function App() {
  const [destination, setDestination] = useState(readDestination)
  useEffect(() => {
    const sync = () => setDestination(readDestination())
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 760px)').matches)
  return <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
    <Sidebar section={destination.section} collapsed={collapsed} onNavigate={navigate} onToggle={() => setCollapsed((value) => !value)}/>
    <PortWorkspace {...destination} onNavigate={navigate}/>
  </div>
}

function navigate(section: Parameters<typeof sectionLink>[0], chargerId?: string) {
  if (readDestination().section === 'overview' && section === 'overview') return
  window.location.hash = sectionLink(section, chargerId)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <QueryClientProvider client={queryClient}><App /></QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
)

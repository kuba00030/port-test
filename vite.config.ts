import { defineConfig, normalizePath } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  resolve: {
    dedupe: ['react', 'react-dom', '@emotion/react', '@emotion/styled'],
  },
  optimizeDeps: {
    // Include the lazy forecast at startup so opening it does not re-optimize shared React dependencies.
    include: ['@mui/x-charts/ChartsTooltip', '@mui/x-charts/hooks', '@mui/x-charts/LineChart'],
  },
  plugins: [
    react(),
    {
      name: 'reload-port-demo-data',
      apply: 'serve',
      hotUpdate({ file, modules, timestamp }) {
        const demoDataDirectory = `${normalizePath(this.environment.config.root)}/src/port/mocks/`
        if (this.environment.name !== 'client' || !normalizePath(file).startsWith(demoDataDirectory)) return

        const invalidated = new Set<(typeof modules)[number]>()
        for (const module of modules) {
          this.environment.moduleGraph.invalidateModule(module, invalidated, timestamp, true)
        }
        // A React-only refresh preserves the indefinitely cached port snapshot.
        this.environment.hot.send({ type: 'full-reload' })
        return []
      },
    },
  ],
})

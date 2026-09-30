import { defineConfig, Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import fs from 'fs'

const exportPlugin = (): Plugin => ({
  name: 'db-export-server',
  configureServer(server) {
    server.middlewares.use('/api/save-export', (req, res) => {
      let body = ''
      req.on('data', chunk => { body += chunk })
      req.on('end', () => {
        fs.writeFileSync(path.resolve(__dirname, 'raw-db-dump.json'), body)
        res.statusCode = 200
        res.end(JSON.stringify({ status: 'ok' }))
      })
    })
  }
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), exportPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname || '.', './src'),
    },
  },
  // @ts-ignore vitest config block
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
})

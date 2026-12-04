import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Writes .br and .gz beside every text file, so the server never compresses on request. */
const precompress = (): Plugin => ({
  name: 'precompress',
  apply: 'build',
  closeBundle() {
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name)
        if (e.isDirectory()) walk(p)
        else if (/.(js|mjs|css|html|svg)$/.test(e.name)) {
          const raw = readFileSync(p)
          writeFileSync(p + '.br', brotliCompressSync(raw))
          writeFileSync(p + '.gz', gzipSync(raw, { level: 9 }))
        }
      }
    }
    walk(join(import.meta.dirname, 'dist'))
  },
})

export default defineConfig({
  plugins: [react(), precompress()],
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8787' } },
  build: { target: 'es2022', chunkSizeWarningLimit: 600 },
})

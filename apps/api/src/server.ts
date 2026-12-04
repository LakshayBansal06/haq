import { fileURLToPath } from 'node:url'
import { buildApp } from './app.ts'
import { openStore } from './store.ts'

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const store = openStore(process.env['HAQ_DB'] ?? at('../../../haq.db'))
const KEEP_DAYS = 180
store.purgeOlderThan(KEEP_DAYS)
setInterval(() => store.purgeOlderThan(KEEP_DAYS), 86_400_000).unref()

const app = await buildApp({ store, webDir: at('../../web/dist'), benchFile: at('../../../bench/results.json'), logger: true })
await app.listen({ port: Number(process.env['PORT'] ?? 8787), host: process.env['HOST'] ?? '127.0.0.1' })

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.once(sig, () => void app.close().then(() => { store.close(); process.exit(0) }))
}

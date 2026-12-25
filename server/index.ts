import { existsSync } from 'node:fs'
import { createApp } from './app.ts'
import { defaultDbPath } from './store.ts'

process.umask(0o077)
const { HOST = '127.0.0.1', PORT = '3000', APP_ORIGIN, TRUSTED_PROXY } = process.env
if (!APP_ORIGIN && !['127.0.0.1', '::1', 'localhost'].includes(HOST)) {
  throw new Error('Set APP_ORIGIN to your HTTPS origin before binding beyond loopback.')
}
if (!existsSync('dist/index.html')) throw new Error('Run npm run build before starting the server.')
const app = createApp({ dbPath: defaultDbPath, origin: APP_ORIGIN, trustedProxy: TRUSTED_PROXY })
const server = app.listen(Number(PORT), HOST, () => {
  console.log(
    'StoryBridge hiring site running at',
    APP_ORIGIN || `http://${HOST === '::1' ? '[::1]' : HOST}:${PORT}`,
  )
})
server.requestTimeout = 60_000
server.headersTimeout = 15_000
function shutdown() {
  server.close(() => app.closeDb())
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)

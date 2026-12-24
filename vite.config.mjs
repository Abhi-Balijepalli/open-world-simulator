import { createReadStream, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// Optional user-supplied character pack. Never part of Vite's import graph,
// public directory or production output. Serve only to this local game.
const pack = fileURLToPath(new URL('./.tools/local-suits/DeltaPilot.glb', import.meta.url))
const route = '/__local/DeltaPilot.glb'
export default defineConfig({
  // Share a single Three core across dynamically loaded renderer entry points.
  optimizeDeps: { include: ['three', 'three/webgpu', 'three/tsl'] },
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.tools/local-suits/**'] },
  },
  plugins: [
    {
      name: 'local-character-pack',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url !== route) return next()
          const peer = req.socket.remoteAddress
          const same = req.headers['sec-fetch-site'] === 'same-origin'
          if (
            !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(peer) ||
            !same ||
            req.method !== 'GET' ||
            !existsSync(pack)
          ) {
            res.statusCode = 404
            return res.end()
          }
          res.setHeader('Content-Type', 'model/gltf-binary')
          res.setHeader('Cache-Control', 'private, no-store')
          res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
          createReadStream(pack)
            .on('error', () => res.destroy())
            .pipe(res)
        })
      },
      transformIndexHtml() {
        if (existsSync(pack))
          return [{ tag: 'meta', attrs: { name: 'local-suit', content: route } }]
      },
    },
  ],
})

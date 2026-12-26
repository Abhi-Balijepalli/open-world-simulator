import { createReadStream, existsSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// Optional personal pilot and opening media. Never part of Vite's import graph,
// public directory or production output. Serve only to this local game.
const localFiles = [
  ['local-suit', 'DeltaPilot.glb', 'model/gltf-binary'],
  ['local-greeting', 'welcome-home.mp3', 'audio/mpeg'],
  ['local-intro', 'intro.mp3', 'audio/mpeg'],
  ['local-score', 'inbound.mp3', 'audio/mpeg'],
  ['local-flight', 'flight.webm', 'video/webm'],
].map(([name, file, type]) => ({
  name,
  type,
  route: '/__local/' + file,
  path: fileURLToPath(new URL('./.tools/local-suits/' + file, import.meta.url)),
}))
export default defineConfig({
  // Vite discovers the MBTiles worker only after the first file selection.
  // Prebundle its dependencies so that import doesn't reload all open games
  // and discard the selected File. The browser still loads the worker on demand.
  optimizeDeps: {
    include: [
      'three',
      'three/webgpu',
      'three/tsl',
      'wa-sqlite',
      'wa-sqlite/src/VFS.js',
      'wa-sqlite/dist/wa-sqlite.mjs',
      '@mapbox/vector-tile',
      'pbf',
    ],
  },
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.tools/local-suits/**'] },
  },
  plugins: [
    {
      name: 'local-character-pack',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const entry = localFiles.find(({ route }) => route === req.url)
          if (!entry) return next()
          const peer = req.socket.remoteAddress
          const same = req.headers['sec-fetch-site'] === 'same-origin'
          if (
            !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(peer) ||
            !same ||
            req.method !== 'GET' ||
            !existsSync(entry.path)
          ) {
            res.statusCode = 404
            return res.end()
          }
          res.setHeader('Content-Type', entry.type)
          res.setHeader('Content-Length', statSync(entry.path).size)
          res.setHeader('Cache-Control', 'private, no-store')
          res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
          createReadStream(entry.path)
            .on('error', () => res.destroy())
            .pipe(res)
        })
      },
      transformIndexHtml() {
        return localFiles
          .filter(({ path }) => existsSync(path))
          .map(({ name, route }) => ({ tag: 'meta', attrs: { name, content: route } }))
      },
    },
  ],
})

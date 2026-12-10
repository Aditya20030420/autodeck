import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { SYNC_URL } from './src/sync.js'

// Inject a Content-Security-Policy into the built HTML only (kept out of dev so
// Vite's HMR, which needs eval + websockets, keeps working).
// The page may talk to itself and to the sync server (src/sync.js) and nothing else.
const syncOrigin = SYNC_URL ? `${new URL(SYNC_URL).origin} ${new URL(SYNC_URL).origin.replace(/^http/, 'ws')}` : ''  // https:// for reading and saving, wss:// for the live connection
const csp = `default-src 'self'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' ${syncOrigin}; base-uri 'none'; object-src 'none'`
const cspPlugin = {
  name: 'inject-csp',
  apply: 'build',
  transformIndexHtml(html) {
    return html.replace('</head>', `  <meta http-equiv="Content-Security-Policy" content="${csp}" />\n</head>`)
  },
}

const { version } = JSON.parse(readFileSync('./package.json', 'utf8'))

export default defineConfig({
  // Relative base so the build works from any path (e.g. GitHub Pages /autodeck/).
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [react(), tailwindcss(), cspPlugin],
})

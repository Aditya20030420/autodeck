// The built app's security rule must let the page reach the sync server, or sync fails with "Failed to fetch" in the installed apps.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
test('the build allows connecting to the sync server', () => {
  const cfg = readFileSync('vite.config.js', 'utf8')
  assert.match(cfg, /import \{ SYNC_URL \} from '\.\/src\/sync\.js'/)
  assert.match(cfg, /connect-src 'self' \$\{syncOrigin\}/)
})

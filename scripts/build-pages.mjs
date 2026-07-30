/**
 * Repackages the Workers build into a Cloudflare Pages "advanced mode" bundle.
 *
 * The Vite build emits a Worker (dist/server) plus static assets (dist/client).
 * Pages does not read wrangler's assets config, so we lay the output out as:
 *
 *   dist/pages/                 static assets, served by env.ASSETS
 *   dist/pages/_worker.js/
 *     index.js                  routing shim (this file writes it)
 *     ssr.js + assets/*.js      the SSR worker, imported by the shim
 *
 * In advanced mode the Worker receives every request, so the shim has to hand
 * static paths back to env.ASSETS explicitly or nothing gets served.
 */
import { cp, mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(root, 'dist/pages')
const worker = resolve(out, '_worker.js')

await rm(out, { recursive: true, force: true })
await mkdir(worker, { recursive: true })

// Static assets.
await cp(resolve(root, 'dist/client'), out, { recursive: true })

// Workers-only marker, meaningless to Pages.
await rm(resolve(out, '.assetsignore'), { force: true })

// SSR worker + its chunks. Skip wrangler/vite metadata, which Pages ignores.
await cp(resolve(root, 'dist/server/index.js'), resolve(worker, 'ssr.js'))
await cp(resolve(root, 'dist/server/assets'), resolve(worker, 'assets'), {
  recursive: true,
})

await writeFile(
  resolve(worker, 'index.js'),
  `import ssr from './ssr.js'

/** Static files live at /assets/* or carry an extension (e.g. /favicon.svg). */
function isAsset(pathname) {
  return pathname.startsWith('/assets/') || /\\.[a-z0-9]+$/i.test(pathname)
}

export default {
  fetch(request, env, ctx) {
    const { pathname } = new URL(request.url)
    if (isAsset(pathname)) return env.ASSETS.fetch(request)
    return ssr.fetch(request, env, ctx)
  },
}
`,
)

console.log('pages bundle ready at dist/pages')

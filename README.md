# Obliq

A browser-based 3D video editor that turns flat screen recordings into angled,
animated product videos. Runs entirely on the client: media never leaves the
browser, and the final MP4/WebM is encoded locally via WebCodecs.

Built on WebGPU (with an automatic WebGL2 fallback), three.js TSL, TanStack
Start, and Cloudflare Workers.

## Features

- **60 camera animations** across six categories: close-ups, reveals, pans,
  orbits, punches and statics. Hover any thumbnail to preview the motion.
- **WebGPU renderer** using three.js node materials, falling back to WebGL2
  automatically when WebGPU is unavailable.
- **Post-processing chain**: tone/colour, depth of field, vignette, film grain
  and chromatic aberration, all composited in TSL.
- **Scene design**: rounded frame with adjustable border, mock browser chrome,
  procedural gradient backgrounds, drop shadows, reflections and camera shake.
- **Timeline** with drag, resize, split, scrubbing and keyboard shortcuts.
- **Music track** with beat detection and snap-shots-to-beat.
- **Export** to MP4 or WebM (via `mediabunny`/WebCodecs) or a still PNG/JPG, at
  up to 4K.

No accounts, no uploads, no backend processing.

## Live

- Workers (recommended): https://obliq.anaskhaaan-28.workers.dev
- Pages: https://obliq-5ii.pages.dev

## Getting started

```sh
npm install
npm run dev
```

Then open http://localhost:3000.

## Build and deploy

```sh
npm run build          # emits dist/client and dist/server
npm run deploy         # publishes to Cloudflare Workers
```

The primary target is Cloudflare Workers with static assets, which is what
`wrangler.jsonc` configures.

A Cloudflare Pages deployment is also supported:

```sh
npm run deploy:pages
```

Pages has no notion of wrangler's assets config, so `scripts/build-pages.mjs`
repackages the build into Pages [advanced mode](https://developers.cloudflare.com/pages/functions/advanced-mode/):
static files at the root, and the SSR Worker under `_worker.js/` behind a shim
that hands asset paths back to `env.ASSETS`. The Pages project needs the
`nodejs_compat` flag, which is set at project creation.

Note that `wrangler pages dev` cannot run this bundle locally: it injects a
`wrangler:modules-watch` import that the `_worker.js` directory format rejects.
Use `npm run dev` for local work.

## Notes on assets

The renderer ships with zero binary assets. Backgrounds, environment maps,
browser chrome and placeholder media are all painted procedurally to canvas at
runtime, which keeps the bundle small and avoids shipping HDR/webp files.

## Browser support

WebGPU is used when available. Export requires `VideoEncoder` (WebCodecs),
which is available in current Chromium and Safari. Firefox can preview and
export stills, but video export depends on its WebCodecs rollout.

## Licence

MIT

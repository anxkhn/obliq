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

## Getting started

```sh
npm install
npm run dev
```

Then open http://localhost:3000.

## Build and deploy

```sh
npm run build      # emits dist/client and dist/server
npm run deploy     # publishes to Cloudflare Workers
```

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

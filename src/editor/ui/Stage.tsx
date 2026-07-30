import { useEffect, useRef } from 'react'
import { Engine } from '../engine/Engine'
import {
  mediaAt,
  projectDuration,
  useStore,
  type Project,
} from '../store'
import { allLoaded, getLoaded } from '../media'
import { getMusicElement } from '../audio'

let engineInstance: Engine | null = null
export const getEngine = () => engineInstance

/** Max device pixel ratio used for the interactive preview. */
const MAX_DPR = 2

export function Stage() {
  const holder = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const failed = useRef(false)

  const canvasW = useStore((s) => s.project.canvas.width)
  const canvasH = useStore((s) => s.project.canvas.height)
  const setGpuBackend = useStore((s) => s.setGpuBackend)
  const notify = useStore((s) => s.notify)

  useEffect(() => {
    const canvas = canvasRef.current
    const box = holder.current
    if (!canvas || !box) return

    let raf = 0
    let disposed = false
    let last = performance.now()
    const engine = new Engine()

    const resize = () => {
      if (disposed || !engineInstance) return
      const { project } = useStore.getState()
      const aspect = project.canvas.width / project.canvas.height
      const bw = box.clientWidth
      const bh = box.clientHeight
      if (bw < 8 || bh < 8) return
      let w = bw
      let h = w / aspect
      if (h > bh) {
        h = bh
        w = h * aspect
      }
      w = Math.max(16, Math.floor(w))
      h = Math.max(16, Math.floor(h))
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1)
      engine.setSize(w, h, dpr)
    }

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (disposed) return

      // An export owns the renderer while it runs; drawing here would
      // clobber the frame it is capturing.
      if (engine.locked) {
        last = now
        return
      }

      const st = useStore.getState()
      const p = st.project
      const dur = projectDuration(p)
      const dt = Math.min(64, now - last)
      last = now

      if (st.isPlaying) {
        if (dur <= 0) {
          st.setPlaying(false)
        } else {
          const next = st.currentTime + dt
          if (next >= dur) {
            st.seek(dur)
            st.setPlaying(false)
          } else {
            st.seek(next)
          }
        }
      }

      const time = useStore.getState().currentTime
      syncMedia(engine, p, time, useStore.getState().isPlaying)
      syncMusic(p, time, useStore.getState().isPlaying)

      try {
        engine.apply(p)
        engine.renderFrame(p, time)
      } catch (err) {
        if (!failed.current) {
          failed.current = true
          console.error('[obliq] render failed', err)
          notify('Rendering failed on this device.', 'error')
        }
      }
    }

    engine
      .init(canvas)
      .then((backend) => {
        if (disposed) {
          engine.dispose()
          return
        }
        engineInstance = engine
        setGpuBackend(backend)
        resize()
        raf = requestAnimationFrame(loop)
      })
      .catch((err) => {
        console.error('[obliq] engine init failed', err)
        notify('Your browser could not start the 3D renderer.', 'error')
      })

    const ro = new ResizeObserver(resize)
    ro.observe(box)
    window.addEventListener('resize', resize)

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('resize', resize)
      engineInstance = null
      engine.dispose()
    }
  }, [notify, setGpuBackend])

  // Re-fit whenever the output resolution changes.
  useEffect(() => {
    const box = holder.current
    const canvas = canvasRef.current
    const engine = engineInstance
    if (!box || !canvas || !engine) return
    const aspect = canvasW / canvasH
    let w = box.clientWidth
    let h = w / aspect
    if (h > box.clientHeight) {
      h = box.clientHeight
      w = h * aspect
    }
    w = Math.max(16, Math.floor(w))
    h = Math.max(16, Math.floor(h))
    canvas.style.width = `${w}px`
    canvas.style.height = `${h}px`
    engine.setSize(w, h, Math.min(MAX_DPR, window.devicePixelRatio || 1))
  }, [canvasW, canvasH])

  return (
    <div
      ref={holder}
      className="relative flex min-h-0 flex-1 items-center justify-center p-6"
    >
      <canvas
        ref={canvasRef}
        data-testid="stage-canvas"
        className="rounded-lg shadow-2xl shadow-black/60"
      />
    </div>
  )
}

/* -------------------------------------------------------------------------- */

function syncMedia(
  engine: Engine,
  p: Project,
  timeMs: number,
  playing: boolean,
) {
  const at = mediaAt(p, timeMs)

  for (const m of allLoaded()) {
    if (
      m.element instanceof HTMLVideoElement &&
      m.clip.uid !== at?.clip.uid &&
      !m.element.paused
    ) {
      m.element.pause()
    }
  }

  if (!at) {
    engine.setActiveMedia(null)
    return
  }

  const loaded = getLoaded(at.clip.uid)
  if (!loaded) {
    engine.setActiveMedia(null)
    return
  }

  engine.setActiveMedia({
    uid: at.clip.uid,
    kind: at.clip.kind,
    aspect: loaded.aspect,
    element: loaded.element,
  })

  if (!(loaded.element instanceof HTMLVideoElement)) return
  const v = loaded.element
  const target = (at.clip.trimStart + at.local) / 1000

  if (playing) {
    if (v.paused) {
      v.currentTime = clampTime(v, target)
      void v.play().catch(() => {})
    } else if (Math.abs(v.currentTime - target) > 0.25) {
      v.currentTime = clampTime(v, target)
    }
  } else {
    if (!v.paused) v.pause()
    if (Math.abs(v.currentTime - target) > 0.02) {
      v.currentTime = clampTime(v, target)
    }
  }
}

function clampTime(v: HTMLVideoElement, t: number) {
  const d = isFinite(v.duration) ? v.duration : t + 1
  return Math.max(0, Math.min(t, Math.max(0, d - 0.02)))
}

function syncMusic(p: Project, timeMs: number, playing: boolean) {
  const el = getMusicElement()
  if (!el || !p.music) {
    if (el && !el.paused) el.pause()
    return
  }
  el.volume = Math.max(0, Math.min(1, p.music.volume / 100))
  const target = Math.max(0, (timeMs - p.music.offset) / 1000)
  const within = target >= 0 && target < (el.duration || Infinity)

  if (playing && within) {
    if (el.paused) {
      el.currentTime = target
      void el.play().catch(() => {})
    } else if (Math.abs(el.currentTime - target) > 0.3) {
      el.currentTime = target
    }
  } else {
    if (!el.paused) el.pause()
    if (within && Math.abs(el.currentTime - target) > 0.05) {
      el.currentTime = target
    }
  }
}

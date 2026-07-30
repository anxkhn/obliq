import { useCallback, useEffect, useRef, useState } from 'react'
import {
  mediaTrackDuration,
  projectDuration,
  shotTrackDuration,
  useStore,
} from '../store'
import { ALL_PRESETS } from '../presets'
import {
  IconPause,
  IconPlay,
  IconScissors,
  IconSkipBack,
  IconSkipForward,
  IconZoomIn,
  IconZoomOut,
} from './icons'

const BASE_PPS = 70 // pixels per second at zoom 1
const TRACK_H = 52
const GUTTER = 96

export function formatTime(ms: number) {
  const total = Math.max(0, ms) / 1000
  const m = Math.floor(total / 60)
  const s = Math.floor(total % 60)
  const d = Math.floor((total * 10) % 10)
  return `${m}:${String(s).padStart(2, '0')}.${d}`
}

export function Timeline() {
  const project = useStore((s) => s.project)
  const zoom = useStore((s) => s.zoom)
  const setZoom = useStore((s) => s.setZoom)
  const currentTime = useStore((s) => s.currentTime)
  const isPlaying = useStore((s) => s.isPlaying)
  const setPlaying = useStore((s) => s.setPlaying)
  const seek = useStore((s) => s.seek)
  const selection = useStore((s) => s.selection)
  const select = useStore((s) => s.select)
  const addShot = useStore((s) => s.addShot)
  const moveShot = useStore((s) => s.moveShot)
  const updateShot = useStore((s) => s.updateShot)
  const moveMedia = useStore((s) => s.moveMedia)
  const updateMedia = useStore((s) => s.updateMedia)
  const splitAtPlayhead = useStore((s) => s.splitAtPlayhead)

  const scroller = useRef<HTMLDivElement>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)

  const pps = BASE_PPS * zoom
  const duration = projectDuration(project)
  const shotsDur = shotTrackDuration(project)
  const mediaDur = mediaTrackDuration(project)
  const contentW = Math.max(
    (duration / 1000) * pps + 240,
    (scroller.current?.clientWidth ?? 800) - GUTTER,
  )

  const toX = (ms: number) => (ms / 1000) * pps
  const toMs = useCallback((x: number) => (x / pps) * 1000, [pps])

  /* ---- playhead scrubbing ---- */
  const scrubFrom = (clientX: number) => {
    const el = scroller.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const x = clientX - rect.left + el.scrollLeft - GUTTER
    seek(Math.max(0, Math.min(duration, toMs(x))))
  }

  const startScrub = (e: React.PointerEvent) => {
    setPlaying(false)
    scrubFrom(e.clientX)
    const move = (ev: PointerEvent) => scrubFrom(ev.clientX)
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  /* ---- keyboard ---- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.isContentEditable)
      ) {
        return
      }
      const st = useStore.getState()
      if (e.code === 'Space') {
        e.preventDefault()
        if (projectDuration(st.project) > 0) st.setPlaying(!st.isPlaying)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        st.setPlaying(false)
        st.seek(Math.max(0, st.currentTime - (e.shiftKey ? 1000 : 100)))
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        st.setPlaying(false)
        st.seek(
          Math.min(
            projectDuration(st.project),
            st.currentTime + (e.shiftKey ? 1000 : 100),
          ),
        )
      } else if (e.key === 'Home') {
        st.seek(0)
      } else if (e.key === 'End') {
        st.seek(projectDuration(st.project))
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && st.selection) {
        e.preventDefault()
        if (st.selection.type === 'shot') st.removeShot(st.selection.uid)
        else st.removeMedia(st.selection.uid)
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) st.redo()
        else st.undo()
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        if (st.selection?.type === 'shot') st.duplicateShot(st.selection.uid)
      } else if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) {
        st.splitAtPlayhead()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  /* ---- clip dragging ---- */
  const dragClip = (
    e: React.PointerEvent,
    track: 'shot' | 'media',
    uid: string,
    index: number,
  ) => {
    e.stopPropagation()
    select({ type: track, uid })
    setPlaying(false)

    const startX = e.clientX
    const items = track === 'shot' ? project.shots : project.media
    let moved = false

    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      if (!moved && Math.abs(dx) < 5) return
      moved = true
      const deltaMs = toMs(dx)
      // Work out how many neighbours we've crossed.
      let target = index
      let acc = 0
      const times = items.map((i) =>
        'duration' in i ? (i as { duration: number }).duration : 0,
      )
      const centre = times.slice(0, index).reduce((a, b) => a + b, 0) + deltaMs
      acc = 0
      for (let i = 0; i < times.length; i++) {
        if (centre < acc + times[i] / 2) {
          target = i
          break
        }
        acc += times[i]
        target = i
      }
      if (target !== index) {
        if (track === 'shot') moveShot(uid, target)
        else moveMedia(uid, target)
      }
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  /* ---- clip resizing ---- */
  const resizeClip = (
    e: React.PointerEvent,
    track: 'shot' | 'media',
    uid: string,
    startDuration: number,
  ) => {
    e.stopPropagation()
    e.preventDefault()
    setPlaying(false)
    const startX = e.clientX

    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      const next = Math.max(200, Math.round(startDuration + toMs(dx)))
      if (track === 'shot') updateShot(uid, { duration: next }, 'resize')
      else updateMedia(uid, { duration: next }, 'resize')
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  /* ---- ruler ticks ---- */
  const tickStep = pps < 40 ? 5 : pps < 90 ? 2 : 1
  const ticks: number[] = []
  for (let s = 0; s * 1000 <= duration + 6000; s += tickStep) ticks.push(s)

  const empty = !project.shots.length && !project.media.length

  return (
    <div className="flex shrink-0 flex-col border-t border-ink-800 bg-ink-950">
      {/* transport ------------------------------------------------------ */}
      <div className="flex h-12 items-center gap-2 border-b border-ink-800 px-3">
        <button
          type="button"
          title="Split clip at playhead (S)"
          onClick={splitAtPlayhead}
          className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-bold text-ink-300 hover:bg-ink-800 disabled:opacity-40"
          disabled={!project.shots.length}
        >
          <IconScissors className="size-4" />
          Split
        </button>

        <div className="mx-auto flex items-center gap-1">
          <button
            type="button"
            title="Previous clip"
            aria-label="Previous clip"
            onClick={() => {
              const bounds = boundaries(project)
              const prev = [...bounds].reverse().find((b) => b < currentTime - 30)
              seek(prev ?? 0)
            }}
            className="rounded-md p-2 text-ink-300 hover:bg-ink-800"
          >
            <IconSkipBack className="size-4" />
          </button>
          <button
            type="button"
            data-testid="play-toggle"
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            disabled={duration <= 0}
            onClick={() => {
              if (currentTime >= duration) seek(0)
              setPlaying(!isPlaying)
            }}
            className="rounded-md p-2 text-ink-100 hover:bg-ink-800 disabled:opacity-30"
          >
            {isPlaying ? (
              <IconPause className="size-5" />
            ) : (
              <IconPlay className="size-5" />
            )}
          </button>
          <button
            type="button"
            title="Next clip"
            aria-label="Next clip"
            onClick={() => {
              const bounds = boundaries(project)
              const next = bounds.find((b) => b > currentTime + 30)
              seek(next ?? duration)
            }}
            className="rounded-md p-2 text-ink-300 hover:bg-ink-800"
          >
            <IconSkipForward className="size-4" />
          </button>
          <span
            data-testid="time-display"
            className="ml-2 w-24 text-center text-[12.5px] font-bold tabular-nums text-ink-200"
          >
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom(zoom / 1.4)}
            className="rounded-md p-1.5 text-ink-400 hover:bg-ink-800"
          >
            <IconZoomOut className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom(zoom * 1.4)}
            className="rounded-md p-1.5 text-ink-400 hover:bg-ink-800"
          >
            <IconZoomIn className="size-4" />
          </button>
        </div>
      </div>

      {/* tracks --------------------------------------------------------- */}
      <div
        ref={scroller}
        data-testid="timeline"
        className="relative h-[152px] overflow-x-auto overflow-y-hidden"
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes('application/x-obliq-preset')) return
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
          const el = scroller.current
          if (!el) return
          const rect = el.getBoundingClientRect()
          const x = e.clientX - rect.left + el.scrollLeft - GUTTER
          const ms = toMs(x)
          let acc = 0
          let idx = project.shots.length
          for (let i = 0; i < project.shots.length; i++) {
            const d = project.shots[i].duration
            if (ms < acc + d / 2) {
              idx = i
              break
            }
            acc += d
          }
          setDropIndex(idx)
        }}
        onDragLeave={() => setDropIndex(null)}
        onDrop={(e) => {
          const id = e.dataTransfer.getData('application/x-obliq-preset')
          if (!id) return
          e.preventDefault()
          const preset = ALL_PRESETS.find((p) => p.id === id)
          if (preset) addShot(preset, dropIndex ?? undefined)
          setDropIndex(null)
        }}
      >
        <div style={{ width: contentW + GUTTER }} className="relative">
          {/* ruler */}
          <div
            className="sticky top-0 z-20 h-6 cursor-ew-resize border-b border-ink-800 bg-ink-950"
            onPointerDown={startScrub}
          >
            <div className="relative h-full" style={{ marginLeft: GUTTER }}>
              {ticks.map((s) => (
                <div
                  key={s}
                  className="absolute top-0 h-full border-l border-ink-800"
                  style={{ left: toX(s * 1000) }}
                >
                  <span className="ml-1 text-[9.5px] font-semibold text-ink-500 tabular-nums">
                    {s}s
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* animation track */}
          <TrackRow label="Animations" muted={!project.shots.length}>
            {project.shots.map((s, i) => {
              const w = toX(s.duration)
              const active = selection?.type === 'shot' && selection.uid === s.uid
              return (
                <div
                  key={s.uid}
                  data-testid="shot-clip"
                  onPointerDown={(e) => dragClip(e, 'shot', s.uid, i)}
                  className={`absolute top-1.5 flex h-[38px] cursor-grab items-center overflow-hidden rounded-md text-left ring-1 transition-shadow ${
                    active
                      ? 'z-10 bg-brand-600/35 ring-2 ring-brand-400'
                      : 'bg-brand-700/25 ring-brand-700/50 hover:bg-brand-700/35'
                  }`}
                  style={{ left: toX(s.offset), width: Math.max(12, w) }}
                >
                  <div className="min-w-0 flex-1 px-2">
                    <p className="truncate text-[11.5px] font-bold text-brand-100">
                      {s.name}
                    </p>
                    {w > 92 && (
                      <p className="truncate text-[10px] text-brand-300/80 tabular-nums">
                        {(s.duration / 1000).toFixed(1)}s
                      </p>
                    )}
                  </div>
                  <div
                    role="separator"
                    aria-label={`Resize ${s.name}`}
                    onPointerDown={(e) =>
                      resizeClip(e, 'shot', s.uid, s.duration)
                    }
                    className="absolute inset-y-0 right-0 w-2 cursor-ew-resize bg-brand-400/0 hover:bg-brand-400/50"
                  />
                </div>
              )
            })}
            {dropIndex !== null && (
              <div
                className="absolute top-1 h-[42px] w-0.5 bg-brand-400"
                style={{
                  left: toX(
                    project.shots
                      .slice(0, dropIndex)
                      .reduce((a, b) => a + b.duration, 0),
                  ),
                }}
              />
            )}
            {!project.shots.length && (
              <p className="absolute top-3.5 left-3 text-[12px] text-ink-500">
                Drag or click animations from the library to build your video
              </p>
            )}
          </TrackRow>

          {/* media track */}
          <TrackRow label="Media" muted={!project.media.length}>
            {project.media.map((m, i) => {
              let offset = 0
              for (let k = 0; k < i; k++) offset += project.media[k].duration
              const w = toX(m.duration)
              const active =
                selection?.type === 'media' && selection.uid === m.uid
              return (
                <div
                  key={m.uid}
                  data-testid="media-clip"
                  onPointerDown={(e) => dragClip(e, 'media', m.uid, i)}
                  className={`absolute top-1.5 flex h-[38px] cursor-grab items-center overflow-hidden rounded-md ring-1 ${
                    active
                      ? 'z-10 bg-cyan-600/35 ring-2 ring-cyan-400'
                      : 'bg-cyan-700/25 ring-cyan-700/50 hover:bg-cyan-700/35'
                  }`}
                  style={{ left: toX(offset), width: Math.max(12, w) }}
                >
                  <div className="min-w-0 flex-1 px-2">
                    <p className="truncate text-[11.5px] font-bold text-cyan-100">
                      {m.name}
                    </p>
                    {w > 92 && (
                      <p className="truncate text-[10px] text-cyan-300/80 tabular-nums">
                        {(m.duration / 1000).toFixed(1)}s
                      </p>
                    )}
                  </div>
                  <div
                    role="separator"
                    aria-label={`Resize ${m.name}`}
                    onPointerDown={(e) =>
                      resizeClip(e, 'media', m.uid, m.duration)
                    }
                    className="absolute inset-y-0 right-0 w-2 cursor-ew-resize hover:bg-cyan-400/50"
                  />
                </div>
              )
            })}
            {!project.media.length && (
              <p className="absolute top-3.5 left-3 text-[12px] text-ink-500">
                Add an image or video — without media a placeholder is rendered
              </p>
            )}
          </TrackRow>

          {/* playhead */}
          {!empty && (
            <div
              className="pointer-events-none absolute top-0 bottom-0 z-30 w-px bg-red-400"
              style={{ left: GUTTER + toX(currentTime) }}
            >
              <div className="absolute -top-0 -left-[5px] size-2.5 rounded-b-sm bg-red-400" />
            </div>
          )}
        </div>
      </div>

      {(shotsDur > 0 || mediaDur > 0) && shotsDur !== mediaDur && (
        <p className="border-t border-ink-800 px-3 py-1.5 text-[11px] text-ink-500">
          Animation track is {(shotsDur / 1000).toFixed(1)}s and media track is{' '}
          {(mediaDur / 1000).toFixed(1)}s. The export runs for the longer of the
          two ({(duration / 1000).toFixed(1)}s).
        </p>
      )}
    </div>
  )
}

function TrackRow({
  label,
  children,
  muted,
}: {
  label: string
  children: React.ReactNode
  muted: boolean
}) {
  return (
    <div className="relative flex border-b border-ink-800/60" style={{ height: TRACK_H }}>
      <div
        className="sticky left-0 z-10 flex shrink-0 items-center border-r border-ink-800 bg-ink-950 px-3"
        style={{ width: GUTTER }}
      >
        <span
          className={`text-[11.5px] font-bold ${muted ? 'text-ink-600' : 'text-ink-300'}`}
        >
          {label}
        </span>
      </div>
      <div className="relative flex-1">{children}</div>
    </div>
  )
}

function boundaries(p: ReturnType<typeof useStore.getState>['project']) {
  const out: number[] = [0]
  let t = 0
  for (const s of p.shots) {
    t += s.duration
    out.push(t)
  }
  return [...new Set(out)].sort((a, b) => a - b)
}

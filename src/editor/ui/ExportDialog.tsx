import { useEffect, useRef, useState } from 'react'
import { projectDuration, useStore } from '../store'
import {
  ASPECT_RATIOS,
  CANVAS_PLATFORMS,
  RESOLUTIONS,
} from '../gradients'
import { Button, Row, SegmentedControl } from './controls'
import { IconClose, IconDownload } from './icons'
import { getEngine } from './Stage'
import {
  download,
  exportImage,
  exportVideo,
  type ImageFormat,
  type VideoFormat,
} from '../export/exporter'

export function ExportDialog() {
  const open = useStore((s) => s.exportOpen)
  const setOpen = useStore((s) => s.setExportOpen)
  const project = useStore((s) => s.project)
  const commit = useStore((s) => s.commit)
  const notify = useStore((s) => s.notify)
  const currentTime = useStore((s) => s.currentTime)
  const setPlaying = useStore((s) => s.setPlaying)

  const [kind, setKind] = useState<'video' | 'image'>('video')
  const [videoFormat, setVideoFormat] = useState<VideoFormat>('mp4')
  const [imageFormat, setImageFormat] = useState<ImageFormat>('png')
  const [fps, setFps] = useState(30)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [label, setLabel] = useState('')
  const abort = useRef<AbortController | null>(null)

  const duration = projectDuration(project)

  useEffect(() => {
    if (!open) return
    setPlaying(false)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, busy, setOpen, setPlaying])

  if (!open) return null

  const setCanvas = (w: number, h: number) =>
    commit((d) => {
      d.canvas.width = w
      d.canvas.height = h
    })

  const run = async () => {
    const engine = getEngine()
    if (!engine) {
      notify('The renderer is not ready yet.', 'error')
      return
    }
    setBusy(true)
    setProgress(0)
    setLabel('Preparing')
    try {
      if (kind === 'image') {
        const blob = await exportImage(
          engine,
          project,
          currentTime,
          imageFormat,
        )
        download(blob, `obliq-${Date.now()}.${imageFormat}`)
        notify('Image exported')
      } else {
        const controller = new AbortController()
        abort.current = controller
        const blob = await exportVideo(engine, project, {
          format: videoFormat,
          fps,
          signal: controller.signal,
          onProgress: (f, l) => {
            setProgress(f)
            setLabel(l)
          },
        })
        download(blob, `obliq-${Date.now()}.${videoFormat}`)
        notify('Video exported')
      }
      setOpen(false)
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        notify('Export cancelled')
      } else {
        console.error(err)
        notify((err as Error).message || 'Export failed', 'error')
      }
    } finally {
      abort.current = null
      setBusy(false)
      setProgress(0)
      setLabel('')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Export"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !busy) setOpen(false)
      }}
    >
      <div className="max-h-full w-full max-w-lg overflow-y-auto rounded-2xl bg-ink-900 p-6 ring-1 ring-ink-700 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-xl font-bold">Export</h2>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={() => setOpen(false)}
            className="rounded-md p-1.5 text-ink-400 hover:bg-ink-800 disabled:opacity-30"
          >
            <IconClose className="size-4" />
          </button>
        </div>

        {busy ? (
          <div className="py-10">
            <p className="text-center text-[13px] font-bold text-ink-200">
              {label}
            </p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-ink-800">
              <div
                className="h-full rounded-full bg-brand-500 transition-[width] duration-200"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
            <p className="mt-2 text-center text-[12px] tabular-nums text-ink-400">
              {Math.round(progress * 100)}%
            </p>
            <Button
              variant="danger"
              className="mx-auto mt-6 flex"
              onClick={() => abort.current?.abort()}
            >
              Cancel export
            </Button>
          </div>
        ) : (
          <>
            <div className="mt-5">
              <SegmentedControl
                label="Export type"
                value={kind}
                onChange={setKind}
                options={[
                  { value: 'video', label: 'Video' },
                  { value: 'image', label: 'Image' },
                ]}
              />
            </div>

            <div className="mt-5">
              <p className="mb-2 text-[11.5px] font-bold text-ink-400">
                Common platforms
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {Object.entries(CANVAS_PLATFORMS).map(([name, size]) => {
                  const active =
                    project.canvas.width === size.width &&
                    project.canvas.height === size.height
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setCanvas(size.width, size.height)}
                      className={`rounded-md px-2.5 py-2 text-left text-[11.5px] font-semibold ring-1 transition-colors ${
                        active
                          ? 'bg-brand-600/20 text-brand-200 ring-brand-500'
                          : 'bg-ink-850 text-ink-300 ring-ink-700 hover:bg-ink-800'
                      }`}
                    >
                      {name}
                      <span className="block text-[10px] font-normal text-ink-500 tabular-nums">
                        {size.width}×{size.height}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="mt-5">
              <p className="mb-2 text-[11.5px] font-bold text-ink-400">
                Custom size
              </p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(ASPECT_RATIOS).map(([name, r]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      const long = Math.max(
                        project.canvas.width,
                        project.canvas.height,
                      )
                      const w = r.w >= r.h ? long : Math.round((long * r.w) / r.h)
                      const h = r.w >= r.h ? Math.round((long * r.h) / r.w) : long
                      setCanvas(even(w), even(h))
                    }}
                    className="rounded-md bg-ink-850 px-2.5 py-1.5 text-[11.5px] font-semibold text-ink-300 ring-1 ring-ink-700 hover:bg-ink-800"
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Object.entries(RESOLUTIONS).map(([name, size]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      const a = project.canvas.width / project.canvas.height
                      const w = a >= 1 ? size : Math.round(size * a)
                      const h = a >= 1 ? Math.round(size / a) : size
                      setCanvas(even(w), even(h))
                    }}
                    className="rounded-md bg-ink-850 px-2.5 py-1.5 text-[11.5px] font-semibold text-ink-300 ring-1 ring-ink-700 hover:bg-ink-800"
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-3 rounded-lg bg-ink-850 p-3 ring-1 ring-ink-700">
              <Row label="Dimensions">
                <span className="text-[12.5px] font-bold tabular-nums text-ink-100">
                  {project.canvas.width} × {project.canvas.height}
                </span>
              </Row>
              <Row label="Duration">
                <span className="text-[12.5px] font-bold tabular-nums text-ink-100">
                  {(duration / 1000).toFixed(1)}s
                </span>
              </Row>
              <Row label="File format">
                {kind === 'video' ? (
                  <SegmentedControl
                    label="Video format"
                    value={videoFormat}
                    onChange={setVideoFormat}
                    options={[
                      { value: 'mp4', label: 'MP4' },
                      { value: 'webm', label: 'WebM' },
                    ]}
                  />
                ) : (
                  <SegmentedControl
                    label="Image format"
                    value={imageFormat}
                    onChange={setImageFormat}
                    options={[
                      { value: 'png', label: 'PNG' },
                      { value: 'jpg', label: 'JPG' },
                    ]}
                  />
                )}
              </Row>
              {kind === 'video' && (
                <Row label="Frame rate">
                  <SegmentedControl
                    label="Frame rate"
                    value={String(fps)}
                    onChange={(v) => setFps(+v)}
                    options={[
                      { value: '24', label: '24' },
                      { value: '30', label: '30' },
                      { value: '60', label: '60' },
                    ]}
                  />
                </Row>
              )}
            </div>

            {kind === 'video' && duration <= 0 && (
              <p className="mt-3 text-[12px] text-amber-300">
                Add at least one animation to the timeline before exporting a
                video.
              </p>
            )}

            <Button
              variant="primary"
              data-testid="start-export"
              className="mt-5 w-full"
              disabled={kind === 'video' && duration <= 0}
              onClick={() => void run()}
            >
              <IconDownload className="size-4" />
              Start export
            </Button>
            <p className="mt-3 text-center text-[11.5px] text-ink-500">
              Everything renders on your device. Nothing is uploaded.
            </p>
          </>
        )}
      </div>
    </div>
  )
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)

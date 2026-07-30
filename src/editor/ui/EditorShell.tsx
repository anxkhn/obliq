import { useEffect } from 'react'
import { useStore, type Tab } from '../store'
import { DesignPanel } from './DesignPanel'
import { AnimationsPanel } from './AnimationsPanel'
import { EffectsPanel } from './EffectsPanel'
import { Inspector } from './Inspector'
import { Stage } from './Stage'
import { Timeline } from './Timeline'
import { ExportDialog } from './ExportDialog'
import { Button } from './controls'
import {
  IconDownload,
  IconLayers,
  IconRedo,
  IconObliq,
  IconSparkle,
  IconUndo,
  IconWand,
} from './icons'
import { loadFile } from '../media'

const TABS: { id: Tab; label: string; icon: typeof IconLayers }[] = [
  { id: 'design', label: 'Design', icon: IconLayers },
  { id: 'animations', label: 'Animations', icon: IconSparkle },
  { id: 'effects', label: 'Effects', icon: IconWand },
]

export function EditorShell() {
  const tab = useStore((s) => s.tab)
  const setTab = useStore((s) => s.setTab)
  const inspecting = useStore((s) => s.inspecting)
  const select = useStore((s) => s.select)
  const undo = useStore((s) => s.undo)
  const redo = useStore((s) => s.redo)
  const canUndo = useStore((s) => s.past.length > 0)
  const canRedo = useStore((s) => s.future.length > 0)
  const setExportOpen = useStore((s) => s.setExportOpen)
  const backend = useStore((s) => s.gpuBackend)
  const canvas = useStore((s) => s.project.canvas)
  const toast = useStore((s) => s.toast)
  const addMedia = useStore((s) => s.addMedia)
  const notify = useStore((s) => s.notify)

  // Drop files anywhere on the app.
  useEffect(() => {
    const prevent = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
    }
    const onDrop = async (e: DragEvent) => {
      if (!e.dataTransfer?.files.length) return
      e.preventDefault()
      try {
        const clips = []
        for (const f of Array.from(e.dataTransfer.files)) {
          if (f.type.startsWith('image/') || f.type.startsWith('video/')) {
            clips.push(await loadFile(f))
          }
        }
        if (clips.length) addMedia(clips)
      } catch (err) {
        notify((err as Error).message, 'error')
      }
    }
    const onPaste = async (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? [])
      if (!files.length) return
      try {
        const clips = []
        for (const f of files) {
          if (f.type.startsWith('image/') || f.type.startsWith('video/')) {
            clips.push(await loadFile(f))
          }
        }
        if (clips.length) addMedia(clips)
      } catch (err) {
        notify((err as Error).message, 'error')
      }
    }
    window.addEventListener('dragover', prevent)
    window.addEventListener('drop', onDrop)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('dragover', prevent)
      window.removeEventListener('drop', onDrop)
      window.removeEventListener('paste', onPaste)
    }
  }, [addMedia, notify])

  return (
    <div className="flex h-full flex-col overflow-hidden bg-ink-1000">
      {/* top bar ------------------------------------------------------- */}
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-ink-800 px-3">
        <div className="flex items-center gap-2 pr-2">
          <IconObliq className="size-7" />
          <span className="font-heading text-[15px] font-extrabold tracking-tight">
            Obliq
          </span>
        </div>

        <nav className="flex gap-1" role="tablist" aria-label="Editor sections">
          {TABS.map((t) => {
            const Icon = t.icon
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={tab === t.id}
                data-testid={`tab-${t.id}`}
                onClick={() => {
                  select(null)
                  setTab(t.id)
                }}
                className={`flex h-9 items-center gap-2 rounded-lg px-3.5 text-[13px] font-bold transition-colors ${
                  tab === t.id
                    ? 'bg-ink-800 text-white ring-1 ring-ink-700'
                    : 'text-ink-400 hover:bg-ink-900 hover:text-ink-200'
                }`}
              >
                <Icon className="size-4" />
                {t.label}
              </button>
            )
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Undo"
            title="Undo (⌘Z)"
            disabled={!canUndo}
            onClick={undo}
            className="rounded-md p-2 text-ink-400 hover:bg-ink-800 hover:text-ink-100 disabled:opacity-25"
          >
            <IconUndo className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Redo"
            title="Redo (⇧⌘Z)"
            disabled={!canRedo}
            onClick={redo}
            className="rounded-md p-2 text-ink-400 hover:bg-ink-800 hover:text-ink-100 disabled:opacity-25"
          >
            <IconRedo className="size-4" />
          </button>

          <span
            data-testid="gpu-backend"
            title={
              backend === 'webgpu'
                ? 'Rendering with WebGPU'
                : 'Rendering with the WebGL2 fallback'
            }
            className={`ml-1 rounded-md px-2 py-1 text-[10.5px] font-extrabold tracking-wide uppercase ring-1 ${
              backend === 'webgpu'
                ? 'bg-brand-600/15 text-brand-300 ring-brand-600/40'
                : 'bg-ink-800 text-ink-400 ring-ink-700'
            }`}
          >
            {backend === 'unknown' ? '…' : backend}
          </span>

          <span className="ml-1 rounded-md bg-ink-850 px-2.5 py-1.5 text-[11.5px] font-bold tabular-nums text-ink-300 ring-1 ring-ink-700">
            {canvas.width} × {canvas.height}
          </span>

          <Button
            variant="primary"
            data-testid="open-export"
            onClick={() => setExportOpen(true)}
          >
            <IconDownload className="size-4" />
            Export
          </Button>
        </div>
      </header>

      {/* body ---------------------------------------------------------- */}
      <div className="flex min-h-0 flex-1">
        <aside className="relative flex w-[336px] shrink-0 flex-col border-r border-ink-800 bg-ink-900">
          <div className="min-h-0 flex-1 overflow-y-auto">
            {inspecting ? (
              <Inspector />
            ) : (
              <>
                {tab === 'design' && <DesignPanel />}
                {tab === 'animations' && <AnimationsPanel />}
                {tab === 'effects' && <EffectsPanel />}
              </>
            )}
          </div>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col">
          <Stage />
          <Timeline />
        </main>
      </div>

      <ExportDialog />

      {toast && (
        <div
          key={toast.id}
          role="status"
          data-testid="toast"
          className={`fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-lg px-4 py-2.5 text-[13px] font-bold shadow-xl ring-1 ${
            toast.kind === 'error'
              ? 'bg-red-950 text-red-200 ring-red-800'
              : 'bg-ink-800 text-ink-100 ring-ink-700'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  )
}

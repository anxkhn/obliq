import { Suspense, lazy, useEffect, useState } from 'react'
import { useStore } from './store'

/**
 * The editor owns a WebGPU context, object URLs and media elements, none of
 * which exist during SSR. Loading it lazily also keeps three.js (~3.4 MB) out
 * of the server bundle entirely.
 */
const EditorShell = lazy(() =>
  import('./ui/EditorShell').then((m) => ({ default: m.EditorShell })),
)

function Loading() {
  return (
    <div className="flex h-full items-center justify-center bg-ink-1000">
      <div className="flex flex-col items-center gap-3">
        <div className="obliq-spin size-8 rounded-full border-2 border-ink-700 border-t-brand-500" />
        <p className="text-[12.5px] font-semibold text-ink-500">
          Starting the renderer…
        </p>
      </div>
    </div>
  )
}

export function Editor() {
  const [mounted, setMounted] = useState(false)
  const toast = useStore((s) => s.toast)

  useEffect(() => setMounted(true), [])

  // Auto-dismiss toasts.
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => useStore.setState({ toast: null }), 3200)
    return () => clearTimeout(t)
  }, [toast])

  // Warn before losing unsaved work.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const { project } = useStore.getState()
      if (project.shots.length || project.media.length) e.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  if (!mounted) return <Loading />

  return (
    <Suspense fallback={<Loading />}>
      <EditorShell />
    </Suspense>
  )
}

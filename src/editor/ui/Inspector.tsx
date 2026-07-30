import { useStore } from '../store'
import { Button, NumberField, Row, Slider } from './controls'
import {
  IconCopy,
  IconFlipH,
  IconFlipV,
  IconReverse,
  IconTrash,
} from './icons'

export function Inspector() {
  const selection = useStore((s) => s.selection)
  const project = useStore((s) => s.project)
  const updateShot = useStore((s) => s.updateShot)
  const updateMedia = useStore((s) => s.updateMedia)
  const removeShot = useStore((s) => s.removeShot)
  const removeMedia = useStore((s) => s.removeMedia)
  const duplicateShot = useStore((s) => s.duplicateShot)
  const flipShot = useStore((s) => s.flipShot)
  const reverseShot = useStore((s) => s.reverseShot)
  const setShotDelta = useStore((s) => s.setShotDelta)
  const select = useStore((s) => s.select)

  const inspecting = useStore((s) => s.inspecting)

  if (!selection || !inspecting) return null

  if (selection.type === 'media') {
    const clip = project.media.find((m) => m.uid === selection.uid)
    if (!clip) return null
    return (
      <Panel title={clip.name} onClose={() => select(null)}>
        <Row label="Source">
          <span className="text-[12px] font-bold text-ink-200">
            {clip.width}×{clip.height} · {clip.kind}
          </span>
        </Row>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <NumberField
            label="Duration:"
            suffix="s"
            min={0.2}
            max={clip.kind === 'video' ? clip.sourceDuration / 1000 : 60}
            step={0.1}
            value={clip.duration / 1000}
            onChange={(v, m) =>
              updateMedia(
                clip.uid,
                { duration: Math.round(v * 1000) },
                m.inProgress ? 'mdur' : undefined,
              )
            }
          />
          {clip.kind === 'video' && (
            <NumberField
              label="Trim:"
              suffix="s"
              min={0}
              max={Math.max(0, (clip.sourceDuration - clip.duration) / 1000)}
              step={0.1}
              value={clip.trimStart / 1000}
              onChange={(v, m) =>
                updateMedia(
                  clip.uid,
                  { trimStart: Math.round(v * 1000) },
                  m.inProgress ? 'mtrim' : undefined,
                )
              }
            />
          )}
        </div>
        <Button
          variant="danger"
          className="mt-3 w-full"
          onClick={() => removeMedia(clip.uid)}
        >
          <IconTrash className="size-3.5" />
          Remove clip
        </Button>
      </Panel>
    )
  }

  const shot = project.shots.find((s) => s.uid === selection.uid)
  if (!shot) return null

  return (
    <Panel title={shot.name} onClose={() => select(null)}>
      <p className="-mt-1 mb-3 text-[12px] text-ink-500">{shot.description}</p>

      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="Duration:"
          suffix="s"
          min={0.2}
          max={60}
          step={0.1}
          value={shot.duration / 1000}
          onChange={(v, m) =>
            updateShot(
              shot.uid,
              { duration: Math.round(v * 1000) },
              m.inProgress ? 'sdur' : undefined,
            )
          }
        />
        <NumberField
          label="Fade in:"
          suffix="s"
          min={0}
          max={shot.duration / 1000}
          step={0.05}
          value={shot.fadeIn / 1000}
          onChange={(v, m) =>
            updateShot(
              shot.uid,
              { fadeIn: Math.round(v * 1000) },
              m.inProgress ? 'fin' : undefined,
            )
          }
        />
        <NumberField
          label="Hold start:"
          suffix="s"
          min={0}
          max={shot.duration / 1000}
          step={0.05}
          value={shot.from.hold / 1000}
          onChange={(v, m) =>
            updateShot(
              shot.uid,
              { from: { ...shot.from, hold: Math.round(v * 1000) } },
              m.inProgress ? 'hin' : undefined,
            )
          }
        />
        <NumberField
          label="Hold end:"
          suffix="s"
          min={0}
          max={shot.duration / 1000}
          step={0.05}
          value={shot.to.hold / 1000}
          onChange={(v, m) =>
            updateShot(
              shot.uid,
              { to: { ...shot.to, hold: Math.round(v * 1000) } },
              m.inProgress ? 'hout' : undefined,
            )
          }
        />
        <NumberField
          label="Fade out:"
          suffix="s"
          min={0}
          max={shot.duration / 1000}
          step={0.05}
          value={shot.fadeOut / 1000}
          onChange={(v, m) =>
            updateShot(
              shot.uid,
              { fadeOut: Math.round(v * 1000) },
              m.inProgress ? 'fout' : undefined,
            )
          }
        />
      </div>

      <div className="mt-4">
        <p className="mb-2 text-[11.5px] font-bold text-ink-400">
          Offset — nudges the focus area of this animation
        </p>
        <div className="flex flex-col gap-2.5">
          <Slider
            label="Horizontal"
            min={-1}
            max={1}
            step={0.01}
            value={shot.delta.x}
            onChange={(v) => setShotDelta(shot.uid, { ...shot.delta, x: v })}
          />
          <Slider
            label="Vertical"
            min={-1}
            max={1}
            step={0.01}
            value={shot.delta.y}
            onChange={(v) => setShotDelta(shot.uid, { ...shot.delta, y: v })}
          />
          <Slider
            label="Zoom"
            min={-1}
            max={1}
            step={0.01}
            value={shot.delta.z}
            onChange={(v) => setShotDelta(shot.uid, { ...shot.delta, z: v })}
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="default" onClick={() => flipShot(shot.uid, 'x')}>
          <IconFlipH className="size-3.5" />
          Flip H
        </Button>
        <Button variant="default" onClick={() => flipShot(shot.uid, 'y')}>
          <IconFlipV className="size-3.5" />
          Flip V
        </Button>
        <Button variant="default" onClick={() => reverseShot(shot.uid)}>
          <IconReverse className="size-3.5" />
          Reverse
        </Button>
        <Button variant="default" onClick={() => duplicateShot(shot.uid)}>
          <IconCopy className="size-3.5" />
          Duplicate
        </Button>
      </div>

      <Button
        variant="danger"
        className="mt-2 w-full"
        onClick={() => removeShot(shot.uid)}
      >
        <IconTrash className="size-3.5" />
        Remove animation
      </Button>
    </Panel>
  )
}

function Panel({
  title,
  children,
  onClose,
}: {
  title: string
  children: React.ReactNode
  onClose: () => void
}) {
  return (
    <div data-testid="inspector" className="p-5 pb-24">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-heading text-[15px] font-bold">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="rounded-md px-2 py-1 text-[12px] font-bold text-ink-400 hover:bg-ink-800 hover:text-ink-100"
        >
          Done
        </button>
      </div>
      {children}
    </div>
  )
}

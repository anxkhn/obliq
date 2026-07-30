import { useMemo, useState } from 'react'
import { CATEGORIES, SHOT_LIBRARY, type ShotPreset } from '../presets'
import { useStore } from '../store'
import { IconChevron, IconSparkle } from './icons'

/** Tiny 3D-ish thumbnail rendered from the preset's own camera keyframes. */
function ShotThumb({ preset, hover }: { preset: ShotPreset; hover: boolean }) {
  const kf = hover ? preset.to : preset.from
  const { position, rotation } = kf

  // Approximate the camera transform as a CSS 3D transform of the plane.
  const scale = 1.05 / Math.max(0.3, position.z)
  const tx = -position.x * 78
  const ty = position.y * 78
  const rx = (-rotation.x * 180) / Math.PI
  const ry = (-rotation.y * 180) / Math.PI
  const rz = (rotation.z * 180) / Math.PI

  return (
    <div
      className="relative h-[54px] w-full overflow-hidden rounded-md bg-ink-950 ring-1 ring-ink-700"
      style={{ perspective: '220px' }}
    >
      <div
        className="absolute inset-0 m-auto h-[30px] w-[54px] rounded-[3px] transition-transform duration-500 ease-out"
        style={{
          background:
            'linear-gradient(135deg, #22d3ee 0%, #6366f1 45%, #a855f7 75%, #f43f5e 100%)',
          transform: `translate3d(${tx}px, ${ty}px, 0) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${scale})`,
        }}
      />
    </div>
  )
}

function PresetCard({ preset }: { preset: ShotPreset }) {
  const addShot = useStore((s) => s.addShot)
  const [hover, setHover] = useState(false)

  return (
    <button
      type="button"
      data-testid={`preset-${preset.id}`}
      title={`${preset.name} — ${preset.description}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-obliq-preset', preset.id)
        e.dataTransfer.effectAllowed = 'copy'
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      onClick={() => addShot(preset)}
      className="group flex flex-col gap-1.5 rounded-lg p-1.5 text-left ring-1 ring-transparent transition-colors hover:bg-ink-850 hover:ring-ink-700 focus:outline-none focus-visible:ring-brand-500"
    >
      <ShotThumb preset={preset} hover={hover} />
      <div className="px-0.5">
        <p className="truncate text-[12px] font-bold text-ink-100">
          {preset.name}
        </p>
        <p className="truncate text-[10.5px] text-ink-500">
          {preset.description}
        </p>
      </div>
    </button>
  )
}

export function AnimationsPanel() {
  const [open, setOpen] = useState<string[]>(['closeups'])
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return null
    return CATEGORIES.flatMap((c) => SHOT_LIBRARY[c.id]).filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q),
    )
  }, [query])

  const total = CATEGORIES.reduce(
    (a, c) => a + SHOT_LIBRARY[c.id].length,
    0,
  )

  return (
    <div className="pb-24">
      <div className="border-b border-ink-800 px-5 py-4">
        <div className="flex items-center gap-2">
          <IconSparkle className="size-4 text-brand-400" />
          <h3 className="font-heading text-[15px] font-bold">
            {total} animations
          </h3>
        </div>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-400">
          3D animations make your media stand out from different angles. Hover a
          thumbnail to preview, then click or drag it onto the timeline.
        </p>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search animations…"
          aria-label="Search animations"
          className="mt-3 h-8 w-full rounded-md bg-ink-850 px-2.5 text-[12.5px] font-semibold text-ink-100 ring-1 ring-ink-700 outline-none placeholder:text-ink-500 focus:ring-brand-500"
        />
      </div>

      {filtered ? (
        <div className="grid grid-cols-2 gap-1 p-3">
          {filtered.map((p) => (
            <PresetCard key={p.id} preset={p} />
          ))}
          {!filtered.length && (
            <p className="col-span-2 py-8 text-center text-[12.5px] text-ink-500">
              No animations match “{query}”.
            </p>
          )}
        </div>
      ) : (
        CATEGORIES.map((cat) => {
          const isOpen = open.includes(cat.id)
          const shots = SHOT_LIBRARY[cat.id]
          return (
            <div key={cat.id} className="border-b border-ink-800">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() =>
                  setOpen((o) =>
                    o.includes(cat.id)
                      ? o.filter((x) => x !== cat.id)
                      : [...o, cat.id],
                  )
                }
                className="flex w-full items-center gap-2 px-5 py-3 text-left hover:bg-ink-900"
              >
                <span className="font-heading text-[14px] font-bold text-ink-200">
                  {cat.label}
                </span>
                <span className="rounded-full bg-ink-800 px-1.5 py-0.5 text-[10px] font-bold text-ink-400">
                  {shots.length}
                </span>
                <IconChevron
                  className={`ml-auto size-4 text-ink-500 transition-transform ${
                    isOpen ? '' : '-rotate-90'
                  }`}
                />
              </button>
              {isOpen && (
                <div className="grid grid-cols-2 gap-1 px-3 pb-3">
                  {shots.map((p) => (
                    <PresetCard key={p.id} preset={p} />
                  ))}
                </div>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}

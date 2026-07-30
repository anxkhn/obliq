import { useRef } from 'react'
import { useStore } from '../store'
import { GRADIENTS, ENVIRONMENTS, gradientCss } from '../gradients'
import {
  Button,
  ColorField,
  NumberField,
  Row,
  Section,
  SegmentedControl,
  Slider,
  Toggle,
} from './controls'
import { IconImage, IconMusic, IconRecord, IconTrash } from './icons'
import { loadFile, startScreenRecording, forget, type MediaBlobResult } from '../media'
import { loadMusic, disposeMusic } from '../audio'
import { getEngine } from './Stage'
import { useState } from 'react'

export function DesignPanel() {
  const project = useStore((s) => s.project)
  const commit = useStore((s) => s.commit)
  const addMedia = useStore((s) => s.addMedia)
  const removeMedia = useStore((s) => s.removeMedia)
  const notify = useStore((s) => s.notify)
  const fileInput = useRef<HTMLInputElement>(null)
  const musicInput = useRef<HTMLInputElement>(null)
  const bgInput = useRef<HTMLInputElement>(null)
  const [recording, setRecording] = useState<MediaBlobResult | null>(null)

  const p = project

  const pickFiles = async (files: FileList | null) => {
    if (!files?.length) return
    try {
      const clips = []
      for (const f of Array.from(files)) clips.push(await loadFile(f))
      addMedia(clips)
    } catch (err) {
      notify((err as Error).message, 'error')
    }
  }

  const record = async () => {
    if (recording) {
      const blob = await recording.stop()
      setRecording(null)
      try {
        const file = new File([blob], 'screen-recording.webm', {
          type: blob.type || 'video/webm',
        })
        addMedia([await loadFile(file)])
      } catch (err) {
        notify((err as Error).message, 'error')
      }
      return
    }
    try {
      const handle = await startScreenRecording()
      setRecording(handle)
      handle.finished.then(() => setRecording(null))
    } catch {
      notify('Screen recording permission was denied.', 'error')
    }
  }

  return (
    <div className="pb-24">
      <Section
        title="Media"
        description="Add your image / video file here that would be shown in the 3D animations."
      >
        <input
          ref={fileInput}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => {
            void pickFiles(e.target.files)
            e.target.value = ''
          }}
        />
        <div className="flex flex-col gap-2">
          <Button
            variant="default"
            className="w-full"
            data-testid="add-media"
            onClick={() => fileInput.current?.click()}
          >
            <IconImage className="size-4" />
            Add image / video file
          </Button>
          <Button
            variant={recording ? 'danger' : 'default'}
            className="w-full"
            onClick={() => void record()}
          >
            <IconRecord
              className={`size-3.5 ${recording ? 'text-red-400' : 'text-red-500'}`}
            />
            {recording ? 'Stop recording' : 'Record screen'}
          </Button>
        </div>

        {p.media.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1.5">
            {p.media.map((m) => (
              <li
                key={m.uid}
                className="flex items-center gap-2 rounded-md bg-ink-850 px-2.5 py-2 ring-1 ring-ink-700"
              >
                <span className="truncate text-[12px] font-semibold text-ink-200">
                  {m.name}
                </span>
                <span className="ml-auto shrink-0 text-[11px] text-ink-500">
                  {m.width}×{m.height}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${m.name}`}
                  className="shrink-0 rounded p-1 text-ink-400 hover:bg-ink-800 hover:text-red-300"
                  onClick={() => {
                    removeMedia(m.uid)
                    getEngine()?.releaseMedia(m.uid)
                    forget(m.uid)
                  }}
                >
                  <IconTrash className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* ---------------------------------------------------------------- */}

      <Section
        title="Music"
        description="Choose a music file to play in the background."
        right={
          <Button
            variant="default"
            className="h-8"
            onClick={() => musicInput.current?.click()}
          >
            <IconMusic className="size-3.5" />
            Choose music
          </Button>
        }
      >
        <input
          ref={musicInput}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              const music = await loadMusic(f)
              commit((d) => {
                d.music = music
              })
              notify(`Found ${music.beats.length} beats in ${music.name}`)
            } catch (err) {
              notify((err as Error).message, 'error')
            }
          }}
        />
        {p.music && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 rounded-md bg-ink-850 px-2.5 py-2 ring-1 ring-ink-700">
              <span className="truncate text-[12px] font-semibold text-ink-200">
                {p.music.name}
              </span>
              <span className="ml-auto shrink-0 text-[11px] text-ink-500">
                {p.music.beats.length} beats
              </span>
              <button
                type="button"
                aria-label="Remove music"
                className="shrink-0 rounded p-1 text-ink-400 hover:bg-ink-800 hover:text-red-300"
                onClick={() => {
                  disposeMusic()
                  commit((d) => {
                    d.music = null
                  })
                }}
              >
                <IconTrash className="size-3.5" />
              </button>
            </div>
            <Slider
              label="Volume"
              min={0}
              max={100}
              suffix="%"
              value={p.music.volume}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    if (d.music) d.music.volume = v
                  },
                  m.inProgress ? { merge: 'music-vol' } : undefined,
                )
              }
            />
            <Button
              variant="default"
              className="w-full"
              disabled={!p.music.beats.length || !p.shots.length}
              onClick={() => {
                commit((d) => {
                  if (!d.music) return
                  snapShotsToBeats(d)
                })
                notify('Snapped animations to the nearest beats')
              }}
            >
              Snap animations to beats
            </Button>
          </div>
        )}
      </Section>

      {/* ---------------------------------------------------------------- */}

      <Section title="Frame" description="Change the frame around the screen.">
        <SegmentedControl
          label="Frame style"
          value={p.frame.style}
          onChange={(v) =>
            commit((d) => {
              d.frame.style = v
            })
          }
          options={[
            { value: 'standard', label: 'Standard' },
            { value: 'browser', label: 'Browser' },
            { value: 'none', label: 'None' },
          ]}
        />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <NumberField
            label="Roundness:"
            min={0}
            max={100}
            value={p.frame.cornerRadius}
            onChange={(v, m) =>
              commit(
                (d) => {
                  d.frame.cornerRadius = v
                },
                m.inProgress ? { merge: 'radius' } : undefined,
              )
            }
          />
          <div className="flex gap-2">
            <NumberField
              label="Border:"
              min={0}
              max={100}
              value={p.frame.borderWidth}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    d.frame.borderWidth = v
                  },
                  m.inProgress ? { merge: 'border' } : undefined,
                )
              }
            />
            <ColorField
              label="Border color"
              value={p.frame.borderColor}
              onChange={(v) =>
                commit((d) => {
                  d.frame.borderColor = v
                })
              }
            />
          </div>
        </div>

        {p.frame.style === 'browser' && (
          <div className="mt-3 flex flex-col gap-2">
            <SegmentedControl
              label="Browser theme"
              value={p.frame.browserTheme}
              onChange={(v) =>
                commit((d) => {
                  d.frame.browserTheme = v
                })
              }
              options={[
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
            />
            <input
              value={p.frame.browserUrl}
              aria-label="Browser URL"
              placeholder="yoursite.com"
              onChange={(e) =>
                commit(
                  (d) => {
                    d.frame.browserUrl = e.target.value
                  },
                  { merge: 'url' },
                )
              }
              className="h-8 rounded-md bg-ink-850 px-2.5 text-[12.5px] font-semibold text-ink-100 ring-1 ring-ink-700 outline-none focus:ring-brand-500"
            />
          </div>
        )}
      </Section>

      {/* ---------------------------------------------------------------- */}

      <Section
        title="Background"
        description="Choose a color, gradient or image as the background of the canvas."
        right={
          p.background.mode === 'color' ? (
            <ColorField
              label="Background color"
              value={p.background.color}
              onChange={(v) =>
                commit(
                  (d) => {
                    d.background.color = v
                  },
                  { merge: 'bgcolor' },
                )
              }
            />
          ) : undefined
        }
      >
        <SegmentedControl
          label="Background mode"
          value={p.background.mode}
          onChange={(v) =>
            commit((d) => {
              d.background.mode = v
            })
          }
          options={[
            { value: 'gradient', label: 'Gradient' },
            { value: 'color', label: 'Color' },
            { value: 'image', label: 'Image' },
          ]}
        />

        {p.background.mode === 'gradient' && (
          <div className="mt-3 grid grid-cols-6 gap-1.5">
            {GRADIENTS.map((g) => (
              <button
                key={g.id}
                type="button"
                title={g.name}
                aria-label={g.name}
                aria-pressed={p.background.gradientId === g.id}
                onClick={() =>
                  commit((d) => {
                    d.background.gradientId = g.id
                  })
                }
                style={{ backgroundImage: gradientCss(g) }}
                className={`aspect-square rounded-md ring-1 transition-transform hover:scale-105 ${
                  p.background.gradientId === g.id
                    ? 'ring-2 ring-brand-400'
                    : 'ring-ink-600'
                }`}
              />
            ))}
          </div>
        )}

        {p.background.mode === 'image' && (
          <div className="mt-3 flex flex-col gap-2">
            <input
              ref={bgInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                const url = URL.createObjectURL(f)
                const img = new Image()
                img.onload = () => {
                  getEngine()?.setBackgroundImage(img)
                  commit((d) => {
                    d.background.imageUrl = url
                  })
                }
                img.onerror = () => notify('Could not load that image', 'error')
                img.src = url
              }}
            />
            <Button
              variant="default"
              className="w-full"
              onClick={() => bgInput.current?.click()}
            >
              Choose image file
            </Button>
            <Slider
              label="Size"
              min={0.2}
              max={3}
              step={0.01}
              value={p.background.imageSize}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    d.background.imageSize = v
                  },
                  m.inProgress ? { merge: 'bgsize' } : undefined,
                )
              }
            />
            <Slider
              label="Opacity"
              min={0}
              max={100}
              suffix="%"
              value={p.background.imageStrength}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    d.background.imageStrength = v
                  },
                  m.inProgress ? { merge: 'bgop' } : undefined,
                )
              }
            />
          </div>
        )}

        <div className="mt-3 flex flex-col gap-3">
          <Slider
            label="Blur"
            min={0}
            max={100}
            suffix="%"
            value={p.background.blurStrength}
            onChange={(v, m) =>
              commit(
                (d) => {
                  d.background.blurStrength = v
                },
                m.inProgress ? { merge: 'bgblur' } : undefined,
              )
            }
          />
          <SegmentedControl
            label="Overlay"
            value={p.background.overlay}
            onChange={(v) =>
              commit((d) => {
                d.background.overlay = v
              })
            }
            options={[
              { value: 'none', label: 'No overlay' },
              { value: 'noise', label: 'Noise' },
              { value: 'dots', label: 'Dots' },
            ]}
          />
          {p.background.overlay !== 'none' && (
            <Slider
              label="Strength"
              min={0}
              max={100}
              suffix="%"
              value={p.background.overlayStrength}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    d.background.overlayStrength = v
                  },
                  m.inProgress ? { merge: 'overlay' } : undefined,
                )
              }
            />
          )}
        </div>
      </Section>

      {/* ---------------------------------------------------------------- */}

      <Section
        title="Drop shadow"
        description="Adds a drop shadow below the screen."
        right={
          <Toggle
            label="Drop shadow"
            checked={p.shadow.enabled}
            onChange={(v) =>
              commit((d) => {
                d.shadow.enabled = v
              })
            }
          />
        }
      >
        {p.shadow.enabled && (
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label="Blur:"
              min={0}
              max={100}
              value={p.shadow.blur}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    d.shadow.blur = v
                  },
                  m.inProgress ? { merge: 'shblur' } : undefined,
                )
              }
            />
            <NumberField
              label="Opacity:"
              min={0}
              max={100}
              value={p.shadow.opacity}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    d.shadow.opacity = v
                  },
                  m.inProgress ? { merge: 'shop' } : undefined,
                )
              }
            />
            <NumberField
              label="X:"
              min={-100}
              max={100}
              value={p.shadow.x}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    d.shadow.x = v
                  },
                  m.inProgress ? { merge: 'shx' } : undefined,
                )
              }
            />
            <div className="flex gap-2">
              <NumberField
                label="Y:"
                min={-100}
                max={100}
                value={p.shadow.y}
                onChange={(v, m) =>
                  commit(
                    (d) => {
                      d.shadow.y = v
                    },
                    m.inProgress ? { merge: 'shy' } : undefined,
                  )
                }
              />
              <ColorField
                label="Shadow color"
                value={p.shadow.color}
                onChange={(v) =>
                  commit((d) => {
                    d.shadow.color = v
                  })
                }
              />
            </div>
          </div>
        )}
      </Section>

      {/* ---------------------------------------------------------------- */}

      <Section
        title="Reflections"
        description="Enable realistic reflections on the media to emphasize the 3D look."
        right={
          <Toggle
            label="Reflections"
            checked={p.reflections.enabled}
            onChange={(v) =>
              commit((d) => {
                d.reflections.enabled = v
              })
            }
          />
        }
      >
        {p.reflections.enabled && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-5 gap-1.5">
              {ENVIRONMENTS.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  title={e.name}
                  aria-label={e.name}
                  aria-pressed={p.reflections.envId === e.id}
                  onClick={() =>
                    commit((d) => {
                      d.reflections.envId = e.id
                    })
                  }
                  style={{
                    background: `linear-gradient(180deg, ${e.sky}, ${e.ground})`,
                  }}
                  className={`aspect-square rounded-md ring-1 ${
                    p.reflections.envId === e.id
                      ? 'ring-2 ring-brand-400'
                      : 'ring-ink-600'
                  }`}
                />
              ))}
            </div>
            <Slider
              label="Reflectivity"
              min={0}
              max={100}
              suffix="%"
              value={p.reflections.reflectivity}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    d.reflections.reflectivity = v
                  },
                  m.inProgress ? { merge: 'refl' } : undefined,
                )
              }
            />
            <Slider
              label="Roughness"
              min={0}
              max={100}
              suffix="%"
              value={p.reflections.roughness}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    d.reflections.roughness = v
                  },
                  m.inProgress ? { merge: 'rough' } : undefined,
                )
              }
            />
            <Slider
              label="Rotation"
              min={0}
              max={360}
              suffix="°"
              value={p.reflections.rotation}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    d.reflections.rotation = v
                  },
                  m.inProgress ? { merge: 'hdrrot' } : undefined,
                )
              }
            />
            <Slider
              label="Light"
              min={0}
              max={100}
              value={p.reflections.directLightStrength}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    d.reflections.directLightStrength = v
                  },
                  m.inProgress ? { merge: 'dlight' } : undefined,
                )
              }
            />
          </div>
        )}
      </Section>

      {/* ---------------------------------------------------------------- */}

      <Section
        title="Depth of field"
        description="Make the camera focus on the near regions and blur the farther areas."
        right={
          <Toggle
            label="Depth of field"
            checked={p.dof.enabled}
            onChange={(v) =>
              commit((d) => {
                d.dof.enabled = v
              })
            }
          />
        }
      >
        {p.dof.enabled && (
          <div className="flex flex-col gap-3">
            <Slider
              label="Blur"
              min={0}
              max={100}
              suffix="%"
              value={p.dof.blurStrength}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    d.dof.blurStrength = v
                  },
                  m.inProgress ? { merge: 'dofblur' } : undefined,
                )
              }
            />
            <Slider
              label="Focus"
              min={0}
              max={10}
              step={0.1}
              value={p.dof.focalRadius}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    d.dof.focalRadius = v
                  },
                  m.inProgress ? { merge: 'doffoc' } : undefined,
                )
              }
            />
          </div>
        )}
      </Section>

      {/* ---------------------------------------------------------------- */}

      <Section
        title="Camera shake"
        description="Simulates camera shake like in the real world for extra realism."
        right={
          <Toggle
            label="Camera shake"
            checked={p.shake.enabled}
            onChange={(v) =>
              commit((d) => {
                d.shake.enabled = v
              })
            }
          />
        }
      >
        {p.shake.enabled && (
          <div className="flex flex-col gap-3">
            <Slider
              label="Strength"
              min={0}
              max={100}
              suffix="%"
              value={p.shake.strength}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    d.shake.strength = v
                  },
                  m.inProgress ? { merge: 'shakestr' } : undefined,
                )
              }
            />
            <Slider
              label="Smoothness"
              min={0}
              max={100}
              suffix="%"
              value={p.shake.smoothness}
              onChange={(v, m) =>
                commit(
                  (d) => {
                    d.shake.smoothness = v
                  },
                  m.inProgress ? { merge: 'shakesm' } : undefined,
                )
              }
            />
          </div>
        )}
      </Section>

      <Section title="Canvas">
        <Row label="Size">
          <span className="text-[12.5px] font-bold tabular-nums text-ink-200">
            {p.canvas.width} × {p.canvas.height}
          </span>
        </Row>
      </Section>
    </div>
  )
}

/** Nudges each shot boundary onto the closest detected beat. */
function snapShotsToBeats(d: {
  music: { beats: number[] } | null
  shots: { duration: number; offset: number }[]
}) {
  if (!d.music?.beats.length) return
  const beats = [...d.music.beats].sort((a, b) => a - b)
  let t = 0
  for (const s of d.shots) {
    const end = t + s.duration
    let best = end
    let dist = Infinity
    for (const b of beats) {
      const gap = Math.abs(b - end)
      if (gap < dist && b > t + 250) {
        dist = gap
        best = b
      }
    }
    if (dist <= 600) s.duration = Math.max(250, Math.round(best - t))
    s.offset = t
    t += s.duration
  }
}

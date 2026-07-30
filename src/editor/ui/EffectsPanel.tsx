import { useStore, type Project } from '../store'
import { Section, Slider, Toggle } from './controls'

type EffectKey = keyof Project['effects']

export function EffectsPanel() {
  const e = useStore((s) => s.project.effects)
  const commit = useStore((s) => s.commit)

  const set = (key: EffectKey, value: number | boolean, merge?: string) =>
    commit(
      (d) => {
        ;(d.effects[key] as number | boolean) = value
      },
      merge ? { merge } : undefined,
    )

  const slider = (
    label: string,
    key: EffectKey,
    min: number,
    max: number,
    suffix = '%',
  ) => (
    <Slider
      label={label}
      min={min}
      max={max}
      suffix={suffix}
      value={e[key] as number}
      onChange={(v, m) => set(key, v, m.inProgress ? key : undefined)}
    />
  )

  return (
    <div className="pb-24">
      <div className="border-b border-ink-800 px-5 py-4">
        <h3 className="font-heading text-[15px] font-bold">Effects</h3>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-400">
          These are 2D post-processing effects applied on the final render to
          enhance its look.
        </p>
      </div>

      <Section
        title="Tone / Color"
        description="Overall brightness and color controls."
        right={
          <Toggle
            label="Tone"
            checked={e.toneEnabled}
            onChange={(v) => set('toneEnabled', v)}
          />
        }
      >
        {e.toneEnabled && (
          <div className="flex flex-col gap-3">
            {slider('Brightness', 'toneBrightness', -100, 100)}
            {slider('Contrast', 'toneContrast', -100, 100)}
            {slider('Saturation', 'toneSaturation', -100, 100)}
            {slider('Hue', 'toneHue', -100, 100)}
          </div>
        )}
      </Section>

      <Section
        title="Vignette"
        description="Darken regions near the corners of the screen."
        right={
          <Toggle
            label="Vignette"
            checked={e.vignetteEnabled}
            onChange={(v) => set('vignetteEnabled', v)}
          />
        }
      >
        {e.vignetteEnabled && (
          <div className="flex flex-col gap-3">
            {slider('Blur', 'vignetteBlur', 0, 100)}
            {slider('Size', 'vignetteDarkness', 0, 100)}
            {slider('Opacity', 'vignetteOpacity', 0, 100)}
          </div>
        )}
      </Section>

      <Section
        title="Film grain"
        description="Adds subtle grain to mimic real camera sensors."
        right={
          <Toggle
            label="Film grain"
            checked={e.noiseEnabled}
            onChange={(v) => set('noiseEnabled', v)}
          />
        }
      >
        {e.noiseEnabled && (
          <div className="flex flex-col gap-3">
            {slider('Opacity', 'noiseOpacity', 0, 100)}
          </div>
        )}
      </Section>

      <Section
        title="Chromatic aberration"
        description="Adds color-fringing to mimic the lens of a real camera."
        right={
          <Toggle
            label="Chromatic aberration"
            checked={e.aberrationEnabled}
            onChange={(v) => set('aberrationEnabled', v)}
          />
        }
      >
        {e.aberrationEnabled && (
          <div className="flex flex-col gap-3">
            {slider('Offset', 'aberrationOffset', 0, 100)}
          </div>
        )}
      </Section>
    </div>
  )
}

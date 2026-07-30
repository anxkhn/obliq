import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'

/* -------------------------------------------------------------------------- */

export function Section({
  title,
  description,
  right,
  children,
  className = '',
}: {
  title?: ReactNode
  description?: ReactNode
  right?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={`border-b border-ink-800 px-5 py-4 ${className}`}>
      {(title || right) && (
        <div className="flex items-center justify-between gap-2">
          {title && (
            <h3 className="font-heading text-[15px] font-bold text-ink-100">
              {title}
            </h3>
          )}
          {right}
        </div>
      )}
      {description && (
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-400">
          {description}
        </p>
      )}
      {children && <div className="mt-3">{children}</div>}
    </div>
  )
}

/* -------------------------------------------------------------------------- */

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors ${
        checked ? 'bg-brand-600' : 'bg-ink-700'
      }`}
    >
      <span
        className={`absolute top-[3px] size-4 rounded-full bg-white transition-transform ${
          checked ? 'translate-x-[19px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  )
}

/* -------------------------------------------------------------------------- */

type NumberFieldProps = {
  label: string
  value: number
  min: number
  max: number
  step?: number
  suffix?: string
  onChange: (v: number, meta: { inProgress: boolean }) => void
  className?: string
}

/** Numeric input with Figma-style horizontal scrubbing on the label. */
export function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChange,
  className = '',
}: NumberFieldProps) {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const drag = useRef<{ x: number; start: number } | null>(null)

  const commit = useCallback(
    (raw: number, inProgress: boolean) => {
      const clamped = Math.max(min, Math.min(max, raw))
      const snapped =
        step >= 1 ? Math.round(clamped) : Math.round(clamped / step) * step
      onChange(+snapped.toFixed(4), { inProgress })
    },
    [min, max, step, onChange],
  )

  useEffect(() => {
    if (!drag.current) return
    const move = (e: PointerEvent) => {
      if (!drag.current) return
      const dx = e.clientX - drag.current.x
      const range = max - min
      const perPx = range / 260
      commit(drag.current.start + dx * perPx, true)
    }
    const up = () => {
      if (drag.current) commit(value, false)
      drag.current = null
      document.body.style.cursor = ''
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  })

  return (
    <div
      className={`flex h-8 items-center gap-1 rounded-md bg-ink-850 px-2 ring-1 ring-ink-700 focus-within:ring-brand-500 ${className}`}
    >
      <label
        htmlFor={id}
        onPointerDown={(e) => {
          e.preventDefault()
          drag.current = { x: e.clientX, start: value }
          document.body.style.cursor = 'ew-resize'
        }}
        className="shrink-0 cursor-ew-resize text-[11.5px] font-semibold whitespace-nowrap text-ink-400 select-none"
      >
        {label}
      </label>
      <input
        id={id}
        inputMode="numeric"
        value={draft ?? String(round(value))}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft !== null) {
            const n = parseFloat(draft)
            if (!Number.isNaN(n)) commit(n, false)
            setDraft(null)
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'Escape') {
            setDraft(null)
            ;(e.target as HTMLInputElement).blur()
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault()
            commit(value + step * (e.shiftKey ? 10 : 1), false)
          }
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            commit(value - step * (e.shiftKey ? 10 : 1), false)
          }
        }}
        className="w-full min-w-0 bg-transparent text-[12.5px] font-semibold text-ink-100 outline-none"
      />
      {suffix && (
        <span className="shrink-0 text-[11px] text-ink-500">{suffix}</span>
      )}
    </div>
  )
}

const round = (v: number) =>
  Math.abs(v) >= 100 || Number.isInteger(v) ? Math.round(v) : +v.toFixed(2)

/* -------------------------------------------------------------------------- */

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChange,
}: NumberFieldProps) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 shrink-0 text-[11.5px] font-semibold text-ink-400">
        {label}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(+e.target.value, { inProgress: true })}
        onPointerUp={(e) =>
          onChange(+(e.target as HTMLInputElement).value, { inProgress: false })
        }
        className="h-1 w-full grow cursor-pointer appearance-none rounded-full bg-ink-700"
      />
      <span className="w-11 shrink-0 text-right text-[11.5px] font-semibold tabular-nums text-ink-300">
        {round(value)}
        {suffix}
      </span>
    </div>
  )
}

/* -------------------------------------------------------------------------- */

export function ColorField({
  value,
  onChange,
  label,
}: {
  value: string
  onChange: (v: string) => void
  label: string
}) {
  const hex = value.length === 9 ? value.slice(0, 7) : value
  return (
    <label
      className="relative size-7 shrink-0 cursor-pointer overflow-hidden rounded-full ring-1 ring-ink-600"
      title={label}
      style={{ background: value }}
    >
      <input
        type="color"
        aria-label={label}
        value={hex}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  )
}

/* -------------------------------------------------------------------------- */

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: ReactNode; title?: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex gap-1 rounded-lg bg-ink-850 p-1 ring-1 ring-ink-700"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={`flex-1 rounded-md px-2 py-1.5 text-[12px] font-semibold transition-colors ${
            value === o.value
              ? 'bg-brand-600 text-white'
              : 'text-ink-300 hover:bg-ink-800'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* -------------------------------------------------------------------------- */

export function Button({
  children,
  onClick,
  variant = 'default',
  className = '',
  disabled,
  title,
  ...rest
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'default' | 'primary' | 'ghost' | 'danger'
  className?: string
  disabled?: boolean
  title?: string
} & Record<string, unknown>) {
  const styles = {
    default:
      'bg-ink-800 text-ink-100 hover:bg-ink-700 ring-1 ring-ink-700 disabled:opacity-40',
    primary:
      'bg-brand-600 text-white hover:bg-brand-500 disabled:opacity-40 shadow-lg shadow-brand-700/25',
    ghost: 'text-ink-300 hover:bg-ink-800 disabled:opacity-40',
    danger:
      'bg-red-600/15 text-red-300 hover:bg-red-600/25 ring-1 ring-red-600/30',
  }[variant]

  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3.5 text-[13px] font-bold transition-colors disabled:cursor-not-allowed ${styles} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}

/* -------------------------------------------------------------------------- */

export function Row({
  label,
  children,
}: {
  label: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[12.5px] font-semibold text-ink-300">{label}</span>
      {children}
    </div>
  )
}

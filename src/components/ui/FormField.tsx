import { useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

const control =
  'w-full rounded-xl border border-line bg-surface-2 px-4 text-sm text-white placeholder:text-ash/70 ' +
  'transition-colors focus:border-lime focus:outline-none aria-[invalid=true]:border-danger disabled:opacity-50'

interface FieldWrapperProps {
  label?: ReactNode
  error?: string
  hint?: ReactNode
  id: string
  children: ReactNode
}

function FieldWrapper({ label, error, hint, id, children }: FieldWrapperProps) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-white/90">
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-ash">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

type FieldProps = { label?: ReactNode; error?: string; hint?: ReactNode }

export function Input({ label, error, hint, id, className, ...props }: ComponentProps<'input'> & FieldProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  return (
    <FieldWrapper label={label} error={error} hint={hint} id={fieldId}>
      <input
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
        className={cn(control, 'h-11', className)}
        {...props}
      />
    </FieldWrapper>
  )
}

export function Textarea({ label, error, hint, id, className, ...props }: ComponentProps<'textarea'> & FieldProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  return (
    <FieldWrapper label={label} error={error} hint={hint} id={fieldId}>
      <textarea
        id={fieldId}
        aria-invalid={error ? true : undefined}
        className={cn(control, 'min-h-24 py-3', className)}
        {...props}
      />
    </FieldWrapper>
  )
}

export function Select({
  label,
  error,
  hint,
  id,
  className,
  options,
  placeholder,
  ...props
}: ComponentProps<'select'> & FieldProps & { options: { value: string; label: string }[]; placeholder?: string }) {
  const autoId = useId()
  const fieldId = id ?? autoId
  return (
    <FieldWrapper label={label} error={error} hint={hint} id={fieldId}>
      <select id={fieldId} aria-invalid={error ? true : undefined} className={cn(control, 'h-11', className)} {...props}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldWrapper>
  )
}

export function Checkbox({ label, error, id, className, ...props }: Omit<ComponentProps<'input'>, 'type'> & FieldProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={fieldId} className="flex cursor-pointer items-start gap-3 text-sm text-white/90">
        <input
          id={fieldId}
          type="checkbox"
          aria-invalid={error ? true : undefined}
          className={cn('mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-lime', className)}
          {...props}
        />
        <span>{label}</span>
      </label>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

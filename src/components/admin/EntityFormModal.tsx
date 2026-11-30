import { useState } from 'react'
import { Button, Checkbox, Input, Modal, Select, Textarea } from '@/components/ui'
import { ChipSelect } from '@/components/forms/ChipSelect'
import { parseValues, toRaw, type FieldDef, type Raw } from './entityForm'

export type { FieldDef } from './entityForm'

/** Formulário genérico do painel (planos, cupons, alimentos, exercícios, materiais). */
export function EntityFormModal({ open, title, fields, initial = {}, onClose, onSubmit }: { open: boolean; title: string; fields: FieldDef[]; initial?: Record<string, unknown>; onClose: () => void; onSubmit: (values: Record<string, unknown>) => Promise<void> }) {
  const [raw, setRaw] = useState<Raw>(() => toRaw(fields, initial))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const set = (name: string, value: string | boolean | string[]) => setRaw((r) => ({ ...r, [name]: value }))

  const submit = async () => {
    const { values, errors } = parseValues(fields, raw)
    setErrors(errors)
    if (Object.keys(errors).length) return
    setBusy(true)
    try {
      await onSubmit(values)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={busy} onClick={submit}>
            Salvar
          </Button>
        </>
      }
    >
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        {fields.map((f) => {
          const id = `f-${f.name}`
          const common = { id, label: `${f.label}${f.required ? ' *' : ''}`, error: errors[f.name], hint: f.hint }
          if (f.type === 'checkbox') return <Checkbox key={f.name} id={id} label={f.label} checked={Boolean(raw[f.name])} onChange={(e) => set(f.name, e.target.checked)} />
          if (f.type === 'textarea' || f.type === 'tags') return <Textarea key={f.name} {...common} rows={f.type === 'tags' ? 4 : 5} value={String(raw[f.name] ?? '')} onChange={(e) => set(f.name, e.target.value)} placeholder={f.type === 'tags' ? 'Um item por linha' : f.placeholder} />
          if (f.type === 'select') return <Select key={f.name} {...common} value={String(raw[f.name] ?? '')} onChange={(e) => set(f.name, e.target.value)} options={f.options ?? []} placeholder="Selecione" />
          if (f.type === 'multiselect')
            return (
              <div key={f.name}>
                <p className="mb-1.5 text-sm font-medium">{common.label}</p>
                <ChipSelect options={f.options ?? []} value={raw[f.name] as string[]} onChange={(v) => set(f.name, v)} />
                {errors[f.name] && <p className="mt-1 text-xs text-danger">{errors[f.name]}</p>}
              </div>
            )
          return (
            <Input
              key={f.name}
              {...common}
              type={f.type === 'datetime' ? 'datetime-local' : 'text'}
              inputMode={f.type === 'number' || f.type === 'money' ? 'decimal' : undefined}
              value={String(raw[f.name] ?? '')}
              onChange={(e) => set(f.name, e.target.value)}
              placeholder={f.type === 'money' ? '0,00' : f.placeholder}
            />
          )
        })}
      </form>
    </Modal>
  )
}

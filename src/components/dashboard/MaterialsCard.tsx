import { useState } from 'react'
import { BookOpen } from 'lucide-react'
import { Card, CardHeader, Modal } from '@/components/ui'
import { useAsync } from '@/hooks/useAsync'
import { requireSupabase } from '@/lib/supabase'

interface Material { id: string; title: string; category: string; body: string }

async function listPublished(): Promise<Material[]> {
  const { data, error } = await requireSupabase().from('educational_materials').select('id, title, category, body').eq('is_published', true).order('created_at', { ascending: false }).limit(4)
  if (error) throw error
  return (data ?? []) as Material[]
}

/** Conteúdos educativos publicados pelo administrador. Some quando não há materiais. */
export function MaterialsCard() {
  const items = useAsync(listPublished, [])
  const [open, setOpen] = useState<Material | null>(null)
  if (!items.data?.length) return null
  return (
    <Card className="p-4">
      <CardHeader icon={<BookOpen size={16} />} title="Conteúdos para você" />
      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
        {items.data.map((m) => (
          <li key={m.id}>
            <button type="button" onClick={() => setOpen(m)} className="w-full rounded-xl bg-surface-2 p-3 text-left hover:ring-1 hover:ring-lime/40">
              <p className="text-[11px] uppercase tracking-wider text-lime">{m.category}</p>
              <p className="font-medium">{m.title}</p>
            </button>
          </li>
        ))}
      </ul>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.title ?? ''}>
        <p className="whitespace-pre-line text-sm text-ash">{open?.body}</p>
      </Modal>
    </Card>
  )
}

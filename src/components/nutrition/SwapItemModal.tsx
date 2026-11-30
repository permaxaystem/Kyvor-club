import { Modal } from '@/components/ui'
import { FoodSearch } from './FoodSearch'
import type { FoodRow, MealItemRow } from '@/types/domain'

/** Troca de alimento: o servidor calcula a quantidade equivalente em calorias. */
export function SwapItemModal({ item, onClose, onConfirm }: { item: MealItemRow | null; onClose: () => void; onConfirm: (item: MealItemRow, food: FoodRow) => Promise<void> }) {
  return (
    <Modal open={!!item} onClose={onClose} title={item ? `Trocar ${item.name}` : 'Trocar alimento'}>
      <p className="mb-3 text-sm text-ash">Escolha um substituto. A quantidade é recalculada para manter as calorias equivalentes.</p>
      {item && <FoodSearch showGrams={false} actionLabel="Trocar" onPick={(food) => onConfirm(item, food)} />}
    </Modal>
  )
}

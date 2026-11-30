import { requireSupabase } from '@/lib/supabase'
import { invokeEdgeFunction } from '@/services/edgeFunctions'

export async function updateProfileName(userId: string, fullName: string) {
  const { error } = await requireSupabase().from('profiles').update({ full_name: fullName.trim() }).eq('id', userId)
  if (error) throw error
}

/** LGPD: exporta todos os dados do usuário em JSON e inicia o download. */
export async function exportMyData(): Promise<void> {
  const { data, error } = await requireSupabase().rpc('export_my_data')
  if (error) throw error
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `kyvor-club-meus-dados-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}

/** LGPD: exclui definitivamente a conta e os dados (Edge Function com service role). */
export async function deleteMyAccount(confirmation: string): Promise<void> {
  await invokeEdgeFunction<{ deleted: true }>('manage-account', { action: 'delete_account', confirmation })
  await requireSupabase().auth.signOut()
}

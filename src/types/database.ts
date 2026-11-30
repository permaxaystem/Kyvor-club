/**
 * Tipos do banco gerados pelo Supabase CLI.
 * Regenerar após cada migration (Fase 2 em diante):
 *   npx supabase gen types typescript --project-id <id> > src/types/database.ts
 *
 * Fase 1: esqueleto vazio, compatível com o cliente tipado.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: Record<string, never>
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}

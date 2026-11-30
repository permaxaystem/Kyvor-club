/**
 * Build do MODO DEMONSTRAÇÃO (dados de exemplo, sem backend), para visualizar
 * o app navegável fora de um projeto Supabase. Não é usado em produção.
 *   npm run build:demo   →  dist-demo/
 */
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// Projeto fictício: todas as chamadas são respondidas por demo/mock-fetch.ts no navegador.
process.env.VITE_SUPABASE_URL = 'https://kyvor-demo.supabase.co'
process.env.VITE_SUPABASE_ANON_KEY = 'demo-anon-key-sem-backend-real'

export default defineConfig({
  root: 'demo',
  envDir: false,
  base: './',
  publicDir: fileURLToPath(new URL('./public', import.meta.url)),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@engine': fileURLToPath(new URL('./supabase/functions/_shared/engine', import.meta.url)),
    },
  },
  build: { outDir: fileURLToPath(new URL('./dist-demo', import.meta.url)), emptyOutDir: true },
})

#!/usr/bin/env node
/**
 * Importa uma tabela de composição de alimentos (TACO ou TBCA) para public.food_database.
 *
 * NÃO contém valores nutricionais embutidos: os dados vêm do arquivo oficial que você baixar.
 *  - TACO 4ª ed. (NEPA/UNICAMP): https://www.nepa.unicamp.br/ (uso livre com citação da fonte).
 *  - TBCA (USP/FoRC): https://www.tbca.net.br/ (verifique os termos de uso antes de importar).
 *
 * Converta a planilha oficial para CSV (UTF-8) com as colunas (cabeçalho obrigatório, ordem livre):
 *   codigo,nome,categoria,energia_kcal,proteina_g,carboidrato_g,lipidios_g,fibra_g,sodio_mg[,medida_caseira,gramas_por_unidade]
 * Valores "NA" viram nulo; "Tr" (traço) vira 0. Linhas sem energia/macros são ignoradas.
 *
 * Uso:
 *   node scripts/import-foods.mjs --source TACO --version "4a edicao 2011" --file taco.csv > supabase/foods_taco.sql
 *   psql "$DATABASE_URL" -f supabase/foods_taco.sql      (ou cole no SQL Editor do Supabase)
 */
import { readFileSync } from 'node:fs'

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => (cur.startsWith('--') ? [...acc, [cur.slice(2), arr[i + 1]]] : acc), []),
)
if (!args.file || !['TACO', 'TBCA'].includes(args.source)) {
  console.error('Uso: node scripts/import-foods.mjs --source TACO|TBCA --version "<versão>" --file <arquivo.csv>')
  process.exit(1)
}

export function parseCsv(text) {
  const delim = (text.split('\n')[0].match(/;/g)?.length ?? 0) > (text.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ','
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === delim) { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.filter((r) => r.some((x) => x.trim() !== ''))
}

const num = (v) => {
  if (v == null) return null
  const s = String(v).trim()
  if (s === '' || /^(NA|N\/A|\*|-)$/i.test(s)) return null
  if (/^tr$/i.test(s)) return 0
  const n = Number(s.replace(/\./g, (m, off, str) => (str.includes(',') ? '' : m)).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}
const q = (s) => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`)
const n = (x) => (x == null ? 'null' : String(Math.round(x * 100) / 100))

const [header, ...data] = parseCsv(readFileSync(args.file, 'utf8').replace(/^﻿/, ''))
const idx = Object.fromEntries(header.map((h, i) => [h.trim().toLowerCase(), i]))
for (const col of ['codigo', 'nome', 'categoria', 'energia_kcal', 'proteina_g', 'carboidrato_g', 'lipidios_g']) {
  if (!(col in idx)) { console.error(`Coluna obrigatória ausente: ${col}`); process.exit(1) }
}

let ok = 0, skipped = 0
const values = []
for (const r of data) {
  const get = (c) => (c in idx ? r[idx[c]] : undefined)
  const kcal = num(get('energia_kcal')), p = num(get('proteina_g')), c = num(get('carboidrato_g')), f = num(get('lipidios_g'))
  if (kcal == null || p == null || c == null || f == null || !get('nome')?.trim()) { skipped++; continue }
  values.push(`(${q(get('nome').trim())}, ${q((get('categoria') ?? 'Outros').trim())}, 100, ${n(kcal)}, ${n(p)}, ${n(c)}, ${n(f)}, ${n(num(get('fibra_g')))}, ${n(num(get('sodio_mg')))}, ${q(get('medida_caseira')?.trim() || null)}, ${n(num(get('gramas_por_unidade')))}, '${args.source}', ${q(String(get('codigo')).trim())}, ${q(args.version ?? null)})`)
  ok++
}

process.stdout.write(`-- Importação ${args.source} (${args.version ?? 's/ versão'}): ${ok} alimentos, ${skipped} linhas ignoradas.\n`)
process.stdout.write(`insert into public.food_database (name, category, reference_amount_g, kcal, protein_g, carbs_g, fat_g, fiber_g, sodium_mg, household_measure, grams_per_unit, source, source_code, source_version) values\n`)
process.stdout.write(values.join(',\n'))
process.stdout.write(`\non conflict (source, source_code) where source_code is not null do update set
  name = excluded.name, category = excluded.category, kcal = excluded.kcal, protein_g = excluded.protein_g,
  carbs_g = excluded.carbs_g, fat_g = excluded.fat_g, fiber_g = excluded.fiber_g, sodium_mg = excluded.sodium_mg,
  source_version = excluded.source_version, updated_at = now();\n`)
console.error(`OK: ${ok} alimentos; ignoradas: ${skipped}`)

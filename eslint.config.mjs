// ESLint 9 (configuración plana). Next 16 eliminó `next lint`; se usa `eslint .`.
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

const config = [
  ...nextVitals,
  ...nextTs,
  { ignores: ['.next/**', 'node_modules/**', 'out/**', 'build/**', '**/* 2.*', 'supabase 2/**'] },
]

export default config

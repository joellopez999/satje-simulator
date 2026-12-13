#!/usr/bin/env node
// Crea o actualiza un usuario administrador con contraseña cifrada (scrypt), igual que lib/server-auth.ts.
// Uso:
//   SUPABASE_URL=http://127.0.0.1:54331 SUPABASE_SERVICE_ROLE_KEY=... \
//     node scripts/crear-admin.mjs correo@dominio "Nombre" [contraseña]
// Si no se da contraseña, genera una aleatoria y la muestra una sola vez.
import { randomBytes, scryptSync, randomUUID } from 'crypto'

const [email, name = 'Administrador', given] = process.argv.slice(2)
const url = (process.env.SUPABASE_URL || process.env.SUPABASE_INTERNAL_URL || '').replace(/\/$/, '')
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!email || !url || !key) {
  console.error('Uso: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/crear-admin.mjs correo "Nombre" [contraseña]')
  process.exit(1)
}
const password = given || randomBytes(12).toString('base64url')
const salt = randomBytes(16)
const hashed = `scrypt$${salt.toString('base64')}$${scryptSync(password, salt, 64).toString('base64')}`

const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }
const rest = (path, init = {}) => fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init.headers || {}) } })

const found = await (await rest(`users?email=eq.${encodeURIComponent(email.toLowerCase())}&select=id`)).json()
let id = found[0]?.id
if (id) {
  await rest(`users?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ role: 'admin', is_active: true, name }) })
} else {
  id = randomUUID()
  const r = await rest('users', { method: 'POST', body: JSON.stringify({ id, email: email.toLowerCase(), name, role: 'admin', is_active: true }) })
  if (!r.ok) { console.error('No se pudo crear el usuario:', await r.text()); process.exit(1) }
}
await rest(`user_passwords?user_id=eq.${id}`, { method: 'DELETE' })
const r = await rest('user_passwords', { method: 'POST', body: JSON.stringify({ user_id: id, password: hashed, is_temporary: false }) })
if (!r.ok) { console.error('No se pudo guardar la contraseña:', await r.text()); process.exit(1) }
console.log(`Administrador listo: ${email.toLowerCase()}`)
if (!given) console.log(`Contraseña generada (guárdela, no se vuelve a mostrar): ${password}`)

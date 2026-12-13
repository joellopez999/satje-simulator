// Puerta de entrada a la API REST de Supabase (PostgREST) para el navegador.
//
// El navegador ya no habla directo con Supabase: lo hace con esta ruta, que reenvía a
// SUPABASE_INTERNAL_URL solo lo permitido:
//   - Sin sesión: solo lectura (GET/HEAD) de las tablas de la consulta pública de procesos.
//   - Con sesión: lectura y escritura de las tablas del simulador.
//   - Nunca: user_passwords; cambios en users, roles o system_config (van por /api/... con
//     permisos de administrador); RPC y esquemas que no sean public.
import { getSession } from '@/lib/server-auth'

const UPSTREAM = (process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')

const PUBLIC_READ = new Set(['processes', 'procesos', 'expedientes', 'actividades'])
const NEVER = new Set(['user_passwords'])
const ADMIN_API_ONLY_WRITE = new Set(['users', 'roles', 'system_config', 'roles_permisos'])

const FORWARD_REQUEST_HEADERS = ['apikey', 'authorization', 'content-type', 'accept', 'prefer', 'range', 'range-unit', 'x-client-info']
const FORWARD_RESPONSE_HEADERS = ['content-type', 'content-range', 'preference-applied', 'location']

function deny(status: number, message: string) {
  return new Response(JSON.stringify({ message, code: 'SATJE_DENIED' }), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

async function handle(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  if (!UPSTREAM) return deny(500, 'Supabase no está configurado en el servidor.')
  const { path } = await ctx.params
  const table = path[0] || ''
  const method = request.method.toUpperCase()
  const isRead = method === 'GET' || method === 'HEAD'

  // Solo tablas del esquema public; nada de RPC ni de cambiar de esquema.
  if (!table || table === 'rpc' || path.length > 1) return deny(404, 'Recurso no disponible.')
  const profile = request.headers.get('accept-profile') || request.headers.get('content-profile')
  if (profile && profile !== 'public') return deny(403, 'Esquema no permitido.')
  if (NEVER.has(table)) return deny(403, 'Recurso no disponible.')

  const session = getSession(request)
  if (!session && !(isRead && PUBLIC_READ.has(table))) return deny(401, 'Inicie sesión para continuar.')
  if (!isRead && ADMIN_API_ONLY_WRITE.has(table)) return deny(403, 'Use el panel de administración.')

  // Bloquear también el acceso indirecto por recursos embebidos (select=*,tabla(*)).
  const url = new URL(request.url)
  let query: string
  try {
    query = decodeURIComponent(url.search).toLowerCase()
  } catch {
    return deny(400, 'Consulta inválida.')
  }
  if (query.includes('user_passwords')) return deny(403, 'Recurso no disponible.')
  if (!session && /\busers\b/.test(query)) return deny(401, 'Inicie sesión para continuar.')

  const target = `${UPSTREAM}/rest/v1/${encodeURIComponent(table)}${url.search}`
  const headers = new Headers()
  for (const h of FORWARD_REQUEST_HEADERS) {
    const v = request.headers.get(h)
    if (v) headers.set(h, v)
  }
  const upstream = await fetch(target, {
    method,
    headers,
    body: isRead ? undefined : await request.arrayBuffer(),
    cache: 'no-store',
  })
  const outHeaders = new Headers()
  for (const h of FORWARD_RESPONSE_HEADERS) {
    const v = upstream.headers.get(h)
    if (v) outHeaders.set(h, v)
  }
  return new Response(method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers: outHeaders })
}

export const GET = handle
export const HEAD = handle
export const POST = handle
export const PATCH = handle
export const PUT = handle
export const DELETE = handle

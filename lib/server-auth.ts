// Autenticación del lado del servidor para SATJE Simulator.
// Solo se importa desde rutas de API y desde proxy.ts: nunca desde componentes 'use client'.
//
// - Contraseñas: scrypt con sal aleatoria ("scrypt$<sal>$<hash>"). Las contraseñas antiguas en
//   texto plano se aceptan una vez y se vuelven a guardar cifradas al iniciar sesión.
// - Sesión: cookie httpOnly firmada con HMAC-SHA256 (AUTH_SECRET o, si falta, la clave de
//   servicio de Supabase). El navegador no puede leerla ni falsificarla.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'crypto'
import { NextResponse } from 'next/server'

export const SESSION_COOKIE = 'satje_session'
const SESSION_HOURS = 12

export type Role = 'admin' | 'juez' | 'secretario' | 'abogado' | 'tercero' | 'public'

export interface SessionUser {
  id: string
  email: string
  name: string
  role: Role
}

function authSecret(): string {
  const secret = process.env.AUTH_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret) throw new Error('Falta AUTH_SECRET (o SUPABASE_SERVICE_ROLE_KEY) para firmar sesiones')
  return secret
}

// ---------- Contraseñas ----------

export function hashPassword(password: string): string {
  const salt = randomBytes(16)
  const hash = scryptSync(password, salt, 64)
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`
}

function safeEqual(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Verifica una contraseña. `needsRehash` indica que estaba guardada en texto plano. */
export function verifyPassword(password: string, stored: string | null | undefined): { ok: boolean; needsRehash: boolean } {
  if (!stored) return { ok: false, needsRehash: false }
  if (stored.startsWith('scrypt$')) {
    const [, saltB64, hashB64] = stored.split('$')
    if (!saltB64 || !hashB64) return { ok: false, needsRehash: false }
    const expected = Buffer.from(hashB64, 'base64')
    const actual = scryptSync(password, Buffer.from(saltB64, 'base64'), expected.length)
    return { ok: safeEqual(actual, expected), needsRehash: false }
  }
  // Formato antiguo (texto plano): comparar en tiempo constante y pedir que se cifre.
  const ok = safeEqual(Buffer.from(password, 'utf8'), Buffer.from(stored, 'utf8'))
  return { ok, needsRehash: ok }
}

// ---------- Sesión ----------

function sign(payload: string): string {
  return createHmac('sha256', authSecret()).update(payload).digest('base64url')
}

export function createSessionToken(user: SessionUser): string {
  const payload = Buffer.from(
    JSON.stringify({ ...user, exp: Date.now() + SESSION_HOURS * 3600 * 1000 })
  ).toString('base64url')
  return `${payload}.${sign(payload)}`
}

export function readSessionToken(token: string | undefined | null): SessionUser | null {
  if (!token) return null
  const [payload, signature] = token.split('.')
  if (!payload || !signature) return null
  if (!safeEqual(Buffer.from(signature), Buffer.from(sign(payload)))) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (typeof data.exp !== 'number' || data.exp < Date.now()) return null
    return { id: data.id, email: data.email, name: data.name, role: data.role }
  } catch {
    return null
  }
}

function cookieFromHeader(header: string | null, name: string): string | null {
  if (!header) return null
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return decodeURIComponent(v.join('='))
  }
  return null
}

export function getSession(request: Request): SessionUser | null {
  return readSessionToken(cookieFromHeader(request.headers.get('cookie'), SESSION_COOKIE))
}

export function setSessionCookie(response: NextResponse, user: SessionUser): void {
  response.cookies.set(SESSION_COOKIE, createSessionToken(user), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_HOURS * 3600,
  })
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 })
}

/**
 * Exige sesión (y opcionalmente uno de los roles indicados).
 * Devuelve el usuario, o una respuesta 401/403 que la ruta debe devolver tal cual.
 */
export function requireSession(request: Request, roles?: Role[]): SessionUser | NextResponse {
  const user = getSession(request)
  if (!user) return NextResponse.json({ error: 'Inicie sesión para continuar.' }, { status: 401 })
  if (roles && !roles.includes(user.role)) {
    return NextResponse.json({ error: 'No tiene permiso para esta acción.' }, { status: 403 })
  }
  return user
}

// ---------- Límite de intentos (memoria del proceso) ----------

const attempts = new Map<string, number[]>()

/** IP del cliente. Detrás de Tailscale Funnel la real es el último valor de X-Forwarded-For. */
export function clientIp(request: Request): string {
  const xff = request.headers.get('x-forwarded-for')
  if (xff) {
    const parts = xff.split(',').map((p) => p.trim()).filter(Boolean)
    if (parts.length) return parts[parts.length - 1]
  }
  return request.headers.get('x-real-ip') || 'desconocida'
}

/** true si la clave superó `max` intentos fallidos en `windowMs`. */
export function isRateLimited(key: string, max = 8, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now()
  const recent = (attempts.get(key) || []).filter((t) => now - t < windowMs)
  attempts.set(key, recent)
  return recent.length >= max
}

export function recordFailedAttempt(key: string): void {
  const list = attempts.get(key) || []
  list.push(Date.now())
  attempts.set(key, list)
}

export function clearAttempts(key: string): void {
  attempts.delete(key)
}

// ---------- Código del curso ----------
// Si COURSE_ACCESS_CODE está definido, nadie ve satje sin ingresarlo antes. La cookie guarda un
// HMAC del código: si se cambia el código, las cookies anteriores dejan de servir.
export const COURSE_COOKIE = 'satje_curso'
const COURSE_DAYS = 120

export function courseCodeRequired(): boolean {
  return Boolean(process.env.COURSE_ACCESS_CODE)
}

function courseToken(): string {
  return createHmac('sha256', authSecret()).update(`curso:${process.env.COURSE_ACCESS_CODE || ''}`).digest('base64url')
}

export function checkCourseCode(code: string): boolean {
  const expected = Buffer.from((process.env.COURSE_ACCESS_CODE || '').trim().toLowerCase())
  const given = Buffer.from(String(code || '').trim().toLowerCase())
  return expected.length > 0 && expected.length === given.length && timingSafeEqual(expected, given)
}

export function hasCourseAccess(request: Request): boolean {
  if (!courseCodeRequired()) return true
  const value = cookieFromHeader(request.headers.get('cookie'), COURSE_COOKIE)
  if (!value) return false
  const a = Buffer.from(value)
  const b = Buffer.from(courseToken())
  return a.length === b.length && timingSafeEqual(a, b)
}

export function setCourseCookie(response: NextResponse): void {
  response.cookies.set(COURSE_COOKIE, courseToken(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: COURSE_DAYS * 24 * 60 * 60,
  })
}

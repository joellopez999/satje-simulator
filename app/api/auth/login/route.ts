import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import {
  clearAttempts,
  clientIp,
  hashPassword,
  isRateLimited,
  recordFailedAttempt,
  setSessionCookie,
  verifyPassword,
  type SessionUser,
} from '@/lib/server-auth'

const GENERIC_ERROR = 'Correo o contraseña incorrectos.'

export async function POST(request: Request) {
  let body: { email?: string; password?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 })
  }
  const email = String(body.email || '').trim().toLowerCase()
  const password = String(body.password || '')
  if (!email || !password) {
    return NextResponse.json({ error: 'Ingrese correo y contraseña.' }, { status: 400 })
  }

  const ipKey = `ip:${clientIp(request)}`
  const emailKey = `email:${email}`
  if (isRateLimited(ipKey, 20) || isRateLimited(emailKey, 8)) {
    return NextResponse.json(
      { error: 'Demasiados intentos. Espere 15 minutos e intente de nuevo.' },
      { status: 429 }
    )
  }

  const { data: user } = await supabaseAdmin
    .from('users')
    .select('id, email, name, role, is_active')
    .ilike('email', email.replace(/[\\%_]/g, (c) => `\\${c}`))
    .maybeSingle()

  const { data: pw } = user
    ? await supabaseAdmin
        .from('user_passwords')
        .select('id, password, is_temporary')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
    : { data: null }

  const check = verifyPassword(password, pw?.password)

  if (!user || user.is_active === false || !check.ok) {
    recordFailedAttempt(ipKey)
    recordFailedAttempt(emailKey)
    return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 })
  }

  if (check.needsRehash && pw) {
    await supabaseAdmin.from('user_passwords').update({ password: hashPassword(password) }).eq('id', pw.id)
  }
  clearAttempts(emailKey)

  const sessionUser: SessionUser = { id: user.id, email: user.email, name: user.name, role: user.role }
  const response = NextResponse.json({
    user: { ...sessionUser, loginTime: new Date().toISOString() },
    mustChangePassword: Boolean(pw?.is_temporary),
  })
  setSessionCookie(response, sessionUser)
  return response
}

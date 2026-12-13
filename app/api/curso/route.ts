import { NextResponse } from 'next/server'
import { checkCourseCode, clientIp, clearAttempts, isRateLimited, recordFailedAttempt, setCourseCookie } from '@/lib/server-auth'

// POST { code } -> deja la cookie del curso si el código es correcto.
export async function POST(request: Request) {
  const key = `curso:${clientIp(request)}`
  if (isRateLimited(key, 15)) {
    return NextResponse.json({ error: 'Demasiados intentos. Espere 15 minutos.' }, { status: 429 })
  }
  const body = await request.json().catch(() => ({}))
  if (!checkCourseCode(body?.code)) {
    recordFailedAttempt(key)
    return NextResponse.json({ error: 'Código del curso incorrecto.' }, { status: 401 })
  }
  clearAttempts(key)
  const response = NextResponse.json({ ok: true })
  setCourseCookie(response)
  return response
}

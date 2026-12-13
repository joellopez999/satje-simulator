import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { clearSessionCookie, getSession } from '@/lib/server-auth'

// Confirma la sesión contra la base: si el usuario fue desactivado o cambió de rol, se refleja aquí.
export async function GET(request: Request) {
  const session = getSession(request)
  if (!session) return NextResponse.json({ user: null }, { status: 401 })

  const { data: user } = await supabaseAdmin
    .from('users')
    .select('id, email, name, role, is_active')
    .eq('id', session.id)
    .maybeSingle()

  if (!user || user.is_active === false || user.role !== session.role) {
    const response = NextResponse.json({ user: null }, { status: 401 })
    clearSessionCookie(response)
    return response
  }
  return NextResponse.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } })
}

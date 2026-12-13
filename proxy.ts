// Next 16: proxy (antes middleware). Protege las páginas de administración y de pruebas.
// La seguridad de los datos está en las rutas de API y en app/rest/v1; esto evita además que
// alguien sin sesión de administrador abra esas pantallas.
import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/server-auth'

const ADMIN_PAGES = ['/admin', '/debug-auth', '/testing', '/test', '/test-dropdown', '/simple']

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const isAdminPage = ADMIN_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  if (!isAdminPage) return NextResponse.next()

  const user = getSession(request)
  if (user?.role === 'admin') return NextResponse.next()

  const login = new URL('/auth/login', request.url)
  return NextResponse.redirect(login)
}

export const config = {
  matcher: ['/admin/:path*', '/debug-auth/:path*', '/testing/:path*', '/test/:path*', '/test-dropdown/:path*', '/simple/:path*'],
}

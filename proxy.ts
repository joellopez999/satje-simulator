// Next 16: proxy (antes middleware).
// 1) Si COURSE_ACCESS_CODE está definido, todo satje (páginas, API y /rest) pide primero el
//    código del curso.
// 2) Las páginas de administración y de pruebas solo se abren con sesión de administrador.
// La seguridad de los datos sigue en las rutas de API y en app/rest/v1.
import { NextResponse, type NextRequest } from 'next/server'
import { getSession, hasCourseAccess } from '@/lib/server-auth'

const ADMIN_PAGES = ['/admin', '/debug-auth', '/testing', '/test', '/test-dropdown', '/simple']
const OPEN_PATHS = ['/curso', '/api/curso', '/api/telegram/webhook']

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl

  const isOpen = OPEN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  if (!isOpen && !hasCourseAccess(request)) {
    if (pathname.startsWith('/api/') || pathname.startsWith('/rest/')) {
      return NextResponse.json({ error: 'Falta el código del curso.' }, { status: 401 })
    }
    const url = new URL('/curso', request.url)
    url.searchParams.set('next', pathname + search)
    return NextResponse.redirect(url)
  }

  const isAdminPage = ADMIN_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  if (isAdminPage && getSession(request)?.role !== 'admin') {
    return NextResponse.redirect(new URL('/auth/login', request.url))
  }
  return NextResponse.next()
}

export const config = {
  // Todo menos archivos estáticos de Next e íconos.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)'],
}

import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getToken } from 'next-auth/jwt'

/**
 * Middleware auth.
 *
 * MODE AWAM (deployment Vercel tanpa login):
 *   Tetapkan env PUBLIC_MODE=1 → semua route dibenarkan tanpa log masuk.
 *   Sesuai untuk penggunaan dalaman sekolah (URL tidak disiarkan).
 *
 * MODE BERAUTH (default):
 *   Semua route (page + API) memerlukan sesi log masuh.
 *   - Halaman tanpa sesi → alihkan ke /login
 *   - API tanpa sesi → 401 JSON
 */
export async function middleware(req: NextRequest) {
  // Mode awam: luluskan semua permintaan tanpa semakan sesi
  if (process.env.PUBLIC_MODE === '1') return NextResponse.next()

  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (token) return NextResponse.next()

  if (req.nextUrl.pathname.startsWith('/api')) {
    return NextResponse.json(
      { error: 'Tidak dibenarkan. Sila log masuk.' },
      { status: 401 },
    )
  }

  const loginUrl = new URL('/login', req.url)
  loginUrl.searchParams.set('callbackUrl', req.nextUrl.pathname)
  return NextResponse.redirect(loginUrl)
}

// Lindungi semua route kecuali: login, NextAuth API, fail statik, logo, dashboard.
export const config = {
  matcher: ['/((?!login|api/auth|_next/static|_next/image|favicon.ico|logo|dashboard.html).*)'],
}

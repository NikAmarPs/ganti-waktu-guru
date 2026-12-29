import type { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'

/**
 * Auth.js / NextAuth v4 — Credentials Provider untuk 3 pengguna sahaja.
 *
 * Peranan (role):
 *  - ADMIN     : superadmin — pengurusan database (upload jadual) + pengurusan ganti
 *  - PENTADBIR : pentadbir sekolah — pengurusan ganti + kehadiran guru + snapshot
 *  - GURU      : Jawatankuasa Jadual Waktu — pengurusan ganti + kehadiran guru
 */
export const authOptions: NextAuthOptions = {
  session: { strategy: 'jwt' },
  pages: { signIn: '/login' },
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        username: { label: 'Nama Pengguna', type: 'text' },
        password: { label: 'Kata Laluan', type: 'password' },
      },
      async authorize(credentials) {
        const username = credentials?.username?.trim().toLowerCase()
        const password = credentials?.password
        if (!username || !password) return null

        const user = await db.user.findUnique({ where: { username } })
        if (!user) return null

        const valid = await bcrypt.compare(password, user.passwordHash)
        if (!valid) return null

        return {
          id: user.id,
          name: user.name,
          role: user.role,
          username: user.username,
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = (user as { role: string }).role
        token.username = (user as { username: string }).username
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        // @ts-expect-error — augmenting the default session.user with role + username
        session.user.role = token.role
        // @ts-expect-error — augmenting
        session.user.username = token.username
        // @ts-expect-error — augmenting
        session.user.id = token.sub
      }
      return session
    },
  },
}

export type AppRole = 'ADMIN' | 'PENTADBIR' | 'GURU'

/**
 * Cek kebenaran peranan untuk route handler.
 * Kembalikan { ok: true, session } jika dibenarkan, atau { ok: false, response } jika tidak.
 *
 * Penggunaan:
 *   const auth = await requireRole(req, ['ADMIN'])
 *   if (!auth.ok) return auth.response
 */
export async function requireRole(allowedRoles: AppRole[]) {
  const { getServerSession } = await import('next-auth')
  const session = await getServerSession(authOptions)
  if (!session?.user) {
    return {
      ok: false as const,
      response: Response.json(
        { error: 'Tidak dibenarkan. Sila log masuk.' },
        { status: 401 },
      ),
    }
  }
  const role = (session.user as { role?: string }).role as AppRole | undefined
  if (!role || !allowedRoles.includes(role)) {
    return {
      ok: false as const,
      response: Response.json(
        { error: 'Anda tidak mempunyai kebenaran untuk tindakan ini.' },
        { status: 403 },
      ),
    }
  }
  return { ok: true as const, session }
}

/** Semua 3 peranan dibenarkan mengurus ketidakhadiran & guru ganti. */
export const ALL_ROLES: AppRole[] = ['ADMIN', 'PENTADBIR', 'GURU']
/** Hanya ADMIN + PENTADBIR boleh urus snapshot (simpan/muat semula). */
export const SNAPSHOT_ROLES: AppRole[] = ['ADMIN', 'PENTADBIR']
/** Hanya ADMIN boleh urus database (upload jadual Excel). */
export const ADMIN_ONLY: AppRole[] = ['ADMIN']

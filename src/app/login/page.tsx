import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { LoginForm } from './login-form'
import { SCHOOL_PROFILE } from '@/lib/schedule'

export const metadata = {
  title: 'Log Masuk · Sistem Waktu Ganti Guru',
}

export default async function LoginPage() {
  const session = await getServerSession(authOptions)
  if (session) {
    redirect('/')
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 via-background to-accent/5 flex flex-col items-center justify-center p-4">
      <div className="mb-8 text-center">
        <div className="inline-flex items-center gap-3 mb-3">
          <div className="bg-white rounded-lg p-1.5 shadow-soft">
            <img
              src={SCHOOL_PROFILE.logoUrl}
              alt="Logo Sekolah"
              className="size-12 object-contain"
            />
          </div>
        </div>
        <h1 className="font-serif text-xl sm:text-2xl font-bold uppercase tracking-wide text-primary">
          {SCHOOL_PROFILE.name}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Sistem Pengurusan Waktu Ganti Guru
        </p>
      </div>
      <LoginForm />
      <p className="mt-8 text-xs text-muted-foreground/70 text-center max-w-md">
        Sistem ini terhad kepada 3 pengguna sahaja (Admin, Pentadbir, Guru).
        Sila hubungi pentadbir jika anda memerlukan akses.
      </p>
    </div>
  )
}

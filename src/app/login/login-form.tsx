'use client'

import { useState } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Loader2, LogIn } from 'lucide-react'

export function LoginForm() {
  const router = useRouter()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const result = await signIn('credentials', {
      username: username.trim().toLowerCase(),
      password,
      redirect: false,
    })

    setLoading(false)

    if (result?.error) {
      setError('Nama pengguna atau kata laluan salah. Sila cuba lagi.')
      return
    }

    // Berjaya — kembali ke halaman utama
    router.push('/')
    router.refresh()
  }

  return (
    <Card className="w-full max-w-md shadow-soft-md border-primary/20">
      <CardHeader className="space-y-1 text-center">
        <div className="flex justify-center mb-2">
          <div className="bg-primary/10 rounded-full p-3">
            <LogIn className="size-7 text-primary" />
          </div>
        </div>
        <CardTitle className="font-serif text-2xl">Log Masuk</CardTitle>
        <CardDescription>
          Masukkan nama pengguna dan kata laluan untuk mengakses sistem.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="username">Nama Pengguna</Label>
            <Input
              id="username"
              type="text"
              placeholder="cth: admin, pentadbir, guru"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
              disabled={loading}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Kata Laluan</Label>
            <Input
              id="password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              disabled={loading}
            />
          </div>

          {error && (
            <div className="rounded-md bg-destructive/10 border border-destructive/30 px-4 py-3 text-sm text-destructive">
              {error}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Sedang log masuk...
              </>
            ) : (
              <>
                <LogIn className="mr-2 size-4" />
                Log Masuk
              </>
            )}
          </Button>
        </form>

        <div className="mt-6 rounded-md bg-muted/50 border px-4 py-3 text-xs text-muted-foreground">
          <p className="font-semibold text-foreground mb-1">Akaun awal (tukar kata laluan selepas log masuk):</p>
          <ul className="space-y-0.5">
            <li><span className="font-mono">admin</span> / <span className="font-mono">admin123</span> — Superadmin</li>
            <li><span className="font-mono">pentadbir</span> / <span className="font-mono">pentadbir123</span> — Pentadbir</li>
            <li><span className="font-mono">guru</span> / <span className="font-mono">guru123</span> — Jawatankuasa</li>
          </ul>
        </div>
      </CardContent>
    </Card>
  )
}

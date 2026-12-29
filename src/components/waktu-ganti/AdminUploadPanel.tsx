'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2, Database } from 'lucide-react'
import { toast } from 'sonner'

interface UploadStats {
  teacherCount: number
  slotCount: number
  blockStartCount: number
  multiSlotBlocks: number
  singleSlotClasses: number
  continuationSlots: number
  backedUpAbsences?: number
  backedUpAssignments?: number
  restoredAbsences?: number
  restoredAssignments?: number
}

interface Meta {
  lastSeedAt: string
  sourceFile: string
}

export function AdminUploadPanel() {
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [stats, setStats] = useState<UploadStats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [meta, setMeta] = useState<Meta | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Fetch current meta on mount
  useEffect(() => {
    let cancelled = false
    const run = async () => {
      try {
        const r = await fetch('/api/admin/meta')
        const data = await r.json()
        if (!cancelled && data.meta) {
          setMeta(data.meta)
        }
      } catch {
        // ignore
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [])

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] || null
    setFile(f)
    setError(null)
    setStats(null)
  }

  async function handleUpload() {
    if (!file) {
      toast.error('Sila pilih fail Excel (.xlsx) dahulu.')
      return
    }
    setUploading(true)
    setError(null)
    setStats(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const r = await fetch('/api/admin/upload-schedule', {
        method: 'POST',
        body: formData,
      })
      const data = await r.json()
      if (!r.ok) {
        setError(data.error || 'Gagal memuat naik fail.')
        toast.error(data.error || 'Gagal memuat naik fail.')
        return
      }
      setStats(data.statistics)
      toast.success(data.message || 'Database berjaya dikemaskini.')
      // Refresh meta
      try {
        const metaRes = await fetch('/api/admin/meta')
        const metaData = await metaRes.json()
        if (metaData.meta) setMeta(metaData.meta)
      } catch {
        // ignore
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ralat tidak diketahui.'
      setError(msg)
      toast.error(msg)
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card className="shadow-soft">
        <CardHeader className="border-b bg-muted/30">
          <CardTitle className="flex items-center gap-2">
            <Database className="size-5 text-primary" />
            Kemaskini Database Jadual Guru
          </CardTitle>
          <CardDescription>
            Muat naik fail Excel (.xlsx) jadual guru yang baharu. Sistem akan
            mengekstrak data, mengenal pasti blok berganda (2-3 waktu bagi 1
            subjek), dan mengemas kini pangkalan data secara automatik.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Current state info */}
          {meta && (
            <div className="mb-4 rounded-lg border p-3 bg-muted/30">
              <div className="text-sm font-medium">Pangkalan Data Semasa</div>
              <div className="mt-1 text-xs text-muted-foreground">
                Fail sumber: <span className="font-medium">{meta.sourceFile}</span>
                {meta.lastSeedAt && (
                  <>
                    {' '}· Terakhir dikemaskini:{' '}
                    <span className="font-medium">
                      {new Date(meta.lastSeedAt).toLocaleString('ms-MY')}
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* File picker */}
          <div className="space-y-3">
            <div className="grid gap-2">
              <Input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileChange}
                disabled={uploading}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-muted-foreground">
                {file ? (
                  <span className="inline-flex items-center gap-1.5">
                    <FileSpreadsheet className="size-3.5" />
                    {file.name} · {(file.size / 1024).toFixed(1)} KB
                  </span>
                ) : (
                  'Sila pilih fail Excel (.xlsx)'
                )}
              </div>
              <Button
                onClick={handleUpload}
                disabled={!file || uploading}
              >
                {uploading ? (
                  <>
                    <span className="mr-2 inline-block size-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    Memproses...
                  </>
                ) : (
                  <>
                    <Upload className="mr-1 size-4" /> Muat Naik &amp; Kemaskini
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Warning */}
          <Alert variant="default" className="mt-4 border-amber-200 bg-amber-50 text-amber-900">
            <AlertCircle className="size-4" />
            <AlertTitle>Amaran</AlertTitle>
            <AlertDescription>
              Muat naik fail baharu akan <strong>menggantikan keseluruhan pangkalan
              data</strong> (semua data guru, jadual, rekod ketidakhadiran, dan
              tugasan guru ganti akan dipadam). Pastikan anda mempunyai salinan
              fail sumber sebelum meneruskan.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>

      {/* Upload result */}
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Gagal</AlertTitle>
          <AlertDescription>
            {error}
            {error.includes('detail') && (
              <pre className="mt-2 whitespace-pre-wrap text-xs bg-muted p-2 rounded">
                {error}
              </pre>
            )}
          </AlertDescription>
        </Alert>
      )}

      {stats && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg text-emerald-700">
              <CheckCircle2 className="size-5" />
              Pangkalan Data Berjaya Dikemaskini
            </CardTitle>
            <CardDescription>
              Data jadual guru telah diekstrak dan dimuatkan ke dalam pangkalan
              data dengan pengesanan blok berganda.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <StatCard label="Guru" value={stats.teacherCount} />
              <StatCard label="Slot (total)" value={stats.slotCount} />
              <StatCard label="Blok kelas" value={stats.blockStartCount} />
              <StatCard label="Blok berganda" value={stats.multiSlotBlocks} highlight />
              <StatCard label="Slot lanjutan" value={stats.continuationSlots} />
            </div>
            <div className="mt-4 rounded-lg bg-muted/30 p-3 text-sm">
              <strong>Rumusan:</strong> {stats.teacherCount} guru,{' '}
              {stats.blockStartCount} blok kelas (di mana{' '}
              {stats.multiSlotBlocks} adalah blok berganda 2-3 waktu), dengan{' '}
              {stats.continuationSlots} slot lanjutan yang diisi secara
              automatik oleh algoritma pengesanan blok.
            </div>
            {stats.restoredAbsences !== undefined && stats.backedUpAbsences !== undefined && (
              <div className="mt-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
                <CheckCircle2 className="inline mr-1 size-4" />
                <strong>Penyelamatan Data Ketidakhadiran:</strong>{' '}
                {stats.restoredAbsences}/{stats.backedUpAbsences} rekod ketidakhadiran dipulihkan ·{' '}
                {stats.restoredAssignments}/{stats.backedUpAssignments} tugasan guru ganti dipulihkan.
                {stats.backedUpAbsences && stats.restoredAbsences < stats.backedUpAbsences && (
                  <span className="block mt-1 text-xs text-amber-700">
                    ⚠ {stats.backedUpAbsences - stats.restoredAbsences} rekod tidak dapat dipulihkan (guru tidak wujud dalam jadual baharu).
                  </span>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Format guide */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Format Fail Excel</CardTitle>
          <CardDescription>
            Fail Excel mestilah mempunyai format berikut untuk diekstrak dengan
            betul.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3 text-sm">
            <div>
              <div className="font-semibold mb-1">Sheet yang diperlukan:</div>
              <ul className="list-disc list-inside space-y-1 text-muted-foreground ml-2">
                <li><code className="bg-muted px-1.5 py-0.5 rounded text-xs">Semua Blok</code> — senarai semua blok kelas dengan julat slot (mula, akhir)</li>
                <li><code className="bg-muted px-1.5 py-0.5 rounded text-xs">Isnin</code>, <code className="bg-muted px-1.5 py-0.5 rounded text-xs">Selasa</code>, <code className="bg-muted px-1.5 py-0.5 rounded text-xs">Rabu</code>, <code className="bg-muted px-1.5 py-0.5 rounded text-xs">Khamis</code>, <code className="bg-muted px-1.5 py-0.5 rounded text-xs">Jumaat</code> — jadual harian</li>
              </ul>
            </div>
            <div>
              <div className="font-semibold mb-1">Sheet &ldquo;Semua Blok&rdquo; (lajur):</div>
              <ul className="list-disc list-inside space-y-1 text-muted-foreground ml-2">
                <li>Halaman PDF · Nama Guru · Hari · Waktu mula · Waktu akhir · Subjek · Nama kelas</li>
              </ul>
            </div>
            <div>
              <div className="font-semibold mb-1">Sheet hari (lajur):</div>
              <ul className="list-disc list-inside space-y-1 text-muted-foreground ml-2">
                <li>Nama Guru · Slot 1 (07:40–08:10) · Slot 2 · ... · Slot 12 (13:00–13:30)</li>
                <li>Slot 1 Isnin ditetapkan sebagai PERHIMPUNAN</li>
                <li>Slot 5 semua hari ditetapkan sebagai REHAT</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function StatCard({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={`rounded-lg border p-3 ${highlight ? 'bg-emerald-50 border-emerald-200' : 'bg-card'}`}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`text-2xl font-bold ${highlight ? 'text-emerald-700' : ''}`}>
        {value}
      </div>
    </div>
  )
}

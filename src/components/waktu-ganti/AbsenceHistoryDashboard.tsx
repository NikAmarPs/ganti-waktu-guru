'use client'

import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Calendar } from '@/components/ui/calendar'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  History,
  Calendar as CalendarIcon,
  CalendarRange,
  Filter,
  ChevronDown,
  ChevronRight,
  Users,
  ClipboardList,
  CheckCircle2,
  XCircle,
  TrendingUp,
  CalendarDays,
  Award,
  DatabaseBackup,
  Upload,
  RotateCcw,
  Save,
  Loader2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  SLOTS,
  subjectColor,
  ABSENCE_REASONS,
  isMergeClassNote,
} from '@/lib/schedule'
import type { AbsenceHistoryResponse, AbsenceHistoryRecord } from './types'

// === Snapshot type ===
interface SnapshotInfo {
  id: string
  filename: string
  label: string
  createdAt: string
  counts: { absences: number; assignments: number; teachers: number }
}

// === Snapshot Recall Panel ===
function SnapshotRecallPanel() {
  const [snapshots, setSnapshots] = useState<SnapshotInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingSnapshot, setLoadingSnapshot] = useState<string | null>(null)

  async function fetchSnapshots() {
    let cancelled = false
    setLoading(true)
    try {
      const r = await fetch('/api/snapshots/list')
      const data = await r.json()
      if (!cancelled) setSnapshots(data.snapshots || [])
    } catch {
      if (!cancelled) toast.error('Gagal memuatkan senarai snapshot.')
    } finally {
      if (!cancelled) setLoading(false)
    }
    return () => {
      cancelled = true
    }
  }

  useEffect(() => {
    fetchSnapshots()
  }, [])

  async function handleLoad(snap: SnapshotInfo) {
    if (!confirm(`Adakah anda pasti mahu muat snapshot "${snap.label}"?\n\nIni akan GANTIKAN semua data ketidakhadiran semasa dengan data dari snapshot ini.`)) {
      return
    }
    setLoadingSnapshot(snap.id)
    try {
      const res = await fetch('/api/snapshots/load', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshotId: snap.id }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Gagal memuat snapshot.')
        return
      }
      toast.success(data.message || 'Snapshot dimuat.')
      // Trigger a page reload to refresh all data
      setTimeout(() => window.location.reload(), 1500)
    } catch {
      toast.error('Gagal memuat snapshot.')
    } finally {
      setLoadingSnapshot(null)
    }
  }

  return (
    <Card className="shadow-soft">
      <CardHeader className="border-b bg-muted/30">
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="size-5 text-primary" />
          Snapshot / Recall Data Jadual Ganti
        </CardTitle>
        <CardDescription>
          Senarai semua snapshot (simpanan) data ketidakhadiran &amp; guru ganti.
          Klik "Muat" untuk pulihkan data dari snapshot yang dipilih.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-5">
        {loading ? (
          <div className="py-6 text-center text-muted-foreground">
            <Loader2 className="mx-auto mb-2 size-5 animate-spin" />
            Memuatkan senarai snapshot...
          </div>
        ) : snapshots.length === 0 ? (
          <div className="py-6 text-center text-muted-foreground">
            <DatabaseBackup className="mx-auto mb-2 size-8 opacity-40" />
            <p className="font-medium">Tiada snapshot tersimpan</p>
            <p className="text-xs mt-1">
              Snapshot akan disimpan secara automatik selepas setiap perubahan ketidakhadiran,
              atau boleh disimpan manual dengan butang "Simpan" di tab Pengurusan Ketidakhadiran.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {snapshots.map((snap) => {
              const created = new Date(snap.createdAt)
              const isAuto = snap.label === 'AUTO-SAVE'
              return (
                <div
                  key={snap.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 ${
                    isAuto
                      ? 'border-blue-200 bg-blue-50/50'
                      : 'border-emerald-200 bg-emerald-50/50'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`inline-flex items-center justify-center size-9 rounded-full ${
                      isAuto ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'
                    }`}>
                      {isAuto ? (
                        <RotateCcw className="size-4" />
                      ) : (
                        <Save className="size-4" />
                      )}
                    </div>
                    <div>
                      <div className="font-semibold text-sm">
                        {snap.label}
                        {isAuto && (
                          <Badge variant="secondary" className="ml-2 text-[10px] bg-blue-100 text-blue-700">
                            AUTO
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {format(created, 'dd MMM yyyy, HH:mm:ss')}
                        {' · '}
                        {snap.counts.absences} ketidakhadiran · {snap.counts.assignments} tugasan ganti
                      </div>
                    </div>
                  </div>
                  <Button
                    variant={isAuto ? 'outline' : 'default'}
                    size="sm"
                    onClick={() => handleLoad(snap)}
                    disabled={loadingSnapshot === snap.id}
                  >
                    {loadingSnapshot === snap.id ? (
                      <Loader2 className="mr-1 size-3.5 animate-spin" />
                    ) : (
                      <Upload className="mr-1 size-3.5" />
                    )}
                    Muat
                  </Button>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function AbsenceHistoryDashboard() {
  const [data, setData] = useState<AbsenceHistoryResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [fromDate, setFromDate] = useState<Date | undefined>(undefined)
  const [toDate, setToDate] = useState<Date | undefined>(undefined)
  const [filterTeacher, setFilterTeacher] = useState<string>('all')
  const [filterReason, setFilterReason] = useState<string>('all')
  const [fromOpen, setFromOpen] = useState(false)
  const [toOpen, setToOpen] = useState(false)

  async function fetchData() {
    setLoading(true)
    const params = new URLSearchParams()
    if (fromDate) params.set('from', format(fromDate, 'yyyy-MM-dd'))
    if (toDate) params.set('to', format(toDate, 'yyyy-MM-dd'))
    let cancelled = false
    try {
      const r = await fetch(`/api/absence-history?${params.toString()}`)
      const result = await r.json()
      if (!cancelled) setData(result)
    } catch {
      if (!cancelled) toast.error('Gagal memuatkan sejarah ketidakhadiran.')
    } finally {
      if (!cancelled) setLoading(false)
    }
    return () => {
      cancelled = true
    }
  }

  useEffect(() => {
    fetchData()
  }, [fromDate, toDate])

  function handleReset() {
    setFromDate(undefined)
    setToDate(undefined)
    setFilterTeacher('all')
    setFilterReason('all')
  }

  // Apply client-side filters (teacher + reason)
  const filteredRecords = (data?.records || []).filter((r) => {
    if (filterTeacher !== 'all' && r.teacher.id !== filterTeacher) return false
    if (filterReason !== 'all') {
      const r2 = r.reason || 'TANPA KENYATAAN'
      if (r2 !== filterReason) return false
    }
    return true
  })

  // Get unique teachers from records for the filter dropdown
  const uniqueTeachers = (data?.records || []).reduce(
    (acc, r) => {
      if (!acc.find((t) => t.id === r.teacher.id)) {
        acc.push(r.teacher)
      }
      return acc
    },
    [] as { id: string; name: string }[],
  )

  return (
    <div className="space-y-6">
      {/* === Snapshot Recall Panel (letak di atas untuk akses mudah) === */}
      <SnapshotRecallPanel />

      <Card className="shadow-soft">
        <CardHeader className="border-b bg-muted/30">
          <CardTitle className="flex items-center gap-2">
            <History className="size-5 text-primary" />
            Sejarah Ketidakhadiran Guru
          </CardTitle>
          <CardDescription>
            Lihat semua rekod ketidakhadiran guru yang telah direkodkan dalam
            sistem. Tapis mengikut tarikh, guru, atau sebab untuk menganalisis
            corak ketidakhadiran.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          {/* Filters */}
          <div className="grid gap-4 md:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Tarikh Dari</Label>
              <Popover open={fromOpen} onOpenChange={setFromOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start text-left font-normal"
                  >
                    <CalendarIcon className="mr-2 size-4" />
                    {fromDate ? format(fromDate, 'dd/MM/yyyy') : '— Pilih —'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={fromDate}
                    onSelect={(d) => {
                      setFromDate(d || undefined)
                      setFromOpen(false)
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-1.5">
              <Label>Tarikh Hingga</Label>
              <Popover open={toOpen} onOpenChange={setToOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start text-left font-normal"
                  >
                    <CalendarIcon className="mr-2 size-4" />
                    {toDate ? format(toDate, 'dd/MM/yyyy') : '— Pilih —'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={toDate}
                    onSelect={(d) => {
                      setToDate(d || undefined)
                      setToOpen(false)
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-1.5">
              <Label>Guru</Label>
              <Select value={filterTeacher} onValueChange={setFilterTeacher}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Semua Guru" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="all">Semua Guru</SelectItem>
                  {uniqueTeachers
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Sebab</Label>
              <Select value={filterReason} onValueChange={setFilterReason}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Semua Sebab" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="all">Semua Sebab</SelectItem>
                  {ABSENCE_REASONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Filter className="size-4" />
              {fromDate || toDate || filterTeacher !== 'all' || filterReason !== 'all' ? (
                <>
                  Penapis aktif:{' '}
                  {fromDate && `dari ${format(fromDate, 'dd/MM/yyyy')} `}
                  {toDate && `hingga ${format(toDate, 'dd/MM/yyyy')} `}
                  {filterTeacher !== 'all' && '· guru dipilih '}
                  {filterReason !== 'all' && `· ${filterReason}`}
                </>
              ) : (
                'Tiada penapis — paparkan semua rekod'
              )}
            </div>
            <Button variant="outline" size="sm" onClick={handleReset}>
              Reset Penapis
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            Memuatkan sejarah ketidakhadiran...
          </CardContent>
        </Card>
      ) : !data || data.records.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            <History className="mx-auto mb-3 size-12 opacity-40" />
            <p className="font-medium">Tiada rekod ketidakhadiran ditemui</p>
            <p className="text-sm mt-1">
              {fromDate || toDate
                ? 'Cuba ubah julat tarikh atau reset penapis.'
                : 'Mulakan dengan menambah guru tidak hadir di tab Pengurusan Ketidakhadiran.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Statistics Cards */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={<Users className="size-5" />}
              label="Jumlah Ketidakhadiran"
              value={data.statistics.totalAbsences}
              hint={`${data.statistics.uniqueDatesCount} hari berbeza`}
              color="text-blue-600 bg-blue-50 border-blue-200"
            />
            <StatCard
              icon={<ClipboardList className="size-5" />}
              label="Blok Kelas Diperlukan"
              value={data.statistics.totalBlocks}
              hint="jumlah slot perlu ganti"
              color="text-amber-600 bg-amber-50 border-amber-200"
            />
            <StatCard
              icon={<CheckCircle2 className="size-5" />}
              label="Blok Diliputi"
              value={data.statistics.totalCovered}
              hint={`${data.statistics.overallCoveragePct}% liputan keseluruhan`}
              color="text-emerald-600 bg-emerald-50 border-emerald-200"
            />
            <StatCard
              icon={<XCircle className="size-5" />}
              label="Belum Ditugaskan"
              value={data.statistics.totalUncovered}
              hint={
                data.statistics.totalUncovered === 0
                  ? 'Semua diliputi!'
                  : 'memerlukan tindakan'
              }
              color="text-rose-600 bg-rose-50 border-rose-200"
            />
          </div>

          {/* Breakdown Charts */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* By Reason */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <TrendingUp className="size-4" />
                  Pecahan Mengikut Sebab
                </CardTitle>
                <CardDescription>
                  Sebab ketidakhadiran paling kerap
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.statistics.reasonBreakdown.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Tiada data.</p>
                ) : (
                  <div className="space-y-2">
                    {data.statistics.reasonBreakdown.map((item) => {
                      const max = data.statistics.reasonBreakdown[0].count
                      const pct = max > 0 ? (item.count / max) * 100 : 0
                      return (
                        <div key={item.reason}>
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium truncate">
                              {item.reason}
                            </span>
                            <Badge variant="outline" className="ml-2">
                              {item.count}
                            </Badge>
                          </div>
                          <div className="mt-1 h-2 rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full bg-blue-500 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* By Day of Week */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarDays className="size-4" />
                  Pecahan Mengikut Hari
                </CardTitle>
                <CardDescription>
                  Hari paling kerap guru tidak hadir
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.statistics.dayBreakdown.every((d) => d.count === 0) ? (
                  <p className="text-sm text-muted-foreground">Tiada data.</p>
                ) : (
                  <div className="space-y-2">
                    {data.statistics.dayBreakdown.map((item) => {
                      const max = Math.max(
                        ...data.statistics.dayBreakdown.map((d) => d.count),
                      )
                      const pct = max > 0 ? (item.count / max) * 100 : 0
                      return (
                        <div key={item.day}>
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium">{item.dayLabel}</span>
                            <Badge variant="outline" className="ml-2">
                              {item.count}
                            </Badge>
                          </div>
                          <div className="mt-1 h-2 rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full bg-amber-500 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Top Teachers */}
          {data.statistics.teacherBreakdown.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Award className="size-4" />
                  Guru Paling Kerap Tidak Hadir (Top 10)
                </CardTitle>
                <CardDescription>
                  Berdasarkan bilangan hari ketidakhadiran
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {data.statistics.teacherBreakdown.map((t, idx) => {
                    const max =
                      data.statistics.teacherBreakdown[0].count
                    const pct = max > 0 ? (t.count / max) * 100 : 0
                    return (
                      <div key={t.id} className="flex items-center gap-3">
                        <span className="inline-flex items-center justify-center size-6 rounded-full bg-muted text-xs font-semibold">
                          {idx + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium truncate">{t.name}</span>
                            <span className="text-muted-foreground text-xs">
                              {t.count} hari · {t.blocks} blok
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full bg-purple-500 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Records Table */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarRange className="size-4" />
                Rekod Ketidakhadiran ({filteredRecords.length})
              </CardTitle>
              <CardDescription>
                Klik pada baris untuk lihat butiran tugasan guru ganti
              </CardDescription>
            </CardHeader>
            <CardContent>
              {filteredRecords.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  Tiada rekod sepadan dengan penapis semasa.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="min-w-[140px]">Tarikh</TableHead>
                        <TableHead className="min-w-[180px]">Guru</TableHead>
                        <TableHead className="min-w-[160px]">Sebab</TableHead>
                        <TableHead className="text-center">Blok</TableHead>
                        <TableHead className="text-center">Liputan</TableHead>
                        <TableHead className="text-center">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredRecords.map((r) => (
                        <HistoryRow key={r.id} record={r} />
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

function StatCard({
  icon,
  label,
  value,
  hint,
  color,
}: {
  icon: React.ReactNode
  label: string
  value: number
  hint: string
  color: string
}) {
  return (
    <div className={`rounded-lg border p-4 ${color}`}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium opacity-80">{label}</span>
        {icon}
      </div>
      <div className="mt-2 text-3xl font-bold">{value}</div>
      <div className="text-xs opacity-70 mt-1">{hint}</div>
    </div>
  )
}

function HistoryRow({ record }: { record: AbsenceHistoryRecord }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <>
      <Collapsible
        open={expanded}
        onOpenChange={setExpanded}
        className="contents"
      >
        <CollapsibleTrigger asChild>
          <TableRow
            className="cursor-pointer hover:bg-muted/50"
            onClick={() => setExpanded(!expanded)}
          >
            <TableCell>
              <div className="flex items-center gap-2">
                {expanded ? (
                  <ChevronDown className="size-4 text-muted-foreground" />
                ) : (
                  <ChevronRight className="size-4 text-muted-foreground" />
                )}
                <div>
                  <div className="font-medium">{record.dateLabel}</div>
                </div>
              </div>
            </TableCell>
            <TableCell className="font-medium">{record.teacher.name}</TableCell>
            <TableCell>
              {record.reason ? (
                <Badge variant="outline" className="font-normal">
                  {record.reason}
                </Badge>
              ) : (
                <span className="text-muted-foreground italic text-xs">
                  Tanpa kenyataan
                </span>
              )}
            </TableCell>
            <TableCell className="text-center">{record.totalBlocks}</TableCell>
            <TableCell className="text-center">
              <span
                className={
                  record.coveragePct === 100
                    ? 'text-emerald-600 font-semibold'
                    : record.coveragePct > 0
                      ? 'text-amber-600 font-semibold'
                      : 'text-rose-600 font-semibold'
                }
              >
                {record.coveragePct}%
              </span>
            </TableCell>
            <TableCell className="text-center">
              {record.coveragePct === 100 ? (
                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
                  Lengkap
                </Badge>
              ) : record.coveragePct > 0 ? (
                <Badge className="bg-amber-100 text-amber-800 border-amber-200">
                  Sebahagian
                </Badge>
              ) : (
                <Badge className="bg-rose-100 text-rose-800 border-rose-200">
                  Belum Mula
                </Badge>
              )}
            </TableCell>
          </TableRow>
        </CollapsibleTrigger>
        <CollapsibleContent className="contents">
          <TableRow className="bg-muted/30 hover:bg-muted/30">
            <TableCell colSpan={6} className="p-4">
              <div className="rounded-lg border bg-white p-3">
                <h4 className="font-semibold text-sm mb-3">
                  Butiran Tugasan Guru Ganti untuk {record.teacher.name} pada{' '}
                  {record.dateLabel}
                </h4>
                {record.assignments.length === 0 ? (
                  <p className="text-sm text-muted-foreground italic">
                    Guru ini tidak mengajar kelas pada hari tersebut.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {record.assignments.map((asg) => {
                      const slotDef = SLOTS.find((s) => s.id === asg.slot)
                      const slotEndDef = SLOTS.find((s) => s.id === asg.slotEnd)
                      const isMulti = asg.slotEnd > asg.slot
                      return (
                        <div
                          key={asg.id}
                          className="flex flex-wrap items-center gap-2 rounded border p-2 text-sm"
                        >
                          <span className="font-semibold">
                            {isMulti ? (
                              <>
                                Slot {asg.slot}–{asg.slotEnd}{' '}
                                <span className="text-emerald-700">
                                  ({asg.waktu} waktu)
                                </span>
                              </>
                            ) : (
                              <>Slot {asg.slot}</>
                            )}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            ({slotDef?.start}–{slotEndDef?.end})
                          </span>
                          <span
                            className={`inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-semibold ${subjectColor(
                              asg.subject,
                            )}`}
                          >
                            {asg.subject} · {asg.subjectLabel}
                          </span>
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800 border border-amber-200">
                            Kelas: {asg.className}
                          </span>
                          <span className="ml-auto flex items-center gap-1.5 flex-wrap justify-end">
                            {asg.substituteTeacher ? (
                              <>
                                <span className="font-semibold text-emerald-700">
                                  Ganti: {asg.substituteTeacher.name}
                                </span>
                                {isMergeClassNote(asg.note) && (
                                  <span className="inline-flex items-center gap-1 rounded bg-amber-500 px-1.5 py-0.5 text-xs font-bold text-white">
                                    <span className="size-3 inline-flex items-center justify-center rounded-full bg-white text-amber-700 text-[9px]">G</span>
                                    GABUNG KELAS
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-rose-600 font-semibold text-xs">
                                Belum ditugaskan
                              </span>
                            )}
                          </span>
                          {asg.note && (
                            <div
                              className={`w-full text-xs mt-1.5 rounded px-2 py-1 ${
                                isMergeClassNote(asg.note)
                                  ? 'bg-amber-100 border border-amber-400 text-amber-900 font-semibold not-italic'
                                  : 'text-muted-foreground italic'
                              }`}
                            >
                              {isMergeClassNote(asg.note) ? (
                                <span className="flex items-start gap-1.5">
                                  <span className="inline-flex items-center justify-center size-4 rounded-full bg-amber-500 text-white text-[10px] font-bold shrink-0 mt-0.5">
                                    G
                                  </span>
                                  <span>{asg.note}</span>
                                </span>
                              ) : (
                                <>Catatan: {asg.note}</>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </TableCell>
          </TableRow>
        </CollapsibleContent>
      </Collapsible>
    </>
  )
}

'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  CalendarDays,
  CalendarRange,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  DAYS,
  DAY_LABELS,
  dateToDayKey,
  dayKeyLabel,
  SLOTS,
  subjectColor,
} from '@/lib/schedule'
import type { ScheduleCell, DayKey } from './types'

interface ScheduleMatrix {
  day: string
  teachers: {
    id: string
    name: string
    slots: (ScheduleCell | null)[]
  }[]
}

interface TeacherScheduleViewProps {
  date: Date
}

type DayTabValue = DayKey | 'ALL'

export function TeacherScheduleView({ date }: TeacherScheduleViewProps) {
  // Compute the day of the selected date (fallback to ISNIN for weekends)
  const dateDay = dateToDayKey(date) || 'ISNIN'

  // Local state for which day is selected in the day-tabs. Initialize from the
  // date prop. We use a derived key to force reset when the date prop changes.
  const [userSelectedDay, setUserSelectedDay] = useState<DayTabValue | null>(null)
  const [dateKey, setDateKey] = useState<string>('')

  // When the date prop changes, reset the user selection so the new date's day
  // becomes the active tab.
  const newDateKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
  if (newDateKey !== dateKey) {
    setDateKey(newDateKey)
    setUserSelectedDay(null)
  }

  const activeDay: DayTabValue = userSelectedDay ?? (dateDay as DayTabValue)

  return (
    <Card className="shadow-soft">
      <CardHeader className="border-b bg-muted/30">
        <CardTitle className="flex items-center gap-2">
          <CalendarDays className="size-5 text-primary" />
          Jadual Waktu Guru
        </CardTitle>
        <CardDescription>
          Pilih hari untuk lihat jadual penuh semua guru, atau pilih &ldquo;Semua
          Hari&rdquo; untuk paparan mingguan Isnin–Jumaat. Gunakan kotak carian
          untuk mencari guru tertentu.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-5">
        {/* Day tabs */}
        <Tabs
          value={activeDay}
          onValueChange={(v) => setUserSelectedDay(v as DayTabValue)}
          className="space-y-4"
        >
          <div className="overflow-x-auto">
            <TabsList className="flex w-full flex-wrap h-auto bg-card border shadow-soft p-1">
              <TabsTrigger value="ALL" className="flex-1 min-w-[110px] data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                <CalendarRange className="mr-1 size-4" />
                Semua Hari
              </TabsTrigger>
              {DAYS.map((d) => (
                <TabsTrigger key={d} value={d} className="flex-1 min-w-[90px] data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                  {DAY_LABELS[d]}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {activeDay === 'ALL' ? (
            <div className="space-y-6">
              {DAYS.map((d) => (
                <DaySchedule key={d} day={d} />
              ))}
            </div>
          ) : (
            <DaySchedule day={activeDay} />
          )}
        </Tabs>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Legend />
        </div>
      </CardContent>
    </Card>
  )
}

/**
 * Sub-component: shows the schedule table for ONE specific day.
 */
function DaySchedule({ day }: { day: DayKey }) {
  const [matrix, setMatrix] = useState<ScheduleMatrix | null>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      try {
        const r = await fetch(`/api/schedule?day=${day}`)
        const data = await r.json()
        if (!cancelled) setMatrix(data)
      } catch {
        if (!cancelled) toast.error('Gagal memuatkan jadual.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [day])

  const filteredTeachers = useMemo(() => {
    if (!matrix) return []
    if (!search.trim()) return matrix.teachers
    const q = search.trim().toLowerCase()
    return matrix.teachers.filter((t) => t.name.toLowerCase().includes(q))
  }, [matrix, search])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-serif text-lg font-bold text-primary border-l-4 border-accent pl-3">
          {dayKeyLabel(day)}
        </h3>
        <Input
          placeholder="Cari nama guru..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <Badge variant="outline">
          {filteredTeachers.length} / {matrix?.teachers.length || 0} guru
        </Badge>
      </div>

      {loading ? (
        <div className="py-8 text-center text-muted-foreground rounded-lg border">
          Memuatkan jadual {dayKeyLabel(day)}...
        </div>
      ) : matrix && filteredTeachers.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="sticky left-0 bg-background min-w-[200px]">
                  Nama Guru
                </TableHead>
                {SLOTS.map((s) => (
                  <TableHead key={s.id} className="text-center min-w-[120px]">
                    <div className="font-semibold">Slot {s.label}</div>
                    <div className="text-xs font-normal text-muted-foreground">
                      {s.start}–{s.end}
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredTeachers.map((t) => (
                <TeacherRow key={t.id} teacher={t} />
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="py-6 text-center text-muted-foreground rounded-lg border">
          {matrix && filteredTeachers.length === 0
            ? `Tiada guru dipadan dengan carian "${search}".`
            : 'Tiada data jadual untuk hari ini.'}
        </div>
      )}
    </div>
  )
}

function TeacherRow({
  teacher,
}: {
  teacher: ScheduleMatrix['teachers'][number]
}) {
  // Build render cells with colSpan for multi-slot blocks
  const renderCells: { idx: number; colSpan: number; cell: ScheduleCell | null }[] = []
  let i = 0
  while (i < 12) {
    const cell = teacher.slots[i]
    if (cell && cell.type === 'class' && cell.blockStartSlot === i + 1) {
      // Start of a block — count the block size
      let span = 1
      while (
        i + span < 12 &&
        teacher.slots[i + span] &&
        teacher.slots[i + span]!.type === 'class' &&
        teacher.slots[i + span]!.blockStartSlot === i + 1
      ) {
        span++
      }
      renderCells.push({ idx: i, colSpan: span, cell })
      i += span
    } else {
      // Skip continuation cells (blockStartSlot is set but not equal to slot)
      if (
        cell &&
        cell.type === 'class' &&
        cell.blockStartSlot &&
        cell.blockStartSlot !== i + 1
      ) {
        i++
        continue
      }
      renderCells.push({ idx: i, colSpan: 1, cell })
      i++
    }
  }
  return (
    <TableRow>
      <TableCell className="sticky left-0 bg-background font-medium">
        {teacher.name}
      </TableCell>
      {renderCells.map((rc) => (
        <TableCell
          key={rc.idx}
          colSpan={rc.colSpan}
          className="text-center p-1"
        >
          <SlotCell cell={rc.cell} colSpan={rc.colSpan} />
        </TableCell>
      ))}
    </TableRow>
  )
}

function SlotCell({
  cell,
  colSpan = 1,
}: {
  cell: ScheduleCell | null
  colSpan?: number
}) {
  if (!cell || cell.type === 'free') {
    return <span className="text-muted-foreground">—</span>
  }
  if (cell.type === 'assembly') {
    // Show actual subject name (PERHIMPUNAN for regular, PERBUALAN AWAL / PENUTUP for prasekolah)
    const subj = cell.subject || 'PERHIMPUNAN'
    return (
      <div className="flex h-full flex-col items-center justify-center gap-1 py-1">
        <Badge variant="secondary" className="bg-rose-50 text-rose-700">
          {subj}
        </Badge>
        {cell.className && (
          <span className="text-xs">{cell.className}</span>
        )}
      </div>
    )
  }
  if (cell.type === 'break') {
    return (
      <Badge variant="secondary" className="bg-amber-50 text-amber-700">
        REHAT
      </Badge>
    )
  }
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 py-1">
      <span
        className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold ${subjectColor(
          cell.subject || '',
        )}`}
      >
        {cell.subject}
      </span>
      <span className="text-xs">{cell.className}</span>
      {colSpan > 1 && (
        <span className="text-[10px] text-emerald-700 font-medium">
          {colSpan} waktu
        </span>
      )}
    </div>
  )
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-muted-foreground">Petunjuk:</span>
      <Badge variant="outline" className="text-rose-700">
        PERHIMPUNAN
      </Badge>
      <Badge variant="outline" className="text-amber-700">
        REHAT
      </Badge>
      <span className="text-muted-foreground">· Kod subjek ringkasan:</span>
      <span className="text-xs">
        BM=Bahasa Melayu, BI=Bahasa Inggeris, MATE=Matematik, SN=Sains,
        PJ=Pendidikan Jasmani, PKH=Pengurusan Kehidupan, PI=Pendidikan Islam,
        PSSAS=Pendidikan Sains Sosial dan Alam Sekitar,
        PSV=Pendidikan Seni Visual, PSK=Pendidikan Seni Kreatif,
        BIK=Bahasa Isyarat Komunikasi,
        TMK=Teknologi Maklumat Komunikasi, PMz=Pendidikan Muzik, A3M=Asas 3M,
        KHA=Kemahiran Hidup Asas, RBT=Reka Bentuk Teknologi, SEJ=Sejarah,
        PK=Pendidikan Kesihatan, PMo=Moral
      </span>
    </div>
  )
}

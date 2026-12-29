'use client'

import { useEffect, useMemo, useState } from 'react'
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
import { Checkbox } from '@/components/ui/checkbox'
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
import { Calendar as CalendarIcon, UserMinus, Trash2, Plus, Clock, Info, Save, Loader2 } from 'lucide-react'
import { format } from 'date-fns'
import { toast } from 'sonner'
import {
  SLOTS,
  subjectLabel,
  subjectColor,
  dayKeyLabel,
  formatDateLong,
  dateToDayKey,
  ABSENCE_REASONS,
  buildMergeClassNote,
  isMergeClassNote,
} from '@/lib/schedule'
import type { AbsenceWithAssignments, Teacher, Candidate } from './types'

interface TeacherBlock {
  startSlot: number
  endSlot: number
  waktu: number
  subject: string
  subjectLabel: string
  className: string
  timeStart: string
  timeEnd: string
}

interface AbsenceManagerProps {
  date: Date
  onDateChange: (d: Date) => void
}

export function AbsenceManager({ date, onDateChange }: AbsenceManagerProps) {
  const [allTeachers, setAllTeachers] = useState<Teacher[]>([])
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('')
  const [reason, setReason] = useState('')
  const [absences, setAbsences] = useState<AbsenceWithAssignments[]>([])
  const [dayKey, setDayKey] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [openPopover, setOpenPopover] = useState(false)
  const [savingSnapshot, setSavingSnapshot] = useState(false)
  // Partial absence state
  const [teacherBlocks, setTeacherBlocks] = useState<TeacherBlock[]>([])
  const [selectedBlockSlots, setSelectedBlockSlots] = useState<Set<number>>(new Set())
  const [loadingBlocks, setLoadingBlocks] = useState(false)

  // === Auto-save helper ===
  // Triggers a background snapshot after any absence change (fire & forget)
  async function triggerAutoSave() {
    try {
      await fetch('/api/snapshots/auto-save', { method: 'POST' })
    } catch {
      // silent fail — auto-save is best-effort
    }
  }

  // === Manual Save Snapshot ===
  async function handleSaveSnapshot() {
    setSavingSnapshot(true)
    try {
      const res = await fetch('/api/snapshots/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: `Simpan Manual — ${format(new Date(), 'dd/MM/yyyy HH:mm')}` }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Gagal menyimpan snapshot.')
        return
      }
      toast.success(data.message || 'Snapshot disimpan.')
    } catch {
      toast.error('Gagal menyimpan snapshot.')
    } finally {
      setSavingSnapshot(false)
    }
  }

  // Load all teachers once
  useEffect(() => {
    let cancelled = false
    const run = async () => {
      try {
        const r = await fetch('/api/teachers')
        const data = await r.json()
        if (!cancelled) setAllTeachers(data.teachers || [])
      } catch {
        if (!cancelled) toast.error('Gagal memuatkan senarai guru.')
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [])

  // Load absences whenever date changes
  useEffect(() => {
    if (!date) return
    let cancelled = false
    const dateStr = format(date, 'yyyy-MM-dd')
    const run = async () => {
      try {
        const r = await fetch(`/api/absences?date=${dateStr}`)
        const data = await r.json()
        if (!cancelled) {
          setAbsences(data.absences || [])
          setDayKey(data.day || null)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [date])

  const dayKeyFromJs = dateToDayKey(date)

  // Fetch teacher's class blocks for the day when teacher or date changes
  // (for partial absence — admin can choose which slots need substitute)
  useEffect(() => {
    if (!selectedTeacherId || !dayKeyFromJs) {
      setTeacherBlocks([])
      setSelectedBlockSlots(new Set())
      return
    }
    let cancelled = false
    setLoadingBlocks(true)
    const run = async () => {
      try {
        const r = await fetch(
          `/api/teacher-blocks?teacherId=${selectedTeacherId}&day=${dayKeyFromJs}`,
        )
        const data = await r.json()
        if (!cancelled) {
          const blocks: TeacherBlock[] = data.blocks || []
          setTeacherBlocks(blocks)
          // Default: ALL blocks are checked (full day absence)
          setSelectedBlockSlots(new Set(blocks.map((b) => b.startSlot)))
        }
      } catch {
        if (!cancelled) toast.error('Gagal memuatkan blok kelas guru.')
      } finally {
        if (!cancelled) setLoadingBlocks(false)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [selectedTeacherId, dayKeyFromJs])

  // Filter teachers that are not already absent on this date
  const absentTeacherIds = useMemo(
    () => new Set(absences.map((a) => a.teacher.id)),
    [absences],
  )

  const availableTeachers = useMemo(
    () => allTeachers.filter((t) => !absentTeacherIds.has(t.id)),
    [allTeachers, absentTeacherIds],
  )

  async function handleAddAbsence() {
    if (!selectedTeacherId) {
      toast.error('Sila pilih guru.')
      return
    }
    if (!reason) {
      toast.error('Sila pilih sebab ketidakhadiran.')
      return
    }
    if (teacherBlocks.length > 0 && selectedBlockSlots.size === 0) {
      toast.error('Sila pilih sekurang-kurangnya satu blok kelas yang memerlukan guru ganti, atau pilih "Tanda Semua" untuk ketidakhadiran penuh hari.')
      return
    }
    const dateStr = format(date, 'yyyy-MM-dd')
    // Send selectedSlots only if not all blocks are selected (partial absence)
    // If all blocks are selected, don't send selectedSlots (full day — backward compatible)
    const allSelected =
      teacherBlocks.length > 0 && selectedBlockSlots.size === teacherBlocks.length
    const payload: Record<string, unknown> = {
      teacherId: selectedTeacherId,
      date: dateStr,
      reason,
    }
    if (!allSelected && teacherBlocks.length > 0) {
      payload.selectedSlots = Array.from(selectedBlockSlots).sort((a, b) => a - b)
    }
    const res = await fetch('/api/absences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = await res.json()
    if (!res.ok) {
      toast.error(data.error || 'Gagal menambah rekod ketidakhadiran.')
      return
    }
    const partialMsg =
      teacherBlocks.length > 0 && !allSelected
        ? ` (${selectedBlockSlots.size}/${teacherBlocks.length} blok memerlukan ganti — ketidakhadiran sebahagian)`
        : ''
    toast.success(
      data.message || `${absenceTeacherName(selectedTeacherId)} ditandakan tidak hadir.${partialMsg}`,
    )
    setSelectedTeacherId('')
    setReason('')
    setTeacherBlocks([])
    setSelectedBlockSlots(new Set())
    // Reload absences
    const fresh = await fetch(`/api/absences?date=${dateStr}`).then((r) => r.json())
    setAbsences(fresh.absences || [])
    triggerAutoSave() // auto-save snapshot after change
  }

  function absenceTeacherName(id: string) {
    return allTeachers.find((t) => t.id === id)?.name || 'Guru'
  }

  async function handleRemoveAbsence(id: string) {
    const dateStr = format(date, 'yyyy-MM-dd')
    const res = await fetch(`/api/absences/${id}`, { method: 'DELETE' })
    if (!res.ok) {
      toast.error('Gagal memadam rekod.')
      return
    }
    toast.success('Rekod ketidakhadiran dipadam.')
    const fresh = await fetch(`/api/absences?date=${dateStr}`).then((r) => r.json())
    setAbsences(fresh.absences || [])
    triggerAutoSave() // auto-save snapshot after change
  }

  async function handleAssignSubstitute(
    absenceId: string,
    slot: number,
    substituteTeacherId: string | null,
  ) {
    const res = await fetch(`/api/absences/${absenceId}/assignments`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slot, substituteTeacherId }),
    })
    if (!res.ok) {
      const err = await res.json()
      toast.error(err.error || 'Gagal menugaskan guru ganti.')
      return false
    }
    return true
  }

  async function handleRemoveSubstitute(absenceId: string, slot: number) {
    const res = await fetch(
      `/api/absences/${absenceId}/assignments?slot=${slot}`,
      { method: 'DELETE' },
    )
    return res.ok
  }

  return (
    <div className="space-y-6">
      <Card className="shadow-soft">
        <CardHeader className="border-b bg-muted/30">
          <CardTitle className="flex items-center gap-2">
            <UserMinus className="size-5 text-primary" />
            Pengurusan Ketidakhadiran Guru
          </CardTitle>
          <CardDescription>
            Pilih tarikh, tandakan guru yang tidak hadir, dan pilih satu sebab
            ketidakhadiran (sebab ini akan dipakai untuk semua slot kelas). Kemudian
            tugaskan guru ganti bagi setiap blok kelas.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          {/* Date picker */}
          <div className="grid gap-4 sm:grid-cols-[auto,1fr,1fr]">
            <div className="space-y-1.5">
              <Label htmlFor="date-picker">Tarikh</Label>
              <Popover open={openPopover} onOpenChange={setOpenPopover}>
                <PopoverTrigger asChild>
                  <Button
                    id="date-picker"
                    variant="outline"
                    className="w-full justify-start text-left font-normal sm:w-[220px]"
                  >
                    <CalendarIcon className="mr-2 size-4" />
                    {format(date, 'dd/MM/yyyy')}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={date}
                    onSelect={(d) => {
                      if (d) {
                        onDateChange(d)
                        setOpenPopover(false)
                      }
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-1.5">
              <Label>Pilih Guru Tidak Hadir</Label>
              <Select
                value={selectedTeacherId}
                onValueChange={setSelectedTeacherId}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="— Pilih guru —" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {availableTeachers.length === 0 ? (
                    <div className="px-3 py-2 text-sm text-muted-foreground">
                      Semua guru telah ditandakan tidak hadir.
                    </div>
                  ) : (
                    availableTeachers.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reason" className="flex items-center gap-1">
                Sebab Ketidakhadiran
                <span className="text-destructive font-bold">*</span>
                <span className="text-xs text-muted-foreground font-normal ml-1">
                  (satu sebab untuk semua slot)
                </span>
              </Label>
              <Select value={reason} onValueChange={setReason}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="— Wajib pilih sebab —" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {ABSENCE_REASONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Partial Absence: Block Selection */}
          {selectedTeacherId && dayKeyFromJs && (
            <div className="mt-4 rounded-lg border bg-muted/20 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Clock className="size-4 text-primary" />
                  <Label className="font-semibold text-sm">
                    Pilih Waktu Ketidakhadiran
                  </Label>
                  <Badge variant="outline" className="text-xs">
                    {selectedBlockSlots.size} / {teacherBlocks.length} blok
                  </Badge>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setSelectedBlockSlots(new Set(teacherBlocks.map((b) => b.startSlot)))
                    }
                  >
                    Tanda Semua
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedBlockSlots(new Set())}
                  >
                    Kosongkan
                  </Button>
                </div>
              </div>

              {loadingBlocks ? (
                <div className="text-sm text-muted-foreground py-2">
                  Memuatkan blok kelas guru...
                </div>
              ) : teacherBlocks.length === 0 ? (
                <div className="text-sm text-muted-foreground py-2 italic">
                  Guru ini tidak mengajar kelas pada hari {dayKeyLabel(dayKeyFromJs)} —
                  tiada guru ganti diperlukan.
                </div>
              ) : (
                <>
                  <div className="flex items-start gap-2 mb-3 text-xs text-muted-foreground bg-primary/5 rounded p-2">
                    <Info className="size-3.5 mt-0.5 shrink-0 text-primary" />
                    <span>
                      Tanda (√) blok yang memerlukan guru ganti. Nyah-tanda blok
                      di mana guru akan <strong>kembali mengajar</strong> sendiri
                      (cth: guru keluar temujanji sebahagian waktu sahaja).
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {teacherBlocks.map((b) => {
                      const checked = selectedBlockSlots.has(b.startSlot)
                      return (
                        <label
                          key={b.startSlot}
                          className={`flex items-start gap-2.5 rounded-lg border p-2.5 cursor-pointer transition-colors ${
                            checked
                              ? 'border-primary bg-primary/5'
                              : 'border-border bg-card hover:border-primary/40'
                          }`}
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(val) => {
                              setSelectedBlockSlots((prev) => {
                                const next = new Set(prev)
                                if (val) {
                                  next.add(b.startSlot)
                                } else {
                                  next.delete(b.startSlot)
                                }
                                return next
                              })
                            }}
                            className="mt-0.5"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 text-sm font-semibold">
                              <span>Slot {b.startSlot}{b.endSlot > b.startSlot ? `–${b.endSlot}` : ''}</span>
                              {b.waktu > 1 && (
                                <span className="text-[10px] text-emerald-700 font-normal">
                                  ({b.waktu} waktu)
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              {b.timeStart}–{b.timeEnd}
                            </div>
                            <div className="flex items-center gap-1 mt-1">
                              <span
                                className={`inline-flex items-center rounded border px-1 py-0 text-[10px] font-semibold ${subjectColor(b.subject)}`}
                              >
                                {b.subject}
                              </span>
                              <span className="text-xs">{b.className}</span>
                            </div>
                          </div>
                        </label>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              {dayKeyFromJs ? (
                <>
                  Hari:{' '}
                  <span className="font-semibold">
                    {dayKeyLabel(dayKeyFromJs)}
                  </span>{' '}
                  · Tarikh:{' '}
                  <span className="font-semibold">
                    {formatDateLong(date)}
                  </span>
                </>
              ) : (
                <span className="text-amber-600 font-semibold">
                  Tarikh jatuh pada hujung minggu — tiada kelas.
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                onClick={handleAddAbsence}
                disabled={!dayKeyFromJs || !selectedTeacherId || !reason || (teacherBlocks.length > 0 && selectedBlockSlots.size === 0)}
              >
                <Plus className="mr-1 size-4" /> Tambah Guru Tidak Hadir
              </Button>
              <Button
                variant="outline"
                onClick={handleSaveSnapshot}
                disabled={savingSnapshot}
                title="Simpan semua data ketidakhadiran & guru ganti ke fail snapshot (selamat walaupun server restart)"
              >
                {savingSnapshot ? (
                  <Loader2 className="mr-1 size-4 animate-spin" />
                ) : (
                  <Save className="mr-1 size-4" />
                )}
                Simpan
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* List of absent teachers with assignments */}
      {loading ? (
        <Card className="shadow-soft">
          <CardContent className="py-12 text-center text-muted-foreground">
            <div className="inline-block size-6 animate-spin rounded-full border-2 border-primary border-t-transparent mb-3" />
            <p>Memuatkan data ketidakhadiran...</p>
          </CardContent>
        </Card>
      ) : absences.length === 0 ? (
        <Card className="shadow-soft">
          <CardContent className="py-12 text-center">
            <UserMinus className="mx-auto mb-3 size-10 text-muted-foreground/40" />
            <p className="text-muted-foreground">
              Tiada guru ditandakan tidak hadir pada tarikh ini.
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Sila tambah guru tidak hadir di atas untuk mula menugaskan guru ganti.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {absences.map((abs) => (
            <AbsenceCard
              key={abs.id}
              absence={abs}
              slots={SLOTS}
              onAssign={handleAssignSubstitute}
              onRemoveSubstitute={handleRemoveSubstitute}
              onRemoveAbsence={handleRemoveAbsence}
            />
          ))}
        </div>
      )}
    </div>
  )
}

interface AbsenceCardProps {
  absence: AbsenceWithAssignments
  slots: typeof SLOTS
  onAssign: (
    absenceId: string,
    slot: number,
    substituteTeacherId: string | null,
  ) => Promise<boolean>
  onRemoveSubstitute: (absenceId: string, slot: number) => Promise<boolean>
  onRemoveAbsence: (id: string) => Promise<void>
}

function AbsenceCard({
  absence,
  slots,
  onAssign,
  onRemoveSubstitute,
  onRemoveAbsence,
}: AbsenceCardProps) {
  const [candidatesBySlot, setCandidatesBySlot] = useState<
    Record<number, Candidate[]>
  >({})
  const [mergeCandidatesBySlot, setMergeCandidatesBySlot] = useState<
    Record<number, Candidate[]>
  >({})
  const [loadingSlot, setLoadingSlot] = useState<number | null>(null)
  const [assignments, setAssignments] = useState<AbsenceWithAssignments['assignments']>(
    absence.assignments,
  )

  // Reset assignments when absence prop changes
  useEffect(() => {
    setAssignments(absence.assignments)
  }, [absence])

  async function loadCandidates(slot: number) {
    setLoadingSlot(slot)
    try {
      const res = await fetch(
        `/api/absences/${absence.id}/suggestions?slot=${slot}`,
      )
      const data = await res.json()
      setCandidatesBySlot((prev) => ({ ...prev, [slot]: data.candidates || [] }))
      setMergeCandidatesBySlot((prev) => ({
        ...prev,
        [slot]: data.mergeCandidates || [],
      }))
    } finally {
      setLoadingSlot(null)
    }
  }

  async function handleSelectSub(slot: number, teacherId: string) {
    // Check if the selected teacher is a merge-class candidate
    const mergeCandidates = mergeCandidatesBySlot[slot] || []
    const isMerge = mergeCandidates.some((c) => c.id === teacherId)
    const mergeCandidate = mergeCandidates.find((c) => c.id === teacherId)

    // Find the original assignment info (subject + class) for this slot
    const asg = assignments.find((a) => a.slot === slot)
    const gantiSubject = asg?.subject || ''
    const gantiClassName = asg?.className || ''

    // If this is a merge candidate, auto-fill the note with merge info
    let noteToSet: string | null = null
    if (isMerge && mergeCandidate) {
      noteToSet = buildMergeClassNote(
        mergeCandidate.ownClassSubject || '',
        mergeCandidate.ownClassName || '',
        gantiSubject,
        gantiClassName,
      )
    }

    // Call the parent assign handler first
    const ok = await onAssign(absence.id, slot, teacherId)
    if (ok) {
      // If merge candidate, also send the auto-generated note via PATCH
      if (noteToSet) {
        try {
          await fetch(`/api/absences/${absence.id}/assignments`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              slot,
              substituteTeacherId: teacherId,
              note: noteToSet,
            }),
          })
        } catch {
          // Ignore note save error — assignment already succeeded
        }
      }
      // Refresh assignment from server
      const res = await fetch(`/api/absences/${absence.id}`)
      const data = await res.json()
      setAssignments(data.absence.assignments)
      setCandidatesBySlot((prev) => ({ ...prev, [slot]: [] }))
      setMergeCandidatesBySlot((prev) => ({ ...prev, [slot]: [] }))
      if (isMerge) {
        toast.success(
          `Guru ganti ditugaskan (GABUNG KELAS) — kelas ${mergeCandidate?.ownClassName || ''} digabung dengan kelas ganti.`,
        )
      } else {
        toast.success('Guru ganti ditugaskan.')
      }
    }
  }

  async function handleClearSub(slot: number) {
    const ok = await onRemoveSubstitute(absence.id, slot)
    if (ok) {
      const res = await fetch(`/api/absences/${absence.id}`)
      const data = await res.json()
      setAssignments(data.absence.assignments)
      toast.success('Tugasan guru ganti dibatalkan.')
    }
  }

  async function handleSaveNote(slot: number, note: string) {
    const existing = assignments.find((a) => a.slot === slot)
    const res = await fetch(`/api/absences/${absence.id}/assignments`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slot,
        substituteTeacherId: existing?.substituteTeacher?.id || null,
        note,
      }),
    })
    if (!res.ok) {
      toast.error('Gagal menyimpan catatan.')
      return
    }
    const res2 = await fetch(`/api/absences/${absence.id}`)
    const data = await res2.json()
    setAssignments(data.absence.assignments)
    toast.success('Catatan disimpan.')
  }

  return (
    <Card className="shadow-soft">
      <CardHeader className="pb-3 border-b bg-muted/30">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-lg flex items-center gap-2">
              <span className="inline-flex items-center justify-center size-8 rounded-full bg-primary text-primary-foreground text-sm font-bold">
                {absence.teacher.name.charAt(0)}
              </span>
              {absence.teacher.name}
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2 pl-10">
              <Badge className="bg-primary/10 text-primary border-primary/20 font-medium">
                {absence.reason || 'TANPA KENYATAAN'}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {assignments.length} blok kelas memerlukan ganti
              </span>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onRemoveAbsence(absence.id)}
            className="hover:bg-destructive hover:text-destructive-foreground"
          >
            <Trash2 className="mr-1 size-4" /> Padam
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {assignments.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Guru ini tidak mengajar kelas pada hari ini — tiada guru ganti diperlukan.
          </p>
        ) : (
          <div className="space-y-3">
            {assignments.map((asg) => {
              const slotDef = slots.find((s) => s.id === asg.slot)
              const slotEndDef = slots.find((s) => s.id === asg.slotEnd)
              const isMulti = asg.slotEnd > asg.slot
              const waktu = asg.slotEnd - asg.slot + 1
              const sub = asg.substituteTeacher
              const candidates = candidatesBySlot[asg.slot] || []
              const mergeCandidates = mergeCandidatesBySlot[asg.slot] || []
              return (
                <div key={asg.id} className="space-y-2">
                  <div className="rounded-lg border p-3 sm:flex sm:items-center sm:justify-between sm:gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-semibold">
                          {isMulti ? (
                            <>Slot {asg.slot}–{asg.slotEnd} <span className="text-emerald-700">({waktu} waktu)</span></>
                          ) : (
                            <>Slot {asg.slot}</>
                          )}
                        </span>
                        <span className="text-muted-foreground">
                          ({slotDef ? slotDef.start : ''}–{slotEndDef ? slotEndDef.end : ''})
                        </span>
                        <span
                          className={`inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-semibold ${subjectColor(
                            asg.subject,
                          )}`}
                        >
                          {asg.subject} — {subjectLabel(asg.subject)}
                        </span>
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800 border border-amber-200">
                          Kelas: {asg.className}
                        </span>
                      </div>
                      <div className="mt-2 text-sm">
                        {sub ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-muted-foreground">Guru ganti:</span>
                            <span className="font-semibold text-emerald-700">
                              {sub.name}
                            </span>
                            {isMergeClassNote(asg.note) && (
                              <span className="inline-flex items-center gap-1 rounded bg-amber-500 px-1.5 py-0.5 text-xs font-bold text-white">
                                <span className="size-3 inline-flex items-center justify-center rounded-full bg-white text-amber-700 text-[9px]">G</span>
                                GABUNG KELAS
                              </span>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleClearSub(asg.slot)}
                            >
                              Batalkan
                            </Button>
                          </div>
                        ) : (
                          <span className="text-amber-600 font-semibold">
                            Belum ditugaskan
                          </span>
                        )}
                      </div>
                    </div>

                    {!sub && (
                      <div className="mt-3 sm:mt-0 sm:w-96">
                        <Select
                          onValueChange={(v) => handleSelectSub(asg.slot, v)}
                          onOpenChange={(open) => {
                            if (open && candidates.length === 0 && mergeCandidates.length === 0) {
                              loadCandidates(asg.slot)
                            }
                          }}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue
                              placeholder={
                                loadingSlot === asg.slot
                                  ? 'Memuatkan...'
                                  : '— Pilih guru ganti —'
                              }
                            />
                          </SelectTrigger>
                          <SelectContent className="max-h-80">
                            {loadingSlot === asg.slot && (
                              <div className="px-3 py-2 text-sm text-muted-foreground">
                                Memuatkan calon...
                              </div>
                            )}
                            {loadingSlot !== asg.slot && candidates.length === 0 && mergeCandidates.length === 0 && (
                              <div className="px-3 py-2 text-sm text-muted-foreground">
                                Tiada calon guru ganti untuk blok ini.
                              </div>
                            )}
                            {/* Free candidates grouped by Pilihan 1 / Pilihan 2 */}
                            {candidates.length > 0 && (
                              <>
                                <div className="px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-100 sticky top-0 border-b border-emerald-200">
                                  GURU BEBAS ({candidates.length})
                                </div>
                                {(() => {
                                  // Group free candidates by priorityTier (Pilihan 1 / Pilihan 2)
                                  const pilihan1 = candidates.filter((c) => c.priorityTier === 1)
                                  const pilihan2 = candidates.filter((c) => c.priorityTier === 2)
                                  const items: React.ReactNode[] = []
                                  const renderPilihan = (
                                    group: typeof candidates,
                                    pilihanLabel: string,
                                    pilihanDesc: string,
                                    headerColor: string,
                                  ) => {
                                    if (group.length === 0) return
                                    items.push(
                                      <div
                                        key={`header-${pilihanLabel}`}
                                        className={`px-3 py-1 text-[10px] font-bold uppercase tracking-wide ${headerColor} sticky top-0`}
                                      >
                                        {pilihanLabel} ({group.length}) — {pilihanDesc}
                                      </div>,
                                    )
                                    // Sub-group by sub-tier
                                    const subA = group.filter((c) => c.subTier === 'A')
                                    const subB = group.filter((c) => c.subTier === 'B')
                                    const subC = group.filter((c) => c.subTier === 'C')
                                    const renderSub = (
                                      subgroup: typeof candidates,
                                      subLabel: string,
                                    ) => {
                                      if (subgroup.length === 0) return
                                      items.push(
                                        <div
                                          key={`sub-${pilihanLabel}-${subLabel}`}
                                          className="px-4 py-0.5 text-[10px] text-muted-foreground bg-muted/30 italic"
                                        >
                                          └ {subLabel} ({subgroup.length})
                                        </div>,
                                      )
                                      subgroup.forEach((c) => {
                                        items.push(
                                          <SelectItem key={c.id} value={c.id}>
                                            <div className="flex flex-col">
                                              <span>
                                                {c.name}
                                                {c.teachesSameClass
                                                  ? ' · subjek sama kelas'
                                                  : c.teachesSubject
                                                    ? ' · subjek sama'
                                                    : ''}
                                              </span>
                                              <span className="text-[10px] text-muted-foreground">
                                                {c.dailyClassCount} waktu/hari
                                                {c.teachesSameClass ? ' · utama' : ''}
                                              </span>
                                            </div>
                                          </SelectItem>,
                                        )
                                      })
                                    }
                                    renderSub(subA, '< 3 waktu/hari')
                                    renderSub(subB, '3-4 waktu/hari')
                                    renderSub(subC, '≥ 5 waktu/hari')
                                  }
                                  renderPilihan(
                                    pilihan1,
                                    '✓ PILIHAN 1',
                                    'ada slot kosong sebelum/selepas',
                                    'bg-emerald-50 text-emerald-700',
                                  )
                                  renderPilihan(
                                    pilihan2,
                                    'PILIHAN 2',
                                    'tiada slot kosong sebelum/selepas',
                                    'bg-amber-50 text-amber-700',
                                  )
                                  return items
                                })()}
                              </>
                            )}
                            {/* Merge-class candidates — also grouped by Pilihan */}
                            {mergeCandidates.length > 0 && (
                              <>
                                <div className="px-3 py-1.5 text-xs font-bold text-amber-800 bg-amber-100 sticky top-0 mt-1 border-b border-amber-200">
                                  BOLEH GABUNG KELAS ({mergeCandidates.length})
                                </div>
                                {(() => {
                                  const pilihan1 = mergeCandidates.filter((c) => c.priorityTier === 1)
                                  const pilihan2 = mergeCandidates.filter((c) => c.priorityTier === 2)
                                  const items: React.ReactNode[] = []
                                  const renderPilihan = (
                                    group: typeof mergeCandidates,
                                    pilihanLabel: string,
                                    pilihanDesc: string,
                                    headerColor: string,
                                  ) => {
                                    if (group.length === 0) return
                                    items.push(
                                      <div
                                        key={`merge-header-${pilihanLabel}`}
                                        className={`px-3 py-1 text-[10px] font-bold uppercase tracking-wide ${headerColor} sticky top-0`}
                                      >
                                        {pilihanLabel} ({group.length}) — {pilihanDesc}
                                      </div>,
                                    )
                                    group.forEach((c) => {
                                      items.push(
                                        <SelectItem key={`merge-${c.id}`} value={c.id}>
                                          <div className="flex flex-col">
                                            <span>
                                              {c.name}
                                              {c.ownClassName
                                                ? ` · gabung ${c.ownClassName} (${c.ownClassSubject || ''})`
                                                : ''}
                                            </span>
                                            <span className="text-[10px] text-muted-foreground">
                                              {c.dailyClassCount} waktu/hari · {c.subTierLabel}
                                            </span>
                                          </div>
                                        </SelectItem>,
                                      )
                                    })
                                  }
                                  renderPilihan(
                                    pilihan1,
                                    '✓ PILIHAN 1',
                                    'ada slot kosong sebelum/selepas',
                                    'bg-emerald-50 text-emerald-700',
                                  )
                                  renderPilihan(
                                    pilihan2,
                                    'PILIHAN 2',
                                    'tiada slot kosong sebelum/selepas',
                                    'bg-amber-50 text-amber-700',
                                  )
                                  return items
                                })()}
                              </>
                            )}
                          </SelectContent>
                        </Select>
                        {/* Info text under dropdown */}
                        {candidates.length > 0 || mergeCandidates.length > 0 ? (
                          <div className="mt-1.5 space-y-1">
                            <p className="text-xs text-muted-foreground">
                              <span className="text-emerald-700 font-medium">
                                {candidates.length} guru bebas
                              </span>
                              {mergeCandidates.length > 0 && (
                                <>
                                  {' · '}
                                  <span className="text-amber-700 font-medium">
                                    {mergeCandidates.length} boleh gabung kelas
                                  </span>
                                </>
                              )}
                            </p>
                            <div className="rounded bg-blue-50 border border-blue-200 px-2 py-1.5 text-[10px] text-blue-800">
                              <strong>Aturan ranking:</strong>{' '}
                              <span className="text-emerald-700 font-semibold">Pilihan 1</span> = ada slot kosong sebelum/selepas blok ·{' '}
                              <span className="text-amber-700 font-semibold">Pilihan 2</span> = tiada slot kosong.
                              {' '}Sub-ranking: &lt;3 waktu → 3-4 waktu → ≥5 waktu.
                            </div>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                  <NoteInput
                    slot={asg.slot}
                    initialNote={asg.note}
                    onSave={handleSaveNote}
                  />
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

interface NoteInputProps {
  slot: number
  initialNote: string | null
  onSave: (slot: number, note: string) => Promise<void>
}

function NoteInput({ slot, initialNote, onSave }: NoteInputProps) {
  const [note, setNote] = useState(initialNote || '')
  const [saving, setSaving] = useState(false)

  // Sync with prop when initialNote changes (after server refresh)
  useEffect(() => {
    setNote(initialNote || '')
  }, [initialNote])

  async function handleSave() {
    setSaving(true)
    try {
      await onSave(slot, note)
    } finally {
      setSaving(false)
    }
  }

  const isMerge = isMergeClassNote(initialNote)

  return (
    <div
      className={`rounded-lg border p-2.5 ${
        isMerge
          ? 'border-amber-400 bg-amber-50 print:border-amber-600'
          : 'border-dashed bg-muted/20 print:border-gray-400 print:border-solid'
      }`}
    >
      <Label
        htmlFor={`note-${slot}`}
        className={`text-xs font-semibold mb-1.5 flex items-center gap-1.5 ${
          isMerge ? 'text-amber-800' : 'text-muted-foreground'
        }`}
      >
        {isMerge ? (
          <>
            <span className="inline-flex items-center justify-center size-4 rounded-full bg-amber-500 text-white text-[10px] font-bold">
              G
            </span>
            Catatan: GABUNG KELAS (auto-jana)
          </>
        ) : (
          'Catatan Ketidakhadiran (untuk blok ini)'
        )}
      </Label>
      {isMerge ? (
        // Highlighted merge-class note (read-only display + edit option)
        <div className="space-y-2">
          <div className="rounded border border-amber-300 bg-white px-2.5 py-2 text-sm text-amber-900 font-medium">
            {initialNote}
          </div>
          <details className="text-xs">
            <summary className="cursor-pointer text-amber-700 hover:text-amber-900 font-medium">
              Edit catatan…
            </summary>
            <div className="mt-2 flex gap-2">
              <Input
                id={`note-${slot}`}
                placeholder="Cth: Notis rasmi, surat sokongan..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                disabled={saving}
                className="text-sm flex-1"
              />
              <Button
                variant="outline"
                size="sm"
                onClick={handleSave}
                disabled={saving || note === (initialNote || '')}
                className="whitespace-nowrap"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </Button>
            </div>
          </details>
        </div>
      ) : (
        <div className="flex gap-2">
          <Input
            id={`note-${slot}`}
            placeholder="Cth: Notis rasmi, surat sokongan, tempat/tujuan..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={saving}
            className="text-sm print:border-gray-400"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={handleSave}
            disabled={saving || note === (initialNote || '')}
            className="print:hidden whitespace-nowrap"
          >
            {saving ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </div>
      )}
    </div>
  )
}

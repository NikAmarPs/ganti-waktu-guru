/**
 * Shared client-side types for the Waktu Ganti dashboard.
 */

export type DayKey = 'ISNIN' | 'SELASA' | 'RABU' | 'KHAMIS' | 'JUMAAT'

export interface SlotDef {
  id: number
  label: string
  start: string
  end: string
}

export interface ScheduleCell {
  type: 'free' | 'assembly' | 'break' | 'class'
  subject: string | null
  className: string | null
  blockStartSlot?: number | null
}

export interface Teacher {
  id: string
  name: string
}

export interface Assignment {
  id: string
  slot: number
  slotEnd: number
  subject: string
  className: string
  substituteTeacher: Teacher | null
  note: string | null
}

export interface AbsenceWithAssignments {
  id: string
  date: string
  day: string
  reason: string | null
  teacher: Teacher
  assignments: Assignment[]
  classes?: { slot: number; subject: string | null; className: string | null }[]
}

export interface Candidate {
  id: string
  name: string
  teachesSubject: boolean
  teachesSameClass: boolean
  isFree?: boolean
  canMerge?: boolean
  ownClassSubject?: string | null
  ownClassName?: string | null
  ownClassSubjectLabel?: string | null
  // Aturan #2: Pilihan 1 (ada slot kosong sebelum/selepas) / Pilihan 2
  dailyClassCount?: number
  priorityTier?: 1 | 2
  priorityTierLabel?: string
  hasFreeAdjacent?: boolean
  // Aturan #3: sub-tier by daily teaching load
  subTier?: 'A' | 'B' | 'C'
  subTierLabel?: string
  score: number
}

export interface JadualGantiReport {
  date: string
  dateLabel: string
  day: string | null
  slots: SlotDef[]
  absences: {
    id: string
    teacher: Teacher
    reason: string | null
    assignments: {
      id: string
      slot: number
      slotEnd: number
      waktu: number
      subject: string
      subjectLabel: string
      className: string
      substituteTeacher: Teacher | null
      note: string | null
    }[]
  }[]
  coverage: {
    total: number
    covered: number
    uncovered: number
  }
}

export interface AbsenceHistoryRecord {
  id: string
  date: string
  dateLabel: string
  day: string
  dayLabel: string
  teacher: { id: string; name: string }
  reason: string | null
  totalBlocks: number
  coveredBlocks: number
  uncoveredBlocks: number
  coveragePct: number
  assignments: {
    id: string
    slot: number
    slotEnd: number
    waktu: number
    subject: string
    subjectLabel: string
    className: string
    substituteTeacher: { id: string; name: string } | null
    note: string | null
  }[]
}

export interface AbsenceHistoryStats {
  totalAbsences: number
  totalBlocks: number
  totalCovered: number
  totalUncovered: number
  overallCoveragePct: number
  uniqueDatesCount: number
  reasonBreakdown: { reason: string; count: number }[]
  teacherBreakdown: { id: string; name: string; count: number; blocks: number }[]
  dayBreakdown: { day: string; dayLabel: string; count: number }[]
}

export interface AbsenceHistoryResponse {
  records: AbsenceHistoryRecord[]
  statistics: AbsenceHistoryStats
  filters: { from: string | null; to: string | null }
}

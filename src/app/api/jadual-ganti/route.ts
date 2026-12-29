import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import {
  dateToDayKey,
  parseDateKey,
  formatDateKey,
  formatDateLong,
  SLOTS,
  subjectLabel,
} from '@/lib/schedule'

export const dynamic = 'force-dynamic'

/**
 * GET /api/jadual-ganti?date=2026-10-22
 * Returns the full substitute schedule for a given date:
 *  - List of absent teachers + their assigned substitutes per slot
 *  - Aggregate view: for each slot, which class is being covered by which substitute
 *  - Coverage statistics
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const dateStr = searchParams.get('date')
  if (!dateStr) {
    return NextResponse.json({ error: 'date is required' }, { status: 400 })
  }

  const date = parseDateKey(dateStr)
  const dayKey = dateToDayKey(date)
  if (!dayKey) {
    return NextResponse.json({
      date: formatDateKey(date),
      dateLabel: formatDateLong(date),
      day: null,
      absences: [],
      coverage: { total: 0, covered: 0, uncovered: 0 },
      message: 'Tarikh jatuh pada hujung minggu.',
    })
  }

  const start = new Date(date)
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)

  const absences = await db.absenceRecord.findMany({
    where: { date: { gte: start, lt: end } },
    include: {
      teacher: true,
      assignments: {
        orderBy: { slot: 'asc' },
        include: { substituteTeacher: true },
      },
    },
    orderBy: { teacher: { name: 'asc' } },
  })

  // Compute coverage
  let total = 0
  let covered = 0
  for (const a of absences) {
    for (const asg of a.assignments) {
      total++
      if (asg.substituteTeacherId) covered++
    }
  }

  return NextResponse.json({
    date: formatDateKey(date),
    dateLabel: formatDateLong(date),
    day: dayKey,
    slots: SLOTS,
    absences: absences.map((a) => ({
      id: a.id,
      teacher: a.teacher,
      reason: a.reason,
      assignments: a.assignments.map((asg) => ({
        id: asg.id,
        slot: asg.slot,
        slotEnd: asg.slotEnd,
        // Number of waktu (periods) in this block
        waktu: asg.slotEnd - asg.slot + 1,
        subject: asg.subject,
        subjectLabel: subjectLabel(asg.subject),
        className: asg.className,
        substituteTeacher: asg.substituteTeacher,
        note: asg.note,
      })),
    })),
    coverage: {
      total,
      covered,
      uncovered: total - covered,
    },
  })
}

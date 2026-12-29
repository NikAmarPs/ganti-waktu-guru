import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import {
  parseDateKey,
  formatDateKey,
  formatDateLong,
  dayKeyLabel,
  subjectLabel,
} from '@/lib/schedule'

export const dynamic = 'force-dynamic'

/**
 * GET /api/absence-history?from=YYYY-MM-DD&to=YYYY-MM-DD
 *
 * Returns ALL absence records (with their assignments + substitutes) within
 * an optional date range. Used by the "Sejarah Ketidakhadiran" dashboard.
 *
 * Also returns statistics:
 *  - total absences
 *  - total class blocks needing substitutes
 *  - covered vs uncovered counts
 *  - breakdown by reason
 *  - breakdown by teacher (top 10)
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const fromStr = searchParams.get('from') // YYYY-MM-DD or null
  const toStr = searchParams.get('to') // YYYY-MM-DD or null

  // Build date filter
  const where: { date?: { gte?: Date; lte?: Date } } = {}
  if (fromStr || toStr) {
    where.date = {}
    if (fromStr) {
      const fromDate = parseDateKey(fromStr)
      fromDate.setHours(0, 0, 0, 0)
      where.date.gte = fromDate
    }
    if (toStr) {
      const toDate = parseDateKey(toStr)
      toDate.setHours(23, 59, 59, 999)
      where.date.lte = toDate
    }
  }

  // Fetch all absences in range, sorted by date descending then by teacher name
  const absences = await db.absenceRecord.findMany({
    where,
    include: {
      teacher: true,
      assignments: {
        orderBy: { slot: 'asc' },
        include: { substituteTeacher: true },
      },
    },
    orderBy: [{ date: 'desc' }, { teacher: { name: 'asc' } }],
  })

  // Build flat list for the table
  const records = absences.map((a) => {
    const total = a.assignments.length
    const covered = a.assignments.filter((asg) => asg.substituteTeacherId).length
    return {
      id: a.id,
      date: formatDateKey(a.date),
      dateLabel: formatDateLong(a.date),
      day: a.day,
      dayLabel: dayKeyLabel(a.day),
      teacher: { id: a.teacher.id, name: a.teacher.name },
      reason: a.reason,
      totalBlocks: total,
      coveredBlocks: covered,
      uncoveredBlocks: total - covered,
      coveragePct: total > 0 ? Math.round((covered / total) * 100) : 0,
      assignments: a.assignments.map((asg) => ({
        id: asg.id,
        slot: asg.slot,
        slotEnd: asg.slotEnd,
        waktu: asg.slotEnd - asg.slot + 1,
        subject: asg.subject,
        subjectLabel: subjectLabel(asg.subject),
        className: asg.className,
        substituteTeacher: asg.substituteTeacher
          ? { id: asg.substituteTeacher.id, name: asg.substituteTeacher.name }
          : null,
        note: asg.note,
      })),
    }
  })

  // Statistics
  const totalAbsences = records.length
  const totalBlocks = records.reduce((sum, r) => sum + r.totalBlocks, 0)
  const totalCovered = records.reduce((sum, r) => sum + r.coveredBlocks, 0)
  const totalUncovered = totalBlocks - totalCovered
  const overallCoveragePct =
    totalBlocks > 0 ? Math.round((totalCovered / totalBlocks) * 100) : 0

  // Breakdown by reason
  const byReason = new Map<string, number>()
  for (const r of records) {
    const key = r.reason || 'TANPA KENYATAAN'
    byReason.set(key, (byReason.get(key) || 0) + 1)
  }
  const reasonBreakdown = Array.from(byReason.entries())
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count)

  // Breakdown by teacher (top 10)
  const byTeacher = new Map<string, { name: string; count: number; blocks: number }>()
  for (const r of records) {
    const existing = byTeacher.get(r.teacher.id) || {
      name: r.teacher.name,
      count: 0,
      blocks: 0,
    }
    existing.count += 1
    existing.blocks += r.totalBlocks
    byTeacher.set(r.teacher.id, existing)
  }
  const teacherBreakdown = Array.from(byTeacher.entries())
    .map(([id, info]) => ({ id, ...info }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)

  // Breakdown by day of week
  const byDay = new Map<string, number>()
  for (const r of records) {
    byDay.set(r.day, (byDay.get(r.day) || 0) + 1)
  }
  const dayOrder = ['ISNIN', 'SELASA', 'RABU', 'KHAMIS', 'JUMAAT']
  const dayBreakdown = dayOrder.map((d) => ({
    day: d,
    dayLabel: dayKeyLabel(d),
    count: byDay.get(d) || 0,
  }))

  // Unique dates count (days with at least one absence)
  const uniqueDates = new Set(records.map((r) => r.date))
  const uniqueDatesCount = uniqueDates.size

  return NextResponse.json({
    records,
    statistics: {
      totalAbsences,
      totalBlocks,
      totalCovered,
      totalUncovered,
      overallCoveragePct,
      uniqueDatesCount,
      reasonBreakdown,
      teacherBreakdown,
      dayBreakdown,
    },
    filters: {
      from: fromStr,
      to: toStr,
    },
  })
}

import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { SLOTS, subjectLabel, type DayKey } from '@/lib/schedule'

export const dynamic = 'force-dynamic'

/**
 * GET /api/teacher-blocks?teacherId=X&day=KHAMIS
 *
 * Returns the class blocks for a specific teacher on a specific day.
 * Used by the AbsenceManager to show a checkbox list of blocks so admin
 * can choose WHICH slots the teacher is absent for (partial absence).
 *
 * Returns:
 *  - blocks: array of { startSlot, endSlot, waktu, subject, subjectLabel, className, slotStart, slotEnd }
 *  - allSlots: array of slot definitions for time display
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const teacherId = searchParams.get('teacherId')
  const day = (searchParams.get('day') || '').toUpperCase()

  if (!teacherId) {
    return NextResponse.json({ error: 'teacherId diperlukan.' }, { status: 400 })
  }
  const validDays = ['ISNIN', 'SELASA', 'RABU', 'KHAMIS', 'JUMAAT']
  if (!validDays.includes(day)) {
    return NextResponse.json(
      { error: 'day mesti salah satu: ISNIN, SELASA, RABU, KHAMIS, JUMAAT' },
      { status: 400 },
    )
  }

  // Verify teacher exists
  const teacher = await db.teacher.findUnique({ where: { id: teacherId } })
  if (!teacher) {
    return NextResponse.json({ error: 'Guru tidak dijumpai.' }, { status: 404 })
  }

  // Fetch all class slots for this teacher on this day
  const classSlots = await db.scheduleSlot.findMany({
    where: { teacherId, day: day as DayKey, type: 'class' },
    orderBy: { slot: 'asc' },
  })

  // Group by blockStartSlot to form blocks
  const blockMap = new Map<
    number,
    { startSlot: number; endSlot: number; subject: string; className: string }
  >()
  for (const c of classSlots) {
    const bss = c.blockStartSlot
    if (!bss) continue
    if (!blockMap.has(bss)) {
      blockMap.set(bss, {
        startSlot: bss,
        endSlot: c.slot,
        subject: c.subject || '',
        className: c.className || '',
      })
    } else {
      const entry = blockMap.get(bss)!
      if (c.slot > entry.endSlot) {
        entry.endSlot = c.slot
      }
    }
  }

  // Build block list with slot time info
  const blocks = Array.from(blockMap.values())
    .sort((a, b) => a.startSlot - b.startSlot)
    .map((b) => {
      const slotDef = SLOTS.find((s) => s.id === b.startSlot)
      const slotEndDef = SLOTS.find((s) => s.id === b.endSlot)
      return {
        startSlot: b.startSlot,
        endSlot: b.endSlot,
        waktu: b.endSlot - b.startSlot + 1,
        subject: b.subject,
        subjectLabel: subjectLabel(b.subject),
        className: b.className,
        timeStart: slotDef?.start || '',
        timeEnd: slotEndDef?.end || '',
      }
    })

  return NextResponse.json({
    teacher: { id: teacher.id, name: teacher.name },
    day,
    blocks,
    blockCount: blocks.length,
  })
}

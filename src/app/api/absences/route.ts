import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import {
  DAYS,
  dateToDayKey,
  parseDateKey,
  formatDateKey,
} from '@/lib/schedule'

export const dynamic = 'force-dynamic'

/**
 * GET /api/absences?date=2026-10-22
 * Returns all absence records for the given date (and the absent teachers' classes).
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const dateStr = searchParams.get('date')
  if (!dateStr) {
    return NextResponse.json({ error: 'date is required (YYYY-MM-DD)' }, { status: 400 })
  }

  const date = parseDateKey(dateStr)
  const dayKey = dateToDayKey(date)
  if (!dayKey) {
    return NextResponse.json({
      absences: [],
      day: null,
      message: 'Tarikh jatuh pada hujung minggu (Sabtu/Ahad) — tiada kelas.',
    })
  }

  // Start of day = date at 00:00 local; end = +1 day
  const start = new Date(date)
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)

  // Fetch absences without nested includes first (to avoid potential Prisma issues)
  const absences = await db.absenceRecord.findMany({
    where: { date: { gte: start, lt: end } },
    include: {
      teacher: true,
    },
  })

  // Sort by teacher name in memory
  absences.sort((a, b) => a.teacher.name.localeCompare(b.teacher.name))

  // Fetch assignments and substitute teachers separately for each absence
  const enriched: Array<
    (typeof absences)[number] & {
      classes: { slot: number; subject: string | null; className: string | null; blockStartSlot: number | null }[]
      assignments: Array<{
        id: string
        absenceId: string
        slot: number
        slotEnd: number
        subject: string
        className: string
        substituteTeacherId: string | null
        note: string | null
        substituteTeacher: { id: string; name: string } | null
      }>
    }
  > = []
  for (const a of absences) {
    const slots = await db.scheduleSlot.findMany({
      where: { teacherId: a.teacherId, day: dayKey, type: 'class' },
      orderBy: { slot: 'asc' },
      select: { slot: true, subject: true, className: true, blockStartSlot: true },
    })
    const assignments = await db.substituteAssignment.findMany({
      where: { absenceId: a.id },
      orderBy: { slot: 'asc' },
    })
    // Fetch substitute teachers
    const subIds = assignments.map((asg) => asg.substituteTeacherId).filter((id): id is string => !!id)
    const subs = subIds.length > 0 ? await db.teacher.findMany({ where: { id: { in: subIds } } }) : []
    const subMap = new Map(subs.map((s) => [s.id, s]))
    const assignmentsWithSub = assignments.map((asg) => ({
      id: asg.id,
      absenceId: asg.absenceId,
      slot: asg.slot,
      slotEnd: asg.slotEnd,
      subject: asg.subject,
      className: asg.className,
      substituteTeacherId: asg.substituteTeacherId,
      note: asg.note,
      substituteTeacher: asg.substituteTeacherId ? subMap.get(asg.substituteTeacherId) || null : null,
    }))
    enriched.push({ ...a, classes: slots, assignments: assignmentsWithSub })
  }

  return NextResponse.json({
    absences: enriched,
    day: dayKey,
    date: formatDateKey(date),
  })
}

/**
 * POST /api/absences
 * Body: { teacherId, date (YYYY-MM-DD), reason }
 * Marks a teacher as absent for a given date, and auto-creates blank
 * SubstituteAssignment rows for each of their classes that day
 * (so the user can later assign substitutes slot-by-slot).
 *
 * Reason is REQUIRED — one reason applies to all slots for this absence.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  if (!body || !body.teacherId || !body.date) {
    return NextResponse.json(
      { error: 'teacherId dan date diperlukan.' },
      { status: 400 },
    )
  }
  if (!body.reason || typeof body.reason !== 'string' || body.reason.trim() === '') {
    return NextResponse.json(
      { error: 'Sebab ketidakhadiran diperlukan. Sila pilih satu sebab.' },
      { status: 400 },
    )
  }
  const { teacherId, date: dateStr, reason, selectedSlots } = body as {
    teacherId: string
    date: string
    reason: string
    selectedSlots?: number[] // optional: block start slots that need substitute
                              // if not provided, ALL class blocks get substitute
  }

  const date = parseDateKey(dateStr)
  const dayKey = dateToDayKey(date)
  if (!dayKey) {
    return NextResponse.json(
      { error: 'Tarikh jatuh pada hujung minggu — tiada kelas.' },
      { status: 400 },
    )
  }

  // Verify teacher exists
  const teacher = await db.teacher.findUnique({ where: { id: teacherId } })
  if (!teacher) {
    return NextResponse.json({ error: 'Guru tidak dijumpai.' }, { status: 404 })
  }

  // Avoid duplicate absence record for same teacher + date
  const start = new Date(date)
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  const existing = await db.absenceRecord.findFirst({
    where: { teacherId, date: { gte: start, lt: end } },
  })
  if (existing) {
    return NextResponse.json(
      { error: 'Guru ini sudah ditandakan tidak hadir pada tarikh tersebut.' },
      { status: 409 },
    )
  }

  const absence = await db.absenceRecord.create({
    data: {
      teacherId,
      date: start,
      day: dayKey,
      reason: reason.trim(),
    },
    include: { teacher: true },
  })

  // Pre-create SubstituteAssignment rows — one per BLOCK (multi-slot aware).
  // We group the teacher's class slots by blockStartSlot. For each block,
  // we create one SubstituteAssignment with slot = blockStartSlot and
  // slotEnd = the last slot in the block.
  //
  // PARTIAL ABSENCE: If `selectedSlots` is provided (array of block start slots),
  // only those blocks get SubstituteAssignment. Blocks NOT in selectedSlots
  // mean the teacher will return to teach those slots themselves.
  const classes = await db.scheduleSlot.findMany({
    where: { teacherId, day: dayKey, type: 'class' },
    orderBy: { slot: 'asc' },
  })

  // Group by blockStartSlot
  const blockMap = new Map<number, { startSlot: number; endSlot: number; subject: string; className: string }>()
  for (const c of classes) {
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
      // Update end slot if this is a continuation further along
      const entry = blockMap.get(bss)!
      if (c.slot > entry.endSlot) {
        entry.endSlot = c.slot
      }
    }
  }

  // Filter blocks based on selectedSlots (partial absence support)
  const selectedSet = Array.isArray(selectedSlots)
    ? new Set(selectedSlots)
    : null // null = ALL blocks (full day absence)
  const blocks = Array.from(blockMap.values()).filter((b) => {
    if (selectedSet === null) return true // no filter = all blocks
    return selectedSet.has(b.startSlot)
  })

  if (blocks.length > 0) {
    await db.substituteAssignment.createMany({
      data: blocks.map((b) => ({
        absenceId: absence.id,
        slot: b.startSlot,
        slotEnd: b.endSlot,
        subject: b.subject,
        className: b.className,
      })),
    })
  }

  // Re-fetch with assignments
  const full = await db.absenceRecord.findUnique({
    where: { id: absence.id },
    include: { teacher: true, assignments: { include: { substituteTeacher: true } } },
  })

  return NextResponse.json({
    absence: full,
    classes,
    blocks,
    message: `Guru tidak hadir direkodkan. ${blocks.length} blok kelas memerlukan guru ganti.`,
  })
}

/**
 * DELETE /api/absences (via ?id=xxx)
 * Removes the absence record AND its assignments (cascade).
 */
export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 })
  }
  try {
    await db.absenceRecord.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Rekod tidak dijumpai.' }, { status: 404 })
  }
}

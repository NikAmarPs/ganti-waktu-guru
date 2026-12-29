import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

/**
 * PATCH /api/absences/[id]/assignments
 * Body: { slot: number, substituteTeacherId: string | null }
 * Sets the substitute teacher for a specific slot of a specific absence.
 * If substituteTeacherId is null, removes the assignment.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const body = await req.json().catch(() => null)
  if (!body || typeof body.slot !== 'number') {
    return NextResponse.json(
      { error: 'slot (number) diperlukan.' },
      { status: 400 },
    )
  }
  const { slot, substituteTeacherId, note } = body as {
    slot: number
    substituteTeacherId: string | null
    note?: string | null
  }

  // Validate absence exists
  const absence = await db.absenceRecord.findUnique({ where: { id } })
  if (!absence) {
    return NextResponse.json({ error: 'Absence record not found' }, { status: 404 })
  }

  // Find or create the SubstituteAssignment row for this slot
  let assignment = await db.substituteAssignment.findUnique({
    where: {
      absenceId_slot: { absenceId: id, slot },
    },
  })

  // If substituteTeacherId is provided, make sure it's not the absent teacher
  if (substituteTeacherId) {
    if (substituteTeacherId === absence.teacherId) {
      return NextResponse.json(
        { error: 'Tidak boleh menugaskan guru yang sama yang tidak hadir.' },
        { status: 400 },
      )
    }
    const sub = await db.teacher.findUnique({
      where: { id: substituteTeacherId },
    })
    if (!sub) {
      return NextResponse.json(
        { error: 'Guru ganti tidak dijumpai.' },
        { status: 404 },
      )
    }
  }

  if (!assignment) {
    // Pull subject + class + block range info from the absent teacher's schedule
    const orig = await db.scheduleSlot.findFirst({
      where: { teacherId: absence.teacherId, day: absence.day, slot, type: 'class' },
    })
    // Determine slotEnd: find all slots in the same block
    let slotEnd = slot
    if (orig?.blockStartSlot) {
      const blockSlots = await db.scheduleSlot.findMany({
        where: {
          teacherId: absence.teacherId,
          day: absence.day,
          blockStartSlot: orig.blockStartSlot,
          type: 'class',
        },
        orderBy: { slot: 'asc' },
      })
      if (blockSlots.length > 0) {
        slotEnd = blockSlots[blockSlots.length - 1].slot
      }
    }
    assignment = await db.substituteAssignment.create({
      data: {
        absenceId: id,
        slot,
        slotEnd,
        subject: orig?.subject || '',
        className: orig?.className || '',
        substituteTeacherId: substituteTeacherId || null,
        note: note ?? null,
      },
    })
  } else {
    assignment = await db.substituteAssignment.update({
      where: { id: assignment.id },
      data: {
        substituteTeacherId: substituteTeacherId || null,
        note: note === undefined ? assignment.note : note,
      },
    })
  }

  const withTeacher = await db.substituteAssignment.findUnique({
    where: { id: assignment.id },
    include: { substituteTeacher: true },
  })

  return NextResponse.json({ assignment: withTeacher })
}

/**
 * DELETE /api/absences/[id]/assignments?slot=N
 * Removes the substitute teacher from a specific slot.
 */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const { searchParams } = new URL(req.url)
  const slot = Number(searchParams.get('slot') || 0)
  if (!slot) {
    return NextResponse.json({ error: 'slot is required' }, { status: 400 })
  }
  const assignment = await db.substituteAssignment.findUnique({
    where: { absenceId_slot: { absenceId: id, slot } },
  })
  if (!assignment) {
    return NextResponse.json({ error: 'Assignment not found' }, { status: 404 })
  }
  await db.substituteAssignment.update({
    where: { id: assignment.id },
    data: { substituteTeacherId: null, note: null },
  })
  return NextResponse.json({ ok: true })
}

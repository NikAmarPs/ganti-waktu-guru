import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

/**
 * DELETE /api/absences/[id]
 * Removes an absence record (and cascades to assignments).
 */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  try {
    await db.absenceRecord.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Rekod tidak dijumpai.' }, { status: 404 })
  }
}

/**
 * PATCH /api/absences/[id]
 * Body: { reason?: string }
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  const updated = await db.absenceRecord.update({
    where: { id },
    data: { reason: body.reason ?? null },
    include: { teacher: true },
  })
  return NextResponse.json({ absence: updated })
}

/**
 * GET /api/absences/[id]
 * Returns the full absence record with assignments + substitutes.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const absence = await db.absenceRecord.findUnique({
    where: { id },
    include: {
      teacher: true,
      assignments: {
        orderBy: { slot: 'asc' },
        include: { substituteTeacher: true },
      },
    },
  })
  if (!absence) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  return NextResponse.json({ absence })
}

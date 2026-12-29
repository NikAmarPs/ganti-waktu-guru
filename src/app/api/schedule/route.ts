import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { DAYS } from '@/lib/schedule'

export const dynamic = 'force-dynamic'

/**
 * GET /api/schedule?day=ISNIN
 * Returns a matrix: rows = teachers, columns = slots 1..12, cells = parsed cell or null
 * Useful for the "whole-school schedule" overview.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const day = (searchParams.get('day') || 'ISNIN').toUpperCase()

  if (!DAYS.includes(day as (typeof DAYS)[number])) {
    return NextResponse.json({ error: 'Invalid day' }, { status: 400 })
  }

  const teachers = await db.teacher.findMany({
    orderBy: { name: 'asc' },
    include: {
      slots: {
        where: { day },
      },
    },
  })

  // Build matrix
  const matrix = teachers.map((t) => {
    const row: ({
      type: string
      subject: string | null
      className: string | null
      blockStartSlot: number | null
    } | null)[] = new Array(12).fill(null)
    for (const s of t.slots) {
      row[s.slot - 1] = {
        type: s.type,
        subject: s.subject,
        className: s.className,
        blockStartSlot: s.blockStartSlot,
      }
    }
    return {
      id: t.id,
      name: t.name,
      slots: row,
    }
  })

  return NextResponse.json({ day, teachers: matrix })
}

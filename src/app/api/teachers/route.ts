import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

/**
 * GET /api/teachers
 * List all teachers. Optionally include their full schedule.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const withSchedule = searchParams.get('withSchedule') === '1'

  if (withSchedule) {
    const teachers = await db.teacher.findMany({
      orderBy: { name: 'asc' },
      include: { slots: { orderBy: [{ day: 'asc' }, { slot: 'asc' }] } },
    })
    return NextResponse.json({ teachers })
  }

  const teachers = await db.teacher.findMany({
    orderBy: { name: 'asc' },
    select: { id: true, name: true },
  })
  return NextResponse.json({ teachers })
}

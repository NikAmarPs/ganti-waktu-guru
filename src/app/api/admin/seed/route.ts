import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import seedData from '@/../prisma/seed-data.json'

export const dynamic = 'force-dynamic'

interface SeedTeacher { id: string; name: string }
interface SeedSlot {
  id: string; teacherId: string; day: string; slot: number; type: string;
  subject: string | null; className: string | null; blockStartSlot: number | null;
}
interface SeedAbsence {
  id: string; teacherId: string; date: string; day: string;
  reason: string | null; status: string;
}
interface SeedAssignment {
  id: string; absenceId: string; slot: number; slotEnd: number;
  subject: string; className: string; substituteTeacherId: string | null; note: string | null;
}
interface SeedMeta { key: string; value: string }

/**
 * POST /api/admin/seed?key=SEED_KEY
 * One-time database seeding from the bundled seed-data.json
 * (41 teachers, 2460 schedule slots, absence records + assignments, meta).
 *
 * Protected by SEED_KEY env var. Idempotent: skips if teachers already exist.
 */
export async function POST(req: Request) {
  const { searchParams } = new URL(req.url)
  const key = searchParams.get('key')
  if (!process.env.SEED_KEY || key !== process.env.SEED_KEY) {
    return NextResponse.json({ error: 'Kunci seed tidak sah.' }, { status: 401 })
  }

  try {
    const existing = await db.teacher.count()
    if (existing > 0) {
      const [t, s, a, asg] = await Promise.all([
        db.teacher.count(),
        db.scheduleSlot.count(),
        db.absenceRecord.count(),
        db.substituteAssignment.count(),
      ])
      return NextResponse.json({
        ok: true,
        alreadySeeded: true,
        counts: { teachers: t, slots: s, absences: a, assignments: asg },
        message: 'Database sudah mempunyai data. Seed dilewati.',
      })
    }

    const data = seedData as {
      teachers: SeedTeacher[]
      slots: SeedSlot[]
      absences: SeedAbsence[]
      assignments: SeedAssignment[]
      meta: SeedMeta[]
    }

    // Teachers
    for (const t of data.teachers) {
      await db.teacher.create({ data: { id: t.id, name: t.name } })
    }

    // Schedule slots (batch via createMany)
    await db.scheduleSlot.createMany({
      data: data.slots.map((s) => ({
        id: s.id,
        teacherId: s.teacherId,
        day: s.day,
        slot: s.slot,
        type: s.type,
        subject: s.subject,
        className: s.className,
        blockStartSlot: s.blockStartSlot,
      })),
    })

    // Absence records
    for (const a of data.absences) {
      await db.absenceRecord.create({
        data: {
          id: a.id,
          teacherId: a.teacherId,
          date: new Date(a.date),
          day: a.day,
          reason: a.reason,
          status: a.status,
        },
      })
    }

    // Substitute assignments
    await db.substituteAssignment.createMany({
      data: data.assignments.map((x) => ({
        id: x.id,
        absenceId: x.absenceId,
        slot: x.slot,
        slotEnd: x.slotEnd,
        subject: x.subject,
        className: x.className,
        substituteTeacherId: x.substituteTeacherId,
        note: x.note,
      })),
    })

    // App meta
    for (const m of data.meta) {
      await db.appMeta.upsert({
        where: { key: m.key },
        update: { value: m.value },
        create: { key: m.key, value: m.value },
      })
    }

    return NextResponse.json({
      ok: true,
      alreadySeeded: false,
      counts: {
        teachers: data.teachers.length,
        slots: data.slots.length,
        absences: data.absences.length,
        assignments: data.assignments.length,
      },
      message: `Database berjaya diisi: ${data.teachers.length} guru, ${data.slots.length} slot, ${data.absences.length} rekod TH, ${data.assignments.length} tugasan.`,
    })
  } catch (err) {
    return NextResponse.json(
      { error: 'Gagal seed database.', detail: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    )
  }
}

/** GET — status semak sama ada database sudah diisi. */
export async function GET() {
  try {
    const teachers = await db.teacher.count()
    return NextResponse.json({ seeded: teachers > 0, teachers })
  } catch {
    return NextResponse.json({ seeded: false, teachers: 0 })
  }
}

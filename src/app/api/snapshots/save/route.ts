import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { writeFile, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import path from 'path'

export const dynamic = 'force-dynamic'

const SNAPSHOT_DIR = '/home/z/my-project/data/snapshots'

/**
 * POST /api/snapshots/save
 * Body: { label?: string } — optional human-readable label for the snapshot
 *
 * Saves ALL absence records + their assignments to a JSON file on disk.
 * The filename includes a timestamp so multiple snapshots can coexist.
 *
 * Returns: snapshot metadata (id, filename, label, createdAt, counts)
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const label = (body.label as string) || 'Snapshot Manual'
  const now = new Date()
  const timestamp = now.toISOString().replace(/[:.]/g, '-')
  const filename = `snapshot_${timestamp}.json`
  const filepath = path.join(SNAPSHOT_DIR, filename)

  // Ensure directory exists
  if (!existsSync(SNAPSHOT_DIR)) {
    await mkdir(SNAPSHOT_DIR, { recursive: true })
  }

  // Fetch ALL absence records with their assignments
  const absences = await db.absenceRecord.findMany({
    include: {
      teacher: true,
      assignments: {
        include: { substituteTeacher: true },
        orderBy: { slot: 'asc' },
      },
    },
    orderBy: { date: 'asc' },
  })

  // Build snapshot payload — keyed by teacher NAME so it survives re-seed
  const snapshotData = {
    label,
    createdAt: now.toISOString(),
    counts: {
      absences: absences.length,
      assignments: absences.reduce((sum, a) => sum + a.assignments.length, 0),
      teachers: new Set(absences.map((a) => a.teacher.name)).size,
    },
    absences: absences.map((a) => ({
      teacherName: a.teacher.name,
      date: a.date.toISOString(),
      day: a.day,
      reason: a.reason,
      assignments: a.assignments.map((asg) => ({
        slot: asg.slot,
        slotEnd: asg.slotEnd,
        subject: asg.subject,
        className: asg.className,
        substituteTeacherName: asg.substituteTeacher?.name || null,
        note: asg.note,
      })),
    })),
  }

  await writeFile(filepath, JSON.stringify(snapshotData, null, 2), 'utf-8')

  return NextResponse.json({
    success: true,
    snapshot: {
      id: filename.replace('.json', ''),
      filename,
      label,
      createdAt: now.toISOString(),
      counts: snapshotData.counts,
    },
    message: `Snapshot "${label}" disimpan: ${snapshotData.counts.absences} ketidakhadiran, ${snapshotData.counts.assignments} tugasan guru ganti.`,
  })
}

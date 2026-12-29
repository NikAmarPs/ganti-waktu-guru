import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { readFile } from 'fs/promises'
import { existsSync } from 'fs'
import path from 'path'

export const dynamic = 'force-dynamic'

const SNAPSHOT_DIR = '/home/z/my-project/data/snapshots'

/**
 * POST /api/snapshots/load
 * Body: { snapshotId: string }
 *
 * Loads a snapshot file and replaces ALL current absence records + assignments
 * with the snapshot contents. Returns summary of restored data.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  if (!body || !body.snapshotId) {
    return NextResponse.json(
      { error: 'snapshotId diperlukan.' },
      { status: 400 },
    )
  }
  const snapshotId = body.snapshotId as string
  const filename = `${snapshotId}.json`
  const filepath = path.join(SNAPSHOT_DIR, filename)

  if (!existsSync(filepath)) {
    return NextResponse.json(
      { error: 'Snapshot tidak dijumpai.' },
      { status: 404 },
    )
  }

  const content = await readFile(filepath, 'utf-8')
  const snapshot = JSON.parse(content)

  // Build teacher name → id map for the current teachers
  const teachers = await db.teacher.findMany()
  const nameToId = new Map<string, string>()
  for (const t of teachers) {
    nameToId.set(t.name, t.id)
  }

  // Clear all existing absences + assignments first
  await db.substituteAssignment.deleteMany()
  await db.absenceRecord.deleteMany()

  // Restore from snapshot
  let restoredAbsenceCount = 0
  let restoredAssignmentCount = 0
  let skippedCount = 0
  const warnings: string[] = []

  for (const abs of snapshot.absences) {
    const teacherId = nameToId.get(abs.teacherName)
    if (!teacherId) {
      warnings.push(`Guru tidak dijumpai: ${abs.teacherName}`)
      skippedCount++
      continue
    }
    const absenceDate = new Date(abs.date)
    const absence = await db.absenceRecord.create({
      data: {
        teacherId,
        date: absenceDate,
        day: abs.day,
        reason: abs.reason,
      },
    })
    restoredAbsenceCount++
    for (const asg of abs.assignments) {
      const subTeacherId = asg.substituteTeacherName
        ? nameToId.get(asg.substituteTeacherName)
        : null
      if (asg.substituteTeacherName && !subTeacherId) {
        warnings.push(`Guru ganti tidak dijumpai: ${asg.substituteTeacherName}`)
      }
      await db.substituteAssignment.create({
        data: {
          absenceId: absence.id,
          slot: asg.slot,
          slotEnd: asg.slotEnd,
          subject: asg.subject,
          className: asg.className,
          substituteTeacherId: subTeacherId || null,
          note: asg.note,
        },
      })
      restoredAssignmentCount++
    }
  }

  return NextResponse.json({
    success: true,
    snapshot: {
      id: snapshotId,
      label: snapshot.label,
      createdAt: snapshot.createdAt,
    },
    restored: {
      absences: restoredAbsenceCount,
      assignments: restoredAssignmentCount,
      skipped: skippedCount,
      warnings,
    },
    message: `Snapshot "${snapshot.label}" dimuat. ${restoredAbsenceCount} ketidakhadiran & ${restoredAssignmentCount} tugasan guru ganti dipulihkan.`,
  })
}

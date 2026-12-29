import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { writeFile, mkdir, readdir } from 'fs/promises'
import { existsSync } from 'fs'
import path from 'path'

export const dynamic = 'force-dynamic'

const SNAPSHOT_DIR = '/home/z/my-project/data/snapshots'
const MAX_AUTO_SAVES = 10 // keep the 10 most recent auto-saves

/**
 * POST /api/snapshots/auto-save
 *
 * Triggered automatically after any absence change (add/delete/assign/note).
 * Saves a snapshot with the "AUTO-SAVE" label and a timestamp.
 * Cleans up old auto-saves beyond MAX_AUTO_SAVES.
 */
export async function POST() {
  const now = new Date()
  const timestamp = now.toISOString().replace(/[:.]/g, '-')
  const filename = `auto_${timestamp}.json`
  const filepath = path.join(SNAPSHOT_DIR, filename)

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

  // Skip if there's no data to save (don't clutter with empty snapshots)
  if (absences.length === 0) {
    return NextResponse.json({ success: true, skipped: true, message: 'Tiada data untuk disimpan.' })
  }

  const snapshotData = {
    label: 'AUTO-SAVE',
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

  // Clean up old auto-saves (keep newest MAX_AUTO_SAVES)
  const allFiles = await readdir(SNAPSHOT_DIR)
  const autoFiles = allFiles.filter((f) => f.startsWith('auto_') && f.endsWith('.json')).sort().reverse()
  for (const old of autoFiles.slice(MAX_AUTO_SAVES)) {
    try {
      const { unlink } = await import('fs/promises')
      await unlink(path.join(SNAPSHOT_DIR, old))
    } catch {
      // ignore
    }
  }

  return NextResponse.json({
    success: true,
    filename,
    counts: snapshotData.counts,
  })
}

import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { writeFile, readFile, unlink, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import { spawn } from 'child_process'
import path from 'path'

export const dynamic = 'force-dynamic'

const UPLOAD_DIR = '/home/z/my-project/upload'
const EXTRACT_SCRIPT = '/home/z/my-project/scripts/extract_schedule.py'
const JSON_OUTPUT = '/home/z/my-project/scripts/teacher_schedule.json'

interface ParsedCell {
  type: 'free' | 'assembly' | 'break' | 'class'
  subject: string
  class: string
  raw: string
  blockStartSlot?: number | null
}

interface TeacherJSON {
  name: string
  schedule: Record<string, ParsedCell[]>
}

interface ScheduleJSON {
  slots: { id: number; label: string; start: string; end: string }[]
  days: string[]
  teachers: TeacherJSON[]
  blockCount: number
  teacherCount: number
  multiSlotBlockCount?: number
  statistics?: {
    singleSlotClasses: number
    multiSlotBlockStarts: number
    continuationSlots: number
    totalBlocks: number
    multiSlotBlocks: number
  }
}

/**
 * POST /api/admin/upload-schedule
 * Accepts a multipart/form-data upload with an Excel file (.xlsx).
 * Calls the Python extraction script, then re-seeds the database.
 * Also saves the original file to /home/z/my-project/upload/ for reference.
 */
export async function POST(req: Request) {
  try {
    const formData = await req.formData()
    const file = formData.get('file') as File | null
    if (!file) {
      return NextResponse.json(
        { error: 'Fail Excel (.xlsx) diperlukan.' },
        { status: 400 },
      )
    }

    // Validate file type
    const fileName = file.name.toLowerCase()
    if (!fileName.endsWith('.xlsx') && !fileName.endsWith('.xls')) {
      return NextResponse.json(
        { error: 'Fail mestilah format Excel (.xlsx atau .xls).' },
        { status: 400 },
      )
    }

    // Ensure upload directory exists
    if (!existsSync(UPLOAD_DIR)) {
      await mkdir(UPLOAD_DIR, { recursive: true })
    }

    // Save the uploaded file (overwrite any existing upload)
    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
    const savedPath = path.join(UPLOAD_DIR, file.name)
    await writeFile(savedPath, buffer)

    // Run the Python extraction script
    // python extract_schedule.py <input_xlsx> <output_json>
    const result = await new Promise<{ success: boolean; stderr: string; stdout: string }>(
      (resolve) => {
        const proc = spawn('python', [EXTRACT_SCRIPT, savedPath, JSON_OUTPUT])
        let stdout = ''
        let stderr = ''
        proc.stdout.on('data', (d) => (stdout += d.toString()))
        proc.stderr.on('data', (d) => (stderr += d.toString()))
        proc.on('close', (code) => {
          resolve({ success: code === 0, stderr, stdout })
        })
        proc.on('error', (err) => {
          resolve({ success: false, stderr: err.message, stdout })
        })
      },
    )

    if (!result.success) {
      return NextResponse.json(
        {
          error: 'Gagal mengekstrak data dari fail Excel.',
          detail: result.stderr || result.stdout,
        },
        { status: 500 },
      )
    }

    // Read the JSON output
    const jsonContent = await readFile(JSON_OUTPUT, 'utf-8')
    const json: ScheduleJSON = JSON.parse(jsonContent)

    // === BACKUP absence data before re-seed ===
    // We save all absence records + assignments keyed by teacher NAME (not ID)
    // so we can restore them after teachers get new IDs from the re-seed.
    const absencesToBackup = await db.absenceRecord.findMany({
      include: {
        teacher: true,
        assignments: { include: { substituteTeacher: true } },
      },
    })
    const backupPath = path.join(UPLOAD_DIR, 'absence-backup.json')
    const backupData = absencesToBackup.map((a) => ({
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
    }))
    await writeFile(backupPath, JSON.stringify(backupData, null, 2), 'utf-8')
    const backupCount = backupData.length
    const backupAssignmentCount = backupData.reduce(
      (sum, a) => sum + a.assignments.length,
      0,
    )

    // Re-seed the database (clear + insert)
    await db.substituteAssignment.deleteMany()
    await db.absenceRecord.deleteMany()
    await db.scheduleSlot.deleteMany()
    await db.teacher.deleteMany()

    let slotCount = 0
    let blockStartCount = 0

    // Build a name→id map for the new teachers (used for restore)
    const newTeacherNameToId = new Map<string, string>()

    for (const t of json.teachers) {
      const teacher = await db.teacher.create({
        data: { name: t.name },
      })
      newTeacherNameToId.set(t.name, teacher.id)
      for (const [day, cells] of Object.entries(t.schedule)) {
        for (let i = 0; i < cells.length; i++) {
          const cell = cells[i]
          if (!cell) continue
          const slot = i + 1
          await db.scheduleSlot.create({
            data: {
              teacherId: teacher.id,
              day,
              slot,
              type: cell.type,
              subject: cell.subject || null,
              className: cell.class || null,
              blockStartSlot: cell.blockStartSlot ?? null,
            },
          })
          slotCount++
          if (cell.blockStartSlot === slot) blockStartCount++
        }
      }
    }

    // Save metadata
    await db.appMeta.upsert({
      where: { key: 'lastSeedAt' },
      update: { value: new Date().toISOString() },
      create: { key: 'lastSeedAt', value: new Date().toISOString() },
    })
    await db.appMeta.upsert({
      where: { key: 'sourceFile' },
      update: { value: file.name },
      create: { key: 'sourceFile', value: file.name },
    })

    // === RESTORE absence data after re-seed ===
    // Re-create absence records + assignments using the name→id map.
    // Skip any teacher whose name is not in the new teacher list (e.g., if
    // a teacher was removed in the new Excel file, their absence records
    // cannot be restored because the teacher no longer exists).
    let restoredAbsenceCount = 0
    let restoredAssignmentCount = 0
    for (const backup of backupData) {
      const teacherId = newTeacherNameToId.get(backup.teacherName)
      if (!teacherId) {
        // Teacher no longer exists in the new schedule — skip
        continue
      }
      const absenceDate = new Date(backup.date)
      const absence = await db.absenceRecord.create({
        data: {
          teacherId,
          date: absenceDate,
          day: backup.day,
          reason: backup.reason,
        },
      })
      restoredAbsenceCount++
      for (const asg of backup.assignments) {
        const subTeacherId = asg.substituteTeacherName
          ? newTeacherNameToId.get(asg.substituteTeacherName)
          : null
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
      fileName: file.name,
      statistics: {
        teacherCount: json.teacherCount,
        slotCount,
        blockStartCount,
        multiSlotBlocks: json.statistics?.multiSlotBlocks || 0,
        singleSlotClasses: json.statistics?.singleSlotClasses || 0,
        continuationSlots: json.statistics?.continuationSlots || 0,
        // Backup/restore info
        backedUpAbsences: backupCount,
        backedUpAssignments: backupAssignmentCount,
        restoredAbsences: restoredAbsenceCount,
        restoredAssignments: restoredAssignmentCount,
      },
      message: `Database berjaya dikemaskini. ${json.teacherCount} guru dan ${slotCount} slot dimuatkan. Data ketidakhadiran dipulihkan: ${restoredAbsenceCount}/${backupCount} rekod, ${restoredAssignmentCount}/${backupAssignmentCount} tugasan guru ganti.`,
    })
  } catch (err) {
    return NextResponse.json(
      {
        error: 'Ralat semasa memproses fail.',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    )
  }
}

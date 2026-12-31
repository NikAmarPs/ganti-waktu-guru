import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import * as XLSX from 'xlsx'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const DAYS = ['ISNIN', 'SELASA', 'RABU', 'KHAMIS', 'JUMAAT'] as const
const SLOT_COUNT = 12
const ASSEMBLY_SLOT = 1
const BREAK_SLOT = 5

type Cell = {
  type: 'free' | 'assembly' | 'break' | 'class'
  subject: string | null
  className: string | null
  blockStartSlot: number | null
}

type Block = {
  teacherName: string
  day: string
  start: number
  end: number
  subject: string
  className: string
}

function clean(value: unknown): string {
  return value == null ? '' : String(value).trim()
}

function parseWorkbook(buffer: Buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: false })
  const blockSheet = workbook.Sheets['Semua Blok']
  if (!blockSheet) throw new Error('Helaian "Semua Blok" tidak ditemui.')

  const blockRows = XLSX.utils.sheet_to_json<unknown[]>(blockSheet, { header: 1, defval: '' })
  const header = (blockRows[0] || []).map(clean)
  const required = ['Nama Guru', 'Hari', 'Waktu mula', 'Waktu akhir', 'Subjek', 'Nama kelas']
  const indexes = required.map((h) => header.indexOf(h))
  if (indexes.some((i) => i < 0)) {
    throw new Error('Struktur lajur helaian "Semua Blok" tidak sepadan dengan templat yang diperlukan.')
  }

  const blocks: Block[] = []
  const teacherSet = new Set<string>()
  for (const day of DAYS) {
    const sheet = workbook.Sheets[day[0] + day.slice(1).toLowerCase()]
    if (!sheet) throw new Error(`Helaian jadual ${day} tidak ditemui.`)
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' })
    for (const row of rows.slice(3)) {
      const name = clean(row[0])
      if (name) teacherSet.add(name)
    }
  }

  for (const row of blockRows.slice(1)) {
    const name = clean(row[indexes[0]])
    if (!name) continue
    const day = clean(row[indexes[1]]).toUpperCase()
    const start = Number(row[indexes[2]])
    const end = Number(row[indexes[3]])
    const subject = clean(row[indexes[4]])
    const className = clean(row[indexes[5]])
    if (!DAYS.includes(day as typeof DAYS[number])) throw new Error(`Hari tidak sah untuk ${name}: ${day}`)
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end > SLOT_COUNT || end < start) {
      throw new Error(`Julat waktu tidak sah untuk ${name}, ${day}: ${start}–${end}`)
    }
    if (!subject || !className) throw new Error(`Subjek atau kelas kosong untuk ${name}, ${day}, waktu ${start}.`)
    teacherSet.add(name)
    blocks.push({ teacherName: name, day, start, end, subject, className })
  }
  if (!teacherSet.size) throw new Error('Tiada nama guru ditemui dalam fail Excel.')
  if (!blocks.length) throw new Error('Tiada blok pengajaran ditemui dalam helaian "Semua Blok".')

  const teacherNames = [...teacherSet].sort((a, b) => a.localeCompare(b, 'ms'))
  const schedule = new Map<string, Cell[]>()
  for (const name of teacherNames) {
    for (const day of DAYS) {
      const cells: Cell[] = Array.from({ length: SLOT_COUNT }, () => ({
        type: 'free', subject: null, className: null, blockStartSlot: null,
      }))
      if (day === 'ISNIN') cells[ASSEMBLY_SLOT - 1] = { type: 'assembly', subject: 'PERHIMPUNAN', className: null, blockStartSlot: null }
      cells[BREAK_SLOT - 1] = { type: 'break', subject: 'REHAT', className: null, blockStartSlot: null }
      schedule.set(name + '|' + day, cells)
    }
  }

  const occupied = new Set<string>()
  for (const block of blocks) {
    const cells = schedule.get(block.teacherName + '|' + block.day)
    if (!cells) throw new Error(`Guru tidak ditemui: ${block.teacherName}`)
    for (let slot = block.start; slot <= block.end; slot++) {
      const key = block.teacherName + '|' + block.day + '|' + slot
      if (occupied.has(key)) throw new Error(`Pertindihan waktu dikesan: ${block.teacherName}, ${block.day}, waktu ${slot}.`)
      if ((block.day === 'ISNIN' && slot === ASSEMBLY_SLOT) || slot === BREAK_SLOT) {
        throw new Error(`Blok pengajaran bertindih dengan perhimpunan/rehat: ${block.teacherName}, ${block.day}, waktu ${slot}.`)
      }
      occupied.add(key)
      cells[slot - 1] = {
        type: 'class',
        subject: block.subject,
        className: block.className,
        blockStartSlot: block.start,
      }
    }
  }
  return { teacherNames, schedule, blockCount: blocks.length }
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData()
    const file = formData.get('file')
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Fail Excel (.xlsx) diperlukan.' }, { status: 400 })
    }
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      return NextResponse.json({ error: 'Fail mestilah format Excel .xlsx.' }, { status: 400 })
    }
    if (file.size > 15 * 1024 * 1024) {
      return NextResponse.json({ error: 'Saiz fail melebihi had 15 MB.' }, { status: 413 })
    }

    const parsed = parseWorkbook(Buffer.from(await file.arrayBuffer()))

    // Ambil sandaran ketidakhadiran dan tugasan sebelum perubahan.
    const absences = await db.absenceRecord.findMany({
      include: { teacher: true, assignments: { include: { substituteTeacher: true } } },
    })
    const backup = absences.map((a) => ({
      teacherName: a.teacher.name,
      date: a.date,
      day: a.day,
      reason: a.reason,
      status: a.status,
      assignments: a.assignments.map((x) => ({
        slot: x.slot, slotEnd: x.slotEnd, subject: x.subject, className: x.className,
        substituteTeacherName: x.substituteTeacher?.name || null, note: x.note,
      })),
    }))

    const result = await db.$transaction(async (tx) => {
      await tx.substituteAssignment.deleteMany()
      await tx.absenceRecord.deleteMany()
      await tx.scheduleSlot.deleteMany()
      await tx.teacher.deleteMany()

      const teacherMap = new Map<string, string>()
      for (const name of parsed.teacherNames) {
        const teacher = await tx.teacher.create({ data: { name } })
        teacherMap.set(name, teacher.id)
      }

      const slotRows: Array<{
        teacherId: string; day: string; slot: number; type: string;
        subject: string | null; className: string | null; blockStartSlot: number | null
      }> = []
      for (const name of parsed.teacherNames) {
        const teacherId = teacherMap.get(name)!
        for (const day of DAYS) {
          const cells = parsed.schedule.get(name + '|' + day)!
          cells.forEach((cell, index) => slotRows.push({
            teacherId, day, slot: index + 1, type: cell.type,
            subject: cell.subject, className: cell.className, blockStartSlot: cell.blockStartSlot,
          }))
        }
      }
      await tx.scheduleSlot.createMany({ data: slotRows })

      let restoredAbsences = 0
      let restoredAssignments = 0
      for (const item of backup) {
        const teacherId = teacherMap.get(item.teacherName)
        if (!teacherId) continue
        const absence = await tx.absenceRecord.create({
          data: { teacherId, date: item.date, day: item.day, reason: item.reason, status: item.status },
        })
        restoredAbsences++
        for (const asg of item.assignments) {
          const substituteTeacherId = asg.substituteTeacherName
            ? teacherMap.get(asg.substituteTeacherName) || null : null
          await tx.substituteAssignment.create({
            data: {
              absenceId: absence.id, slot: asg.slot, slotEnd: asg.slotEnd,
              subject: asg.subject, className: asg.className,
              substituteTeacherId, note: asg.note,
            },
          })
          restoredAssignments++
        }
      }

      const now = new Date().toISOString()
      await tx.appMeta.upsert({
        where: { key: 'lastSeedAt' }, update: { value: now },
        create: { key: 'lastSeedAt', value: now },
      })
      await tx.appMeta.upsert({
        where: { key: 'sourceFile' }, update: { value: file.name },
        create: { key: 'sourceFile', value: file.name },
      })
      return { slotCount: slotRows.length, restoredAbsences, restoredAssignments }
    }, { timeout: 120000 })

    return NextResponse.json({
      success: true,
      fileName: file.name,
      statistics: {
        teacherCount: parsed.teacherNames.length,
        blockCount: parsed.blockCount,
        slotCount: result.slotCount,
        backedUpAbsences: backup.length,
        restoredAbsences: result.restoredAbsences,
        restoredAssignments: result.restoredAssignments,
      },
      message: `Database berjaya dikemaskini. ${parsed.teacherNames.length} guru, ${parsed.blockCount} blok pengajaran dan ${result.slotCount} slot dimuatkan. ${result.restoredAbsences}/${backup.length} rekod ketidakhadiran dipulihkan.`,
    })
  } catch (err) {
    return NextResponse.json({
      error: 'Ralat semasa memproses fail Excel.',
      detail: err instanceof Error ? err.message : String(err),
    }, { status: 500 })
  }
}

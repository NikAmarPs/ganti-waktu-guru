import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { subjectLabel } from '@/lib/schedule'

export const dynamic = 'force-dynamic'

/**
 * GET /api/absences/[id]/suggestions?slot=4
 *
 * `slot` here represents the BLOCK START SLOT (i.e., SubstituteAssignment.slot).
 *
 * Returns TWO groups of substitute teacher candidates, ALL filtered and ranked
 * according to the school's official substitute-teacher rules:
 *
 * === ATURAN RASMI GURU GANTI ===
 *
 * 1. **Guru ganti adalah guru yang TIADA KELAS pada slot/waktu yang diganti.**
 *    - Calon "Guru Bebas" mesti ada slot type='free' pada SEMUA slot dalam blok
 *    - Calon "Gabung Kelas" (alternative) — ada kelas sendiri pada slot yang
 *      sama, boleh digabungkan dengan kelas guru tidak hadir
 *
 * 2. **PILIHAN 1 / PILIHAN 2** (bukan filter — hanya ranking):
 *    - **Pilihan 1** (lebih utama): Guru yang ADA slot kosong (free/break)
 *      SEBELUM ATAU SELEPAS kelas ganti. Ini bermakna guru lebih "relax"
 *      pada hari tersebut dan boleh fokus pada kelas ganti.
 *    - **Pilihan 2** (kurang utama, masih boleh dipilih): Guru yang TIDAK ADA
 *      slot kosong sebelum/sesudah blok ganti (sebelum & selepas ada kelas).
 *
 * 3. **Sub-ranking dalam setiap Pilihan — utamakan guru yang waktu mengajar
 *    sedikit:**
 *    - Sub-tier A: < 3 waktu/hari (paling utama)
 *    - Sub-tier B: 3-4 waktu/hari
 *    - Sub-tier C: ≥ 5 waktu/hari (kurang utama)
 *
 * Bonus ranking akhir:
 *    - teachesSameClass (+50) — mengajar subjek sama untuk kelas sama
 *    - teachesSubject (+5) — mengajar subjek sama
 *    - isFree (+1) — guru bebas lebih utama berbanding gabung dalam kes sama
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const { searchParams } = new URL(req.url)
  const slot = Number(searchParams.get('slot') || 0)
  if (!slot || slot < 1 || slot > 12) {
    return NextResponse.json({ error: 'slot is required (1..12)' }, { status: 400 })
  }

  const absence = await db.absenceRecord.findUnique({
    where: { id },
    include: { teacher: true },
  })
  if (!absence) {
    return NextResponse.json({ error: 'Absence record not found' }, { status: 404 })
  }

  const day = absence.day
  const date = absence.date
  const start = new Date(date)
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)

  // Find the SubstituteAssignment for this block (to know slotEnd)
  const assignment = await db.substituteAssignment.findUnique({
    where: { absenceId_slot: { absenceId: id, slot } },
  })

  // Determine the block range
  let slotEnd = slot
  if (assignment) {
    slotEnd = assignment.slotEnd
  } else {
    const blockSlotsDb = await db.scheduleSlot.findMany({
      where: {
        teacherId: absence.teacherId,
        day,
        blockStartSlot: slot,
        type: 'class',
      },
      orderBy: { slot: 'asc' },
    })
    if (blockSlotsDb.length > 0) {
      slotEnd = blockSlotsDb[blockSlotsDb.length - 1].slot
    }
  }
  const blockSlots = Array.from({ length: slotEnd - slot + 1 }, (_, i) => slot + i)

  // === Determine "before" and "after" slots for PILIHAN 1 / PILIHAN 2 ===
  // The slot immediately before the block (if it exists, i.e. slot > 1)
  const beforeSlot = slot > 1 ? slot - 1 : null
  // The slot immediately after the block (if it exists, i.e. slotEnd < 12)
  const afterSlot = slotEnd < 12 ? slotEnd + 1 : null

  // The absent teacher's class for this block (use the start slot's info)
  const originalClass = await db.scheduleSlot.findFirst({
    where: {
      teacherId: absence.teacherId,
      day,
      slot,
      type: 'class',
    },
  })

  if (!originalClass) {
    return NextResponse.json({
      slot,
      slotEnd,
      blockSlots,
      beforeSlot,
      afterSlot,
      subject: null,
      className: null,
      candidates: [],
      mergeCandidates: [],
      message: 'Tiada kelas pada blok ini untuk guru tidak hadir.',
    })
  }

  const subject = originalClass.subject || ''
  const className = originalClass.className || ''

  // All teachers marked absent on the same date (including this one)
  const absentOnDate = await db.absenceRecord.findMany({
    where: { date: { gte: start, lt: end } },
    select: { teacherId: true },
  })
  const absentTeacherIds = new Set(absentOnDate.map((a) => a.teacherId))
  absentTeacherIds.add(absence.teacherId)

  // Teachers already assigned as substitute for any block that overlaps with
  // this block's range on the same date
  const overlappingAssignments = await db.substituteAssignment.findMany({
    where: {
      substituteTeacherId: { not: null },
      absence: { date: { gte: start, lt: end } },
      AND: [
        { slot: { lte: slotEnd } },
        { slotEnd: { gte: slot } },
      ],
    },
    select: { substituteTeacherId: true },
  })
  const alreadySubbing = new Set(
    overlappingAssignments
      .map((a) => a.substituteTeacherId)
      .filter((x): x is string => !!x),
  )

  // Fetch ALL schedule slots for this day for all teachers
  const allDaySlots = await db.scheduleSlot.findMany({
    where: { day },
    select: {
      teacherId: true,
      slot: true,
      type: true,
      subject: true,
      className: true,
    },
  })

  // Group by teacher
  const slotsByTeacher = new Map<
    string,
    Array<{ slot: number; type: string; subject: string | null; className: string | null }>
  >()
  for (const s of allDaySlots) {
    if (!slotsByTeacher.has(s.teacherId)) {
      slotsByTeacher.set(s.teacherId, [])
    }
    slotsByTeacher.get(s.teacherId)!.push({
      slot: s.slot,
      type: s.type,
      subject: s.subject,
      className: s.className,
    })
  }

  // Helper: get a teacher's slot type at a specific slot
  function slotTypeAt(teacherId: string, s: number): string {
    const slots = slotsByTeacher.get(teacherId) || []
    const found = slots.find((x) => x.slot === s)
    return found?.type || 'free' // assume free if not found
  }

  // Helper: count number of class slots the teacher has on this day
  function countClassSlots(teacherId: string): number {
    const slots = slotsByTeacher.get(teacherId) || []
    return slots.filter((s) => s.type === 'class').length
  }

  // === PILIHAN 1 / PILIHAN 2 CHECK ===
  // A teacher is in PILIHAN 1 if they have a FREE or BREAK slot at the
  // "before" slot OR the "after" slot (i.e., they have at least one empty
  // slot adjacent to the substitute block).
  //
  // Special cases:
  //   - If beforeSlot is null (block starts at slot 1), only check afterSlot
  //   - If afterSlot is null (block ends at slot 12), only check beforeSlot
  //   - If both are null (block spans the whole day), everyone is Pilihan 1
  function hasFreeAdjacent(teacherId: string): boolean {
    let freeBefore = true
    let freeAfter = true
    if (beforeSlot !== null) {
      const t = slotTypeAt(teacherId, beforeSlot)
      freeBefore = t === 'free' || t === 'break'
    }
    if (afterSlot !== null) {
      const t = slotTypeAt(teacherId, afterSlot)
      freeAfter = t === 'free' || t === 'break'
    }
    // Pilihan 1 if EITHER before OR after is free
    return freeBefore || freeAfter
  }

  // === FREE CANDIDATES ===
  // Find teachers who are FREE at ALL slots in the block range.
  // Note: NO before/after filter — both Pilihan 1 and Pilihan 2 are allowed.
  const freeTeacherIds: string[] = []
  for (const [teacherId] of slotsByTeacher.entries()) {
    // Skip absent teachers
    if (absentTeacherIds.has(teacherId)) continue
    // Skip teachers already subbing another overlapping block
    if (alreadySubbing.has(teacherId)) continue
    // Check free at ALL block slots
    const freeAtAllBlockSlots = blockSlots.every((s) => {
      const t = slotTypeAt(teacherId, s)
      return t === 'free' || t === 'break'
    })
    if (!freeAtAllBlockSlots) continue
    freeTeacherIds.push(teacherId)
  }

  // === MERGE-CLASS CANDIDATES ===
  // Find teachers who have their OWN class at ALL slots in the block range.
  // Note: NO before/after filter — both Pilihan 1 and Pilihan 2 are allowed.
  const mergeTeacherIds: string[] = []
  const mergeOwnClassInfo = new Map<
    string,
    { subject: string; className: string }
  >()
  for (const [teacherId, slots] of slotsByTeacher.entries()) {
    if (absentTeacherIds.has(teacherId)) continue
    if (alreadySubbing.has(teacherId)) continue
    // Check has class at ALL block slots (not free)
    const classAtAllBlockSlots = blockSlots.every((s) => {
      const t = slotTypeAt(teacherId, s)
      return t === 'class'
    })
    if (!classAtAllBlockSlots) continue

    // Find the subject + class info (use the start slot of the block)
    const startSlotInfo = slots.find((x) => x.slot === slot)
    mergeTeacherIds.push(teacherId)
    mergeOwnClassInfo.set(teacherId, {
      subject: startSlotInfo?.subject || '',
      className: startSlotInfo?.className || '',
    })
  }

  // Combine all candidate IDs (free + merge), avoiding duplicates
  const allCandidateIds = Array.from(
    new Set([...freeTeacherIds, ...mergeTeacherIds]),
  )

  if (allCandidateIds.length === 0) {
    return NextResponse.json({
      slot,
      slotEnd,
      blockSlots,
      beforeSlot,
      afterSlot,
      subject,
      subjectLabel: subjectLabel(subject),
      className,
      originalTeacher: {
        id: absence.teacher.id,
        name: absence.teacher.name,
      },
      candidates: [],
      mergeCandidates: [],
      message: `Tiada guru bebas atau boleh gabung untuk blok (slot ${slot}${slotEnd > slot ? `–${slotEnd}` : ''}).`,
    })
  }

  const candidates = await db.teacher.findMany({
    where: { id: { in: allCandidateIds } },
  })

  // Check which candidates teach the same subject somewhere in the week
  const sameSubjectTeachers = await db.scheduleSlot.findMany({
    where: { teacherId: { in: allCandidateIds }, subject },
    select: { teacherId: true },
  })
  const sameSubjectSet = new Set(sameSubjectTeachers.map((s) => s.teacherId))

  // Check which candidates teach the same subject for the SAME class
  const sameClassTeachers = await db.scheduleSlot.findMany({
    where: {
      teacherId: { in: allCandidateIds },
      subject,
      className,
    },
    select: { teacherId: true },
  })
  const sameClassSet = new Set(sameClassTeachers.map((s) => s.teacherId))

  // === RANKING ===
  // Tier 1 (Pilihan 1 / Pilihan 2): based on whether teacher has free adjacent slot
  //   Pilihan 1: hasFreeAdjacent = true  → +1000 base score
  //   Pilihan 2: hasFreeAdjacent = false → +100 base score
  //
  // Sub-tier (waktu mengajar harian) — within each Pilihan:
  //   < 3 waktu/hari  → +30
  //   3-4 waktu/hari  → +20
  //   ≥ 5 waktu/hari  → +10
  //
  // Bonus:
  //   teachesSameClass: +50
  //   teachesSubject: +5
  //   isFree: +1
  const ranked = candidates
    .map((c) => {
      const teachesSubject = sameSubjectSet.has(c.id)
      const teachesSameClass = sameClassSet.has(c.id)
      const isFree = freeTeacherIds.includes(c.id)
      const canMerge = mergeTeacherIds.includes(c.id)
      const ownClass = mergeOwnClassInfo.get(c.id)

      // Daily class count = number of class periods on this day
      const dailyClassCount = countClassSlots(c.id)

      // PILIHAN 1 / PILIHAN 2 — based on whether teacher has free adjacent slot
      const pilihan1 = hasFreeAdjacent(c.id)
      const priorityTier: 1 | 2 = pilihan1 ? 1 : 2
      let priorityTierLabel: string
      if (pilihan1) {
        priorityTierLabel = 'Pilihan 1 (ada slot kosong sebelum/selepas)'
      } else {
        priorityTierLabel = 'Pilihan 2 (tiada slot kosong sebelum/selepas)'
      }

      // Sub-tier based on daily class count (aturan #3)
      let subTier: 'A' | 'B' | 'C'
      let subTierLabel: string
      if (dailyClassCount < 3) {
        subTier = 'A'
        subTierLabel = '< 3 waktu/hari'
      } else if (dailyClassCount <= 4) {
        subTier = 'B'
        subTierLabel = '3-4 waktu/hari'
      } else {
        subTier = 'C'
        subTierLabel = '≥ 5 waktu/hari'
      }

      // Build score
      let score = 0
      if (priorityTier === 1) score += 1000
      else score += 100
      if (subTier === 'A') score += 30
      else if (subTier === 'B') score += 20
      else score += 10
      if (teachesSameClass) score += 50
      if (teachesSubject) score += 5
      if (isFree) score += 1

      return {
        id: c.id,
        name: c.name,
        teachesSubject,
        teachesSameClass,
        isFree,
        canMerge,
        ownClassSubject: ownClass?.subject || null,
        ownClassName: ownClass?.className || null,
        ownClassSubjectLabel: ownClass?.subject
          ? subjectLabel(ownClass.subject)
          : null,
        dailyClassCount,
        priorityTier,
        priorityTierLabel,
        subTier,
        subTierLabel,
        hasFreeAdjacent: pilihan1,
        score,
      }
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      return a.name.localeCompare(b.name)
    })

  // Split into two groups for UI
  const freeCandidates = ranked.filter((c) => c.isFree)
  const mergeCandidates = ranked.filter((c) => c.canMerge && !c.isFree)

  return NextResponse.json({
    slot,
    slotEnd,
    blockSlots,
    beforeSlot,
    afterSlot,
    subject,
    subjectLabel: subjectLabel(subject),
    className,
    originalTeacher: {
      id: absence.teacher.id,
      name: absence.teacher.name,
    },
    candidates: freeCandidates,
    mergeCandidates,
  })
}

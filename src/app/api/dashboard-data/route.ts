import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { DAYS, SLOTS, DAY_LABELS } from '@/lib/schedule'

export const dynamic = 'force-dynamic'

const DAY_SHORT: Record<string, string> = {
  ISNIN: 'Isn', SELASA: 'Sel', RABU: 'Rab', KHAMIS: 'Kha', JUMAAT: 'Jum',
}
const DAY_TITLE: Record<string, string> = DAY_LABELS

function fmtDateKey(d: Date): string {
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase()
}

/**
 * GET /api/dashboard-data
 * Returns the full DATA object consumed by the dashboard UI — computed LIVE
 * from the database. Mirrors the structure of the static prototype's DATA.
 */
export async function GET() {
  try {
    const teachers = await db.teacher.findMany({ orderBy: { name: 'asc' } })
    const slots = await db.scheduleSlot.findMany({})
    const absRows = await db.absenceRecord.findMany({
      orderBy: [{ date: 'asc' }, { teacherId: 'asc' }],
    })
    const subRows = await db.substituteAssignment.findMany({
      orderBy: [{ absenceId: 'asc' }, { slot: 'asc' }],
    })
    const metas = await db.appMeta.findMany({ orderBy: { key: 'asc' } })

    const teacherName = new Map(teachers.map((t) => [t.id, t.name]))

    // teaching load (class-type slots) per teacher
    const load = new Map<string, number>()
    for (const s of slots) {
      if (s.type === 'class') load.set(s.teacherId, (load.get(s.teacherId) || 0) + 1)
    }

    // distinct classes
    const classCount = new Map<string, number>()
    for (const s of slots) {
      if (s.className) classCount.set(s.className, (classCount.get(s.className) || 0) + 1)
    }
    const classesSorted = Array.from(classCount.keys()).sort()

    // chart: class-type slots per day
    const classPerDay: Record<string, number> = {}
    for (const d of DAYS) classPerDay[d] = 0
    for (const s of slots) {
      if (s.type === 'class' && s.day in classPerDay) classPerDay[s.day]++
    }
    let hi = 0
    DAYS.forEach((d, i) => {
      if (classPerDay[d] > classPerDay[DAYS[hi]]) hi = i
    })

    // ---- full teacher list ----
    const teachersOut = teachers.map((t) => ({
      id: t.id,
      name: t.name,
      load: load.get(t.id) || 0,
      initials: initialsOf(t.name),
    }))

    // ---- absences with substitutes ----
    const subByAbs = new Map<string, typeof subRows>()
    for (const s of subRows) {
      const arr = subByAbs.get(s.absenceId) || []
      arr.push(s)
      subByAbs.set(s.absenceId, arr)
    }

    // Title-case yang menyokong pemisah "/" (serasi dengan Python .title())
    const titleCase = (s: string) =>
      s.toLowerCase().replace(/(^|[^a-zA-Z])([a-zA-Z])/g, (_m, p1, p2) => p1 + p2.toUpperCase())

    const absencesOut = absRows.map((a) => {
      const subs = (subByAbs.get(a.id) || []).map((s) => ({
        slot: s.slot,
        slotEnd: s.slotEnd,
        subject: s.subject || '',
        className: s.className || '',
        subName: s.substituteTeacherId ? teacherName.get(s.substituteTeacherId) || '' : '',
        note: s.note || '',
      }))
      return {
        id: a.id,
        name: teacherName.get(a.teacherId) || '?',
        date: fmtDateKey(a.date),
        day: DAY_TITLE[a.day] || a.day,
        reason: titleCase(a.reason || ''),
        status: titleCase(a.status || 'ACTIVE'),
        substitutes: subs,
      }
    })

    // ---- report grouped by date ----
    const reportByDate = new Map<string, Array<Record<string, string | number>>>()
    for (const a of absencesOut) {
      for (const s of a.substitutes) {
        const arr = reportByDate.get(a.date) || []
        arr.push({
          absent: a.name,
          day: a.day,
          slot: s.slot,
          slotEnd: s.slotEnd,
          subject: s.subject,
          className: s.className,
          subName: s.subName,
          note: s.note,
        })
        reportByDate.set(a.date, arr)
      }
    }
    const reportOut = Array.from(reportByDate.entries())
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([date, items]) => ({ date, items }))

    // ---- full schedule per teacher ----
    const schedule: Record<string, Record<string, Array<{ t: string; s: string; c: string; bs: number }>>> = {}
    for (const t of teachers) {
      schedule[t.id] = {}
      for (const d of DAYS) {
        schedule[t.id][d] = Array.from({ length: 12 }, () => ({ t: '', s: '', c: '', bs: 0 }))
      }
    }
    for (const s of slots) {
      if (!schedule[s.teacherId] || !(s.day in schedule[s.teacherId])) continue
      const idx = s.slot - 1
      if (idx >= 0 && idx < 12) {
        schedule[s.teacherId][s.day][idx] = {
          t: s.type || '',
          s: s.subject || '',
          c: s.className || '',
          bs: s.blockStartSlot || 0,
        }
      }
    }

    // ---- top teachers / guru list / recent TH ----
    const loadArr = Array.from(load.entries()).sort((a, b) => b[1] - a[1])
    const maxLoad = loadArr.length ? loadArr[0][1] : 1
    const topTeachers = loadArr.slice(0, 3).map(([tid, cnt]) => ({
      name: teacherName.get(tid) || '',
      load: cnt,
      pct: Math.round((cnt / maxLoad) * 100),
    }))
    const guruList = loadArr.slice(0, 6).map(([tid, cnt]) => ({
      name: teacherName.get(tid) || '',
      load: cnt,
      initials: initialsOf(teacherName.get(tid) || ''),
    }))
    const recentTH = absencesOut.slice(0, 5).map((a) => ({
      name: a.name,
      date: a.date,
      day: a.day,
      reason: a.reason,
    }))
    const classesOut = classesSorted.slice(0, 16).map((c) => ({ name: c, count: classCount.get(c) || 0 }))

    const DATA = {
      school: {
        name: 'SEKOLAH KEBANGSAAN PENDIDIKAN KHAS PERLIS',
        short: 'SKPK PERLIS',
        address: 'Jalan Padang Behor, 01000 Kangar, Perlis',
        phone: '04-9765629',
        jadualRasmi: '14 Okt 2026',
      },
      stats: {
        totalGuru: teachers.length,
        totalSlot: slots.length,
        totalKelas: classesSorted.length,
        totalTH: absencesOut.length,
        totalGanti: subRows.length,
        belumGanti: subRows.filter((s) => !s.substituteTeacherId).length,
      },
      chart: {
        labels: DAYS.map((d) => DAY_SHORT[d]),
        values: DAYS.map((d) => classPerDay[d]),
        highlightIdx: hi,
      },
      topTeachers,
      guruList,
      recentTH,
      classes: classesOut,
      teachers: teachersOut,
      absences: absencesOut,
      report: reportOut,
      schedule,
      days: DAYS,
      dayLabels: DAYS.map((d) => DAY_TITLE[d]),
      dayShort: DAYS.map((d) => DAY_SHORT[d]),
      dbMeta: metas.map((m) => ({ key: m.key, value: m.value })),
      slots: SLOTS.map((s) => ({ id: s.id, label: s.label, start: s.start, end: s.end })),
      absenceReasons: [
        'BENGKEL', 'BERTUGAS DALAM KOKURIKULUM/KOAKADEMIK/SUKAN', 'COVID-19',
        'CUTI BERSALIN', 'CUTI KUARANTIN', 'CUTI REHAT KHAS', 'CUTI REHAT',
        'CUTI SAKIT', 'CUTI TANPA REKOD', 'CUTI HAJI', 'KURSUS', 'MESYUARAT',
        'PENGAWAS PEPERIKSAAN', 'TAKLIMAT', 'TANPA KENYATAAN', 'TUGAS RASMI',
        'PERTUKARAN SETARA', 'JANJI TEMU KLINIK/HOSPITAL', 'SESI LIBAT URUS',
      ],
      subjectGlossary: {
        BM: 'Bahasa Melayu', BI: 'Bahasa Inggeris', MATE: 'Matematik',
        SN: 'Sains', PJ: 'Pendidikan Jasmani', PKH: 'Pengurusan Kehidupan',
        PI: 'Pendidikan Islam', PSSAS: 'Pendidikan Sains Sosial & Alam Sekitar',
        PSV: 'Pendidikan Seni Visual', PSK: 'Pendidikan Seni Kreatif',
        BIK: 'Bahasa Isyarat Komunikasi', TMK: 'Teknologi Maklumat Komunikasi',
        PMz: 'Pendidikan Muzik', A3M: 'Asas 3M', KHA: 'Kemahiran Hidup Asas',
        RBT: 'Reka Bentuk Teknologi', SEJ: 'Sejarah', PK: 'Pendidikan Kesihatan',
        PMo: 'Pendidikan Moral',
      },
      schoolProfile: {
        name: 'SEKOLAH KEBANGSAAN PENDIDIKAN KHAS PERLIS',
        address: 'JALAN PADANG BEHOR 01000 KANGAR PERLIS',
        phone: '04-9765629',
        logoUrl: '/images/logo-sekolah.png',
      },
    }

    return NextResponse.json(DATA, {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (err) {
    return NextResponse.json(
      { error: 'Gagal memuatkan data dashboard.', detail: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    )
  }
}

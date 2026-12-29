/**
 * Shared helpers for the Sistem Waktu Ganti Guru.
 */

export const DAYS = ['ISNIN', 'SELASA', 'RABU', 'KHAMIS', 'JUMAAT'] as const
export type DayKey = (typeof DAYS)[number]

export const DAY_LABELS: Record<DayKey, string> = {
  ISNIN: 'Isnin',
  SELASA: 'Selasa',
  RABU: 'Rabu',
  KHAMIS: 'Khamis',
  JUMAAT: 'Jumaat',
}

export interface SlotDef {
  id: number
  label: string
  start: string
  end: string
}

export const SLOTS: SlotDef[] = [
  { id: 1, label: '1', start: '07:40', end: '08:10' },
  { id: 2, label: '2', start: '08:10', end: '08:40' },
  { id: 3, label: '3', start: '08:40', end: '09:10' },
  { id: 4, label: '4', start: '09:10', end: '09:40' },
  { id: 5, label: '5', start: '09:40', end: '10:00' },
  { id: 6, label: '6', start: '10:00', end: '10:30' },
  { id: 7, label: '7', start: '10:30', end: '11:00' },
  { id: 8, label: '8', start: '11:00', end: '11:30' },
  { id: 9, label: '9', start: '11:30', end: '12:00' },
  { id: 10, label: '10', start: '12:00', end: '12:30' },
  { id: 11, label: '11', start: '12:30', end: '13:00' },
  { id: 12, label: '12', start: '13:00', end: '13:30' },
]

export const ASSEMBLY_SLOT = 1
export const ASSEMBLY_DAY: DayKey = 'ISNIN'
export const BREAK_SLOT = 5

/**
 * Convert a JS Date to a school DayKey.
 * Returns null for weekends (Saturday/Sunday) since school does not operate.
 */
export function dateToDayKey(date: Date): DayKey | null {
  const d = date.getDay() // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  switch (d) {
    case 1:
      return 'ISNIN'
    case 2:
      return 'SELASA'
    case 3:
      return 'RABU'
    case 4:
      return 'KHAMIS'
    case 5:
      return 'JUMAAT'
    default:
      return null
  }
}

export function dayKeyLabel(d: string): string {
  return DAY_LABELS[d as DayKey] || d
}

/**
 * Format a Date to YYYY-MM-DD (for storage and stable comparison).
 */
export function formatDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Parse a YYYY-MM-DD string back to a local Date.
 */
export function parseDateKey(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

/**
 * Human-friendly Malay date formatting: "22 Okt 2026 (Khamis)".
 */
export function formatDateLong(date: Date): string {
  const months = [
    'Jan',
    'Feb',
    'Mac',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Ogo',
    'Sep',
    'Okt',
    'Nov',
    'Dis',
  ]
  const dayKey = dateToDayKey(date)
  const dayLabel = dayKey ? DAY_LABELS[dayKey] : 'Hujung Minggu'
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()} (${dayLabel})`
}

/**
 * Subject full names (Malay) for nicer display.
 * Updated 22 Okt 2026 mengikut senarai rasmi subjek SK Pendidikan Khas Perlis.
 */
export const SUBJECT_LABELS: Record<string, string> = {
  BM: 'BAHASA MELAYU',
  BI: 'BAHASA INGGERIS',
  MATE: 'MATEMATIK',
  SN: 'SAINS',
  PJ: 'PENDIDIKAN JASMANI',
  PKH: 'PENGURUSAN KEHIDUPAN',
  PI: 'PENDIDIKAN ISLAM',
  PSSAS: 'PENDIDIKAN SAINS SOSIAL DAN ALAM SEKITAR',
  PSV: 'PENDIDIKAN SENI VISUAL',
  PSK: 'PENDIDIKAN SENI KREATIF',
  BIK: 'BAHASA ISYARAT KOMUNIKASI',
  TMK: 'TEKNOLOGI MAKLUMAT KOMUNIKASI',
  PMz: 'PENDIDIKAN MUZIK',
  A3M: 'ASAS 3M',
  KHA: 'KEMAHIRAN HIDUP ASAS',
  RBT: 'REKA BENTUK TEKNOLOGI',
  SEJ: 'SEJARAH',
  PK: 'PENDIDIKAN KESIHATAN',
  PMo: 'PENDIDIKAN MORAL',
  // Prasekolah subjects (PRA KUD — Prasekolah Tunas Harapan)
  'PERBUALAN AWAL': 'PERBUALAN AWAL',
  'AKTIVITI FIZIKAL': 'AKTIVITI FIZIKAL',
  'KEWARGANEGARAAN': 'KEWARGANEGARAAN',
  'B. MELAYU / B. ISYARAT': 'B. MELAYU / B. ISYARAT',
  'B. INGGERIS / B. ISYARAT': 'B. INGGERIS / B. ISYARAT',
  'MATEMATIK AWAL': 'MATEMATIK AWAL',
  'PENDIDIKAN ISLAM': 'PENDIDIKAN ISLAM',
  'KREATIVITI & ESTETIKA': 'KREATIVITI & ESTETIKA',
  'P. DIRI': 'AKTIVITI PENUTUP DIRI',
  'PENUTUP': 'AKTIVITI PENUTUP',
  'BACA BERSAMA': 'BACA BERSAMA',
  'AKTIVITI PEMBELAJARAN': 'AKTIVITI PEMBELAJARAN (AP)',
}

export function subjectLabel(code: string): string {
  return SUBJECT_LABELS[code] || code
}

export const SUBJECT_COLOR: Record<string, string> = {
  BM: 'bg-rose-100 text-rose-800 border-rose-200',
  BI: 'bg-sky-100 text-sky-800 border-sky-200',
  MATE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  SN: 'bg-teal-100 text-teal-800 border-teal-200',
  PJ: 'bg-orange-100 text-orange-800 border-orange-200',
  PKH: 'bg-lime-100 text-lime-800 border-lime-200',
  PI: 'bg-purple-100 text-purple-800 border-purple-200',
  PSSAS: 'bg-cyan-100 text-cyan-800 border-cyan-200',
  PSV: 'bg-pink-100 text-pink-800 border-pink-200',
  PSK: 'bg-amber-100 text-amber-800 border-amber-200',
  BIK: 'bg-stone-100 text-stone-800 border-stone-200',
  TMK: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  PMz: 'bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200',
  A3M: 'bg-green-100 text-green-800 border-green-200',
  KHA: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  RBT: 'bg-violet-100 text-violet-800 border-violet-200',
  SEJ: 'bg-blue-100 text-blue-800 border-blue-200',
  PK: 'bg-red-100 text-red-800 border-red-200',
  PMo: 'bg-slate-100 text-slate-800 border-slate-200',
  // Prasekolah subjects — warm, playful colors
  'PERBUALAN AWAL': 'bg-blue-100 text-blue-800 border-blue-200',
  'AKTIVITI FIZIKAL': 'bg-orange-100 text-orange-800 border-orange-200',
  'KEWARGANEGARAAN': 'bg-cyan-100 text-cyan-800 border-cyan-200',
  'B. MELAYU / B. ISYARAT': 'bg-rose-100 text-rose-800 border-rose-200',
  'B. INGGERIS / B. ISYARAT': 'bg-sky-100 text-sky-800 border-sky-200',
  'MATEMATIK AWAL': 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'PENDIDIKAN ISLAM': 'bg-purple-100 text-purple-800 border-purple-200',
  'KREATIVITI & ESTETIKA': 'bg-pink-100 text-pink-800 border-pink-200',
  'P. DIRI': 'bg-amber-100 text-amber-800 border-amber-200',
  'PENUTUP': 'bg-slate-100 text-slate-800 border-slate-200',
  'BACA BERSAMA': 'bg-teal-100 text-teal-800 border-teal-200',
  'AKTIVITI PEMBELAJARAN': 'bg-indigo-100 text-indigo-800 border-indigo-200',
}

export function subjectColor(code: string): string {
  return SUBJECT_COLOR[code] || 'bg-gray-100 text-gray-800 border-gray-200'
}

/**
 * Senarai pilihan sebab ketidakhadiran guru (mengikut standard sekolah).
 */
export const ABSENCE_REASONS: string[] = [
  'BENGKEL',
  'BERTUGAS DALAM KOKURIKULUM/KOAKADEMIK/SUKAN',
  'COVID-19',
  'CUTI BERSALIN',
  'CUTI KUARANTIN',
  'CUTI REHAT KHAS',
  'CUTI REHAT',
  'CUTI SAKIT',
  'CUTI TANPA REKOD',
  'CUTI HAJI',
  'KURSUS',
  'MESYUARAT',
  'PENGAWAS PEPERIKSAAN',
  'TAKLIMAT',
  'TANPA KENYATAAN',
  'TUGAS RASMI',
  'PERTUKARAN SETARA',
  'JANJI TEMU KLINIK/HOSPITAL',
  'SESI LIBAT URUS',
]

/**
 * Maklumat profil sekolah (untuk laporan rasmi).
 */
export const SCHOOL_PROFILE = {
  name: 'SEKOLAH KEBANGSAAN PENDIDIKAN KHAS PERLIS',
  address: 'JALAN PADANG BEHOR 01000 KANGAR PERLIS',
  phone: '04-9765629',
  logoUrl: '/images/logo-sekolah.png',
}

/**
 * Marker prefix for merge-class notes. Notes that start with this prefix
 * will be highlighted with a distinct amber/yellow background in the UI.
 */
export const MERGE_CLASS_NOTE_PREFIX = 'GABUNG KELAS:'

/**
 * Build a merge-class note string.
 * Example output:
 *   "GABUNG KELAS: Guru ganti mengajar kelas sendiri (BM 4A KUD) bersama kelas ganti (BM 6D KUB)"
 */
export function buildMergeClassNote(
  ownSubject: string,
  ownClassName: string,
  gantiSubject: string,
  gantiClassName: string,
): string {
  const ownSubjLabel = ownSubject ? `${ownSubject} ${ownClassName}` : ownClassName
  const gantiSubjLabel = gantiSubject ? `${gantiSubject} ${gantiClassName}` : gantiClassName
  return `${MERGE_CLASS_NOTE_PREFIX} Guru ganti mengajar kelas sendiri (${ownSubjLabel}) bersama kelas ganti (${gantiSubjLabel})`
}

/**
 * Check if a note is a merge-class note (auto-generated when a merge candidate
 * is assigned as substitute).
 */
export function isMergeClassNote(note: string | null | undefined): boolean {
  if (!note) return false
  return note.startsWith(MERGE_CLASS_NOTE_PREFIX)
}

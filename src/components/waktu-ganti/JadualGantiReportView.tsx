'use client'

import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Printer, FileDown } from 'lucide-react'
import { toast } from 'sonner'
import {
  SLOTS,
  subjectColor,
  subjectLabel,
  dayKeyLabel,
  SCHOOL_PROFILE,
  isMergeClassNote,
} from '@/lib/schedule'
import type { JadualGantiReport } from './types'

interface JadualGantiReportProps {
  date: Date
}

// Gunakan SCHOOL_PROFILE dari lib/schedule (mudah dikemaskini di satu tempat)
const SCHOOL_NAME = SCHOOL_PROFILE.name
const SCHOOL_ADDRESS = SCHOOL_PROFILE.address
const SCHOOL_PHONE = `Tel: ${SCHOOL_PROFILE.phone}`
const SCHOOL_LOGO = SCHOOL_PROFILE.logoUrl

export function JadualGantiReportView({ date }: JadualGantiReportProps) {
  const [report, setReport] = useState<JadualGantiReport | null>(null)
  const [loading, setLoading] = useState(true)

  const dateStr = format(date, 'yyyy-MM-dd')

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      try {
        const r = await fetch(`/api/jadual-ganti?date=${dateStr}`)
        const data = await r.json()
        if (!cancelled) setReport(data)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [dateStr])

  if (loading) {
    return (
      <div className="rounded-lg border bg-white p-10 text-center text-muted-foreground print:hidden">
        Memuatkan jadual ganti...
      </div>
    )
  }
  if (!report) {
    return null
  }
  if (!report.day) {
    return (
      <div className="rounded-lg border bg-white p-10 text-center text-amber-700 font-semibold print:hidden">
        Tarikh jatuh pada hujung minggu — tiada kelas.
      </div>
    )
  }
  if (report.absences.length === 0) {
    return (
      <div className="rounded-lg border bg-white p-10 text-center text-muted-foreground print:hidden">
        Tiada rekod ketidakhadiran pada tarikh ini. Sila tambah guru tidak hadir
        di tab Pengurusan Ketidakhadiran.
      </div>
    )
  }

  const coveragePct =
    report.coverage.total > 0
      ? Math.round((report.coverage.covered / report.coverage.total) * 100)
      : 0

  function handlePrint() {
    window.print()
  }

  function handleExportCsv() {
    if (!report) return
    const r = report
    const headers = [
      'Tarikh',
      'Hari',
      'Slot',
      'Slot Akhir',
      'Waktu',
      'Masa',
      'Guru Tidak Hadir',
      'Sebab',
      'Subjek',
      'Nama Subjek',
      'Kelas',
      'Guru Ganti',
      'Nota',
    ]
    const rows: string[][] = [headers]
    for (const abs of r.absences) {
      for (const asg of abs.assignments) {
        const slotDef = SLOTS.find((s) => s.id === asg.slot)
        const slotEndDef = SLOTS.find((s) => s.id === asg.slotEnd)
        rows.push([
          r.date,
          dayKeyLabel(r.day || ''),
          String(asg.slot),
          String(asg.slotEnd),
          String(asg.waktu),
          slotDef ? `${slotDef.start}-${slotEndDef ? slotEndDef.end : slotDef.end}` : '',
          abs.teacher.name,
          abs.reason || '',
          asg.subject,
          subjectLabel(asg.subject),
          asg.className,
          asg.substituteTeacher?.name || '',
          asg.note || '',
        ])
      }
    }
    const csv = rows
      .map((row) =>
        row
          .map((cell) => {
            const s = String(cell ?? '')
            if (s.includes(',') || s.includes('"') || s.includes('\n')) {
              return `"${s.replace(/"/g, '""')}"`
            }
            return s
          })
          .join(','),
      )
      .join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `jadual_ganti_${r.date}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Fail CSV dieksport.')
  }

  return (
    <div className="space-y-4">
      {/* Action buttons (hidden in print) */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3 p-4 bg-card border rounded-lg shadow-soft">
        <div>
          <h2 className="font-serif text-xl font-bold text-primary">Jadual Ganti</h2>
          <p className="text-sm text-muted-foreground">
            {report.dateLabel}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleExportCsv}>
            <FileDown className="mr-1 size-4" /> Export CSV
          </Button>
          <Button onClick={handlePrint}>
            <Printer className="mr-1 size-4" /> Cetak / PDF
          </Button>
        </div>
      </div>

      {/* Print container — A4 landscape, formal school document style */}
      <div
        id="printable-report"
        className="bg-white text-black rounded-lg shadow print:shadow-none print:rounded-none print:border-0"
      >
        {/* Letterhead */}
        <div className="border-b-2 border-black px-8 py-6 text-center">
          <div className="flex items-center justify-center gap-4">
            {/* School logo (left) */}
            <img
              src={SCHOOL_LOGO}
              alt="Logo Sekolah"
              className="hidden sm:block size-20 object-contain print:block"
              crossOrigin="anonymous"
            />
            <div>
              <h1 className="font-serif text-xl sm:text-2xl font-bold uppercase tracking-wide">
                {SCHOOL_NAME}
              </h1>
              <p className="text-xs sm:text-sm mt-1">{SCHOOL_ADDRESS}</p>
              <p className="text-xs sm:text-sm">{SCHOOL_PHONE}</p>
            </div>
            {/* School logo (right) — for symmetric layout */}
            <img
              src={SCHOOL_LOGO}
              alt="Logo Sekolah"
              className="hidden sm:block size-20 object-contain print:block"
              crossOrigin="anonymous"
            />
          </div>
        </div>

        {/* Title block */}
        <div className="px-8 py-4 text-center border-b border-black">
          <h2 className="font-serif text-lg sm:text-xl font-bold uppercase tracking-wider">
            JADUAL WAKTU GANTI GURU
          </h2>
          <p className="text-sm mt-1 font-medium">
            Tarikh: <span className="underline">{report.dateLabel}</span>
          </p>
          <p className="text-xs mt-1 text-gray-700">
            Berdasarkan jadual rasmi 14 Okt 2026
          </p>
        </div>

        {/* Summary statistics */}
        <div className="px-8 py-4 print:hidden">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Badge variant="outline" className="border-black text-black">
              {report.absences.length} guru tidak hadir
            </Badge>
            <Badge variant="outline" className="border-black text-black">
              {report.coverage.total} blok kelas diperlukan
            </Badge>
            <Badge
              variant={report.coverage.uncovered === 0 ? 'default' : 'destructive'}
            >
              {report.coverage.uncovered} belum ditugaskan
            </Badge>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Liputan:</span>
              <div className="w-32 h-2 rounded-full bg-gray-200 overflow-hidden">
                <div
                  className="h-full bg-emerald-600"
                  style={{ width: `${coveragePct}%` }}
                />
              </div>
              <span className="font-semibold">{coveragePct}%</span>
            </div>
          </div>
        </div>

        {/* Main report table */}
        <div className="px-8 pb-8 overflow-x-auto print:overflow-visible">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-black px-2 py-2 text-left font-serif font-bold w-[3%]">
                  Bil.
                </th>
                <th className="border border-black px-2 py-2 text-left font-serif font-bold w-[9%]">
                  Slot / Waktu
                </th>
                <th className="border border-black px-2 py-2 text-left font-serif font-bold w-[10%]">
                  Masa
                </th>
                <th className="border border-black px-2 py-2 text-left font-serif font-bold w-[10%]">
                  Subjek
                </th>
                <th className="border border-black px-2 py-2 text-left font-serif font-bold w-[7%]">
                  Kelas
                </th>
                <th className="border border-black px-2 py-2 text-left font-serif font-bold w-[15%]">
                  Guru Tidak Hadir
                </th>
                <th className="border border-black px-2 py-2 text-left font-serif font-bold w-[12%]">
                  Sebab
                </th>
                <th className="border border-black px-2 py-2 text-left font-serif font-bold w-[16%]">
                  Guru Ganti
                </th>
                <th className="border border-black px-2 py-2 text-left font-serif font-bold w-[18%]">
                  Catatan Ketidakhadiran
                </th>
              </tr>
            </thead>
            <tbody>
              {(() => {
                let bil = 0
                const allRows: React.ReactNode[] = []
                for (const abs of report.absences) {
                  abs.assignments.forEach((asg, idx) => {
                    bil++
                    const slotDef = SLOTS.find((s) => s.id === asg.slot)
                    const slotEndDef = SLOTS.find((s) => s.id === asg.slotEnd)
                    const isMulti = asg.slotEnd > asg.slot
                    allRows.push(
                      <tr key={`${abs.id}-${asg.id}`} className={bil % 2 === 0 ? 'bg-gray-50' : ''}>
                        <td className="border border-black px-2 py-1.5 text-center align-top">{bil}</td>
                        <td className="border border-black px-2 py-1.5 text-center font-semibold align-top">
                          {isMulti ? (
                            <>
                              {asg.slot}–{asg.slotEnd}
                              <div className="text-[10px] font-normal text-emerald-700">
                                ({asg.waktu} waktu)
                              </div>
                            </>
                          ) : (
                            asg.slot
                          )}
                        </td>
                        <td className="border border-black px-2 py-1.5 text-center text-xs align-top">
                          {slotDef ? slotDef.start : ''}–{slotEndDef ? slotEndDef.end : ''}
                        </td>
                        <td className="border border-black px-2 py-1.5 align-top">
                          <span className="font-semibold">{asg.subject}</span>
                          <div className="text-[10px] text-gray-600">
                            {asg.subjectLabel}
                          </div>
                        </td>
                        <td className="border border-black px-2 py-1.5 text-center font-medium align-top">
                          {asg.className}
                        </td>
                        <td className="border border-black px-2 py-1.5 align-top">
                          {abs.teacher.name}
                        </td>
                        <td className="border border-black px-2 py-1.5 align-top text-xs">
                          {abs.reason ? (
                            <span className="font-medium">{abs.reason}</span>
                          ) : (
                            <span className="text-gray-500 italic">—</span>
                          )}
                        </td>
                        <td className="border border-black px-2 py-1.5 align-top">
                          {asg.substituteTeacher ? (
                            <span className="font-semibold text-emerald-700">
                              {asg.substituteTeacher.name}
                            </span>
                          ) : (
                            <span className="text-amber-600 italic text-xs">
                              Belum ditugaskan
                            </span>
                          )}
                        </td>
                        <td className="border border-black px-2 py-1.5 text-xs align-top min-h-[40px]">
                          {asg.note ? (
                            isMergeClassNote(asg.note) ? (
                              <span className="inline-block rounded border border-amber-500 bg-amber-100 px-1.5 py-1 text-amber-900 font-semibold print:bg-amber-200">
                                {asg.note}
                              </span>
                            ) : (
                              <span>{asg.note}</span>
                            )
                          ) : (
                            ''
                          )}
                        </td>
                      </tr>,
                    )
                  })
                }
                return allRows
              })()}
            </tbody>
          </table>
        </div>

        {/* Summary footer */}
        <div className="px-8 py-3 border-t border-black text-sm">
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <span className="font-semibold">Ringkasan:</span>{' '}
              {report.absences.length} guru tidak hadir ·{' '}
              {report.coverage.total} blok kelas diperlukan ·{' '}
              {report.coverage.covered} ditugaskan ·{' '}
              {report.coverage.uncovered} belum ditugaskan
              {(() => {
                const mergeCount = report.absences.reduce(
                  (sum, abs) =>
                    sum +
                    abs.assignments.filter((asg) => isMergeClassNote(asg.note))
                      .length,
                  0,
                )
                return mergeCount > 0
                  ? ` · ${mergeCount} gabung kelas`
                  : ''
              })()}
            </div>
            <div>
              <span className="font-semibold">Peratus Liputan:</span>{' '}
              <span className={coveragePct === 100 ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                {coveragePct}%
              </span>
            </div>
          </div>
        </div>

        {/* Signature section */}
        <div className="px-8 py-6 border-t border-black">
          <div className="flex justify-around gap-8 text-sm">
            <div className="text-center">
              <p className="font-medium">Disediakan oleh,</p>
              <div className="mt-12 mb-1 border-t border-dotted border-black w-48 mx-auto" />
              <p className="font-semibold">(JK JADUAL WAKTU)</p>
              <p className="text-xs text-gray-600">Tarikh: ____________</p>
            </div>
            <div className="text-center">
              <p className="font-medium">Disahkan oleh,</p>
              <div className="mt-12 mb-1 border-t border-dotted border-black w-48 mx-auto" />
              <p className="font-semibold">(GURU BESAR / PENOLONG KANAN)</p>
              <p className="text-xs text-gray-600">Tarikh: ____________</p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-8 py-3 border-t border-black text-center text-xs text-gray-600">
          Sistem Pengurusan Waktu Ganti Guru · Berdasarkan jadual rasmi 14 Okt 2026
        </div>
      </div>
    </div>
  )
}

'use client'

import { useState } from 'react'
import { signOut } from 'next-auth/react'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { CalendarDays, Users, ClipboardList, Table2, Database, History, LogOut, ShieldCheck } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { AbsenceManager } from '@/components/waktu-ganti/AbsenceManager'
import { JadualGantiReportView } from '@/components/waktu-ganti/JadualGantiReportView'
import { TeacherScheduleView } from '@/components/waktu-ganti/TeacherScheduleView'
import { AdminUploadPanel } from '@/components/waktu-ganti/AdminUploadPanel'
import { AbsenceHistoryDashboard } from '@/components/waktu-ganti/AbsenceHistoryDashboard'
import { SCHOOL_PROFILE } from '@/lib/schedule'

export type AppRole = 'ADMIN' | 'PENTADBIR' | 'GURU'

const ROLE_LABEL: Record<AppRole, string> = {
  ADMIN: 'Superadmin',
  PENTADBIR: 'Pentadbir',
  GURU: 'Jawatankuasa',
}

interface AppShellProps {
  role: AppRole
  userName: string
  username: string
}

export function AppShell({ role, userName, username }: AppShellProps) {
  const [date, setDate] = useState<Date>(() => {
    const t = new Date()
    t.setHours(0, 0, 0, 0)
    return t
  })
  const [tab, setTab] = useState('absences')

  const canUploadSchedule = role === 'ADMIN'
  const canManageSnapshots = role === 'ADMIN' || role === 'PENTADBIR'

  const tabContent: Record<string, React.ReactNode> = {
    absences: <AbsenceManager date={date} onDateChange={setDate} canManageSnapshots={canManageSnapshots} />,
    report: <JadualGantiReportView date={date} />,
    history: <AbsenceHistoryDashboard canManageSnapshots={canManageSnapshots} />,
    schedule: <TeacherScheduleView date={date} />,
    ...(canUploadSchedule ? { admin: <AdminUploadPanel /> } : {}),
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Professional header with navy gradient */}
      <header className="bg-gradient-to-r from-primary to-primary/95 text-primary-foreground shadow-soft-md print:hidden">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="bg-white rounded-lg p-1.5 shadow-soft">
                <img
                  src={SCHOOL_PROFILE.logoUrl}
                  alt="Logo Sekolah"
                  className="size-14 object-contain"
                />
              </div>
              <div>
                <h1 className="font-serif text-lg sm:text-2xl font-bold uppercase tracking-wide leading-tight">
                  {SCHOOL_PROFILE.name}
                </h1>
                <p className="text-xs sm:text-sm opacity-90 mt-0.5">
                  {SCHOOL_PROFILE.address}
                </p>
                <p className="text-xs opacity-80">
                  Tel: {SCHOOL_PROFILE.phone}
                </p>
              </div>
            </div>
            <div className="text-right flex flex-col items-end gap-2">
              <div className="inline-flex items-center gap-2 text-xs sm:text-sm bg-white/15 px-3 py-1.5 rounded-md">
                <CalendarDays className="size-4" />
                <span className="font-medium">Jadual Rasmi: 14 Okt 2026</span>
              </div>
              {/* User menu — nama, peranan & butang log keluar */}
              <div className="inline-flex items-center gap-2 text-xs bg-white/15 px-3 py-1.5 rounded-md">
                <ShieldCheck className="size-3.5" />
                <span className="font-medium">{userName}</span>
                <span className="opacity-70">·</span>
                <span className="opacity-90">{ROLE_LABEL[role]}</span>
                <span className="opacity-50">({username})</span>
                <button
                  onClick={() => signOut({ callbackUrl: '/login' })}
                  className="ml-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-white/20 transition-colors"
                  title="Log Keluar"
                  aria-label="Log Keluar"
                >
                  <LogOut className="size-3.5" />
                  <span className="hidden sm:inline">Keluar</span>
                </button>
              </div>
            </div>
          </div>
        </div>
        {/* Gold accent line */}
        <div className="h-1 bg-accent" />
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <Tabs value={tab} onValueChange={setTab} className="space-y-5">
          <div className="print:hidden">
            <TabsList className="flex w-full flex-wrap h-auto bg-card border shadow-soft p-1">
              <TabsTrigger value="absences" className="flex-1 min-w-[130px] data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                <Users className="mr-1.5 size-4" />
                <span className="hidden sm:inline">Pengurusan </span>
                <span className="sm:hidden">TH</span>
              </TabsTrigger>
              <TabsTrigger value="report" className="flex-1 min-w-[100px] data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                <ClipboardList className="mr-1.5 size-4" />
                <span className="hidden sm:inline">Jadual </span>Ganti
              </TabsTrigger>
              <TabsTrigger value="history" className="flex-1 min-w-[100px] data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                <History className="mr-1.5 size-4" />
                <span className="hidden sm:inline">Sejarah </span>TH
              </TabsTrigger>
              <TabsTrigger value="schedule" className="flex-1 min-w-[100px] data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                <Table2 className="mr-1.5 size-4" />
                <span className="hidden sm:inline">Jadual </span>Guru
              </TabsTrigger>
              {canUploadSchedule && (
                <TabsTrigger value="admin" className="flex-1 min-w-[120px] data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                  <Database className="mr-1.5 size-4" />
                  <span className="hidden sm:inline">Kemaskini </span>DB
                </TabsTrigger>
              )}
            </TabsList>
          </div>

          {/* Animated tab content with AnimatePresence */}
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
            >
              {tabContent[tab]}
            </motion.div>
          </AnimatePresence>
        </Tabs>
      </main>

      <footer className="print:hidden border-t bg-card">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <div>
              <span className="font-semibold text-foreground">Sistem Pengurusan Waktu Ganti Guru</span>
              <span className="mx-2 opacity-50">·</span>
              <span>{SCHOOL_PROFILE.name}</span>
            </div>
            <div className="opacity-70">
              Berdasarkan jadual rasmi 14 Okt 2026 · Sokong blok berganda 2-3 waktu
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}

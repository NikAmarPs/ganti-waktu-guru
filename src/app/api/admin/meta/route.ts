import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

/**
 * GET /api/admin/meta
 * Returns the current AppMeta (source file, last seed time, etc.)
 */
export async function GET() {
  const metas = await db.appMeta.findMany({
    where: {
      key: { in: ['sourceFile', 'lastSeedAt', 'sourceDate'] },
    },
  })
  const meta: Record<string, string> = {}
  for (const m of metas) {
    meta[m.key] = m.value
  }
  return NextResponse.json({ meta })
}

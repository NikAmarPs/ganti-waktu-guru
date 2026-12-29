import { NextResponse } from 'next/server'
import { readdir, readFile } from 'fs/promises'
import { existsSync } from 'fs'
import path from 'path'

export const dynamic = 'force-dynamic'

const SNAPSHOT_DIR = '/home/z/my-project/data/snapshots'

/**
 * GET /api/snapshots/list
 *
 * Returns metadata for all saved snapshots, sorted by creation date descending
 * (newest first).
 */
export async function GET() {
  if (!existsSync(SNAPSHOT_DIR)) {
    return NextResponse.json({ snapshots: [] })
  }
  const files = await readdir(SNAPSHOT_DIR)
  const snapshots = []
  for (const file of files) {
    if (!file.endsWith('.json')) continue
    const filepath = path.join(SNAPSHOT_DIR, file)
    try {
      const content = await readFile(filepath, 'utf-8')
      const data = JSON.parse(content)
      snapshots.push({
        id: file.replace('.json', ''),
        filename: file,
        label: data.label || 'Tanpa Label',
        createdAt: data.createdAt,
        counts: data.counts || { absences: 0, assignments: 0, teachers: 0 },
      })
    } catch {
      // skip malformed
    }
  }
  // Sort by createdAt descending
  snapshots.sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1))
  return NextResponse.json({ snapshots })
}

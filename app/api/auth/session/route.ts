import { NextResponse } from 'next/server'
import { hasAdminSession } from '@/lib/auth'
import { query } from '@/lib/database'
import { getDashboardData } from '@/lib/dashboard'

export const runtime = 'nodejs'

export async function GET() {
  if (!await hasAdminSession()) return NextResponse.json({ authenticated: false })
  const [countRow] = await query<Record<string, unknown> & { count?: unknown }>(
    'SELECT COUNT(*) AS count FROM rides',
  )
  const [latestDateRow] = await query<Record<string, unknown> & { value?: unknown }>(
    'SELECT value FROM metadata WHERE key = ?',
    ['latest_date'],
  )
  const count = Number(countRow?.count ?? 0)
  const latestDate = String(latestDateRow?.value ?? '')
  const dashboard = await getDashboardData(new URLSearchParams())
  return NextResponse.json({
    authenticated: true,
    username: process.env.ADMIN_USERNAME || 'admin',
    rowCount: count,
    latestDate,
    summary: { agg: dashboard.agg, prev: dashboard.prev },
  })
}

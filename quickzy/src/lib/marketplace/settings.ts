import connectDB from '@/lib/db'
import SiteSetting from '@/models/siteSetting.model'

import { DEFAULT_PLATFORM_COMMISSION_PERCENT } from './constants'

const parsePercent = (value: unknown) => {
  if (typeof value !== 'string') return null
  const numeric = Number(value.trim())
  if (!Number.isFinite(numeric)) return null
  if (numeric < 0 || numeric > 30) return null
  return numeric
}

export async function getPlatformCommissionPercent() {
  await connectDB()
  const doc = (await SiteSetting.findOne({ key: 'platformCommissionPercent' }).select('value').lean()) as
    | { value?: unknown }
    | null
  const parsed = parsePercent(doc?.value)
  return parsed ?? DEFAULT_PLATFORM_COMMISSION_PERCENT
}

export async function setPlatformCommissionPercent(value: number) {
  const clamped = Math.min(30, Math.max(0, value))
  await connectDB()
  await SiteSetting.findOneAndUpdate(
    { key: 'platformCommissionPercent' },
    { value: String(clamped) },
    { upsert: true, new: true },
  )
  return clamped
}


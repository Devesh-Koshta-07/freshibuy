import type { Session } from 'next-auth'

const parseCsv = (value: string | undefined) =>
  (value ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)

export function isPlatformAdmin(session: Session | null) {
  const email = session?.user?.email ?? ''
  const userId = (session?.user as { id?: string } | null)?.id ?? ''

  const allowedEmails = parseCsv(process.env.PLATFORM_ADMIN_EMAILS)
  const allowedIds = parseCsv(process.env.PLATFORM_ADMIN_IDS)

  if (allowedEmails.length && email && allowedEmails.includes(email)) return true
  if (allowedIds.length && userId && allowedIds.includes(userId)) return true

  // If no allowlist is configured, default to allow admins (single-store deployments).
  if (!allowedEmails.length && !allowedIds.length) return true
  return false
}


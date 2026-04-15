import 'server-only'

const SOCKET_SERVER_URL = (process.env.SOCKET_SERVER_URL ?? process.env.NEXT_PUBLIC_SOCKET_SERVER ?? '').replace(
  /\/$/,
  '',
)

type PresenceResponse = {
  presence?: Record<string, unknown>
}

const normalizeUserIds = (userIds: Array<string | null | undefined>) =>
  Array.from(new Set(userIds.filter((userId): userId is string => typeof userId === 'string' && userId.trim().length > 0)))

export async function getLiveUserPresence(userIds: Array<string | null | undefined>) {
  const ids = normalizeUserIds(userIds)
  if (!ids.length || !SOCKET_SERVER_URL) {
    return new Map<string, boolean>()
  }

  try {
    const response = await fetch(`${SOCKET_SERVER_URL}/presence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userIds: ids }),
      cache: 'no-store',
    })

    if (!response.ok) {
      const body = await response.text().catch(() => '')
      console.error('[presence] lookup failed', response.status, body)
      return new Map<string, boolean>()
    }

    const data = (await response.json().catch(() => null)) as PresenceResponse | null
    const rawPresence = data?.presence && typeof data.presence === 'object' ? data.presence : {}
    const presenceMap = new Map<string, boolean>()

    ids.forEach((userId) => {
      presenceMap.set(userId, Boolean(rawPresence[userId]))
    })

    return presenceMap
  } catch (error) {
    console.error('[presence] request failed', error)
    return new Map<string, boolean>()
  }
}

export const resolveLiveOnlineFlag = (
  userId: string | null | undefined,
  fallback: unknown,
  presenceMap: Map<string, boolean>,
) => {
  if (userId && presenceMap.has(userId)) {
    return presenceMap.get(userId)
  }

  return typeof fallback === 'boolean' ? fallback : undefined
}

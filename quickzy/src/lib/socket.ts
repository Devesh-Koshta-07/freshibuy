import { io, Socket } from 'socket.io-client'

let socket: Socket | null = null
const socketServerUrl = (process.env.NEXT_PUBLIC_SOCKET_SERVER ?? '').trim().replace(/\/$/, '')
const disabledSocketPlaceholderUrl = 'http://127.0.0.1'

const isLocalHostName = (value: string) => value === 'localhost' || value === '127.0.0.1'

const shouldDisableSocketForCurrentPage = () => {
  if (!socketServerUrl || typeof window === 'undefined') {
    return true
  }

  try {
    const socketUrl = new URL(socketServerUrl)
    const pageHost = window.location.hostname.toLowerCase()
    const socketHost = socketUrl.hostname.toLowerCase()

    return !isLocalHostName(pageHost) && isLocalHostName(socketHost)
  } catch {
    return true
  }
}

export const isSocketServerLikelyReachableFromCurrentPage = () => !shouldDisableSocketForCurrentPage()

export const getSocketServerUrl = () => socketServerUrl

export const getSocket = () => {
  if (!socket) {
    if (!socketServerUrl || shouldDisableSocketForCurrentPage()) {
      if (typeof window !== 'undefined' && socketServerUrl && shouldDisableSocketForCurrentPage()) {
        console.warn('[socket] NEXT_PUBLIC_SOCKET_SERVER points to localhost, which is unreachable from this page origin.', {
          pageOrigin: window.location.origin,
          socketServerUrl,
        })
      }

      socket = io(disabledSocketPlaceholderUrl, {
        autoConnect: false,
        reconnection: false,
        transports: ['websocket'],
      })
      return socket
    }

    socket = io(socketServerUrl, {
      autoConnect: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 400,
      reconnectionDelayMax: 2200,
      timeout: 10000,
    })
  }

  return socket
}

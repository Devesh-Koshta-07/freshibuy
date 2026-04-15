import express from 'express'
import http from 'http'
import path from 'path'
import { fileURLToPath } from 'url'

import axios from 'axios'
import dotenv from 'dotenv'
import mongoose from 'mongoose'
import { Server } from 'socket.io'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

dotenv.config()
dotenv.config({ path: path.resolve(__dirname, '../quickzy/.env.local') })

const app = express()
app.use(express.json({ limit: '128kb' }))

const server = http.createServer(app)
const port = process.env.PORT || 5000
const configuredOrigins = [
  ...new Set(
    [
      process.env.NEXT_BASE_URL,
      ...(process.env.SOCKET_ALLOWED_ORIGINS ?? '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean),
    ].filter(Boolean),
  ),
]

const REALTIME_EVENTS = {
  deliveryPartnerPresenceChanged: 'delivery:partner:presence',
  deliveryLocationUpdated: 'delivery:location:update',
}

const DELIVERY_ROLES = new Set(['deliveryboy', 'deliveryBoy'])
const MONGO_URL = (process.env.MONGODB_URL ?? '').trim()
const NEXT_BASE_URL = (process.env.NEXT_BASE_URL ?? '').trim().replace(/\/$/, '')

const normalizeRole = (value) => {
  if (value === 'deliveryBoy') return 'deliveryboy'
  return typeof value === 'string' ? value : ''
}

const getUserRoom = (userId) => `user:${userId}`
const getRoleRoom = (role) => `role:${role}`
const uniqueStrings = (values) => [...new Set((Array.isArray(values) ? values : []).filter((value) => typeof value === 'string' && value.trim()))]
const isUserOnline = (userId) => Boolean(io.sockets.adapter.rooms.get(getUserRoom(userId))?.size)

const isAllowedOrigin = (origin) => {
  if (!origin) return true
  if (configuredOrigins.includes(origin)) return true

  try {
    const parsed = new URL(origin)
    const hostname = parsed.hostname.toLowerCase()
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return true
    }
    if (hostname.endsWith('.devtunnels.ms')) {
      return true
    }
  } catch {
    return false
  }

  return false
}

const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      callback(null, isAllowedOrigin(origin))
    },
    credentials: true,
  },
  transports: ['websocket', 'polling'],
  serveClient: false,
  perMessageDeflate: false,
  connectTimeout: 10000,
  pingInterval: 10000,
  pingTimeout: 5000,
  maxHttpBufferSize: 100_000,
})

let mongooseConnectPromise = null

const connectToMongo = async () => {
  if (!MONGO_URL) return null
  if (mongoose.connection.readyState === 1) return mongoose

  if (!mongooseConnectPromise) {
    mongooseConnectPromise = mongoose
      .connect(MONGO_URL, {
        maxPoolSize: 20,
        minPoolSize: 2,
        serverSelectionTimeoutMS: 5000,
      })
      .catch((error) => {
        mongooseConnectPromise = null
        throw error
      })
  }

  await mongooseConnectPromise
  return mongoose
}

const userSchema =
  mongoose.models.SocketServerUser?.schema ??
  new mongoose.Schema(
    {
      role: String,
      socketId: String,
      isOnline: Boolean,
      locationAccuracyMeters: Number,
      locationUpdatedAt: Date,
      location: {
        type: {
          type: String,
          enum: ['Point'],
          default: 'Point',
        },
        coordinates: {
          type: [Number],
          default: [0, 0],
        },
      },
    },
    {
      collection: 'users',
      strict: false,
      versionKey: false,
    },
  )

const orderSchema =
  mongoose.models.SocketServerOrder?.schema ??
  new mongoose.Schema(
    {
      user: mongoose.Schema.Types.Mixed,
      assignedDeliveryBoy: mongoose.Schema.Types.Mixed,
      status: String,
    },
    {
      collection: 'orders',
      strict: false,
      versionKey: false,
    },
  )

const User = mongoose.models.SocketServerUser || mongoose.model('SocketServerUser', userSchema)
const Order = mongoose.models.SocketServerOrder || mongoose.model('SocketServerOrder', orderSchema)

const emitDeliveryPartnerPresenceChanged = (deliveryBoyId, isOnline) => {
  io.to('role:admin').emit(REALTIME_EVENTS.deliveryPartnerPresenceChanged, {
    deliveryBoyId,
    isOnline,
    emittedAt: new Date().toISOString(),
  })
}

const emitToRooms = (rooms, event, data) => {
  uniqueStrings(rooms).forEach((room) => {
    io.to(room).emit(event, data)
  })
}

const assignSocketRole = (socket, nextRole) => {
  const normalizedRole = normalizeRole(nextRole)
  const previousRole = normalizeRole(socket.data?.role)

  if (previousRole && previousRole !== normalizedRole) {
    socket.leave(getRoleRoom(previousRole))
  }

  if (normalizedRole) {
    socket.data.role = normalizedRole
    socket.join(getRoleRoom(normalizedRole))
  }

  return normalizedRole
}

const toId = (value) => {
  if (!value) return null
  if (typeof value === 'string') return value
  if (typeof value === 'object' && value !== null && '_id' in value) {
    const nested = value?._id
    return nested ? String(nested) : null
  }
  return String(value)
}

const postToNextApi = async (pathName, payload) => {
  if (!NEXT_BASE_URL) {
    throw new Error(`Missing NEXT_BASE_URL for fallback call to ${pathName}`)
  }

  return axios.post(`${NEXT_BASE_URL}${pathName}`, payload, {
    timeout: 5000,
    headers: { 'Content-Type': 'application/json' },
  })
}

const syncSocketIdentity = async ({ userId, socketId }) => {
  try {
    if (await connectToMongo()) {
      return await User.findByIdAndUpdate(
        userId,
        {
          $set: {
            socketId,
            isOnline: true,
          },
        },
        { new: true },
      )
        .select('_id role socketId isOnline')
        .lean()
    }
  } catch (error) {
    console.error('[socket] direct identity sync failed, falling back to Next API', error.message)
  }

  const response = await postToNextApi('/api/socket/connect', { userId, socketId })
  return response?.data?.user ?? null
}

const clearSocketIdentity = async ({ userId, socketId }) => {
  try {
    if (await connectToMongo()) {
      return await User.findOneAndUpdate(
        { _id: userId, socketId },
        { $set: { isOnline: false, socketId: null } },
        { new: true },
      )
        .select('_id role socketId isOnline')
        .lean()
    }
  } catch (error) {
    console.error('[socket] direct disconnect sync failed, falling back to Next API', error.message)
  }

  const response = await postToNextApi('/api/socket/disconnect', { userId, socketId })
  return response?.data?.user ?? null
}

const persistDeliveryLocationAndResolveRealtime = async ({
  userId,
  latitude,
  longitude,
  accuracyMeters,
  recordedAt,
}) => {
  try {
    if (await connectToMongo()) {
      const recordedAtDate = new Date(typeof recordedAt === 'string' ? recordedAt : Date.now())
      const numericAccuracyMeters = Number(accuracyMeters)

      await User.findByIdAndUpdate(
        userId,
        {
          $set: {
            location: {
              type: 'Point',
              coordinates: [longitude, latitude],
            },
            locationAccuracyMeters:
              Number.isFinite(numericAccuracyMeters) && numericAccuracyMeters >= 0 ? numericAccuracyMeters : undefined,
            locationUpdatedAt: Number.isNaN(recordedAtDate.getTime()) ? new Date() : recordedAtDate,
          },
        },
        { new: true },
      )
        .select('_id')
        .lean()

      const activeOrders = await Order.find({
        assignedDeliveryBoy: userId,
        status: { $nin: ['delivered', 'cancelled'] },
      })
        .select('_id user')
        .lean()

      const orderIds = uniqueStrings(activeOrders.map((order) => toId(order?._id)))
      const rooms = uniqueStrings(activeOrders.map((order) => toId(order?.user)).map((id) => (id ? `user:${id}` : null)))

      return {
        event: REALTIME_EVENTS.deliveryLocationUpdated,
        rooms,
        data: {
          deliveryBoyId: userId,
          orderIds,
          location: {
            latitude,
            longitude,
          },
          accuracyMeters: Number.isFinite(numericAccuracyMeters) && numericAccuracyMeters >= 0 ? numericAccuracyMeters : null,
          recordedAt: Number.isNaN(recordedAtDate.getTime()) ? new Date().toISOString() : recordedAtDate.toISOString(),
          emittedAt: new Date().toISOString(),
        },
      }
    }
  } catch (error) {
    console.error('[socket] direct location persistence failed, falling back to Next API', error.message)
  }

  const response = await postToNextApi('/api/socket/update-location', {
    userId,
    location: {
      type: 'Point',
      coordinates: [longitude, latitude],
    },
    accuracyMeters,
    recordedAt,
  })

  return response?.data?.realtime ?? null
}

io.on('connection', (socket) => {
  socket.on('identity', async (payload) => {
    const userId = typeof payload === 'string' ? payload : payload?.userId
    const payloadRole = normalizeRole(typeof payload === 'object' && payload !== null ? payload?.role : '')
    if (!userId) return

    socket.data.userId = userId
    socket.join(getUserRoom(userId))
    const joinedPayloadRole = assignSocketRole(socket, payloadRole)
    if (DELIVERY_ROLES.has(joinedPayloadRole)) {
      emitDeliveryPartnerPresenceChanged(userId, isUserOnline(userId))
    }

    try {
      const user = await syncSocketIdentity({ userId, socketId: socket.id })
      const role = assignSocketRole(socket, user?.role)
      if (role && DELIVERY_ROLES.has(role)) {
        emitDeliveryPartnerPresenceChanged(userId, isUserOnline(userId))
      }
    } catch (error) {
      console.error('socket identity error', error?.response?.data || error.message)
    }
  })

  socket.on('chat:typing', (payload) => {
    const { roomId, userId, isTyping } = payload || {}
    if (!roomId || !userId) return

    const targetUserId = payload?.targetUserId
    if (targetUserId) {
      io.to(getUserRoom(targetUserId)).emit('chat:typing', { roomId, userId, isTyping: Boolean(isTyping) })
    }
  })

  socket.on('chat:seen', (payload) => {
    const { roomId, userId, seenAt, targetUserId } = payload || {}
    if (!roomId || !userId || !targetUserId) return
    io.to(getUserRoom(targetUserId)).emit('chat:seen', { roomId, userId, seenAt })
  })

  socket.on('update-location', async ({ userId, latitude, longitude, accuracyMeters, recordedAt }) => {
    try {
      const parsedLatitude = Number(latitude)
      const parsedLongitude = Number(longitude)
      if (!userId || !Number.isFinite(parsedLatitude) || !Number.isFinite(parsedLongitude)) {
        return
      }

      const realtime = await persistDeliveryLocationAndResolveRealtime({
        userId,
        latitude: parsedLatitude,
        longitude: parsedLongitude,
        accuracyMeters,
        recordedAt,
      })

      if (
        realtime?.event === REALTIME_EVENTS.deliveryLocationUpdated &&
        Array.isArray(realtime?.rooms) &&
        realtime?.data
      ) {
        emitToRooms(realtime.rooms, realtime.event, realtime.data)
      }

      const role = normalizeRole(socket.data?.role)
      if (userId && DELIVERY_ROLES.has(role)) {
        emitDeliveryPartnerPresenceChanged(userId, isUserOnline(userId))
      }
    } catch (error) {
      console.error('socket update-location error', error?.response?.data || error.message)
    }
  })

  socket.on('disconnect', async () => {
    const userId = socket.data?.userId
    const role = socket.data?.role
    if (userId) {
      try {
        await clearSocketIdentity({
          userId,
          socketId: socket.id,
        })
      } catch (error) {
        console.error('socket disconnect error', error?.response?.data || error.message)
      } finally {
        if (DELIVERY_ROLES.has(role)) {
          emitDeliveryPartnerPresenceChanged(userId, isUserOnline(userId))
        }
      }
    }
  })
})

app.post('/notify', (request, response) => {
  const { event, data, socketId, room, rooms } = request.body
  const targetRooms = [
    ...(typeof room === 'string' && room.trim() ? [room.trim()] : []),
    ...(Array.isArray(rooms) ? rooms.filter((value) => typeof value === 'string' && value.trim()) : []),
  ]
  const uniqueRooms = [...new Set(targetRooms)]

  if (socketId) {
    io.to(socketId).emit(event, data)
  }

  if (uniqueRooms.length) {
    uniqueRooms.forEach((targetRoom) => {
      io.to(targetRoom).emit(event, data)
    })
  } else if (!socketId) {
    io.emit(event, data)
  }

  return response.status(200).json({
    success: true,
    deliveredTo: { socketId: Boolean(socketId), rooms: uniqueRooms.length },
  })
})

app.post('/presence', (request, response) => {
  const userIds = Array.isArray(request.body?.userIds)
    ? [...new Set(request.body.userIds.filter((value) => typeof value === 'string' && value.trim()))]
    : []

  const presence = Object.fromEntries(userIds.map((userId) => [userId, isUserOnline(userId)]))

  return response.status(200).json({
    success: true,
    presence,
    onlineUserIds: userIds.filter((userId) => presence[userId]),
  })
})

app.get('/health', (_request, response) => {
  response.status(200).json({
    ok: true,
    uptimeSeconds: Math.round(process.uptime()),
    transport: ['websocket', 'polling'],
  })
})

server.listen(port, () => {
  console.log('server started at', port)
})

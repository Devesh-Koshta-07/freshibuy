import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import connectDB from '@/lib/db'
import User from '@/models/user.model'

type ServiceStatus = {
  name: string
  endpoint: string
  status: 'healthy' | 'degraded' | 'down'
  responseTimeMs: number
  lastChecked: string
  details?: string
}

/**
 * GET /api/superadmin/services-health
 * Checks the health of all ML/AI microservices and returns their status.
 * Only accessible to superadmin users.
 */
export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    await connectDB()
    const user = await User.findById(session.user.id).select('role').lean() as Record<string, unknown> | null
    if (!user || user.role !== 'superadmin') {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 })
    }

    const mlServiceUrl = process.env.ML_SERVICE_URL || 'http://localhost:5001'

    // Define all services to check
    const serviceEndpoints = [
      { name: 'ML Prediction Engine', endpoint: `${mlServiceUrl}/health`, category: 'ml' },
      { name: 'Demand Forecast Model', endpoint: `${mlServiceUrl}/api/demand-forecast/health`, category: 'ml' },
      { name: 'Churn Prediction Model', endpoint: `${mlServiceUrl}/api/churn/health`, category: 'ml' },
      { name: 'Dynamic Aisle Layout', endpoint: `${mlServiceUrl}/api/dynamic-aisle`, category: 'ml' },
      { name: 'Sales Trend Analysis', endpoint: `${mlServiceUrl}/api/sales-trend/health`, category: 'ml' },
      { name: 'MongoDB Database', endpoint: '_internal_db', category: 'infra' },
      { name: 'Socket.IO Realtime', endpoint: '_internal_socket', category: 'infra' },
    ]

    const results: ServiceStatus[] = []

    for (const svc of serviceEndpoints) {
      const start = Date.now()
      let status: ServiceStatus['status'] = 'down'
      let details = ''

      try {
        if (svc.endpoint === '_internal_db') {
          // Check MongoDB connection
          const mongoose = await import('mongoose')
          const state = mongoose.default.connection.readyState
          status = state === 1 ? 'healthy' : state === 2 ? 'degraded' : 'down'
          details = state === 1 ? 'Connected' : state === 2 ? 'Connecting...' : 'Disconnected'
        } else if (svc.endpoint === '_internal_socket') {
          // Check if Socket.IO server env is configured
          const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL
          if (socketUrl) {
            try {
              const res = await fetch(socketUrl, { signal: AbortSignal.timeout(3000) })
              status = res.ok || res.status === 200 || res.status === 101 ? 'healthy' : 'degraded'
              details = `Endpoint reachable at ${socketUrl}`
            } catch {
              status = 'degraded'
              details = `Configured at ${socketUrl} but not reachable`
            }
          } else {
            status = 'degraded'
            details = 'NEXT_PUBLIC_SOCKET_URL not configured'
          }
        } else {
          // Check external ML service endpoints
          const controller = new AbortController()
          const timeout = setTimeout(() => controller.abort(), 5000)

          try {
            const res = await fetch(svc.endpoint, {
              signal: controller.signal,
              headers: { Accept: 'application/json' },
            })
            clearTimeout(timeout)

            if (res.ok) {
              status = 'healthy'
              const data = await res.json().catch(() => ({}))
              details = data.status || data.message || 'Operational'
            } else {
              status = 'degraded'
              details = `HTTP ${res.status}`
            }
          } catch (fetchError) {
            clearTimeout(timeout)
            status = 'down'
            details = fetchError instanceof Error ? fetchError.message : 'Unreachable'
          }
        }
      } catch {
        status = 'down'
        details = 'Check failed'
      }

      results.push({
        name: svc.name,
        endpoint: svc.endpoint.startsWith('_') ? svc.category : svc.endpoint,
        status,
        responseTimeMs: Date.now() - start,
        lastChecked: new Date().toISOString(),
        details,
      })
    }

    const summary = {
      healthy: results.filter((r) => r.status === 'healthy').length,
      degraded: results.filter((r) => r.status === 'degraded').length,
      down: results.filter((r) => r.status === 'down').length,
      total: results.length,
    }

    return NextResponse.json({ services: results, summary })
  } catch (error) {
    console.error('[services-health] Error:', error)
    return NextResponse.json({ message: 'Failed to check services' }, { status: 500 })
  }
}

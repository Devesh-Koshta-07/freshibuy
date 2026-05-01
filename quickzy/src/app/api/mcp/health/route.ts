import { NextResponse } from 'next/server'

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000'

/**
 * GET /api/mcp/health
 * Check MCP server status and available tools.
 */
export async function GET() {
  try {
    const res = await fetch(`${ML_SERVICE_URL}/mcp/health`, {
      signal: AbortSignal.timeout(5000),
    })

    if (!res.ok) {
      return NextResponse.json({ status: 'unavailable', error: `HTTP ${res.status}` })
    }

    const data = await res.json()
    return NextResponse.json(data)
  } catch {
    return NextResponse.json({
      status: 'unavailable',
      error: 'MCP service not reachable',
    })
  }
}

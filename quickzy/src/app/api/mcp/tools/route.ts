import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000'

/**
 * GET /api/mcp/tools
 * List all available MCP tools from the ML service.
 */
export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const res = await fetch(`${ML_SERVICE_URL}/mcp/tools`, {
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) throw new Error(`MCP service returned ${res.status}`)

    const data = await res.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error('[MCP/tools]', error)
    return NextResponse.json({ tools: [], error: 'MCP service unavailable' })
  }
}

/**
 * POST /api/mcp/tools
 * Execute an MCP tool call. Body: { name: string, arguments: object }
 */
export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const { name, arguments: args } = body

    if (!name || typeof name !== 'string') {
      return NextResponse.json({ error: 'Tool name is required' }, { status: 400 })
    }

    // Inject user_id if the tool needs it
    const enrichedArgs = { ...args }
    if (['check_order'].includes(name) && !enrichedArgs.user_id) {
      enrichedArgs.user_id = session.user.id
    }

    const res = await fetch(`${ML_SERVICE_URL}/mcp/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, arguments: enrichedArgs }),
      signal: AbortSignal.timeout(15000),
    })

    if (!res.ok) throw new Error(`MCP call failed: ${res.status}`)

    const data = await res.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error('[MCP/call]', error)
    return NextResponse.json(
      { error: 'MCP tool execution failed' },
      { status: 500 },
    )
  }
}

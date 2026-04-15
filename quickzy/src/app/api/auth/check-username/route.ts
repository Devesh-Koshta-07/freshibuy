import { NextRequest, NextResponse } from "next/server"
import { isValidUsername, isUsernameTaken, generateUniqueUsername } from "@/lib/usernameService"

export async function GET(request: NextRequest) {
  const username = request.nextUrl.searchParams.get("username")

  if (!username) {
    return NextResponse.json(
      { available: false, error: "Username is required" },
      { status: 400 }
    )
  }

  const normalized = username.toLowerCase().trim()

  // Validate format
  const validation = isValidUsername(normalized)
  if (!validation.valid) {
    return NextResponse.json(
      { available: false, error: validation.error },
      { status: 200 }
    )
  }

  // Check availability via Bloom filter + DB fallback
  const taken = await isUsernameTaken(normalized)

  if (taken) {
    // Generate a suggestion
    const suggestion = await generateUniqueUsername(normalized)
    return NextResponse.json(
      { available: false, error: "Username is already taken", suggestion },
      { status: 200 }
    )
  }

  return NextResponse.json({ available: true }, { status: 200 })
}

import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isSuperAdmin } from "@/lib/rbac"
import AdminAuditLog from "@/models/adminAuditLog.model"
import CreditWallet from "@/models/creditWallet.model"
import User from "@/models/user.model"
import mongoose from "mongoose"
import { NextRequest, NextResponse } from "next/server"

/**
 * GET /api/superadmin/users
 * List users with wallet balances.
 */
export async function GET(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: "Super Admin access required." }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const page = Math.max(1, Number(searchParams.get("page")) || 1)
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit")) || 20))
    const search = searchParams.get("search")?.trim()
    const role = searchParams.get("role")?.trim()
    const skip = (page - 1) * limit

    const filter: Record<string, unknown> = {}
    if (role) filter.role = role
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { username: { $regex: search, $options: "i" } },
      ]
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select("name email username role image createdAt")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ])

    const wallets = await CreditWallet.find({
      user: { $in: users.map((user) => user._id) },
    })
      .select("user balance")
      .lean()

    const walletMap = new Map(wallets.map((wallet) => [String(wallet.user), Number(wallet.balance ?? 0)]))
    const items = users.map((user) => ({
      ...user,
      creditBalance: walletMap.get(String(user._id)) ?? 0,
    }))

    return NextResponse.json({
      items,
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  } catch (error) {
    console.error("[superadmin/users] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching users: ${error}` },
      { status: 500 },
    )
  }
}

/**
 * PUT /api/superadmin/users
 * Manual wallet adjustment.
 */
export async function PUT(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: "Super Admin access required." }, { status: 403 })
    }

    const body = await request.json()
    const { userId, amount, reason } = body

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return NextResponse.json({ message: "Invalid userId" }, { status: 400 })
    }
    if (!amount || !reason?.trim()) {
      return NextResponse.json(
        { message: "amount and reason are required." },
        { status: 400 },
      )
    }

    const adjustAmount = Number(amount)
    if (adjustAmount === 0 || Math.abs(adjustAmount) > 50000) {
      return NextResponse.json(
        { message: "Amount must be non-zero and within +/- INR 50,000." },
        { status: 400 },
      )
    }

    const txType = adjustAmount > 0 ? "credit" : "debit"

    const wallet = await CreditWallet.findOneAndUpdate(
      { user: userId },
      {
        $setOnInsert: { user: userId },
        $inc: { balance: adjustAmount },
        $push: {
          transactions: {
            type: txType,
            amount: Math.abs(adjustAmount),
            reason: `[SA] ${reason.trim().slice(0, 200)}`,
            createdAt: new Date(),
          },
        },
      },
      { upsert: true, new: true },
    )

    if (wallet.balance < 0) {
      wallet.balance = 0
      await wallet.save()
    }

    await AdminAuditLog.create({
      actor: session.user.id,
      action: "wallet_manual_adjust",
      targetType: "CreditWallet",
      targetId: wallet._id,
      details: { userId, amount: adjustAmount, reason },
      ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    })

    return NextResponse.json({
      message: `Wallet adjusted by INR ${adjustAmount}.`,
      balance: wallet.balance,
    })
  } catch (error) {
    console.error("[superadmin/users] PUT error:", error)
    return NextResponse.json(
      { message: `Error adjusting wallet: ${error}` },
      { status: 500 },
    )
  }
}

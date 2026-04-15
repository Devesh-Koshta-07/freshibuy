import { NextRequest, NextResponse } from "next/server";

import connectDB from "@/lib/db";
import User from "@/models/user.model";

export async function POST(request: NextRequest) {
  try {
    await connectDB();

    const payload = await request.json().catch(() => null);
    const userId = (payload as { userId?: unknown } | null)?.userId;
    const socketId = (payload as { socketId?: unknown } | null)?.socketId;

    if (typeof userId !== "string" || typeof socketId !== "string") {
      return NextResponse.json({ message: "Invalid socket disconnect payload" }, { status: 400 });
    }

    const user = await User.findOneAndUpdate(
      { _id: userId, socketId },
      { $set: { isOnline: false, socketId: null } },
      { new: true }
    ).select("_id role socketId isOnline");

    return NextResponse.json(
      {
        success: true,
        skipped: !user,
        user: user
          ? {
              _id: String(user._id),
              role: user.role,
              socketId: user.socketId,
              isOnline: Boolean(user.isOnline),
            }
          : null,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json({ success: false }, { status: 500 });
  }
}

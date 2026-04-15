import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import connectDB from "@/lib/db";
import ChatRoom from "@/models/chatRoom.model";
import Message from "@/models/message.model";

const toId = (value: { toString(): string } | string | undefined | null) => (value ? String(value) : "");

const isChatRole = (role: unknown): role is "user" | "deliveryboy" | "deliveryBoy" =>
  role === "user" || role === "deliveryboy" || role === "deliveryBoy";

type MessageDoc = {
  _id?: { toString(): string } | string;
  text?: string;
  gifUrl?: string;
  time?: string;
  createdAt?: Date | string;
  seenBy?: Array<{ toString(): string } | string>;
  seenAt?: Map<string, Date> | Record<string, Date | string>;
  isPinned?: boolean;
  pinnedAt?: Date | string | null;
  pinnedBy?: { toString(): string } | string | null;
  replyTo?: {
    _id?: { toString(): string } | string;
    text?: string;
    senderId?: {
      _id?: { toString(): string } | string;
      name?: string;
    };
  } | null;
  senderId?: {
    _id?: { toString(): string } | string;
    name?: string;
    image?: string;
    role?: string;
  };
};

const serializeSeenAt = (seenAt: MessageDoc["seenAt"]): Record<string, string> => {
  const result: Record<string, string> = {};
  if (!seenAt) return result;
  if (seenAt instanceof Map) {
    seenAt.forEach((date, key) => {
      result[key] = new Date(date).toISOString();
    });
  } else if (typeof seenAt === "object") {
    Object.entries(seenAt).forEach(([key, date]) => {
      result[key] = new Date(date).toISOString();
    });
  }
  return result;
};

const serializeMessage = (message: MessageDoc) => ({
  _id: toId(message._id),
  text: typeof message.text === "string" ? message.text : "",
  gifUrl: typeof message.gifUrl === "string" ? message.gifUrl : "",
  time:
    typeof message.time === "string" && message.time.trim()
      ? message.time
      : message.createdAt
      ? new Date(message.createdAt).toISOString()
      : new Date().toISOString(),
  createdAt: message.createdAt ? new Date(message.createdAt).toISOString() : null,
  seenBy: Array.isArray(message.seenBy) ? message.seenBy.map((entry) => toId(entry)).filter(Boolean) : [],
  seenAt: serializeSeenAt(message.seenAt),
  isPinned: Boolean(message.isPinned),
  pinnedAt: message.pinnedAt ? new Date(message.pinnedAt).toISOString() : null,
  pinnedBy: toId(message.pinnedBy),
  replyTo: message.replyTo
    ? {
        _id: toId(message.replyTo._id),
        text: typeof message.replyTo.text === "string" ? message.replyTo.text : "",
        senderName:
          typeof message.replyTo.senderId?.name === "string" && message.replyTo.senderId.name.trim()
            ? message.replyTo.senderId.name.trim()
            : "Freshiby user",
      }
    : null,
  sender: {
    _id: toId(message.senderId?._id),
    name:
      typeof message.senderId?.name === "string" && message.senderId.name.trim()
        ? message.senderId.name.trim()
        : "Freshiby user",
    image: typeof message.senderId?.image === "string" ? message.senderId.image : "",
    role: typeof message.senderId?.role === "string" ? message.senderId.role : "",
  },
});

export async function POST(request: NextRequest) {
  try {
    await connectDB();

    const session = await auth();
    const viewerId = session?.user?.id;
    const viewerRole = session?.user?.role;

    if (!viewerId) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
    }

    if (!isChatRole(viewerRole)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const payload = (await request.json().catch(() => null)) as {
      roomId?: unknown;
      markSeen?: unknown;
    } | null;
    const roomId = typeof payload?.roomId === "string" ? payload.roomId.trim() : "";
    const markSeen = payload?.markSeen === true;

    if (!mongoose.Types.ObjectId.isValid(roomId)) {
      return NextResponse.json({ message: "A valid room id is required." }, { status: 400 });
    }

    const room = (await ChatRoom.findById(roomId)
      .select("_id userId deliveryBoyId")
      .lean()) as
      | {
          _id?: { toString(): string } | string;
          userId?: { toString(): string } | string;
          deliveryBoyId?: { toString(): string } | string;
        }
      | null;

    if (!room) {
      return NextResponse.json({ message: "Room not found." }, { status: 404 });
    }

    if (viewerId !== toId(room.userId) && viewerId !== toId(room.deliveryBoyId)) {
      return NextResponse.json({ message: "You do not have access to this chat." }, { status: 403 });
    }

    if (markSeen) {
      const now = new Date();
      await Message.updateMany(
        {
          roomId: room._id,
          senderId: { $ne: viewerId },
          seenBy: { $nin: [viewerId] },
        },
        {
          $addToSet: { seenBy: viewerId },
          $set: { [`seenAt.${viewerId}`]: now },
        },
      );

      // Notify the partner about seen status via socket
      const partnerId = viewerId === toId(room.userId) ? toId(room.deliveryBoyId) : toId(room.userId);
      const socketUrl = process.env.SOCKET_SERVER_URL || "http://localhost:4000";
      fetch(`${socketUrl}/notify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: "chat:seen",
          rooms: [`user:${partnerId}`],
          data: { roomId: toId(room._id), userId: viewerId, seenAt: now.toISOString() },
        }),
      }).catch(() => {/* fire and forget */});
    }

    const messages = (await Message.find({ roomId: room._id })
      .sort({ createdAt: 1 })
      .limit(250)
      .populate("senderId", "name image role")
      .populate({ path: "replyTo", select: "text senderId", populate: { path: "senderId", select: "name" } })
      .select("text gifUrl time createdAt senderId seenBy seenAt isPinned pinnedAt pinnedBy replyTo")
      .lean()) as MessageDoc[];

    return NextResponse.json(
      {
        messages: messages.map(serializeMessage),
      },
      { status: 200 },
    );
  } catch (error) {
    return NextResponse.json({ message: `get messages error ${error}` }, { status: 500 });
  }
}

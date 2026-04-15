import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import connectDB from "@/lib/db";
import ChatRoom from "@/models/chatRoom.model";
import Message from "@/models/message.model";

const toId = (value: { toString(): string } | string | undefined | null) => (value ? String(value) : "");

const isChatRole = (role: unknown): role is "user" | "deliveryboy" | "deliveryBoy" =>
  role === "user" || role === "deliveryboy" || role === "deliveryBoy";

const normalizeGifUrl = (value: unknown) => {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    return trimmed;
  } catch {
    return "";
  }
};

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
  createdAt: message.createdAt ? new Date(message.createdAt).toISOString() : new Date().toISOString(),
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
      text?: unknown;
      gifUrl?: unknown;
      replyTo?: unknown;
    } | null;

    const roomId = typeof payload?.roomId === "string" ? payload.roomId.trim() : "";
    const text = typeof payload?.text === "string" ? payload.text.trim() : "";
    const gifUrl = normalizeGifUrl(payload?.gifUrl);
    const replyToId = typeof payload?.replyTo === "string" && mongoose.Types.ObjectId.isValid(payload.replyTo) ? payload.replyTo : null;

    if (!mongoose.Types.ObjectId.isValid(roomId)) {
      return NextResponse.json({ message: "A valid room id is required." }, { status: 400 });
    }

    if (!text && !gifUrl) {
      return NextResponse.json({ message: "Write a message or attach a GIF." }, { status: 400 });
    }

    if (text.length > 1000) {
      return NextResponse.json({ message: "Message is too long." }, { status: 400 });
    }

    if (gifUrl.length > 1500) {
      return NextResponse.json({ message: "GIF link is too long." }, { status: 400 });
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

    const time = new Date().toISOString();

    const createData: Record<string, unknown> = {
      senderId: viewerId,
      text,
      gifUrl,
      roomId,
      time,
      seenBy: [viewerId],
      seenAt: { [viewerId]: new Date() },
    };
    if (replyToId) {
      createData.replyTo = replyToId;
    }

    const createdMessage = await Message.create(createData);

    await ChatRoom.findByIdAndUpdate(roomId, { updatedAt: new Date() }).catch(() => null);

    const message = await Message.findById(createdMessage._id)
      .populate("senderId", "name image role")
      .populate({ path: "replyTo", select: "text senderId", populate: { path: "senderId", select: "name" } })
      .select("text gifUrl time createdAt senderId seenBy seenAt isPinned pinnedAt pinnedBy replyTo")
      .lean();

    if (!message) {
      return NextResponse.json({ message: "Message save error" }, { status: 500 });
    }

    const serialized = serializeMessage(message as MessageDoc);

    // Push real-time notification via socket server
    const partnerId = viewerId === toId(room.userId) ? toId(room.deliveryBoyId) : toId(room.userId);
    const socketUrl = process.env.SOCKET_SERVER_URL || "http://localhost:4000";
    fetch(`${socketUrl}/notify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: "chat:message",
        rooms: [`user:${partnerId}`],
        data: { roomId: toId(room._id), message: serialized },
      }),
    }).catch(() => {/* fire and forget */});

    return NextResponse.json(
      {
        message: serialized,
      },
      { status: 200 },
    );
  } catch (error) {
    return NextResponse.json({ message: `message save error ${error}` }, { status: 500 });
  }
}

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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ messageId: string }> },
) {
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

    const { messageId } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(messageId)) {
      return NextResponse.json({ message: "A valid message id is required." }, { status: 400 });
    }

    const payload = (await request.json().catch(() => null)) as { pinned?: unknown } | null;
    const requestedPinned = payload?.pinned;

    if (typeof requestedPinned !== "boolean") {
      return NextResponse.json({ message: "Pinned state is required." }, { status: 400 });
    }

    const existingMessage = (await Message.findById(messageId)
      .select("_id roomId isPinned")
      .lean()) as
      | {
          _id?: { toString(): string } | string;
          roomId?: { toString(): string } | string;
          isPinned?: boolean;
        }
      | null;

    if (!existingMessage) {
      return NextResponse.json({ message: "Message not found." }, { status: 404 });
    }

    const room = (await ChatRoom.findById(existingMessage.roomId)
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

    const updatedMessage = await Message.findByIdAndUpdate(
      messageId,
      {
        isPinned: requestedPinned,
        pinnedAt: requestedPinned ? new Date() : null,
        pinnedBy: requestedPinned ? viewerId : null,
      },
      { new: true },
    )
      .populate("senderId", "name image role")
      .populate({ path: "replyTo", select: "text senderId", populate: { path: "senderId", select: "name" } })
      .select("text gifUrl time createdAt senderId seenBy seenAt isPinned pinnedAt pinnedBy replyTo")
      .lean();

    if (!updatedMessage) {
      return NextResponse.json({ message: "Unable to update pinned state." }, { status: 500 });
    }

    return NextResponse.json(
      {
        message: serializeMessage(updatedMessage as MessageDoc),
      },
      { status: 200 },
    );
  } catch (error) {
    return NextResponse.json({ message: `pin toggle error ${error}` }, { status: 500 });
  }
}

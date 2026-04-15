import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import connectDB from "@/lib/db";
import ChatRoom from "@/models/chatRoom.model";
import Message from "@/models/message.model";
import Order from "@/models/order.model";
import User from "@/models/user.model";

const toId = (value: { toString(): string } | string | undefined | null) => (value ? String(value) : "");

const isChatRole = (role: unknown): role is "user" | "deliveryboy" | "deliveryBoy" =>
  role === "user" || role === "deliveryboy" || role === "deliveryBoy";

type ParticipantDoc = {
  _id?: { toString(): string } | string;
  name?: string;
  image?: string;
  mobile?: string;
  role?: string;
};

type ChatRoomDoc = {
  _id?: { toString(): string } | string;
  orderId?: { toString(): string } | string;
  userId?: { toString(): string } | string;
  deliveryBoyId?: { toString(): string } | string;
};

const buildRoomPayload = async (room: ChatRoomDoc, viewerId: string) => {
  const participantIds = [toId(room.userId), toId(room.deliveryBoyId)].filter(Boolean);
  const participants = (await User.find({ _id: { $in: participantIds } })
    .select("name image mobile role")
    .lean()) as ParticipantDoc[];

  const participantById = new Map(
    participants.map((participant) => [
      toId(participant._id),
      {
        _id: toId(participant._id),
        name: typeof participant.name === "string" && participant.name.trim() ? participant.name.trim() : "Freshiby user",
        image: typeof participant.image === "string" ? participant.image : "",
        mobile: typeof participant.mobile === "string" ? participant.mobile : "",
        role: typeof participant.role === "string" ? participant.role : "",
      },
    ]),
  );

  const otherParticipantId =
    viewerId === toId(room.userId) ? toId(room.deliveryBoyId) : toId(room.userId);

  return {
    _id: toId(room._id),
    orderId: toId(room.orderId),
    userId: toId(room.userId),
    deliveryBoyId: toId(room.deliveryBoyId),
    participant: participantById.get(otherParticipantId) ?? null,
    unreadCount: 0,
  };
};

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

    const payload = (await request.json().catch(() => null)) as { orderId?: unknown } | null;
    const orderId = typeof payload?.orderId === "string" ? payload.orderId.trim() : "";

    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return NextResponse.json({ message: "A valid order id is required." }, { status: 400 });
    }

    const order = (await Order.findById(orderId)
      .select("user assignedDeliveryBoy")
      .lean()) as
      | {
          user?: { toString(): string } | string;
          assignedDeliveryBoy?: { toString(): string } | string;
        }
      | null;

    if (!order) {
      return NextResponse.json({ message: "Order not found." }, { status: 404 });
    }

    const customerId = toId(order.user);
    const deliveryBoyId = toId(order.assignedDeliveryBoy);

    if (!customerId || !deliveryBoyId) {
      return NextResponse.json(
        { message: "Chat becomes available after the order is assigned for delivery." },
        { status: 400 },
      );
    }

    if (viewerId !== customerId && viewerId !== deliveryBoyId) {
      return NextResponse.json({ message: "You do not have access to this chat." }, { status: 403 });
    }

    let room = (await ChatRoom.findOne({ orderId })
      .select("_id orderId userId deliveryBoyId")
      .lean()) as ChatRoomDoc | null;

    if (!room) {
      const created = await ChatRoom.create({
        orderId,
        userId: customerId,
        deliveryBoyId,
      });

      room = {
        _id: created._id,
        orderId: created.orderId,
        userId: created.userId,
        deliveryBoyId: created.deliveryBoyId,
      };
    } else if (toId(room.userId) !== customerId || toId(room.deliveryBoyId) !== deliveryBoyId) {
      room = (await ChatRoom.findByIdAndUpdate(
        room._id,
        {
          userId: customerId,
          deliveryBoyId,
        },
        { new: true },
      )
        .select("_id orderId userId deliveryBoyId")
        .lean()) as ChatRoomDoc | null;
    }

    if (!room) {
      return NextResponse.json({ message: "Unable to initialize chat room." }, { status: 500 });
    }

    const unreadCount = await Message.countDocuments({
      roomId: room._id,
      senderId: { $ne: viewerId },
      seenBy: { $nin: [viewerId] },
    });

    const roomPayload = await buildRoomPayload(room, viewerId);

    return NextResponse.json(
      {
        room: {
          ...roomPayload,
          unreadCount,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return NextResponse.json({ message: `error in room creation ${error}` }, { status: 500 });
  }
}

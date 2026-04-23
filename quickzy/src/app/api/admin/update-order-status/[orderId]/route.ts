import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import connectDB from "@/lib/db";
import { findBroadcastDeliveryBoys, getStoreDeliveryZone, serializeDeliveryBoy } from "@/lib/deliveryAssignments";
import { emitOrderRealtime } from "@/lib/emitEventHandler";
import { isAdminOrAbove } from "@/lib/rbac";
import DeliveryAssignment from "@/models/deliveryAssignment.model";
import Order from "@/models/order.model";

const ALLOWED_STATUSES = [
  "pending",
  "preparing",
  "packed",
  "out for delivery",
  "delivered",
  "cancelled",
] as const;

type AllowedStatus = (typeof ALLOWED_STATUSES)[number];

const isAllowedStatus = (value: unknown): value is AllowedStatus =>
  typeof value === "string" && (ALLOWED_STATUSES as readonly string[]).includes(value);

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  try {
    const session = await auth();
    if (!isAdminOrAbove(session?.user?.role)) {
      return NextResponse.json({ message: "Unauthorized access" }, { status: 403 });
    }

    const storeId = session?.user?.id;
    if (!storeId) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
    }

    const { orderId } = await context.params;
    if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
      return NextResponse.json({ message: "Invalid order id" }, { status: 400 });
    }

    const payload = await request.json().catch(() => null);
    const status = (payload as { status?: unknown } | null)?.status;

    if (!isAllowedStatus(status)) {
      return NextResponse.json({ message: "Invalid status" }, { status: 400 });
    }

    await connectDB();

    const order = await Order.findById(orderId).populate("user");
    if (!order) {
      return NextResponse.json({ message: "order not found" }, { status: 404 });
    }

    if (!order.store || String(order.store) !== storeId) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    let broadcastDeliveryBoys = [];
    let deliveryBoysPayload: Array<{
      id: string;
      name: string;
      mobile?: string;
      image?: string;
      isOnline?: boolean;
      latitude: number;
      longitude: number;
      distanceMeters?: number | null;
    }> = [];

    if (status === "out for delivery" && !order.assignment) {
      const deliveryZone = await getStoreDeliveryZone(storeId);
      if (!deliveryZone) {
        return NextResponse.json(
          { message: "Add valid store coordinates in Store Profile before sending orders out for delivery." },
          { status: 400 }
        );
      }

      broadcastDeliveryBoys = await findBroadcastDeliveryBoys(deliveryZone);

      const candidates = broadcastDeliveryBoys.map((boy) => boy._id);

      if (candidates.length === 0) {
        return NextResponse.json(
          {
            message:
              "No online delivery boys are inside your store radius right now. Update the store radius or wait for a rider to come online nearby.",
          },
          { status: 409 }
        );
      }

      const deliveryAssignment = await DeliveryAssignment.create({
        order: order._id,
        brodcastedTo: candidates,
        status: "broadcasted",
      });

      order.assignment = deliveryAssignment._id;
      order.assignedDeliveryBoy = null;

      deliveryBoysPayload = broadcastDeliveryBoys.map((boy) =>
        serializeDeliveryBoy(boy, {
          latitude: deliveryZone.latitude,
          longitude: deliveryZone.longitude,
        })
      );
    }

    if ((status === "delivered" || status === "cancelled") && order.assignment) {
      const activeAssignment = await DeliveryAssignment.findById(order.assignment);
      if (activeAssignment) {
        activeAssignment.status = "completed";
        await activeAssignment.save();
      }
    }

    order.status = status;
    await order.save();
    await order.populate("user");

    await emitOrderRealtime({
      orders: [
        {
          _id: order._id,
          user: order.user,
          store: order.store,
          groupId: order.groupId,
          assignment: order.assignment,
          assignedDeliveryBoy: order.assignedDeliveryBoy,
        },
      ],
      deliveryBoyIds: deliveryBoysPayload.map((boy) => boy.id),
      reason: status === "out for delivery" && deliveryBoysPayload.length ? "assignment-broadcasted" : "order-status-updated",
    });

    return NextResponse.json(
      {
        message: "order status updated",
        order,
        assignment: order.assignment ? String(order.assignment) : null,
        availableBoys: deliveryBoysPayload,
      },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json(
      { message: `update status error ${error}` },
      { status: 500 }
    );
  }
}

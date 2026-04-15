import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import connectDB from "@/lib/db";
import { MAX_ACTIVE_DELIVERY_ASSIGNMENTS } from "@/lib/deliveryAssignments";
import { emitOrderRealtime } from "@/lib/emitEventHandler";
import DeliveryAssignment from "@/models/deliveryAssignment.model";
import Order from "@/models/order.model";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ assignmentId: string }> }
) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    const role = session?.user?.role;

    if (!userId) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
    }

    if (role !== "deliveryboy" && role !== "deliveryBoy") {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const { assignmentId } = await context.params;
    if (!assignmentId || !mongoose.Types.ObjectId.isValid(assignmentId)) {
      return NextResponse.json({ message: "Invalid assignment id" }, { status: 400 });
    }

    const payload = await request.json().catch(() => null);
    const action = (payload as { action?: unknown } | null)?.action;
    if (action !== "accept" && action !== "reject") {
      return NextResponse.json({ message: "Invalid action" }, { status: 400 });
    }

    await connectDB();

    const assignment = await DeliveryAssignment.findById(assignmentId);
    if (!assignment) {
      return NextResponse.json({ message: "Assignment not found" }, { status: 404 });
    }

    const hasAccess =
      Array.isArray(assignment.brodcastedTo) &&
      assignment.brodcastedTo.some((id: mongoose.Types.ObjectId) => String(id) === userId);

    const isAssignedToCurrentUser = assignment.assignedTo && String(assignment.assignedTo) === userId;

    if (!hasAccess && !isAssignedToCurrentUser) {
      return NextResponse.json({ message: "Assignment does not belong to you" }, { status: 403 });
    }

    const order = await Order.findById(assignment.order);
    if (!order) {
      return NextResponse.json({ message: "Linked order not found" }, { status: 404 });
    }

    const broadcastedIds = Array.isArray(assignment.brodcastedTo)
      ? assignment.brodcastedTo.map((id: mongoose.Types.ObjectId) => String(id))
      : [];

    if (action === "accept") {
      const activeAssignmentCount = await DeliveryAssignment.countDocuments({
        assignedTo: new mongoose.Types.ObjectId(userId),
        status: "assigned",
        _id: { $ne: assignment._id },
      });

      if (activeAssignmentCount >= MAX_ACTIVE_DELIVERY_ASSIGNMENTS) {
        return NextResponse.json(
          {
            message: `You already have ${MAX_ACTIVE_DELIVERY_ASSIGNMENTS} active deliveries. Complete one stop before accepting another request.`,
          },
          { status: 409 }
        );
      }

      if (assignment.status === "assigned" && !isAssignedToCurrentUser) {
        return NextResponse.json({ message: "Assignment already accepted" }, { status: 409 });
      }

      if (assignment.status === "completed") {
        return NextResponse.json({ message: "Assignment is no longer active" }, { status: 409 });
      }

      assignment.assignedTo = new mongoose.Types.ObjectId(userId);
      assignment.acceptedAt = new Date();
      assignment.status = "assigned";
      order.assignment = assignment._id;
      order.assignedDeliveryBoy = new mongoose.Types.ObjectId(userId);

      await assignment.save();
      await order.save();

      await emitOrderRealtime({
        orders: [
          {
            _id: order._id,
            user: order.user,
            store: order.store,
            groupId: order.groupId,
            assignment: assignment._id,
            assignedDeliveryBoy: order.assignedDeliveryBoy,
          },
        ],
        deliveryBoyIds: broadcastedIds,
        reason: "assignment-accepted",
      });

      return NextResponse.json(
        { message: "Delivery request accepted.", assignmentId: String(assignment._id) },
        { status: 200 }
      );
    }

    assignment.brodcastedTo = assignment.brodcastedTo.filter(
      (id: mongoose.Types.ObjectId) => String(id) !== userId
    );

    if (!assignment.brodcastedTo.length && !assignment.assignedTo) {
      assignment.status = "completed";
      if (order.assignment && String(order.assignment) === String(assignment._id)) {
        order.assignment = null;
      }
      if (!order.assignedDeliveryBoy) {
        order.status = "packed";
      }
      await order.save();
    }

    await assignment.save();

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
      deliveryBoyIds: [
        userId,
        ...assignment.brodcastedTo.map((id: mongoose.Types.ObjectId) => String(id)),
      ],
      reason: !assignment.brodcastedTo.length && !assignment.assignedTo ? "assignment-exhausted" : "assignment-rejected",
    });

    return NextResponse.json(
      { message: "Delivery request rejected.", assignmentId: String(assignment._id) },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json(
      { message: `assignment action error ${error}` },
      { status: 500 }
    );
  }
}

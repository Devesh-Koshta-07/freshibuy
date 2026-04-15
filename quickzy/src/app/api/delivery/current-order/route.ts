import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import connectDB from "@/lib/db";
import { MAX_ACTIVE_DELIVERY_ASSIGNMENTS } from "@/lib/deliveryAssignments";
import { buildDeliveryRoutePlan } from "@/lib/deliveryRoutingService";
import { type DeliveryRoutePoint, type DeliveryRouteStopInput } from "@/lib/deliveryRouteOptimizer";
import DeliveryAssignment from "@/models/deliveryAssignment.model";
import User from "@/models/user.model";

type ActiveAssignmentDoc = {
  _id?: { toString(): string } | string
  acceptedAt?: Date
  createdAt?: Date
  order?: {
    _id?: { toString(): string } | string
    createdAt?: Date
    totalAmount?: number
    items?: Array<{ quantity?: number }>
    address?: {
      fullName?: string
      mobile?: string
      city?: string
      state?: string
      pincode?: string
      fullAddress?: string
      latitude?: number
      longitude?: number
    }
    user?: {
      name?: string
      mobile?: string
      image?: string
    }
    store?: {
      name?: string
      image?: string
      storeProfile?: {
        name?: string
      }
    }
  }
}

const toId = (value: { toString(): string } | string | undefined | null) => (value ? String(value) : "")

const orderNumberFromId = (id: string) => {
  const tail = id.slice(-6)
  const numeric = Number.parseInt(tail, 16)
  const stable = Number.isFinite(numeric) ? numeric % 100000 : 0
  return `#QZ${String(stable).padStart(5, "0")}`
}

const hasValidCoordinates = (latitude?: number, longitude?: number) =>
  Number.isFinite(latitude) &&
  Number.isFinite(longitude) &&
  !(Math.abs(Number(latitude)) < 0.000001 && Math.abs(Number(longitude)) < 0.000001)

const toRouteStop = (assignment: ActiveAssignmentDoc): DeliveryRouteStopInput | null => {
  const assignmentId = toId(assignment._id)
  if (!assignmentId) return null

  const orderId = toId(assignment.order?._id)
  const itemCount = (assignment.order?.items ?? []).reduce((sum, item) => sum + Math.max(1, item.quantity ?? 1), 0)
  const fullAddress =
    assignment.order?.address?.fullAddress ??
    [
      assignment.order?.address?.city,
      assignment.order?.address?.state,
      assignment.order?.address?.pincode,
    ]
      .filter(Boolean)
      .join(", ")

  return {
    assignmentId,
    orderId,
    orderNumber: orderId ? orderNumberFromId(orderId) : undefined,
    customerName: assignment.order?.user?.name ?? assignment.order?.address?.fullName,
    mobile: assignment.order?.user?.mobile ?? assignment.order?.address?.mobile,
    fullAddress,
    storeName: assignment.order?.store?.storeProfile?.name ?? assignment.order?.store?.name,
    itemCount,
    totalAmount: assignment.order?.totalAmount,
    createdAt: assignment.order?.createdAt ?? assignment.createdAt,
    acceptedAt: assignment.acceptedAt ?? assignment.createdAt,
    latitude: assignment.order?.address?.latitude,
    longitude: assignment.order?.address?.longitude,
  }
}

export async function GET(request: NextRequest) {
  try {
    await connectDB()

    const session = await auth()
    const deliveryBoyId = session?.user?.id

    if (!deliveryBoyId) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 })
    }

    if (session?.user?.role !== "deliveryboy" && session?.user?.role !== "deliveryBoy") {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 })
    }

    const activeAssignments = (await DeliveryAssignment.find({
      assignedTo: deliveryBoyId,
      status: "assigned",
    })
      .sort({ acceptedAt: 1, createdAt: 1 })
      .populate({
        path: "order",
        populate: [
          { path: "user", select: "name mobile image" },
          { path: "store", select: "name image storeProfile" },
        ],
      })
      .lean()) as ActiveAssignmentDoc[]

    if (!activeAssignments.length) {
      return NextResponse.json(
        {
          active: false,
          assignment: null,
          assignments: [],
          routePlan: null,
          maxActiveAssignments: MAX_ACTIVE_DELIVERY_ASSIGNMENTS,
        },
        { status: 200 },
      )
    }

    const riderLatitude = Number(request.nextUrl.searchParams.get('riderLatitude'))
    const riderLongitude = Number(request.nextUrl.searchParams.get('riderLongitude'))

    const rider = (await User.findById(deliveryBoyId).select("location").lean()) as
      | { location?: { coordinates?: [number, number] } }
      | null

    const riderLocation: DeliveryRoutePoint | null =
      hasValidCoordinates(riderLatitude, riderLongitude)
        ? {
            latitude: riderLatitude,
            longitude: riderLongitude,
          }
        : hasValidCoordinates(rider?.location?.coordinates?.[1], rider?.location?.coordinates?.[0])
        ? {
            latitude: Number(rider?.location?.coordinates?.[1]),
            longitude: Number(rider?.location?.coordinates?.[0]),
          }
        : null

    const routePlan = await buildDeliveryRoutePlan({
      origin: riderLocation,
      stops: activeAssignments.map(toRouteStop).filter((stop): stop is DeliveryRouteStopInput => Boolean(stop)),
      includePathGeometry: true,
    })

    const assignmentById = new Map(
      activeAssignments
        .map((assignment) => [toId(assignment._id), assignment] as const)
        .filter(([assignmentId]) => Boolean(assignmentId)),
    )

    const orderedAssignments = routePlan.stops
      .map((stop) => assignmentById.get(stop.assignmentId))
      .filter((assignment): assignment is ActiveAssignmentDoc => Boolean(assignment))

    const primaryAssignment = orderedAssignments[0] ?? activeAssignments[0]

    return NextResponse.json(
      {
        active: true,
        assignment: primaryAssignment,
        assignments: orderedAssignments,
        routePlan,
        maxActiveAssignments: MAX_ACTIVE_DELIVERY_ASSIGNMENTS,
      },
      { status: 200 },
    )
  } catch (error) {
    return NextResponse.json({ message: `current order error ${error}` }, { status: 500 })
  }
}
